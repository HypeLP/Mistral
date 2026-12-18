# Jellyfin Mistral

Mistral verbindet eigenständige Module für Jellyfin Web. Jedes Modul lässt sich separat installieren und bringt Mistrals gemeinsame Farben, Schrift und Fokuszustände mit. Das [Designsystem](DESIGN.md) dokumentiert die Karten, Oberflächen und Prioritäten.

| Modul | Funktion | Datei |
| --- | --- | --- |
| **Mistral Theme** | Dunkles Graphit-Theme und gemeinsame Design-Tokens als Plugin (ersetzt manuelles Custom CSS) | [Installation](modules/theme/README.md) |
| **Mistral Spotlight** | Grosse Startseitenvorschau fuer ungesehene Filme und Serien, mit Bildwechsel und optionalen lokalen Trailern | [Installation und Einstellungen](modules/spotlight/README.md) |
| **Mistral Seasons** | Cinematic detail pages and episode navigation with playback progress and optional spoiler protection | [Installation and usage](modules/seasons/README.md) |
| **Mistral Extras** | Lokale Trailer und Bonusvideos mit Kategorien und Jellyfin-Wiedergabe | [Installation und Bedienung](modules/extras/README.md) |
| **Mistral Search** | Live-Suche mit Gruppen und Filtern für Filme, Serien und Episoden | [Installation und Bedienung](modules/search/README.md) |
| **Mistral Navigation** | Segmented library navigation and a compact left sidebar | [Installation and usage](modules/navigation/README.md) |
| **Mistral Intermission** | Kompakte Pausenansicht im Player | [Installation und Bedienung](modules/intermission/README.md) |
| **Mistral Release Radar** | Regionale Kino-, Streaming- und Anime-Neustarts | [Einrichtung und Bedienung](modules/radar/README.md) |
| **Mistral Preview** | Film- und Serienvorschau nach drei Sekunden Hover, mit stummem Trailer | [Installation und Bedienung](modules/preview/README.md) |
| **Mistral Specs & Ratings** | Media-Info-Badges, Bewertungen mit Direktlinks und schneller Fassungswechsel auf Detailseiten | [Installation und Bedienung](modules/specs/README.md) |
| **Mistral Collections** | Collections- und Franchise-Hub mit chronologischer Reihenfolge, Fortschritt und Direktstart | [Installation und Bedienung](modules/collections/README.md) |
| **Mistral Up Next** | Kompakte Abspann-Karte im Player für die nächste Folge oder den nächsten Teil der Filmreihe | [Installation und Bedienung](modules/upnext/README.md) |
| **Mistral Requests** | Jellyseerr-/Seerr-Integration zum Suchen und Anfragen fehlender Titel direkt in Mistral Search | [Einrichtung und Bedienung](modules/requests/README.md) |

## Installation ueber den Jellyfin-Katalog

Die Mistral-Plugins lassen sich über den Jellyfin-Katalog auf Jellyfin Server 12 installieren. Die [Katalog-Anleitung](server/README.md) beschreibt den Build, das GitHub-Release und das Hinzufügen des Repositorys in Jellyfin.

## Mistral Theme / CSS installieren

Am einfachsten installierst du **Mistral Theme** direkt mit dem Katalogpaket bzw. über `Install-MistralProxmox.ps1`. Danach kann das alte CSS unter **Dashboard > Branding > Benutzerdefiniertes CSS** komplett entfernt werden.

Alternativ lässt sich weiterhin der Inhalt von `theme/mistral.css` manuell unter **Dashboard > Branding > Benutzerdefiniertes CSS** einfügen (ohne das Plugin **Mistral Theme**).

## Gestaltung und Bedienung

- In der Desktopnavigation stehen die Bibliotheken mittig. Das Jellyfin-Logo fuehrt nach Hause und der Avatar oeffnet das Profilmenue. Bei schmaleren Fenstern wechselt die Bibliotheksnavigation in eine zweite Zeile.
- Mistral Navigation places the Jellyfin logo, Home, Search, Collections (if installed, replacing Release Radar for now), Cast and Favorites in the left sidebar, with library tabs in the animated top navigation.
- Bei Als Naechstes stehen die von Jellyfin bereitgestellten Aktionen unter den Folgeninfos. Tastatur- und Fernbedienungsfokus bleiben sichtbar.
- Film- und Serienbibliotheken zeigen freistehende Poster mit Titel und Jahr darunter. Filter, Sortierung und Ansichtswechsel sind oberhalb der Karten gruppiert. Die Startseite unterscheidet Panoramakacheln, Weiterschauen mit Fortschritt im Bild und Poster fuer neu hinzugefuegte Medien.
- Filme und Serien zeigen Poster neben Titel, Aktionen und Beschreibung. Folgen behalten ihr breites Standbild. Staffeln und weitere Folgen greifen die Karten der Startseite auf.
- Movie, series and episode detail pages combine a cinematic OLED backdrop, available title logos, playback controls and compact native media track selectors. Episodes use a separate series, season and episode hierarchy.
- Die Player-Leiste zeigt kompakte Zeit- und Lautstaerkehinweise. Die Bild-in-Bild-Schaltflaeche von Firefox oder Zen wird im Browser gesteuert.

Lokal geprueft mit Jellyfin Web 12.4.0, Chrome und Firefox im Desktop-, Mobil- und TV-Layout. Ein Test auf Samsung-Tizen-Hardware steht aus.

## Entwicklung

`npm ci`, `npm run build` und `npm test`. Die einzelnen Builds heißen `build:css`, `build:spotlight`, `build:seasons`, `build:extras`, `build:search`, `build:navigation`, `build:intermission`, `build:radar`, `build:preview`, `build:specs` und `build:collections`. Mistral CSS liegt unter `theme/mistral.css`. Die Web-Module erzeugen ihre JavaScript-Dateien im jeweiligen `dist/`-Ordner.

Die gemeinsamen Variablen stehen in `theme/tokens.css`. Im benutzerdefinierten CSS lassen sich Werte nach dem Bundle überschreiben.

```css
:root {
  --mistral-bg: #0a0a0c;
  --mistral-card-radius: 16px;
  --mistral-gutter: clamp(24px, 4.5vw, 88px);
}
```

[Offizielle Jellyfin-CSS-Dokumentation](https://jellyfin.org/docs/general/clients/css-customization/)
