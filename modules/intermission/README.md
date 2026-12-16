# Mistral Intermission

Nach zwölf Sekunden Pause zeigt Jellyfin Web eine kompakte Pausenansicht mit dem aktuellen Titel, der Restlaufzeit und **Fortsetzen**. Die Ansicht blendet das Standbild leicht ab. Beim Fortsetzen, Spulen oder Verlassen des Players schließt sich die Ansicht. Die üblichen Jellyfin-Steuerungen bleiben bedienbar.

Über den Mistral-Katalog oder als Plugin-ZIP für Jellyfin Server 12 installieren. Unterstützt wird die lokale Videowiedergabe in Jellyfin Web. Das Modul arbeitet eigenständig.

Bei Einbindung über eine eigene Seite kann `window.MistralIntermissionConfig` vor dem Modul gesetzt werden. `delay` erwartet Millisekunden. Mit `dim: false` bleibt das Standbild in voller Helligkeit.
