# Mistral Requests (Jellyseerr / Seerr)

Verbindet Jellyfin mit deiner **Jellyseerr**- oder **Seerr**-Instanz, sodass fehlende Filme und Serien direkt in **Mistral Search** angezeigt und per Klick angefragt werden können.

## Einrichtung

1. Plugin über den Mistral-Katalog (bzw. `Install-MistralProxmox.ps1`) installieren und Jellyfin neu starten.
2. Unter **Dashboard → Plugins → Mistral Requests** die interne URL deiner Jellyseerr-/Seerr-Instanz (z. B. `http://192.168.178.10:5055`) sowie den **API-Key** (in Jellyseerr unter *Settings → General*) eintragen und speichern.
3. Optional direkt auf **Verbindung testen** klicken.

Alternativ lassen sich die Umgebungsvariablen `MISTRAL_SEERR_URL` und `MISTRAL_SEERR_KEY` setzen. URL und Key bleiben ausschließlich auf dem Jellyfin-Server; Anfragen werden bei passendem Benutzernamen automatisch dem jeweiligen Jellyfin-Profil in Seerr zugeordnet.
