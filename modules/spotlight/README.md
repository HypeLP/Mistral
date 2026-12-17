# Mistral Spotlight

Spotlight reserves its layout immediately when opening Home and reuses the most recent artwork and titles for the current profile while refreshing the library in the background.

Movies and series with a Jellyfin Logo image use that transparent title artwork in Spotlight. If the logo is missing or fails to load, the normal title remains visible. The responsive banner keeps its backdrop, metadata chips and Details action above the library shelves.

Das Spotlight-Artwork reicht vom oberen Rand hinter der Navigation bis zum unteren Bildschirmrand. Die erste Bibliotheksreihe erscheint davor, unter dem Titel und den Spotlight-Bedienelementen. Spotlight rotiert durch Filme und Serien aus der Bibliothek des angemeldeten Profils. Gesehene und angefangene Titel werden gefiltert, soweit Jellyfin den entsprechenden Wiedergabestand zurueckgibt. **Details** öffnet die native Detailseite.

Die Metadatenzeile verwendet vorhandene Angaben zu Jahr, Medienart, Filmlaufzeit und Genre. Jellyfins Community- und Kritikbewertungen erscheinen nur, wenn der Server sie liefert. Bei vorhandener IMDb-ID führt ein separater Link zur IMDb-Titelseite.

## Installation

Die gebuendelte Datei [dist/mistral-spotlight.js](dist/mistral-spotlight.js) als eigenes Skript in einen Jellyfin-Web-Loader wie [JavaScript Injector](https://github.com/n00bcodr/Jellyfin-JavaScript-Injector) eintragen. Im Snippet-Modus den vollstaendigen Inhalt der Datei einfuegen. Alternativ die Datei auf dem eigenen Jellyfin-Web-Host bereitstellen und ueber einen vorhandenen Script-Loader laden.

Spotlight bringt seine Styles selbst mit. Mistral CSS ist optional und wird wie gewohnt ueber Branding installiert. Die Samsung-Tizen-App muss das Skript in ihrem eigenen Web-Client laden koennen. Die Installation im Server-Webclient gilt nicht automatisch fuer eine TV-App, die ihre Web-Dateien selbst mitbringt.

## Optionen

Ein optionales Konfigurations-Snippet vor Spotlight laden:

```js
window.MistralSpotlightConfig = {
  mode: 'trailers',
  autoplay: true,
  limit: 6,
  intervalMs: 10500,
  trailerMs: 24000,
  // language: 'de'
};
```

- `mode: 'image'` zeigt ausschliesslich Bilder. Der Standard `'trailers'` spielt vorhandene, vom Browser abspielbare lokale Trailer stumm ab. Sobald der Trailer endet oder die Vorschauzeit erreicht, wechselt der Titel. Ohne abspielbaren lokalen Trailer bleibt das Hintergrundbild sichtbar. Externe Trailer werden nicht geladen.
- Die schmalen Markierungen wechseln direkt zum jeweiligen Titel. Der aktive Strich ist weiß. Die automatische Vorschau startet standardmäßig und pausiert bei der Bedienung per Tastatur oder Fernbedienung sowie außerhalb des sichtbaren Bereichs. Mit `autoplay: false` bleibt die Titelauswahl manuell.
- `limit` begrenzt die Anzahl der Titel. `intervalMs` steuert den Bildwechsel. `trailerMs` begrenzt die Vorschauzeit eines Trailers.

`npm run build` in diesem Verzeichnis erstellt die eigenstaendige Datei unter `dist/`.
