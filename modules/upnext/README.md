# Mistral Up Next

Blendet im Abspann (sobald ein `Outro`-Media-Segment beginnt oder in den letzten 45 s bei Serien / 90 s bei Filmen) eine kompakte **Als-Nächstes-Karte** unten rechts im Player ein.

- **Serien:** Zeigt die nächste Folge mit Vorschaubild, `Sxx Exx`, Laufzeit, Fortschrittsbalken und Countdown — mit **Jetzt abspielen** oder **Schließen**.
- **Filme:** Sucht automatisch den **nächsten Teil der Filmreihe** (BoxSet) oder alternativ einen **ähnlichen Film** mit **Jetzt abspielen** und **Details**.
- Bleibt im Hintergrund, falls Jellyfins eigenes Up-Next-Overlay bereits sichtbar ist.

Über den Mistral-Katalog als Plugin für Jellyfin Server 12 installieren. `npm run build` in diesem Verzeichnis erstellt `dist/mistral-upnext.js`.
