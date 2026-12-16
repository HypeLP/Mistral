# Jellyfin Mistral

Mistral verbindet eigenständige Module für Jellyfin Web. Jedes Modul lässt sich separat installieren und bringt Mistrals gemeinsame Farben, Schrift und Fokuszustände mit. Das [Designsystem](DESIGN.md) dokumentiert die Karten, Oberflächen und Prioritäten.

| Modul | Funktion | Datei |
| --- | --- | --- |
| **Mistral CSS** | Dunkles Graphit-Theme mit Glasnavigation, Medienkarten und kompakter Player-Leiste | [theme/mistral.css](theme/mistral.css) |
| **Mistral Spotlight** | Grosse Startseitenvorschau fuer ungesehene Filme und Serien, mit Bildwechsel und optionalen lokalen Trailern | [Installation und Einstellungen](modules/spotlight/README.md) |
| **Mistral Seasons** | Staffelwahl und Folgenliste mit Wiedergabestand und optionalem Spoilerschutz | [Installation und Bedienung](modules/seasons/README.md) |
| **Mistral Extras** | Lokale Trailer und Bonusvideos mit Kategorien und Jellyfin-Wiedergabe | [Installation und Bedienung](modules/extras/README.md) |
| **Mistral Search** | Live-Suche mit Gruppen und Filtern für Filme, Serien und Episoden | [Installation und Bedienung](modules/search/README.md) |
| **Mistral Navigation** | Mittiger Jellyfin-Schriftzug und ausfahrbare Bibliotheksleiste links | [Installation und Bedienung](modules/navigation/README.md) |
| **Mistral Intermission** | Kompakte Pausenansicht im Player | [Installation und Bedienung](modules/intermission/README.md) |
| **Mistral Release Radar** | Regionale Kino-, Streaming- und Anime-Neustarts | [Einrichtung und Bedienung](modules/radar/README.md) |
| **Mistral Preview** | Film- und Serienvorschau nach drei Sekunden Hover, mit stummem Trailer | [Installation und Bedienung](modules/preview/README.md) |

## Installation ueber den Jellyfin-Katalog

Die Mistral-Plugins lassen sich über den Jellyfin-Katalog auf Jellyfin Server 12 installieren. Die [Katalog-Anleitung](server/README.md) beschreibt den Build, das GitHub-Release und das Hinzufügen des Repositorys in Jellyfin.

## Mistral CSS installieren

Den vollstaendigen Inhalt von `theme/mistral.css` unter **Dashboard > Branding > Benutzerdefiniertes CSS** einfuegen, speichern und den Client neu laden. Bei einem Wechsel von einer frueheren Version das gesamte alte Theme-CSS inklusive eines etwaigen Imports ersetzen.

Mistral CSS braucht weder JavaScript im Client noch ein Server-Plugin. Die CSS-Datei verwendet Jellyfins vorhandene Bilder, Symbole und Bedienfunktionen.

## Gestaltung und Bedienung

- In der Desktopnavigation stehen die Bibliotheken mittig. Das Jellyfin-Logo fuehrt nach Hause und der Avatar oeffnet das Profilmenue. Bei schmaleren Fenstern wechselt die Bibliotheksnavigation in eine zweite Zeile.
- Mit Mistral Navigation sitzt der Home-Link aus Logo und Jellyfin-Schriftzug mittig. Der Button ganz links öffnet die Bibliotheksleiste.
- Bei Als Naechstes stehen die von Jellyfin bereitgestellten Aktionen unter den Folgeninfos. Tastatur- und Fernbedienungsfokus bleiben sichtbar.
- Film- und Serienbibliotheken zeigen freistehende Poster mit Titel und Jahr darunter. Filter, Sortierung und Ansichtswechsel sind oberhalb der Karten gruppiert. Die Startseite unterscheidet Panoramakacheln, Weiterschauen mit Fortschritt im Bild und Poster fuer neu hinzugefuegte Medien.
- Filme und Serien zeigen Poster neben Titel, Aktionen und Beschreibung. Folgen behalten ihr breites Standbild. Staffeln und weitere Folgen greifen die Karten der Startseite auf.
- Detailseiten haben einen durchgehenden Hintergrundverlauf und vollflaechig bedienbare Felder fuer Audio und Untertitel. Die zusaetzliche Originaltitelzeile ist ausgeblendet. In Browsern mit gestaltbaren nativen Selects passt sich das Auswahlmenue dem Theme an.
- Die Player-Leiste zeigt kompakte Zeit- und Lautstaerkehinweise. Die Bild-in-Bild-Schaltflaeche von Firefox oder Zen wird im Browser gesteuert.

Lokal geprueft mit Jellyfin Web 12.4.0, Chrome und Firefox im Desktop-, Mobil- und TV-Layout. Ein Test auf Samsung-Tizen-Hardware steht aus.

## Entwicklung

`npm ci`, `npm run build` und `npm test`. Die einzelnen Builds heißen `build:css`, `build:spotlight`, `build:seasons`, `build:extras`, `build:search`, `build:navigation`, `build:intermission` und `build:radar`. Mistral CSS liegt unter `theme/mistral.css`. Die Web-Module erzeugen ihre JavaScript-Dateien im jeweiligen `dist/`-Ordner.

Die gemeinsamen Variablen stehen in `theme/tokens.css`. Im benutzerdefinierten CSS lassen sich Werte nach dem Bundle überschreiben.

```css
:root {
  --mistral-bg: #0a0a0c;
  --mistral-card-radius: 16px;
  --mistral-gutter: clamp(24px, 4.5vw, 88px);
}
```

[Offizielle Jellyfin-CSS-Dokumentation](https://jellyfin.org/docs/general/clients/css-customization/)
