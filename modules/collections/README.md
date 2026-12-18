# Mistral Collections

Öffnet einen **Collections & Franchise Hub** für deine Jellyfin-BoxSets direkt über das Sammlungen-Symbol in der linken Mistral-Sidebar (oder auf kompakten Bildschirmen oberhalb der Startseiten-Bereiche).

- **Übersicht**: Zeigt alle sichtbaren Sammlungen mit Artwork, Titelanzahl, Fortschrittsbalken und Gesamtlaufzeit. Enthält Live-Suche, Statusfilter (*Alle*, *In Arbeit*, *Ungesehen*, *Abgeschlossen*) und Sortierung (*Name*, *Neueste*, *Meiste Titel*, *Fortschritt*).
- **Franchise-Ansicht**: Kino-Hero mit Backdrop, optionalem Logo, Beschreibung, Fortschrittsanzeige (*„2 von 3 gesehen“*) und Direktstart für den **nächsten ungesehenen** beziehungsweise **angefangenen Teil**.
- **Reihenfolge**: Standardmäßig chronologisch nach Erscheinungsdatum sortiert, mit Umschalter auf Jellyfins Standardreihenfolge.
- **Navigation**: Ersetzt mit aktuellem **Mistral Navigation** vorerst den mittleren Platz des Release-Radar-Icons in der linken Sidebar.

Das Modul nutzt ausschließlich Jellyfins vorhandene BoxSets und Benutzerrechte ohne externe API-Keys.

## Installation

Über den Mistral-Katalog als Plugin für Jellyfin Server 12 installieren oder die gebündelte Datei [dist/mistral-collections.js](dist/mistral-collections.js) in einen JavaScript-Loader eintragen. `npm run build` in diesem Verzeichnis erstellt das eigenständige Bundle.
