# Mistral Extras

**Extras** steht auf Film-, Serien-, Staffel- und Folgenseiten neben der Wiedergabe. Der Button erscheint, sobald Jellyfin fuer den aktuellen Titel lokale Trailer oder Bonusvideos liefert. Er springt zur Galerie. Sind mehrere Kategorien vorhanden, laesst sich die Galerie nach Trailer, Interviews, Making-ofs und weiteren Typen filtern.

Ein Klick auf ein Video startet den Jellyfin-Player. In Web-Clients ohne die passende native Wiedergabefunktion fuehrt der Link zur Jellyfin-Detailseite des Videos.

## Installation

Den Inhalt von [dist/mistral-extras.js](dist/mistral-extras.js) als eigenen Eintrag in einem Jellyfin-Web-Loader wie [JavaScript Injector](https://github.com/n00bcodr/Jellyfin-JavaScript-Injector) installieren. Im Snippet-Modus die ganze Datei einfuegen. Alternativ die Datei auf dem eigenen Jellyfin-Web-Host bereitstellen und ueber einen vorhandenen Script-Loader laden.

Extras bringt seine Styles selbst mit. Mistral CSS, Spotlight und Seasons sind optional. Mit Seasons steht die Extras-Galerie nach der Folgenliste.

Jellyfin erkennt lokale Zusatzvideos beispielsweise in den Ordnern `trailers`, `interviews`, `behind the scenes`, `deleted scenes` und `featurettes` beim jeweiligen Titel. Nach dem Hinzufuegen neuer Dateien die Bibliothek in Jellyfin aktualisieren. [Jellyfin-Dokumentation fuer lokale Extras](https://jellyfin.org/docs/general/server/media/movies/#extras-folders)

`npm run build` in diesem Verzeichnis erstellt die eigenstaendige Datei unter `dist/`.
