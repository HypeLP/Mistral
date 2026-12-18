# Mistral Specs & Ratings

Zeigt auf Film-, Serien-, Staffel- und Folgenseiten kompakte **Media-Info-Badges**, **Plattform-Bewertungen mit Icons** (inkl. Rotten Tomatoes) und einen **schnellen Fassungswechsel** im Mistral-Design.

- **Plattform-Bewertungen & Icons**:
  - **Sofort ohne API-Key**: Jellyfins `CriticRating` als **Rotten-Tomatoes**-Icon (rote Tomate ab 60 %, grüner Splat darunter), Live-Score von **AniList** (bei vorhandener AniList-ID), Jellyfins Community-Bewertung als Fallback sowie klickbare Icon-Chips für **IMDb**, **Rotten Tomatoes**, **TMDB**, **Letterboxd** (für Filme mit TMDB-ID), **AniList** und **TVDB**.
  - **Separate Live-Scores pro Plattform (optional)**: Unter **Dashboard → Plugins → Mistral Specs & Ratings → Einstellungen** kannst du einen kostenlosen **MDBList API Key** (empfohlen: liefert IMDb, Rotten Tomatoes Tomatometer + Popcornmeter, Metacritic, TMDB, Letterboxd und MyAnimeList in einem Abruf) und/oder einen **OMDb API Key** (IMDb, Rotten Tomatoes, Metacritic) hinterlegen. Alternativ funktionieren die Umgebungsvariablen `MISTRAL_MDBLIST_KEY` und `MISTRAL_OMDB_KEY`. Alle Werte werden 24 Stunden auf dem Server zwischengespeichert; die Keys bleiben ausschließlich auf dem Server.
- **Media-Badges**: Auflösung (`8K`, `4K`, `2K`, `1080p`, `720p`, `SD`), Dynamikumfang (`Dolby Vision`, `HDR10+`, `HDR10`, `HLG`), Tonformat und Kanäle (`Dolby Atmos 7.1`, `DTS:X`, `DTS-HD MA 5.1`, `TrueHD`, `DD+ 5.1`, `AAC`), Videocodec (`AV1`, `HEVC`, `H.264`), Tonspursprachen (`DE / EN`) und Untertitel.
- **Details-Ausklappfeld**: Container, Bitrate, Dateigröße, Seitenverhältnis, Bildrate und vollständige Video-/Audio-Spurinfos auf Klick.
- **Fassungswechsel**: Wenn mehrere `MediaSources` vorhanden sind (z. B. `4K` und `1080p` oder `Director's Cut`), erscheinen kompakte Pill-Buttons, die direkt mit Jellyfins nativer `#selectSource`-Auswahl synchronisiert bleiben.

## Installation

Über den Mistral-Katalog als Plugin für Jellyfin Server 12 installieren (erforderlich für die serverseitigen Live-Ratings und Einstellungen) oder [dist/mistral-specs.js](dist/mistral-specs.js) als reines Web-Modul laden.
