# Mistral Seasons

**Staffeln & Folgen** steht neben den Wiedergabeaktionen auf Serien-, Staffel- und Folgenseiten. Der Button springt zur Folgenliste. Auf einer Staffel- oder Folgenseite ist die passende Staffel bereits gewaehlt. Die Liste zeigt Standbilder, Kurzbeschreibungen, Laufzeit und Wiedergabestand, soweit diese Daten vorhanden sind. Jede Zeile oeffnet die native Detailseite der Folge.

Mit **Spoiler ausblenden** ersetzt das Modul in der Liste Titel, Standbild und Beschreibung ungesehener Folgen durch Folgennummer und Platzhalter. Auf derselben Seite blendet es auch Jellyfins Vorschau **Als Naechstes** aus. Gesehene Folgen behalten ihre Angaben. Der Schalter ist anfangs aus und wird fuer das Profil in diesem Browser gespeichert.

## Installation

Den Inhalt von [dist/mistral-seasons.js](dist/mistral-seasons.js) als eigenen Eintrag in einem Jellyfin-Web-Loader wie [JavaScript Injector](https://github.com/n00bcodr/Jellyfin-JavaScript-Injector) installieren. Im Snippet-Modus die ganze Datei einfuegen. Alternativ die Datei auf dem eigenen Jellyfin-Web-Host bereitstellen und ueber einen vorhandenen Script-Loader laden.

Seasons bringt seine Styles selbst mit. Mistral CSS und Spotlight sind optional. Die Samsung-Tizen-App muss das Skript in ihrem eigenen Web-Client laden koennen.

Das Modul liest Staffeln, Folgen und Wiedergabedaten fuer das aktive Profil ueber Jellyfin. Es speichert die Spoilereinstellung lokal im Browser. Beim Entfernen des Moduls erscheint die normale Serienseite wieder.

`npm run build` in diesem Verzeichnis erstellt die eigenstaendige Datei unter `dist/`.
