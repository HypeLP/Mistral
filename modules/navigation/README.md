# Mistral Navigation

The desktop header presents Discover and the existing Jellyfin libraries in a frosted, capsule-shaped navigation bar inspired by [Abyss](https://aumgupta.github.io/abyss-jellyfin/). A rounded white selection indicator slides between the active tabs. Library icons appear alongside their labels on wider screens. The left-hand sidebar overlays the Spotlight artwork, with Jellyfin branding, Home, Search, Collections (when installed, replacing Release Radar for now), Cast, Favorites, SyncPlay and the user avatar. Favorites is accessed from the sidebar.

Install **Mistral Navigation** from the [Mistral catalog](../../server/README.md) and restart Jellyfin. Build the standalone web bundle with `npm run build:navigation`.

The sidebar uses the existing Jellyfin action buttons and activates at viewport widths of at least 1000 CSS pixels and heights of at least 500 CSS pixels. Compact screens, TV layout and the dashboard use their native navigation. Collections appears in the sidebar when installed (replacing Release Radar in that slot for now) and retains its Home launcher on compact screens.
