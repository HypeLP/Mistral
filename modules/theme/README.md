# Mistral Theme

Liefert das komplette **Mistral-Basisdesign** ([mistral.css](../../theme/mistral.css) inkl. aller `--mistral-*`-Tokens) direkt als eigenständiges Jellyfin-Plugin aus.

- **Kein manuelles Custom CSS mehr nötig:** Sobald dieses Plugin installiert ist, kannst du den bisherigen Eintrag unter **Dashboard → Branding → Benutzerdefiniertes CSS** komplett entfernen.
- **Automatische Updates:** Wird über `Install-MistralProxmox.ps1` bzw. das Katalogpaket zusammen mit den übrigen Mistral-Plugins aktualisiert.
- **Gemeinsame Basis:** Fügt sich im `<head>` nach Jellyfins eigenen Styles, aber *vor* allen anderen Mistral-Modulen (`style[id^="mistral-"]`) ein, sodass alle Plugins auf denselben Design-Tokens und Oberflächen aufbauen.

`npm run build:css && npm run build:theme` erzeugt das Bundle unter `dist/mistral-theme.js`.
