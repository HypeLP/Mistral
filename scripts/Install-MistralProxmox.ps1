[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9.-]*$')]
    [string] $ProxmoxHost,

    [ValidateRange(100, 999999999)]
    [int] $CtId = 133,

    [string] $Package,

    [switch] $SkipBuild,

    [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9_.-]*$')]
    [string] $JellyfinContainer = 'jellyfin'
)

$ErrorActionPreference = 'Stop'
if (-not $PSBoundParameters.ContainsKey('Package')) {
    $repo = Split-Path -Parent $PSScriptRoot
    $builder = Join-Path $repo 'scripts/build-catalog.py'
    if (Test-Path -LiteralPath $builder -PathType Leaf) {
        $Package = Join-Path $repo 'release/catalog/Mistral-Katalog-v1.zip'
        if (-not $SkipBuild) {
            $npm = Get-Command npm.cmd -CommandType Application
            Write-Host 'Baue das aktuelle Mistral-Katalogpaket ...'
            Push-Location -LiteralPath $repo
            try {
                & $npm.Source run build:catalog
                if ($LASTEXITCODE -ne 0) { throw 'Der Katalog-Build ist fehlgeschlagen.' }
            } finally {
                Pop-Location
            }
        }
    } else {
        $Package = Join-Path $PSScriptRoot 'Mistral-Katalog-v1.zip'
    }
}
$packageFile = Get-Item -LiteralPath $Package
if ($packageFile.PSIsContainer -or $packageFile.Extension -ine '.zip') {
    throw 'Bitte ein Mistral-Katalogpaket oder ein einzelnes Plugin-ZIP angeben.'
}
$scp = Get-Command scp -CommandType Application
$ssh = Get-Command ssh -CommandType Application
$login = "root@$ProxmoxHost"
$transferName = "mistral-$([guid]::NewGuid().ToString('N'))"
$localStage = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) $transferName)
$zipPath = Join-Path $localStage.FullName "$transferName.zip"
$scriptPath = Join-Path $localStage.FullName "$transferName.sh"

$remoteScript = @'
#!/usr/bin/env bash
set -euo pipefail

ct="$1"
archive="$2"
container="$3"
[[ "$archive" =~ ^/tmp/mistral-[0-9a-f]{32}\.zip$ ]]
trap 'rm -f -- "$archive" "$0"' EXIT

pct push "$ct" "$archive" "$archive"
pct exec "$ct" -- bash -s -- "$archive" "$container" <<'GUEST_SCRIPT'
set -euo pipefail

archive="$1"
container="$2"
stage=''
trap 'rm -f -- "$archive"; if [[ -n "$stage" ]]; then rm -rf -- "$stage"; fi' EXIT
fail() { printf '%s\n' "$*" >&2; exit 1; }

command -v unzip >/dev/null || fail "Im CT fehlt unzip. Dort zuerst: apt-get install -y unzip"
[[ "$(docker inspect --format '{{.State.Running}}' "$container")" == true ]] ||
    fail "Der Jellyfin-Container $container laeuft nicht."
