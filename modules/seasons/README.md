# Mistral Seasons

Mistral Seasons also provides the cinematic movie, series, season and episode detail presentation. It uses Jellyfin's existing artwork, title information, playback actions and media track selectors. On desktop and TV, episode artwork sits to the right of the information. Movie and series logos are displayed when available, with the original title as a fallback.

The **Seasons & episodes** button sits beside the playback controls on series, season and episode pages and jumps to a responsive episode grid. The current season is selected automatically. Cards show wide thumbnails, runtime, descriptions, playback progress, watched status and the current episode. Each card opens the native episode detail page.

**Hide spoilers** replaces unwatched episode titles, images and descriptions with the episode number and a placeholder. It also hides Jellyfin's Next Up section on the same page. Watched episodes retain their information. The setting is off by default and stored locally for the active profile.

## Installation

Install the bundled plugin from the Mistral catalog, or load [dist/mistral-seasons.js](dist/mistral-seasons.js) through an existing Jellyfin Web script loader.

The module includes its cinematic detail and episode styles. Mistral CSS and Spotlight are optional. A Samsung Tizen client must be able to load the script in its own web client.

The module retrieves the active profile's items, seasons, episodes and playback data through Jellyfin. Removing the module restores the native detail content.

Run `npm run build` in this module directory to create the standalone file under `dist/`.
