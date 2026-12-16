# Mistral Release Radar

**Neu & demnächst** öffnet den Wochenkalender von der Jellyfin-Startseite aus. Die Zahl am Tag zeigt, wie viele Termine der Radar dafür gefunden hat. Wähle einen Tag und danach einen Titel, um Bild, Beschreibung und Quellenlink zu sehen. Land und Anbieter bleiben im aktuellen Browser je Server und Jellyfin-Profil gespeichert.

- **Kino** zeigt beliebte Filme mit regionalem Kinostart laut TMDB.
- **Streaming** zeigt Folgen bei großen Abo-Anbietern mit Terminen aus dem Web-Kalender von TVmaze. Globale Einträge sind als Originalsendetermin gekennzeichnet. Mit TMDB-Token kommen jüngere Filmstarts mit regionaler Abo-Verfügbarkeit hinzu. Die Verfügbarkeit hat ein eigenes Label, da das Filmstartdatum keinen Start beim jeweiligen Dienst angibt.
- **Anime** zeigt Originalsendetermine beliebter Folgen aus AniList. Der Kalender benötigt dafür keinen TMDB-Token oder Anbieterfilter. Ein Originalsendetermin bestätigt keine regionale Verfügbarkeit bei einem Streamingdienst.

Streaming-Karten zeigen verfügbare Abos. Branchenstarts und Anbietertermine können auseinanderfallen. Wenn TMDB eine Übereinstimmung mit einem Titel in der sichtbaren Jellyfin-Bibliothek hat, bietet die Vorschau **In Jellyfin öffnen** an.

## Server einrichten

Das Plugin benötigt Jellyfin Server 12. Für Kino und die zusätzlichen Streaming-Filme kannst du einen TMDB **API Read Access Token** hinterlegen. Öffne als Administrator **Dashboard → Plugins → Mistral Release Radar → Einstellungen**, füge ihn ein und wähle **Token speichern**. Der Token bleibt auf dem Server und wird nach dem Speichern im Formular ausgeblendet. Änderungen greifen ohne Neustart.

Für automatisierte Installationen kann weiterhin die Umgebungsvariable `MISTRAL_TMDB_TOKEN` verwendet werden. Ein im Dashboard gespeicherter Token hat Vorrang. In Docker Compose lässt sich die Variable aus der lokalen `.env` neben der Compose-Datei übernehmen.

~~~yaml
services:
  jellyfin:
    environment:
      MISTRAL_TMDB_TOKEN: ${MISTRAL_TMDB_TOKEN}
~~~

Setze in der lokalen `.env` den Eintrag `MISTRAL_TMDB_TOKEN=` mit deinem Token und erstelle den Container mit `docker compose up -d jellyfin` neu. Der Token bleibt serverseitig. Der Server ruft TMDB erst ab, wenn der Radar geöffnet wird, und hält geladene Feeds zwei Stunden im Cache.

Die Anzeige in Jellyfin Web funktioniert mit oder ohne Mistral CSS. Filmstarts stammen aus der [TMDB-API](https://developer.themoviedb.org/docs/authentication-application). Daten zur Streaming-Verfügbarkeit liefert [JustWatch](https://www.justwatch.com/) über TMDB. Die öffentlichen Terminkalender stammen von [AniList](https://docs.anilist.co/reference/object/airingschedule) und [TVmaze unter CC BY-SA](https://www.tvmaze.com/api#licensing).
