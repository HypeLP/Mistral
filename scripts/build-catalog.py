import argparse
import hashlib
import json
import re
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "server" / "artifacts"
PROJECT = ROOT / "server" / "Mistral.Plugin" / "Mistral.Plugin.csproj"
CONFIG = json.loads((ROOT / "server" / "plugins.json").read_text(encoding="utf-8"))
TARGETS = {
    "12": (CONFIG["targetAbi"], "net10.0", CONFIG["releaseTag"]),
    "10.11": ("10.11.5.0", "net9.0", "plugins-10.11-v1"),
}


def github_assets(release_tag):
    remote = subprocess.check_output(
        ["git", "remote", "get-url", "origin"], cwd=ROOT, text=True
    ).strip()
    match = re.fullmatch(r"(?:https://github\.com/|git@github\.com:)([\w.-]+/[\w.-]+)", remote)
    if not match:
        raise SystemExit("Supply --asset-base with the public URL of your release assets.")
    repository = match.group(1).removesuffix(".git")
    return f"https://github.com/{repository}/releases/download/{release_tag}"


def publish(plugin, version, target, docker):
    module = plugin["module"]
    target_abi, framework, _ = target
    output = BUILD / module / framework / "publish"
    working = BUILD / module / framework / "build"
    package_version = target_abi.rsplit(".", 1)[0]
    path = (lambda value: "/repo/" + value.relative_to(ROOT).as_posix()) if docker else str
    command = [
        "dotnet", "publish", path(PROJECT), "--configuration", "Release", "--nologo",
        "--artifacts-path", path(working), "--output", path(output),
        f"-p:MistralModule={module}", f"-p:JellyfinVersion={package_version}",
        f"-p:MistralTargetFramework={framework}",
        f"-p:Version={version}", f"-p:AssemblyVersion={version}",
        "-p:ContinuousIntegrationBuild=true",
    ]
    if docker:
        command = [
            "docker", "run", "--rm", "--mount", f"type=bind,source={ROOT},target=/repo",
            "--workdir", "/repo", "--env", "NUGET_PACKAGES=/repo/server/artifacts/nuget",
            "mcr.microsoft.com/dotnet/sdk:10.0", *command,
        ]
    subprocess.run(command, cwd=ROOT, check=True)
    return output / f"Mistral.Plugin.{module}.dll"


def add_entry(archive, name, data):
    entry = ZipInfo(name)
    entry.external_attr = 0o644 << 16
    archive.writestr(entry, data, compress_type=ZIP_DEFLATED)


def write_proxmox_bundle(output, release_files):
    bundle = output / "Mistral-Katalog-v1.zip"
    temporary = bundle.with_suffix(".tmp")
    try:
        with ZipFile(temporary, "w", compression=ZIP_DEFLATED) as archive:
            for path in release_files:
                archive.write(path, path.name)
            archive.write(ROOT / "server" / "README.md", "INSTALLATION.md")
            archive.write(ROOT / "theme" / "mistral.css", "mistral.css")
        temporary.replace(bundle)
    finally:
        temporary.unlink(missing_ok=True)
    return bundle


def package(plugin, out, base, timestamp, target, docker):
    module = plugin["module"]
    module_config = json.loads((ROOT / "modules" / module / "package.json").read_text(encoding="utf-8"))
    version = f"{module_config['version']}.{plugin.get('revision', 0)}"
    assembly = publish(plugin, version, target, docker)
    common = {
        "guid": plugin["guid"],
        "name": plugin["name"],
        "description": plugin["description"],
        "overview": plugin["description"],
        "owner": "Mistral",
        "category": "General",
    }
    release = {
        "version": version,
        "targetAbi": target[0],
        "timestamp": timestamp,
        "changelog": f"Installable {plugin['name']} web module for Jellyfin Server ABI {target[0]}.",
    }
    filename = f"Mistral.Plugin.{module}.{version}.zip"
    zip_path = out / filename
    with ZipFile(zip_path, "w") as archive:
        add_entry(archive, assembly.name, assembly.read_bytes())
        add_entry(archive, "meta.json", json.dumps({
            **common, **release, "status": "Active", "autoUpdate": True
        }, indent=2).encode("utf-8"))

    checksum = hashlib.md5(zip_path.read_bytes(), usedforsecurity=False).hexdigest()
    return {
        **common,
        "versions": [{**release, "sourceUrl": f"{base}/{filename}", "checksum": checksum}],
    }, zip_path


def main():
    parser = argparse.ArgumentParser(description="Build independent, installable Jellyfin plugin ZIPs and their catalog.")
    parser.add_argument("--asset-base", help="Base URL for the ZIP files. Defaults to the release on the GitHub origin.")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--jellyfin", choices=TARGETS, default="12", help="Target Jellyfin release line.")
    parser.add_argument("--docker", action="store_true", help="Build with the .NET 10 SDK container.")
    args = parser.parse_args()
    target = TARGETS[args.jellyfin]
    base = (args.asset_base or github_assets(target[2])).rstrip("/")
    if not base.startswith(("http://", "https://")):
        parser.error("--asset-base must be an HTTP(S) URL")

    npm = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm:
        parser.error("npm is required to build the embedded web modules")
    subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)
    output = args.output or ROOT / "release" / ("catalog" if args.jellyfin == "12" else "catalog-10.11")
    output.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    artifacts = [package(plugin, output, base, timestamp, target, args.docker) for plugin in CONFIG["plugins"]]
    manifest = output / "manifest.json"
    manifest.write_text(json.dumps([entry for entry, _ in artifacts], indent=2) + "\n", encoding="utf-8")
    checksums = [f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}" for _, path in artifacts]
    sums = output / "SHA256SUMS"
    sums.write_text("\n".join(checksums) + "\n", encoding="utf-8")
    print(f"Built {len(artifacts)} catalog plugins. Manifest: {manifest}")
    if args.jellyfin == "12":
        bundle = write_proxmox_bundle(output, [manifest, sums, *(path for _, path in artifacts)])
        print(f"Proxmox package: {bundle}")


if __name__ == "__main__":
    main()
