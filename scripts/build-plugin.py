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
ARTIFACTS = ROOT / ".artifacts"
PKG = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))

PLUGINS = [
    {
        "id": "mistral",
        "project": ROOT / "src" / "plugins" / "Mistral" / "Mistral.csproj",
        "assembly": "Mistral",
        "guid": "d9b771cf-5c78-41f0-94e3-8cb83b48305a",
        "name": "Mistral",
        "description": "Dark cinema experience and UI feature suite for Jellyfin Web.",
        "image": ROOT / "docs" / "plugins" / "mistral.png",
    },
    {
        "id": "radar",
        "project": ROOT / "src" / "plugins" / "Mistral.Radar" / "Mistral.Radar.csproj",
        "assembly": "Mistral.Radar",
        "guid": "545ab4be-806c-44fc-a2ab-cd7755ca685a",
        "name": "Mistral Release Radar",
        "description": "Discover major cinema, streaming and anime releases by country.",
        "image": ROOT / "docs" / "plugins" / "radar.png",
    },
    {
        "id": "requests",
        "project": ROOT / "src" / "plugins" / "Mistral.Requests" / "Mistral.Requests.csproj",
        "assembly": "Mistral.Requests",
        "guid": "b8ac8981-cfc8-4fea-a96f-f060a49b2237",
        "name": "Mistral Requests",
        "description": "Connect Jellyseerr or Seerr to search and request missing titles directly inside Mistral Search.",
        "image": ROOT / "docs" / "plugins" / "requests.png",
    },
]

TARGETS = {
    "12": ("12.0.0.0", "net10.0", "v2"),
    "10.11": ("10.11.5.0", "net9.0", "v2-10.11"),
}


def github_assets(release_tag: str) -> str:
    try:
        remote = subprocess.check_output(
            ["git", "remote", "get-url", "origin"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        ).strip()
    except subprocess.CalledProcessError:
        return f"https://github.com/HypeLP/Mistral/releases/download/{release_tag}"
    match = re.fullmatch(r"(?:https://github\.com/|git@github\.com:)([\w.-]+/[\w.-]+)", remote)
    if not match:
        return f"https://github.com/HypeLP/Mistral/releases/download/{release_tag}"
    repository = match.group(1).removesuffix(".git")
    return f"https://github.com/{repository}/releases/download/{release_tag}"


def add_entry(archive: ZipFile, name: str, data: bytes) -> None:
    entry = ZipInfo(name)
    entry.external_attr = 0o644 << 16
    archive.writestr(entry, data, compress_type=ZIP_DEFLATED)


def publish(plugin: dict, version: str, target_abi: str, framework: str) -> Path:
    output = ARTIFACTS / plugin["id"] / framework / "publish"
    working = ARTIFACTS / plugin["id"] / framework / "build"
    package_version = target_abi.rsplit(".", 1)[0]
    command = [
        "dotnet", "publish", str(plugin["project"]),
        "--configuration", "Release",
        "--nologo",
        "--artifacts-path", str(working),
        "--output", str(output),
        f"-p:JellyfinVersion={package_version}",
        f"-p:MistralTargetFramework={framework}",
        f"-p:Version={version}",
        f"-p:AssemblyVersion={version}",
        "-p:ContinuousIntegrationBuild=true",
    ]
    subprocess.run(command, cwd=ROOT, check=True)
    return output / f"{plugin['assembly']}.dll"


def package_plugin(plugin: dict, out: Path, base: str, version: str, target_abi: str, framework: str, timestamp: str, suffix: str = ""):
    assembly = publish(plugin, version, target_abi, framework)
    image_file: Path | None = plugin.get("image")
    has_image = image_file is not None and image_file.is_file()
    image_url = f"https://raw.githubusercontent.com/HypeLP/Mistral/main/docs/plugins/{plugin['id']}.png"

    common = {
        "guid": plugin["guid"],
        "name": plugin["name"],
        "description": plugin["description"],
        "overview": plugin["description"],
        "owner": "Mistral",
        "category": "General",
    }
    if has_image:
        common["imageUrl"] = image_url
    release = {
        "version": version,
        "targetAbi": target_abi,
        "timestamp": timestamp,
        "changelog": f"{plugin['name']} {version} for Jellyfin Server ABI {target_abi}.",
    }

    filename = f"{plugin['assembly']}.{version}{suffix}.zip"
    zip_path = out / filename
    meta = {**common, **release, "status": "Active", "autoUpdate": True}
    if has_image:
        meta["imagePath"] = "logo.png"
    with ZipFile(zip_path, "w") as archive:
        add_entry(archive, assembly.name, assembly.read_bytes())
        if has_image:
            add_entry(archive, "logo.png", image_file.read_bytes())
        add_entry(archive, "meta.json", json.dumps(meta, indent=2).encode("utf-8"))

    checksum = hashlib.md5(zip_path.read_bytes(), usedforsecurity=False).hexdigest()
    manifest_entry = {
        **common,
        "versions": [{**release, "sourceUrl": f"{base}/{filename}", "checksum": checksum}],
    }
    return manifest_entry, zip_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the Mistral Jellyfin plugins (Mistral, Radar, Requests) and their manifest.")
    parser.add_argument("--asset-base", help="Base URL for the plugin ZIPs. Defaults to the GitHub release URL.")
    parser.add_argument("--output", type=Path, help="Output directory (defaults to release/<target>).")
    parser.add_argument("--jellyfin", choices=TARGETS, default="10.11", help="Target Jellyfin release line.")
    parser.add_argument("--revision", type=int, default=0, help="4th version segment (default: 0).")
    parser.add_argument("--suffix", default="", help="Optional ZIP filename suffix (e.g. -jf12).")
    args = parser.parse_args()

    target_abi, framework, release_tag = TARGETS[args.jellyfin]
    base = (args.asset_base or github_assets(release_tag)).rstrip("/")
    version = f"{PKG['version']}.{args.revision}"

    npm = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm:
        raise SystemExit("npm is required to build the embedded web modules.")
    subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)

    out = args.output or (ROOT / "release" / args.jellyfin)
    out.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")

    entries = []
    sums = []
    for plugin in PLUGINS:
        entry, zip_path = package_plugin(plugin, out, base, version, target_abi, framework, timestamp, args.suffix)
        entries.append(entry)
        sha256 = hashlib.sha256(zip_path.read_bytes()).hexdigest()
        sums.append(f"{sha256}  {zip_path.name}")
        print(f"Built {zip_path}")

    manifest = out / "manifest.json"
    manifest.write_text(json.dumps(entries, indent=2) + "\n", encoding="utf-8")
    (out / "SHA256SUMS").write_text("\n".join(sums) + "\n", encoding="utf-8")
    print(f"Manifest ({len(entries)} plugins): {manifest}")


if __name__ == "__main__":
    main()
