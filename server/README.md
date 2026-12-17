# Mistral im Jellyfin-Katalog

Der Katalog enthält acht eigenständige Plugins für Jellyfin Server 12. Spotlight, Seasons, Extras, Search, Navigation, Intermission, Release Radar und Preview liefern jeweils ein Web-Modul aus. Mistral CSS wird separat unter **Branding** oder im Benutzerprofil installiert und gestaltet Jellyfins nativen Skip-Button.

## Release vorbereiten

Im Repo mit Node.js, Python 3 und dem .NET 10 SDK:

```sh
npm ci
npm run build:catalog
```

Mit Docker laesst sich der .NET-Build auch ohne lokal installiertes SDK ausfuehren:

```sh
npm run build:catalog -- --docker
```

Die in `manifest.json` aufgeführten Plugin-ZIPs und `SHA256SUMS` landen in `release/catalog`. Der Builder liest die Modulversionen aus ihren `package.json`-Dateien, erstellt den Katalog und berechnet die Prüfsummen der gepackten ZIPs. Die Katalog-ABI ist `12.0.0.0`. Jellyfin 10.11 benötigt einen eigenen, gegen dessen ABI gebauten Port.

Für dieses private Repository kannst du das erzeugte Paket `Mistral-Katalog-v1.zip` lokal mit dem Proxmox-Installer verwenden. Die Installation über einen Repository-Link setzt voraus, dass Jellyfin das Manifest und die Plugin-ZIPs abrufen kann.

1. Die einzelnen Plugin-ZIPs als Assets zum GitHub-Release mit dem Tag `plugins-v1` hochladen. Der Builder verwendet standardmäßig den GitHub-Remote `origin` und den Release-Tag aus `server/plugins.json`. Falls sich der Downloadpfad ändert, den Build mit `--asset-base` und der Basis-URL der Assets ausführen.
2. Die erzeugte `manifest.json` ins Hauptverzeichnis des oeffentlichen Repos uebernehmen. Manifest und ZIPs muessen aus demselben Build stammen.
3. Die erreichbare URL des veröffentlichten Manifests unter **Jellyfin → Dashboard → Plugins → Repositories** eintragen.

4. Die gewuenschten Mistral-Plugins im Katalog installieren und Jellyfin neu starten. Wer ein Modul bereits als manuelles Snippet nutzt, deaktiviert diesen alten Eintrag, wenn das Katalogplugin installiert wird.

Die Plugins liefern feste, mitgepackte JS-Dateien über den Jellyfin-Webserver. Das Server-Plugin fügt den Verweis beim Ausliefern der Web-Startdatei hinzu. Nach Deaktivieren oder Entfernen eines Katalogplugins und einem Neustart endet die Auslieferung des Skripts. Die Plugins laufen mit den Berechtigungen des Jellyfin-Serverprozesses. Die Webmodule arbeiten über den angemeldeten Jellyfin-Benutzer und verwenden den eigenen Server als Datenquelle. Spotlight nutzt lokale Trailer.

Das funktioniert fuer Jellyfin Web, wenn der Client die Web-Dateien des Servers laedt. TV-Apps mit eigenem Web-Bundle brauchen eine separate Einbindung.

## Installation von Windows auf Proxmox

`scripts/Install-MistralProxmox.ps1` uses Windows OpenSSH to transfer a Mistral package through the Proxmox host into the LXC and install it in Jellyfin's Docker `/config` mount. The defaults are CT `133` and the Docker container `jellyfin`. The script requires root SSH access to the Proxmox host and `unzip` in the LXC.

Every `npm run build:catalog` creates the complete `release/catalog/Mistral-Katalog-v1.zip` archive. It contains one current ZIP for every catalog plugin, the manifest, checksums and the generated `mistral.css`. Running the installer from a repository checkout automatically builds that package before uploading it. Use `-SkipBuild` to reuse the existing archive or `-Package` to select an archive explicitly. When using the installer on its own, place the combined archive beside the script. To update the theme, copy the included CSS into Jellyfin's Branding settings separately.

```powershell
& .\Install-MistralProxmox.ps1 -ProxmoxHost 192.168.1.10 -CtId 133
```

Nach einer Änderung startet das Skript Jellyfin neu und prüft, ob der Server die Webmodule ausliefert. Die Installation eignet sich für Jellyfin 12 im offiziellen Docker-Image.

Der Installer vergleicht Plugin-ID und Versionsnummer. Eine gleich alte oder neuere Installation bleibt aktiv, auch wenn ein erneuter Build andere DLL-Bytes erzeugt. Ältere Versionen der ausgewählten Plugins werden aus `/config/plugins` nach `/config/plugin-backups` verschoben. Ein Lauf ohne Installationen und Archivierungen löst keinen Neustart aus.

Mit dem vollständigen Katalogpaket archiviert das Skript auch einen früher installierten Mistral Intro Skipper anhand seiner Plugin-ID.

[Jellyfin-Dokumentation zu Plugin-Repositories](https://jellyfin.org/docs/general/server/plugins/#repositories)
