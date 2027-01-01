<div align="center">

<img src="docs/logo-white.png" alt="Mistral Logo" width="88" />

# Mistral

**A refined dark cinema interface and modular feature suite for Jellyfin Web.**

![Status: Early Beta (WIP)](https://img.shields.io/badge/Status-Early%20Beta%20(WIP)-f59e0b?style=for-the-badge)
[![Jellyfin](https://img.shields.io/badge/Jellyfin-10.11%20%7C%2012-00A4DC?style=for-the-badge&logo=jellyfin&logoColor=white)](https://jellyfin.org/)
[![License](https://img.shields.io/badge/License-MIT-171719?style=for-the-badge)](LICENSE)
[![Plugins](https://img.shields.io/badge/Plugins-3%20in%201%20Catalog-171719?style=for-the-badge)](#-whats-included)

*No manual Custom CSS. No patching Jellyfin Web files. Install directly from the Jellyfin Plugin Catalog.*

<br />

![Mistral Home & Spotlight Hero](docs/screenshots/hero-discover.png)

</div>

> [!WARNING]
> **Early Beta / Work in Progress:** Mistral is still heavily under development and **not finished yet**. Expect visual rough edges, bugs, incomplete features, and breaking changes between updates. Always back up your Jellyfin plugin folder before updating.

---

## Why Mistral?

Mistral transforms Jellyfin Web into a calm, distraction-free streaming experience inspired by modern cinema platforms — while staying 100% native to Jellyfin's DOM, routing, and Admin Dashboard (which remains untouched).

Everything ships as a clean **3-plugin catalog** from a single repository:

1. **Mistral** — The complete dark cinema theme and UI feature suite (all 13 core modules toggleable from one settings page).
2. **Mistral Release Radar** *(optional)* — Discover upcoming cinema, streaming, and anime releases by country.
3. **Mistral Requests** *(optional)* — Search and request missing movies & shows directly via Jellyseerr / Seerr.

---

## Screenshots

Captured from a running Jellyfin 12.4.0 demo with Mistral installed, using real film and series metadata and short synthetic videos.

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/discover-spotlight.png" alt="Discover & Spotlight Hero" />
      <p align="center"><strong>Discover &amp; Spotlight Hero</strong><br />Full-bleed showcase with quick actions and recently added films</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/detail-cinema.png" alt="Cinematic Detail Page" />
      <p align="center"><strong>Cinematic Detail Pages</strong><br />Film information, artwork, media specs and ratings</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/library-navigation.png" alt="Library & Floating Navigation" />
      <p align="center"><strong>Library &amp; Floating Navigation</strong><br />Segmented top bar, left taskbar, frosted library toolbar &amp; ambient backdrop</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/live-search-requests.png" alt="Live Search" />
      <p align="center"><strong>Live Search</strong><br />Instant categorized local library search</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/collections-cinema-profile.png" alt="Collections and watch progress" />
      <p align="center"><strong>Collections</strong><br />Franchise view with chronological order and watch progress</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/player-intermission-upnext.png" alt="Intermission" />
      <p align="center"><strong>Intermission</strong><br />Calm pause screen with finish time and cast information</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/series-seasons.png" alt="Series details" />
      <p align="center"><strong>Series Details</strong><br />Cinematic artwork, ratings and season navigation</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/extras.png" alt="Extras and cast" />
      <p align="center"><strong>Extras</strong><br />Local bonus video and the cast &amp; crew section</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/player-upnext.png" alt="Up Next overlay" />
      <p align="center"><strong>Up Next</strong><br />Next film in a collection, displayed during playback</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/login.png" alt="Mistral login screen" />
      <p align="center"><strong>Login</strong><br />The themed Jellyfin sign-in screen</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/cinema-profile.png" alt="Cinema Profile" />
      <p align="center"><strong>Cinema Profile</strong><br />Personal viewing statistics and watched titles</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/mistral-settings.png" alt="Mistral Settings" />
      <p align="center"><strong>Mistral Settings</strong><br />Personalize the cinema interface</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/episode-browser.png" alt="Season and episode browser" />
      <p align="center"><strong>Season &amp; Episode Browser</strong><br />Episodes with artwork, summaries, ratings and viewing progress</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/collections-browser.png" alt="Collections overview" />
      <p align="center"><strong>Collection Overview</strong><br />Browse franchises and filter by watch status</p>
    </td>
  </tr>
</table>

Film artwork and metadata are provided by [TMDB](https://www.themoviedb.org/) and Jellyfin's metadata providers. This demo uses synthetic two-minute media clips, so the player displays their test duration. See the [complete screenshot gallery](docs/screenshots/README.md).

---

## What's Included

### 1. Mistral *(Core Plugin)*

Install **one** plugin and toggle any module on or off in **Dashboard → Plugins → Mistral**:

| Module | What it does |
| --- | --- |
| **Theme** | Deep dark cinema design system, frosted-glass menus & toolbars, refined cards, typography, login screen, and a tabbed panel for Jellyfin's user settings. Automatically bypasses the Jellyfin Admin Dashboard. |
| **Loading Screen** | Replaces Jellyfin's banner while the web app loads with a soft glow, the Mistral icon and wordmark. Stays until the first page, its data and its visible artwork are ready. Glow color, logo, text and spinner can be changed in Mistral Settings. Steps aside when you enable your own uploaded splash screen in Jellyfin's Branding settings or style `.splashLogo` in Custom CSS. |
| **Navigation** | Floating segmented top bar (`Discover`, libraries with custom icons), sleek left-hand taskbar with customizable sidebar logo, personal **Cinema Profile** stats dialog, and ambient library backgrounds. |
| **Spotlight** | Full-bleed home hero highlighting unwatched movies & shows with optional muted local trailer playback. |
| **Seasons** | Cinematic movie & series detail pages with structured episode browsing, optional spoiler protection, and anime filler/recap badges (via AniList / Jikan). |
| **Extras** | Clean browser and inline playback for local trailers and bonus features. |
| **Search** | Fast live search split into Movies, Series, and Episodes with instant filtering. |
| **Specs & Ratings** | Crisp media info badges (4K, HDR, Dolby Vision, Atmos, audio/subtitle tracks), quick version switcher, and external ratings (IMDb, Rotten Tomatoes, Metacritic, Letterboxd, AniList, MAL). |
| **Preview** | Compact hover preview card with synopsis and muted local trailer preview. |
| **Collections** | Dedicated franchise & collection browser with chronological order and watch progress. Finds film franchises by itself and shows which parts are missing. |
| **Intermission** | Calm pause overlay showing remaining runtime and estimated finish time. |
| **Up Next** | Skip button or auto-skip for intros and recaps, set separately, and a compact credits card for jumping straight to the next episode or next film in a collection. Includes its own intro & credits detection. |
| **Transitions** | The poster glides from its card onto the detail page and back again, and placeholders in the shape of the coming content replace spinners and empty areas on detail pages, libraries, lists and home shelves. Follows the system's reduced-motion setting and can be turned off per user in Mistral Settings. |

#### Detected film collections

Mistral groups films by the TMDB collection that Jellyfin stores with their metadata, so franchises appear without creating a collection in Jellyfin. Nothing is written to your library.

- A franchise gets its own card once you have two of its films. A single film shows its franchise and the missing parts on its detail page.
- A Jellyfin collection for the same franchise takes the place of the detected one.
- Missing and announced parts come from TMDB through Jellyfin's own TMDB provider, so no extra key is needed. Posters of missing parts are loaded from `image.tmdb.org` by the browser.
- Films without TMDB metadata, or without a `<set>` entry in their NFO file, can't be assigned.

#### Intro & credits detection

Mistral adds itself as a provider to Jellyfin's **Media Segment Scan** task, which runs every 12 hours. To start it right after installing, use **Dashboard → Scheduled Tasks → Media Segment Scan**.

- Chapters named like an intro, recap or credits are used first.
- Otherwise Mistral compares the audio of neighbouring episodes in a season to find the intro and credits they share. This needs at least two episodes, and the first scan of a large library takes a while.
- Types that another provider, such as Intro Skipper, already found for a title are left to that provider.
- To turn detection off for a library, disable **Mistral** under its media segment providers.

### 2. Mistral Release Radar *(Optional Plugin)*

- Browse major **Cinema**, **Streaming**, and **Anime** releases filtered by country and streaming provider.
- Powered by TMDB (Read Access Token) and public release schedules.
- Configured in **Dashboard → Plugins → Mistral Release Radar** (or via `MISTRAL_TMDB_TOKEN`).

### 3. Mistral Requests *(Optional Plugin)*

- Integrates **Jellyseerr / Seerr** directly into Mistral Search and collection views.
- Respects per-user Seerr permissions (standard, 4K, season selection, request moderation).
- All credentials stay strictly server-side; configured in **Dashboard → Plugins → Mistral Requests** with a built-in connection test (or via `MISTRAL_SEERR_URL` / `MISTRAL_SEERR_KEY`).

---

## Installation

### Via Jellyfin Plugin Repository *(Recommended)*

1. Open Jellyfin **Dashboard → Plugins → Repositories** and click **`+`**.
2. Add the repository:
   - **Repository Name:** `Mistral`
   - **Repository URL:**
     - **Jellyfin 10.11:** `https://raw.githubusercontent.com/HypeLP/Mistral/main/release/10.11/manifest.json`
     - **Jellyfin 12:** `https://raw.githubusercontent.com/HypeLP/Mistral/main/release/12/manifest.json`
3. Go to **Plugins → Catalog**, find **Mistral** (and optionally **Mistral Release Radar** / **Mistral Requests**), and click **Install**.
4. **Restart Jellyfin** and hard-reload the web client (`Ctrl + F5`).

> **Note:** If you previously used Jellyfin Branding Custom CSS for another theme, clear it under **Dashboard → General → Custom CSS** to avoid style conflicts.

### Manual Installation

Download the desired `.zip` release(s) and extract each into its own folder inside your Jellyfin `plugins/` directory:

```text
plugins/
├── Mistral/           # Mistral.dll + meta.json
├── Mistral.Radar/     # Mistral.Radar.dll + meta.json    (optional)
└── Mistral.Requests/  # Mistral.Requests.dll + meta.json (optional)
```

Restart Jellyfin and hard-reload the browser.

---

## Optional Server Integrations

All API keys remain strictly on your Jellyfin server and are never exposed to the browser. They can be set either in the **Jellyfin Dashboard plugin settings** or via environment variables:

| Integration | Plugin | Environment Variable(s) | Purpose |
| --- | --- | --- | --- |
| **MDBList** | Mistral | `MISTRAL_MDBLIST_KEY` | IMDb, Rotten Tomatoes, Metacritic, Letterboxd & MAL ratings |
| **OMDb** | Mistral | `MISTRAL_OMDB_KEY` | Fallback for IMDb, Rotten Tomatoes & Metacritic ratings |
| **TMDB** | Mistral Release Radar | `MISTRAL_TMDB_TOKEN` | Cinema & streaming release discovery |
| **Jellyseerr / Seerr** | Mistral Requests | `MISTRAL_SEERR_URL`, `MISTRAL_SEERR_KEY` | Search & request missing titles |

---

## Building from Source

**Requirements:** Node.js 20+, Python 3.10+, and .NET 10 SDK.

```bash
# Install dev dependencies
npm install

# Build CSS + all 13 web modules and run tests
npm run check

# Build all 3 Jellyfin plugin ZIPs + manifest.json (Jellyfin 10.11)
npm run build:plugin

# Or target Jellyfin 12
python scripts/build-plugin.py --jellyfin 12
```

Built packages and `manifest.json` are written to `release/10.11/` (or `release/12/`).

---

## Project Structure

```text
src/
├── theme/       # Modular CSS design system (tokens, layout, cards, menus, player, details)
├── modules/     # 13 self-contained web modules (JS + CSS)
└── plugins/
    ├── Shared/           # Shared ASP.NET Core web module injector
    ├── Mistral/          # Core plugin (12 modules, Specs & Filler APIs, unified settings)
    ├── Mistral.Radar/    # Release Radar plugin (TMDB & schedules)
    └── Mistral.Requests/ # Requests plugin (Jellyseerr / Seerr bridge)
scripts/         # CSS, module, and .NET plugin packaging scripts
tests/           # PostCSS token validation, bundle checks & safety tests
```

---

## License

Released under the [MIT License](LICENSE).
