# Mistral Search

Mistral Search ergänzt die vorhandene Suche in Jellyfin Web um gruppierte Live-Ergebnisse für Filme, Serien und Episoden. Filme und Serien erscheinen als Poster, Episoden als Standbilder im Querformat. Der Filter bestimmt, welche Medienarten durchsucht werden. **Jellyfin-Suche öffnen** wechselt zur eingebauten Suche, etwa für Musik und Personen.

## Installation

Im [Mistral-Katalog](../../server/README.md) **Mistral Search** installieren, Jellyfin neu starten und danach die Suche über das Lupensymbol öffnen. Das Modul bringt das Designsystem selbst mit.

Für eine bestehende JavaScript-Einbindung lässt sich mit `npm run build:search` auch `dist/mistral-search.js` erzeugen. Pro Client genügt eine der beiden Installationsarten.

## Bedienung

- Die Suche beginnt nach zwei Zeichen. Unter **Alle** erscheinen bis zu sechs Treffer je Medienart. Ein einzelner Filter zeigt bis zu 24 Treffer.
- Enter im Suchfeld fokussiert den ersten Treffer. Enter auf dem Treffer öffnet seine Jellyfin-Detailseite.
- Ein fehlgeschlagener Abruf lässt sich erneut starten. Die Abfragen nutzen die Bibliotheksrechte des aktiven Jellyfin-Kontos.
- Die Oberfläche verwendet abhängig von der Client-Sprache Deutsch oder Englisch. Medien- und Personennamen stammen aus der Bibliothek.
