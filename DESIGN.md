# Mistral Designsystem

## Visuelle Richtung

Mistral verwendet eine nahezu schwarze Grundfläche und drei unterscheidbare Graustufen. Kräftige Medienbilder liefern die Farbe der Startseite. Weiß markiert Wiedergabefortschritt und aktive Funktionen wie Suchfilter oder den aktuellen Navigationspunkt.

| Rolle | Wert und Anwendung |
| --- | --- |
| Hintergrund | `#080809` für leere Flächen und das Ende des Artwork-Verlaufs |
| Flächen | `#101013` für Karten, `#121214` für ruhige Flächen, `#1a1a1d` für aktive Ebenen |
| Glas | `#171719eb` und 14 px Blur für Navigation und Player. TV-Layouts verwenden deckende Flächen, wo das auf bewegtem Inhalt hilft. |
| Text | `#f5f3f2` für Titel, `#bdb8bc` für Metadaten |
| Akzent | `#fff` für ausgewählte Funktionen und Wiedergabefortschritt |
| Fokus | `#f2e9eb` als sichtbare Kontur bei Tastatur- und Fernbedienungsfokus |

Inter ist die bevorzugte Schrift für Metadaten und Bedienung. Ihre offenen Formen und kompakten Zeilen passen zur dichten Bibliothek. Geist ist ebenfalls kompakt, wirkt in kurzen Bedienelementen kantiger. Die geometrischeren Formen von Manrope und Plus Jakarta Sans bringen bei Film- und Serientiteln mehr Eigengewicht mit. Für eine typografisch ruhigere Bibliothek genügt Inter mit Segoe UI und der Systemschrift als Fallback. Das Theme lädt keine Webfonts nach.

| Rolle | Größe und Gewicht |
| --- | --- |
| Display | 2–3,75 rem, Gewicht 650, Zeilenhöhe 1,08 |
| Abschnitt | 1,375–1,875 rem, Gewicht 650, Zeilenhöhe 1,15 |
| Kartentitel | 1–1,1875 rem, Gewicht 600, Zeilenhöhe 1,25 |
| Lesetext | 1 rem, Gewicht 400, Zeilenhöhe 1,5 |
| Metadaten | 0,875 rem, auf TV 1 rem |
| Bedienelement | 0,9375 rem und 44 px Mindesthöhe, auf TV 1,0625 rem und 52 px |

Typografie, Abstände und Farben stehen in [tokens.css](theme/tokens.css). Das 4-px-Raster gibt Abstände von 4 bis 32 px vor. Bedienelemente, Karten und Panels setzen mit 8, 12 und 16 px Rundung unterschiedliche Schwerpunkte. Detailinhalte bleiben innerhalb von 1400 px, die Katalognavigation innerhalb von 1600 px, die Suchergebnisse innerhalb von 1120 px beziehungsweise 1560 px im TV-Modus. Bei 1100 px wechselt die Desktopnavigation auf zwei Zeilen. Unter 700 px schrumpft der Content-Rand. Ein kurzer Kartenübergang dauert 140 ms. Bei reduzierter Bewegung entfällt die Bewegung der Karten. Zusätzliche Tooltips teilen die Panels und Fokusfarben des Themes.

## Karten und Oberflächen

| Oberfläche | Darstellung und Bedienung |
| --- | --- |
| Meine Medien | Breite Panoramen für Bibliotheken mit Jellyfins Artwork. Texthelligkeit bleibt beim Überfahren stabil. |
| Fortsetzen | Breitbild mit rotem Wiedergabefortschritt im Bild. |
| Als Nächstes | Kompakte Karte mit Standbild, Episodeninfos und Aktionen innerhalb der Karte. |
| Neu hinzugefügt und Bibliothek | Freistehende Poster und eigene Titelzeile. Die Bibliothek führt Sortierung, Filter und Ansicht weiterhin über Jellyfin. |
| Spotlight | Großes, begrenztes Artwork aus der Bibliothek. Der Bildmodus, lokale Trailer und das Intervall sind [konfigurierbar](modules/spotlight/README.md). |
| Detailseite | Ein Verlauf zwischen Artwork und Seitenfläche. Poster, Titel, Aktionen und Metadaten bilden ein gemeinsames Raster. Episoden behalten ihr Querformat. Audio und Untertitel lassen sich über die ganze Auswahlfläche bedienen. |
| Seasons | Folgenliste mit Querbildern, Laufzeit, Fortschritt, aktueller Folge und optionalem Spoilerschutz. |
| Extras | Querformatgalerie für lokale Trailer und Bonusvideos mit Kategorien und nativer Wiedergabe. |
| Search | Schlankes Suchfeld mit flachen Filtern. Filme und Serien nutzen das Porträtraster der Bibliothek, Episoden stehen im Querformat. Titel und Metadaten stehen unter dem Artwork. |
| Profil, SyncPlay, Kontextmenü | Gemeinsame Menüflächen und ausgerichtete Zeilen. Das Avatarbild bleibt der Profileinstieg. |
| Player | Flache Steuerleiste mit ablesbarem Zeit- und Lautstärkehinweis. Die Browser-Oberfläche steuert ihre eigene Bild-in-Bild-Schaltfläche. |
| Einstellungen und Dialoge | Gemeinsame Typografie und Flächen, bestehende Formulare und Verwaltungsfunktionen. |

Inspiration für die Live-Ergebnisstruktur waren die kurze Suchstrecke in Raycast und die klar getrennten Ergebnisbereiche der Command-Suche. Für TV orientieren sich die deutlich abgesetzten und unabhängig vom Mauszeiger erkennbaren Fokuszustände an Apples Empfehlungen für tvOS. Die Galerie verwendet Mistrals Kartengeometrie und echte Jellyfin-Bilder. [Raycast Search Bar](https://manual.raycast.com/search-bar), [21st.dev Command Search](https://21st.dev/@arihantcodes_1f7b8c4d/components/command-search), [Apple TV Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/designing-for-tvos/)

## Architektur und Prioritäten

1. **Umgesetzt.** Das CSS-Bundle gestaltet native Oberflächen. Spotlight, Seasons, Extras und Search betten dieselben Tokens in ihre eigenen Bundles ein und lassen sich unabhängig als Serverpaket installieren. Die Module verwenden Jellyfin-Web-Routen und den aktiven Jellyfin-Client. Die Suchseite hält die Standardsuche über einen sichtbaren Wechsel erreichbar.
2. **Als Nächstes sinnvoll.** Ein Collection Hub kann Jellyfins vorhandene BoxSets und Benutzerrechte verwenden. Eine veröffentlichte TV-Unterstützung braucht anschließend die Prüfung auf Samsung-Hardware und der tatsächlich genutzten Client-Version.
3. **Benötigt zusätzliche Daten.** Eine echte Top 10 braucht eine definierte Kennzahl, ein Zeitfenster und eine serverseitige Datengrundlage. Ein Release-Kalender braucht verlässliche zukünftige Termine. Eine priorisierte Watchlist braucht pro Benutzer gespeicherte Kategorien. Die aktuellen Kategorien beruhen auf Jellyfins vorhandener Bibliothek und Wiedergabestatus.

Der Katalog ist für Jellyfin Server 12 gebaut. Die Webmodule benötigen einen Client, der die Webdateien dieses Servers lädt. Native und separat gebündelte Clients haben einen eigenen Ladeweg. Das Styling selektiert stabile Jellyfin-Bereiche und zugängliche Zustände, soweit die jeweilige Webansicht diese bereitstellt. Ein größeres Jellyfin-Web-Update kann Prüfungen an diesen Schnittstellen erfordern.