server_info=$(docker exec "$container" curl -fsS --max-time 5 http://127.0.0.1:8096/System/Info/Public) ||
    fail "Die Jellyfin-API ist im Docker-Container auf Port 8096 nicht erreichbar."
version=$(sed -nE 's/.*"Version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/p' <<< "$server_info")
[[ -n "$version" ]] || fail "Die Jellyfin-API hat keine Server-Version geliefert."
[[ "$version" =~ ^12\. ]] || fail "Dieses Paket ist fuer Jellyfin 12. Im Docker-Container laeuft: $version"
printf 'Jellyfin %s im Docker-Container %s gefunden.\n' "$version" "$container"
config=$(docker inspect --format '{{range .Mounts}}{{if and (eq .Destination "/config") .RW}}{{.Source}}{{end}}{{end}}' "$container")
[[ "$config" == /* && -d "$config" ]] || fail "Kein beschreibbarer /config-Mount gefunden."

plugins="$config/plugins"
exec 9>"$config/.mistral-install.lock"
flock -n 9 || fail "Ein anderer Mistral-Installationslauf ist bereits aktiv."
stage=$(mktemp -d -- "$config/.mistral.XXXXXX")
pending=()
obsolete=()
modules=()
kept=0

meta_value() {
    sed -nE 's/.*"'"$1"'"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/Ip' "$2"
}

prepare_plugin() {
    local zip="$1" entries dll module expected_version destination guid
    local folder installed_guid installed_version newest='' retained existing
    local candidates=()
    entries=$(unzip -Z1 "$zip")
    dll=$(printf '%s\n' "$entries" | grep -Ex 'Mistral\.Plugin\.[a-z][a-z0-9-]*\.dll') ||
        fail "Unbekannte Mistral-DLL im Archiv."
    [[ "$(printf '%s\n' "$entries" | wc -l)" -eq 2 ]] && grep -qx 'meta.json' <<< "$entries" ||
        fail "Das Plugin-ZIP muss genau die DLL und meta.json enthalten."
    unzip -p "$zip" meta.json > "$stage/meta.json"
    grep -Eq '"targetAbi"[[:space:]]*:[[:space:]]*"12\.0\.0\.0"' "$stage/meta.json" ||
        fail "Dieses Plugin-ZIP ist nicht fuer Jellyfin 12."
    expected_version=$(meta_value version "$stage/meta.json")
    [[ "$expected_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Plugin-Version fehlt."
    guid=$(meta_value guid "$stage/meta.json")
    [[ "$guid" =~ ^[0-9a-fA-F-]{36}$ ]] || fail "Plugin-ID fehlt."
    module=${dll#Mistral.Plugin.}
    module=${module%.dll}
    destination="${dll%.dll}.$expected_version"

    for existing in "${modules[@]}"; do
        [[ "$existing" != "$module" ]] || fail "Mehrere Versionen im Paket: $module"
    done

    for folder in "$plugins"/*; do
        [[ -d "$folder" && ! -L "$folder" && -f "$folder/meta.json" && -f "$folder/$dll" ]] || continue
        installed_guid=$(meta_value guid "$folder/meta.json")
        [[ "${installed_guid,,}" == "${guid,,}" ]] || continue
        installed_version=$(meta_value version "$folder/meta.json")
        [[ "$installed_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue
        candidates+=("$folder")
        newest=$(printf '%s\n' "$newest" "$installed_version" | sort -V | tail -1)
    done
    retained=$(printf '%s\n' "$expected_version" "$newest" | sort -V | tail -1)

    if [[ "$retained" == "$newest" ]]; then
        printf 'Uebersprungen: %s %s ist bereits installiert.\n' "$module" "$newest"
        (( kept += 1 ))
    else
        [[ ! -e "$plugins/$destination" && ! -L "$plugins/$destination" ]] ||
            fail "$destination existiert ohne passende Plugin-Metadaten."
        install -d -m 0755 -- "$stage/$destination"
        install -m 0644 "$stage/meta.json" "$stage/$destination/meta.json"
        unzip -p "$zip" "$dll" > "$stage/$destination/$dll"
        chmod 0644 "$stage/$destination/$dll"
        pending+=("$destination")
    fi

    for folder in "${candidates[@]}"; do
        installed_version=$(meta_value version "$folder/meta.json")
        if [[ "$installed_version" != "$retained" ]]; then
            obsolete+=("$folder")
        fi
    done
    modules+=("$module")
}

entries=$(unzip -Z1 "$archive")
catalog_manifest='manifest.json'
if grep -qx 'meta.json' <<< "$entries"; then
    prepare_plugin "$archive"
else
    catalog_prefix=''
    plugin_entries=()
    while IFS= read -r entry; do
        [[ "$entry" =~ ^([a-zA-Z0-9_-]+/)?(Mistral\.Plugin\.[a-z][a-z0-9-]*(\.[0-9]+){4}\.zip)$ ]] || continue
        prefix="${BASH_REMATCH[1]}"
        if (( ${#plugin_entries[@]} == 0 )); then
            catalog_prefix="$prefix"
        fi
        [[ "$prefix" == "$catalog_prefix" ]] ||
            fail "Plugin-ZIPs liegen in mehreren Verzeichnissen."
        plugin_entries+=("$entry")
    done <<< "$entries"
    catalog_manifest="$catalog_prefix$catalog_manifest"
    for entry in "${plugin_entries[@]}"; do
        plugin_zip="$stage/${entry##*/}"
        unzip -p "$archive" "$entry" > "$plugin_zip"
        prepare_plugin "$plugin_zip"
    done
fi
(( ${#modules[@]} > 0 )) || fail "Keine Mistral-Plugins im Archiv gefunden."

# Only the full catalog retires the former Mistral provider by its unique ID.
if grep -Fxq -- "$catalog_manifest" <<< "$entries"; then
    for folder in "$plugins"/*; do
        [[ -d "$folder" && ! -L "$folder" && -f "$folder/meta.json" ]] || continue
        retired_guid=$(meta_value guid "$folder/meta.json")
        if [[ "${retired_guid,,}" == '990b69bd-1e1f-47ad-a652-e8eb521c1ee0' ]]; then
            obsolete+=("$folder")
        fi
    done
fi

if (( ${#pending[@]} > 0 || ${#obsolete[@]} > 0 )); then
    mkdir -p -- "$plugins"
    for folder in "${pending[@]}"; do
        mv -T -- "$stage/$folder" "$plugins/$folder"
        printf 'Installiert: %s\n' "$folder"
    done
    if (( ${#obsolete[@]} > 0 )); then
        mkdir -p -- "$config/plugin-backups"
        backup=$(mktemp -d -- "$config/plugin-backups/mistral-$(date +%Y%m%d-%H%M%S)-XXXXXX")
        for folder in "${obsolete[@]}"; do
            mv -T -- "$folder" "$backup/${folder##*/}"
            printf 'Alte Version gesichert: %s\n' "${folder##*/}"
        done
        printf 'Backup: %s\n' "$backup"
    fi
    docker restart "$container" >/dev/null
fi

for i in {1..30}; do
    ready=true
    for module in "${modules[@]}"; do
        if ! docker exec "$container" curl -fsS --max-time 2 -o /dev/null "http://127.0.0.1:8096/web/mistral/$module.js"; then
            ready=false
            break
        fi
    done 2>/dev/null
    if [[ "$ready" == true ]]; then
        printf 'Jellyfin liefert diese Plugins aus: %s\n' "${modules[*]}"
        printf 'Installiert: %s, uebersprungen: %s, archiviert: %s\n' "${#pending[@]}" "$kept" "${#obsolete[@]}"
        exit 0
    fi
    sleep 2
done
fail "Die Plugin-Dateien liegen in $plugins, aber Jellyfin liefert sie noch nicht aus. Pruefe: docker logs --tail 100 $container"
GUEST_SCRIPT
'@

try {
    Copy-Item -LiteralPath $packageFile.FullName -Destination $zipPath
    [IO.File]::WriteAllText($scriptPath, ($remoteScript -replace "`r`n", "`n") + "`n", [Text.Encoding]::ASCII)
    Write-Host "Lade $($packageFile.FullName) auf $ProxmoxHost hoch ..."
    & $scp.Source $zipPath $scriptPath "${login}:/tmp/"
    if ($LASTEXITCODE -ne 0) { throw 'Der Upload auf den Proxmox-Host ist fehlgeschlagen.' }

    & $ssh.Source $login "bash /tmp/$transferName.sh $CtId /tmp/$transferName.zip $JellyfinContainer"
    if ($LASTEXITCODE -ne 0) { throw "Die Installation in CT $CtId ist fehlgeschlagen. Die Ursache steht oben." }
} finally {
    foreach ($path in @($zipPath, $scriptPath)) {
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    Remove-Item -LiteralPath $localStage.FullName
}
