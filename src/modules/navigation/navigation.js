(() => {
  const styles = '__MISTRAL_NAVIGATION_STYLES__';
  const styleId = 'mistral-navigation-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

  const MISTRAL_LOGO_URI = '__MISTRAL_LOGO_URI__';

  const SETTINGS_DEFAULTS = {
    libraryBackground: 'backdrop',
    posterDensity: 'default',
    reducedBlur: false,
    detailParallax: true,
    pageTransitions: true,
    hideMyMedia: true,
    spotlightInterval: 10500,
    spotlightTrailers: true,
    skipIntro: 'button',
    skipRecap: 'button',
    nextMode: 'card',
    playerBar: 'default',
    intermissionEnabled: true,
    showFillerBadges: true,
    brandLogo: 'mistral',
    customLogoUrl: '',
    ...window.MistralSplash?.defaults,
    libraryIcons: {}
  };
  const LIBRARY_ICONS = [
    ['default', 'Auto', 'Auto', ''],
    ['none', 'Kein Icon', 'No icon', ''],
    ['movie', 'Film', 'Movie', 'movie'],
    ['theaters', 'Kino', 'Cinema', 'theaters'],
    ['local_movies', 'Filmstreifen', 'Filmstrip', 'local_movies'],
    ['tv', 'Serien', 'TV', 'tv'],
    ['live_tv', 'Live TV', 'Live TV', 'live_tv'],
    ['ondemand_video', 'Streaming', 'Video', 'ondemand_video'],
    ['auto_awesome', 'Anime', 'Anime', 'auto_awesome'],
    ['animation', 'Animation', 'Animation', 'animation'],
    ['cruelty_free', 'Cute / Slice of Life', 'Anime cute', 'cruelty_free'],
    ['bolt', 'Action / Shonen', 'Action', 'bolt'],
    ['local_fire_department', 'Trending / Hype', 'Fire', 'local_fire_department'],
    ['rocket_launch', 'Sci-Fi', 'Sci-Fi', 'rocket_launch'],
    ['castle', 'Fantasy', 'Fantasy', 'castle'],
    ['psychology', 'Thriller / Mystery', 'Thriller', 'psychology'],
    ['mood_bad', 'Horror', 'Horror', 'mood_bad'],
    ['sentiment_very_satisfied', 'Komödie', 'Comedy', 'sentiment_very_satisfied'],
    ['favorite', 'Romantik / Favoriten', 'Romance', 'favorite'],
    ['family_restroom', 'Familie', 'Family', 'family_restroom'],
    ['child_care', 'Kinder', 'Kids', 'child_care'],
    ['sports_esports', 'Gaming', 'Gaming', 'sports_esports'],
    ['sports_soccer', 'Sport', 'Sports', 'sports_soccer'],
    ['music_note', 'Musik', 'Music', 'music_note'],
    ['album', 'Alben', 'Albums', 'album'],
    ['podcasts', 'Podcasts', 'Podcasts', 'podcasts'],
    ['headphones', 'Hörbücher', 'Audiobooks', 'headphones'],
    ['menu_book', 'Bücher / Manga', 'Books', 'menu_book'],
    ['school', 'Doku / Wissen', 'Documentary', 'school'],
    ['public', 'Welt / International', 'World', 'public'],
    ['explore', 'Abenteuer', 'Adventure', 'explore'],
    ['history_edu', 'Historie', 'History', 'history_edu'],
    ['science', 'Wissenschaft', 'Science', 'science'],
    ['forest', 'Natur', 'Nature', 'forest'],
    ['pets', 'Tiere', 'Animals', 'pets'],
    ['directions_car', 'Motorsport', 'Cars', 'directions_car'],
    ['military_tech', 'Krieg / Militär', 'Military', 'military_tech'],
    ['gavel', 'Krimi / Justiz', 'Crime', 'gavel'],
    ['emoji_events', 'Awards / Top', 'Awards', 'emoji_events'],
    ['star', 'Highlights', 'Star', 'star'],
    ['diamond', 'Klassiker / 4K', 'Premium', 'diamond'],
    ['hd', 'HD', 'HD', 'hd'],
    ['4k', '4K UHD', '4K UHD', '4k'],
    ['subtitles', 'OmU / Sub', 'Subtitled', 'subtitles'],
    ['translate', 'Sprachen', 'Languages', 'translate'],
    ['videocam', 'Heimvideos', 'Home videos', 'videocam'],
    ['photo_library', 'Fotos', 'Photos', 'photo_library'],
    ['folder_special', 'Spezial', 'Special', 'folder_special'],
    ['collections_bookmark', 'Sammlung', 'Collection', 'collections_bookmark'],
    ['new_releases', 'Neuheiten', 'New', 'new_releases'],
    ['schedule', 'Watchlist', 'Watchlist', 'schedule'],
    ['nightlight', 'Late Night', 'Night', 'nightlight'],
    ['wb_sunny', 'Sommer', 'Summer', 'wb_sunny'],
    ['ac_unit', 'Winter / Weihnachten', 'Winter', 'ac_unit'],
    ['theater_comedy', 'Stand-Up / Bühne', 'Comedy', 'theater_comedy'],
    ['smart_toy', 'Mecha / Roboter', 'Mecha', 'smart_toy']
  ];
  const LIBRARY_ICON_MAP = new Map(LIBRARY_ICONS.map(([key, , , glyph]) => [key, glyph]));

  function settingsKey() {
    const api = window.ApiClient;
    const server = api?.serverId?.() || 'default';
    const user = api?.getCurrentUserId?.() || 'anon';
    return `mistral:settings:${server}:${user}`;
  }

  function safeLogoUrl(value) {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!raw || raw.length > 500) return '';
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
    } catch {}
    return '';
  }

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(settingsKey()) || 'null');
      if (raw && typeof raw === 'object') {
        const bg = ['backdrop', 'glow', 'studio'].includes(raw.libraryBackground)
          ? raw.libraryBackground : SETTINGS_DEFAULTS.libraryBackground;
        const posterDensity = ['compact', 'default', 'large'].includes(raw.posterDensity)
          ? raw.posterDensity : SETTINGS_DEFAULTS.posterDensity;
        const spotlightInterval = [0, 8000, 10500, 18000].includes(Number(raw.spotlightInterval))
          ? Number(raw.spotlightInterval) : SETTINGS_DEFAULTS.spotlightInterval;
        const brandLogo = ['mistral', 'jellyfin', 'custom'].includes(raw.brandLogo)
          ? raw.brandLogo : SETTINGS_DEFAULTS.brandLogo;
        const customLogoUrl = safeLogoUrl(raw.customLogoUrl);
        // Up to 2.2 one switch covered intros and recaps, and another the credits card.
        const skipMode = value => ['button', 'auto', 'off'].includes(value)
          ? value : raw.autoSkipIntro === true ? 'auto' : 'button';
        const libraryIcons = raw.libraryIcons && typeof raw.libraryIcons === 'object' ? { ...raw.libraryIcons } : {};
        return {
          libraryBackground: bg,
          posterDensity,
          reducedBlur: typeof raw.reducedBlur === 'boolean' ? raw.reducedBlur : SETTINGS_DEFAULTS.reducedBlur,
          detailParallax: typeof raw.detailParallax === 'boolean' ? raw.detailParallax : SETTINGS_DEFAULTS.detailParallax,
          pageTransitions: typeof raw.pageTransitions === 'boolean' ? raw.pageTransitions : SETTINGS_DEFAULTS.pageTransitions,
          hideMyMedia: typeof raw.hideMyMedia === 'boolean' ? raw.hideMyMedia : SETTINGS_DEFAULTS.hideMyMedia,
          spotlightInterval,
          spotlightTrailers: typeof raw.spotlightTrailers === 'boolean' ? raw.spotlightTrailers : SETTINGS_DEFAULTS.spotlightTrailers,
          skipIntro: skipMode(raw.skipIntro),
          skipRecap: skipMode(raw.skipRecap),
          nextMode: ['card', 'auto', 'off'].includes(raw.nextMode)
            ? raw.nextMode : raw.upNextEnabled === false ? 'off' : SETTINGS_DEFAULTS.nextMode,
          playerBar: ['default', 'modern', 'slim'].includes(raw.playerBar)
            ? raw.playerBar : SETTINGS_DEFAULTS.playerBar,
          intermissionEnabled: typeof raw.intermissionEnabled === 'boolean' ? raw.intermissionEnabled : SETTINGS_DEFAULTS.intermissionEnabled,
          showFillerBadges: typeof raw.showFillerBadges === 'boolean' ? raw.showFillerBadges : SETTINGS_DEFAULTS.showFillerBadges,
          brandLogo,
          customLogoUrl,
          ...window.MistralSplash?.normalize(raw),
          libraryIcons
        };
      }
    } catch {}
    return { ...SETTINGS_DEFAULTS };
  }

  function applyThemeSettings(settings) {
    if (window.ApiClient?.getCurrentUserId?.()) window.MistralSplash?.remember(settings);
    delete document.documentElement.dataset.mistralSurface;
    delete document.documentElement.dataset.mistralAccent;
    if (document.body?.classList.contains('dashboardDocument')) {
      delete document.documentElement.dataset.mistralDensity;
      document.documentElement.removeAttribute('data-mistral-reduced-blur');
      return;
    }
    document.body.toggleAttribute('data-mistral-hide-my-media', Boolean(settings.hideMyMedia));
    if (settings.posterDensity && settings.posterDensity !== 'default') {
      document.documentElement.dataset.mistralDensity = settings.posterDensity;
    } else {
      delete document.documentElement.dataset.mistralDensity;
    }
    if (settings.playerBar && settings.playerBar !== 'default') {
      document.documentElement.dataset.mistralPlayer = settings.playerBar;
    } else {
      delete document.documentElement.dataset.mistralPlayer;
    }
    document.documentElement.toggleAttribute('data-mistral-reduced-blur', Boolean(settings.reducedBlur));
  }

  function saveSettings(next) {
    try { localStorage.setItem(settingsKey(), JSON.stringify(next)); } catch {}
    applyThemeSettings(next);
    window.dispatchEvent(new CustomEvent('mistral:settings-changed', { detail: { ...next } }));
  }

  function createAmbient() {
    const host = document.createElement('div');
    host.className = 'mistral-ambient';
    host.setAttribute('aria-hidden', 'true');
    const studio = document.createElement('div');
    studio.className = 'mistral-ambient__studio';
    const layerA = document.createElement('canvas');
    const layerB = document.createElement('canvas');
    for (const canvas of [layerA, layerB]) {
      canvas.className = 'mistral-ambient__layer';
      canvas.setAttribute('aria-hidden', 'true');
    }
    const vignette = document.createElement('div');
    vignette.className = 'mistral-ambient__vignette';
    const grain = document.createElement('div');
    grain.className = 'mistral-ambient__grain';
    host.append(studio, layerA, layerB, vignette, grain);
    document.body.prepend(host);

    let lastSettingsKey = settingsKey();
    let setting = loadSettings().libraryBackground;
    let mode = setting;
    host.dataset.mode = mode;
    let ambientActive = false;
    let cachedPage = null;
    let activeLayer = 0;
    let currentId = '';
    let currentUrl = '';
    let lastRoute = location.hash;
    let staleFirstId = '';
    let staleUntil = 0;
    let hoverTimer;
    let seedTimer;
    let scrollCooldownUntil = 0;
    let loadSeq = 0;
    const failedBackdrops = new Set();

    const LIBRARY_SELECTOR = ':is(#moviesPage, #tvshowsPage, #tvRecommendedPage, #musicPage, #listPage, #livetvPage, #searchPage):not(.hide)';
    const CARD_SELECTOR = '.card[data-id], .mistral-search__result[data-id]';

    function activeLibraryPage() {
      if (document.body.classList.contains('dashboardDocument')) return null;
      const [route, query] = location.hash.replace(/^#!?/, '').split('?');
      if (route === '/video' || route === '/details' || route.startsWith('/dashboard') || route.startsWith('/configurationpage')) return null;
      if (document.querySelector('#itemDetailPage:not(.hide), .videoPlayerContainer')) return null;
      if (route === '/home' && new URLSearchParams(query).get('tab') === '1') {
        return document.querySelector('#favoritesTab.is-active') || document.querySelector('#homePage:not(.hide)');
      }
      const discover = document.querySelector('#indexPage:not(.hide) #homeTab.is-active');
      if (discover) return discover;
      return document.querySelector(LIBRARY_SELECTOR);
    }

    // Discover already has the hero as its picture, so it only gets the soft glow.
    function applyMode(page) {
      const isDiscover = page?.id === 'homeTab';
      const next = isDiscover && setting === 'backdrop' ? 'glow' : setting;
      if (next !== mode) {
        mode = next;
        clearLayers();
      }
      if (host.dataset.mode !== mode) host.dataset.mode = mode;
      host.toggleAttribute('data-discover', isDiscover);
    }

    function hasHero(page) {
      return Boolean(page.querySelector(':scope > .mistral-spotlight'));
    }

    function heroItemId(page) {
      return page.querySelector(':scope > .mistral-spotlight')?.dataset.itemId || '';
    }

    // On Discover the glow is the blurred hero picture itself and only changes with the hero.
    function showHero(page) {
      const id = heroItemId(page);
      if (!id || id === currentId || mode === 'studio') return;
      const image = [...page.querySelectorAll(':scope > .mistral-spotlight .mistral-spotlight__image')].at(-1);
      if (!image?.naturalWidth) {
        showItem(id);
        return;
      }
      loadSeq++;
      currentId = id;
      currentUrl = image.src;
      reveal(image);
    }

    function imageUrlFor(itemId, fallbackPrimary) {
      const api = window.ApiClient;
      if (!api || !itemId || !/^[A-Za-z0-9-]{1,64}$/.test(itemId)) return '';
      const isGlow = mode === 'glow';
      if (!fallbackPrimary && !failedBackdrops.has(itemId)) {
        return api.getImageUrl(itemId, { type: 'Backdrop', index: 0, maxWidth: isGlow ? 96 : 240, quality: isGlow ? 50 : 60 });
      }
      return api.getImageUrl(itemId, { type: 'Primary', maxWidth: isGlow ? 96 : 200, quality: 60 });
    }

    function detailBackdropUrlFor(itemId) {
      const api = window.ApiClient;
      if (!api || !itemId || !/^[A-Za-z0-9-]{1,64}$/.test(itemId)) return '';
      return api.getImageUrl(itemId, { type: 'Backdrop', index: 0, maxWidth: 1600, quality: 78 });
    }

    function paintAmbientCanvas(canvas, img, isGlow) {
      const w = isGlow ? 96 : 240;
      const h = isGlow ? 54 : 135;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return false;
      const iw = img.naturalWidth || w;
      const ih = img.naturalHeight || h;
      const scale = Math.max(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (w - dw) * 0.5;
      const dy = (h - dh) * 0.22;
      ctx.save();
      ctx.fillStyle = '#080809';
      ctx.fillRect(0, 0, w, h);
      try {
        ctx.filter = isGlow
          ? 'blur(8px) saturate(1.75) brightness(0.86)'
          : 'blur(3px) saturate(1.15) brightness(0.72)';
      } catch {}
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      return true;
    }

    function clearLayers() {
      clearTimeout(hoverTimer);
      clearTimeout(seedTimer);
      loadSeq++;
      currentId = '';
      currentUrl = '';
      layerA.classList.remove('mistral-ambient__layer--visible');
      layerB.classList.remove('mistral-ambient__layer--visible');
    }

    function reveal(image) {
      const next = activeLayer === 0 ? layerB : layerA;
      const prev = activeLayer === 0 ? layerA : layerB;
      paintAmbientCanvas(next, image, mode === 'glow');
      next.classList.add('mistral-ambient__layer--visible');
      prev.classList.remove('mistral-ambient__layer--visible');
      activeLayer = activeLayer === 0 ? 1 : 0;
    }

    function showItem(itemId, fallbackPrimary = false) {
      if (!itemId || mode === 'studio') return;
      if (itemId === currentId && !fallbackPrimary) return;
      const url = imageUrlFor(itemId, fallbackPrimary);
      if (!url || url === currentUrl) return;
      currentId = itemId;
      const seq = ++loadSeq;
      const probe = new Image();
      probe.decoding = 'async';
      try { probe.fetchPriority = 'low'; } catch {}
      probe.onload = () => {
        const page = activeLibraryPage();
        if (seq !== loadSeq || mode === 'studio' || !page) return;
        // The hero may have appeared while a card's picture was still loading.
        if (page.id === 'homeTab' && hasHero(page) && itemId !== heroItemId(page)) return;
        currentUrl = url;
        reveal(probe);
      };
      probe.onerror = () => {
        if (seq !== loadSeq) return;
        if (!fallbackPrimary) {
          failedBackdrops.add(itemId);
          showItem(itemId, true);
        }
      };
      probe.src = url;
    }

    function seedFirstCard(page) {
      if (mode === 'studio' || !page) return;
      const card = page.id === 'homeTab'
        ? page.querySelector('.card[data-id]:not([data-type="CollectionFolder"], [data-type="UserView"])')
        : page.querySelector(CARD_SELECTOR);
      const firstId = card?.dataset.id || '';
      if (!firstId) return;
      // When Jellyfin reuses the same page node (e.g. Movies -> Anime Movies),
      // skip the previous library's first card briefly until new items render.
      if (staleFirstId && firstId === staleFirstId && Date.now() < staleUntil) {
        clearTimeout(seedTimer);
        seedTimer = setTimeout(() => {
          staleFirstId = '';
          const nowPage = activeLibraryPage();
          if (nowPage && !currentId) seedFirstCard(nowPage);
        }, Math.max(40, staleUntil - Date.now()));
        return;
      }
      staleFirstId = '';
      showItem(firstId);
    }

    function onRouteChange() {
      if (location.hash === lastRoute) return;
      const prevPage = document.querySelector(LIBRARY_SELECTOR) || document.querySelector('#favoritesTab.is-active');
      staleFirstId = currentId || prevPage?.querySelector(CARD_SELECTOR)?.dataset.id || '';
      staleUntil = Date.now() + 320;
      lastRoute = location.hash;
      clearLayers();
      syncState();
    }

    function syncState() {
      if (location.hash !== lastRoute) {
        onRouteChange();
        return;
      }
      const currentKey = settingsKey();
      if (currentKey !== lastSettingsKey) {
        lastSettingsKey = currentKey;
        const loaded = loadSettings();
        setting = loaded.libraryBackground;
        applyThemeSettings(loaded);
      }
      const page = activeLibraryPage();
      const active = Boolean(page);
      cachedPage = page;
      if (ambientActive !== active) {
        ambientActive = active;
        document.body.toggleAttribute('data-mistral-ambient-active', active);
      }
      if (active) applyMode(page);
      if (active && page.id === 'homeTab' && hasHero(page)) {
        showHero(page);
      } else if (active && mode !== 'studio') {
        const escaped = currentId ? CSS.escape(currentId) : '';
        const stillInPage = currentId && Boolean(page.querySelector(`.card[data-id="${escaped}"], .mistral-search__result[data-id="${escaped}"]`));
        if (!stillInPage) {
          if (currentId) clearLayers();
          seedFirstCard(page);
        }
      } else if (!active) {
        clearLayers();
      }
    }

    function onScrollActivity() {
      scrollCooldownUntil = Date.now() + 260;
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = undefined;
      }
    }

    function onInteract(event) {
      if (!ambientActive || mode === 'studio') return;
      if (Date.now() < scrollCooldownUntil) return;
      const card = event.target?.closest?.(CARD_SELECTOR);
      if (!card || !card.dataset.id) return;
      const page = cachedPage && cachedPage.isConnected ? cachedPage : activeLibraryPage();
      if (!page || page.id === 'homeTab' || !page.contains(card)) return;
      const id = card.dataset.id;
      if (id === currentId) return;
      staleFirstId = '';
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        hoverTimer = undefined;
        if (Date.now() >= scrollCooldownUntil) showItem(id);
      }, 240);
    }

    function onPointerDown(event) {
      const card = event.target?.closest?.(CARD_SELECTOR);
      const id = card?.dataset?.id;
      if (!id || failedBackdrops.has(id)) return;
      const url = detailBackdropUrlFor(id);
      if (url) {
        const warm = new Image();
        warm.decoding = 'async';
        try { warm.fetchPriority = 'low'; } catch {}
        warm.src = url;
      }
    }

    window.addEventListener('scroll', onScrollActivity, { passive: true });
    document.addEventListener('pointerover', onInteract, { passive: true });
    document.addEventListener('focusin', onInteract, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });

    const onSettings = event => {
      const nextMode = event.detail?.libraryBackground || loadSettings().libraryBackground;
      if (nextMode === setting) return;
      setting = nextMode;
      clearLayers();
      staleFirstId = '';
      syncState();
    };
    // The glow follows the hero whenever it moves on to another title.
    window.addEventListener('mistral:spotlight-item', () => {
      const page = activeLibraryPage();
      if (!ambientActive || page?.id !== 'homeTab') return;
      showHero(page);
    });
    window.addEventListener('mistral:settings-changed', onSettings);
    window.addEventListener('hashchange', onRouteChange);

    return { sync: syncState };
  }

  function createSettingsDialog() {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const t = german ? {
      title: 'Mistral Einstellungen',
      close: 'Schließen',
      bgHeading: 'Bibliotheks-Hintergrund',
      bgSub: 'Gilt für Einzelansichten wie Filme, Serien, Anime und Favoriten.',
      defaultBadge: 'Standard',
      bgBackdrop: 'Dynamic Hover-Ambient Backdrop',
      bgBackdropDesc: 'Abgedunkelter Backdrop des gewählten Titels mit sanftem Crossfade.',
      bgGlow: 'Reiner Ambient-Color-Glow',
      bgGlowDesc: 'Stark weichgezeichneter Farbschimmer ohne erkennbares Bild.',
      bgStudio: 'Subtiler Studio-Glow + Film-Grain',
      bgStudioDesc: 'Ruhiger radialer Lichtschein mit feiner Filmkorn-Textur, ohne Bilder.',
      motionHeading: 'Darstellung & Bewegung',
      transitionsTitle: 'Weiche Übergänge',
      transitionsDesc: 'Das Poster gleitet beim Öffnen auf die Detailseite und beim Zurückgehen wieder an seinen Platz.',
      parallaxTitle: 'Detailseiten-Parallax',
      parallaxDesc: 'Bewegt das Hintergrundbild auf Detailseiten und im Spotlight beim Scrollen sanft mit.',
      hideMyMediaTitle: '„Meine Medien“ auf Discover ausblenden',
      hideMyMediaDesc: 'Blendet die Bibliotheks-Kacheln auf der Startseite aus, da sie oben in der Leiste stehen.',
      pluginsHeading: 'Server-Plugin-Einstellungen',
      specsSub: 'MDBList- & OMDb-API-Keys für Plattform-Ratings',
      radarSub: 'TMDB API Read Access Token',
      allPlugins: 'Alle Jellyfin-Plugins',
      allPluginsSub: 'Installierte Plugins verwalten'
    } : {
      title: 'Mistral Settings',
      close: 'Close',
      bgHeading: 'Library background',
      bgSub: 'Applies to library views such as Movies, Shows, Anime and Favorites.',
      defaultBadge: 'Default',
      bgBackdrop: 'Dynamic Hover-Ambient Backdrop',
      bgBackdropDesc: 'Dimmed backdrop of the hovered title with a smooth crossfade.',
      bgGlow: 'Pure Ambient Color Glow',
      bgGlowDesc: 'Soft blurred color wash with no recognizable image.',
      bgStudio: 'Subtle Studio Glow + Film Grain',
      bgStudioDesc: 'Calm radial lighting with fine film-grain texture, no images.',
      motionHeading: 'Appearance & motion',
      transitionsTitle: 'Smooth transitions',
      transitionsDesc: 'The poster glides onto the detail page when you open it and back into place when you return.',
      parallaxTitle: 'Backdrop parallax',
      parallaxDesc: 'Gently shifts the backdrop while scrolling detail pages and Spotlight.',
      hideMyMediaTitle: 'Hide “My Media” on Discover',
      hideMyMediaDesc: 'Hides the library tile row on Home since libraries are already in the top bar.',
      pluginsHeading: 'Server plugin settings',
      specsSub: 'MDBList & OMDb API keys for platform ratings',
      radarSub: 'TMDB API Read Access Token',
      allPlugins: 'All Jellyfin plugins',
      allPluginsSub: 'Manage installed plugins'
    };

    const el = (tag, cls, text = '') => {
      const node = document.createElement(tag);
      if (cls) node.className = `mistral-settings__${cls}`;
      if (text) node.textContent = text;
      return node;
    };

    const dialog = document.createElement('dialog');
    dialog.className = 'mistral-settings';
    dialog.id = 'mistral-settings-dialog';
    dialog.setAttribute('aria-labelledby', 'mistral-settings-title');

    const header = el('header', 'header');
    const title = el('h2', 'title', t.title);
    title.id = 'mistral-settings-title';
    const headActions = el('div', 'head-actions');
    const statsBtn = el('button', 'stats-launch', german ? 'Dein Kino-Profil' : 'Cinema profile');
    statsBtn.type = 'button';
    statsBtn.addEventListener('click', () => {
      close(false);
      statsDialog.open(activeTrigger);
    });
    const closeBtn = el('button', 'close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.close);
    headActions.append(statsBtn, closeBtn);
    header.append(title, headActions);

    // Tab navigation
    const tabBar = el('div', 'tabs');
    tabBar.setAttribute('role', 'tablist');
    tabBar.setAttribute('aria-label', t.title);
    const tabDefs = [
      ['appearance', german ? 'Darstellung' : 'Appearance'],
      ['home', german ? 'Startseite' : 'Home'],
      ['playback', german ? 'Wiedergabe' : 'Playback'],
      ['libraries', german ? 'Bibliotheken' : 'Libraries'],
      ['server', 'Server']
    ];
    const tabButtons = new Map();
    const tabPanels = new Map();
    let activeTabKey = 'appearance';

    function updateTabSlider(animate = true) {
      const btn = tabButtons.get(activeTabKey);
      if (!btn || btn.hidden || !dialog.hasAttribute('open')) return;
      if (!animate) tabBar.removeAttribute('data-slider-ready');
      tabBar.style.setProperty('--tab-slider-x', `${btn.offsetLeft}px`);
      tabBar.style.setProperty('--tab-slider-w', `${btn.offsetWidth}px`);
      tabBar.setAttribute('data-slider-visible', '');
      if (!animate) {
        tabBar.getBoundingClientRect();
        tabBar.setAttribute('data-slider-ready', '');
      }
    }

    function selectTab(key) {
      activeTabKey = key;
      for (const [k, btn] of tabButtons) {
        btn.setAttribute('aria-selected', String(k === key));
        btn.tabIndex = k === key ? 0 : -1;
      }
      for (const [k, panel] of tabPanels) {
        panel.hidden = k !== key;
      }
      if (typeof panelsWrap !== 'undefined') panelsWrap.scrollTop = 0;
      updateTabSlider(true);
    }

    for (const [key, label] of tabDefs) {
      const btn = el('button', 'tab', label);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', 'false');
      if (key === 'server') btn.hidden = true;
      btn.addEventListener('click', () => selectTab(key));
      tabButtons.set(key, btn);
      tabBar.append(btn);

      const panel = el('div', 'panel');
      panel.setAttribute('role', 'tabpanel');
      panel.hidden = true;
      tabPanels.set(key, panel);
    }

    const toggles = new Map();
    function makeToggle(key, title, desc) {
      const row = el('button', 'toggle-row');
      row.type = 'button';
      row.setAttribute('role', 'switch');
      row.setAttribute('aria-checked', 'false');
      const textWrap = el('span', 'toggle-text');
      textWrap.append(el('span', 'choice-title', title), el('span', 'choice-desc', desc));
      const sw = el('span', 'switch');
      sw.setAttribute('aria-hidden', 'true');
      row.append(textWrap, sw);
      row.addEventListener('click', () => {
        const current = loadSettings();
        const next = { ...current, [key]: !current[key] };
        saveSettings(next);
        syncControls(next);
      });
      toggles.set(key, row);
      return row;
    }

    const pillGroups = new Map();
    function makePillRow(label, key, items) {
      const row = el('div', 'preset-row');
      if (label) row.append(el('span', 'preset-label', label));
      const pills = el('div', 'pills');
      pills.setAttribute('role', 'radiogroup');
      pills.setAttribute('aria-label', label || key);
      const map = new Map();
      for (const [val, text] of items) {
        const btn = el('button', 'pill', text);
        btn.type = 'button';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.addEventListener('click', () => {
          const next = { ...loadSettings(), [key]: val };
          saveSettings(next);
          syncControls(next);
        });
        map.set(val, btn);
        pills.append(btn);
      }
      row.append(pills);
      pillGroups.set(key, map);
      return row;
    }

    const choiceGroups = new Map();
    function makeChoices(label, key, options, swatchPrefix = '') {
      const wrap = el('div', 'choices');
      wrap.setAttribute('role', 'radiogroup');
      wrap.setAttribute('aria-label', label);
      const map = new Map();
      for (const [value, name, desc, isDefault] of options) {
        const btn = el('button', 'choice');
        btn.type = 'button';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        const swatch = el('span', `swatch mistral-settings__swatch--${swatchPrefix}${value}`);
        swatch.setAttribute('aria-hidden', 'true');
        const cTitle = el('span', 'choice-title');
        cTitle.append(document.createTextNode(name));
        if (isDefault) cTitle.append(el('span', 'badge', t.defaultBadge));
        btn.append(swatch, cTitle, el('span', 'choice-desc', desc));
        btn.addEventListener('click', () => {
          const next = { ...loadSettings(), [key]: value };
          saveSettings(next);
          syncControls(next);
        });
        map.set(value, btn);
        wrap.append(btn);
      }
      choiceGroups.set(key, map);
      return wrap;
    }

    // --- Tab 1: Appearance ---
    const bgSection = el('section', 'section');
    bgSection.append(el('h3', 'heading', t.bgHeading), el('p', 'sub', t.bgSub));
    bgSection.append(makeChoices(t.bgHeading, 'libraryBackground', [
      ['backdrop', t.bgBackdrop, t.bgBackdropDesc, true],
      ['glow', t.bgGlow, t.bgGlowDesc],
      ['studio', t.bgStudio, t.bgStudioDesc]
    ]));

    const logoSection = el('section', 'section');
    logoSection.append(
      el('h3', 'heading', german ? 'Logo in der Seitenleiste' : 'Sidebar logo'),
      el('p', 'sub', german ? 'Wähle das Mistral-Logo, das Jellyfin-Logo oder eine eigene Bild-URL.' : 'Choose the Mistral logo, the Jellyfin logo, or your own image URL.')
    );
    const logoRow = makePillRow('', 'brandLogo', [
      ['mistral', german ? 'Mistral (Standard)' : 'Mistral (Default)'],
      ['jellyfin', 'Jellyfin'],
      ['custom', german ? 'Eigenes Logo' : 'Custom logo']
    ]);
    const customLogoInput = document.createElement('input');
    customLogoInput.type = 'url';
    customLogoInput.className = 'mistral-settings__url-input';
    customLogoInput.placeholder = german ? 'https://… oder /web/… (Bild-URL)' : 'https://… or /web/… (image URL)';
    customLogoInput.setAttribute('aria-label', german ? 'Eigene Logo-URL' : 'Custom logo URL');
    customLogoInput.hidden = true;
    customLogoInput.addEventListener('change', () => {
      const cleaned = safeLogoUrl(customLogoInput.value);
      customLogoInput.value = cleaned;
      const next = { ...loadSettings(), customLogoUrl: cleaned };
      saveSettings(next);
    });
    logoSection.append(logoRow, customLogoInput);

    const layoutSection = el('section', 'section');
    layoutSection.append(
      el('h3', 'heading', german ? 'Karten & Performance' : 'Cards & performance'),
      makePillRow(german ? 'Poster-Größe' : 'Poster size', 'posterDensity', [
        ['compact', german ? 'Kompakt' : 'Compact'],
        ['default', german ? 'Standard' : 'Default'],
        ['large', german ? 'Groß' : 'Large']
      ]),
      makeToggle(
        'reducedBlur',
        german ? 'Performance-Modus (ohne Blur)' : 'Performance mode (no blur)',
        german ? 'Deaktiviert Glas-Weichzeichner für flüssigere Darstellung auf schwächeren Geräten.' : 'Disables glass backdrop blur for smoother rendering on lower-power devices.'
      )
    );

    // Loading screen. Only offered when the splash module is active on this server.
    const splash = window.MistralSplash;
    let splashPreviewKey = '';
    const splashSection = el('section', 'section');
    const splashPreview = el('div', 'splash-preview');
    const splashOptions = el('div', 'splash-options');
    const splashLogoInput = document.createElement('input');
    const splashTextInput = document.createElement('input');
    splashSection.hidden = !splash;
    if (splash) {
      splashSection.append(
        el('h3', 'heading', german ? 'Ladebildschirm' : 'Loading screen'),
        el('p', 'sub', splash.own
          ? (german
            ? 'Auf diesem Server ist ein eigener Splashscreen gesetzt. Mistral lässt ihn unverändert.'
            : 'This server has its own splash screen. Mistral leaves it unchanged.')
          : (german ? 'Erscheint, während Jellyfin lädt. Gilt für diesen Browser.' : 'Shown while Jellyfin loads. Applies to this browser.'))
      );
      splashLogoInput.type = 'url';
      splashLogoInput.className = 'mistral-settings__url-input';
      splashLogoInput.placeholder = customLogoInput.placeholder;
      splashLogoInput.setAttribute('aria-label', german ? 'Eigene Logo-URL für den Ladebildschirm' : 'Custom loading screen logo URL');
      splashLogoInput.addEventListener('change', () => {
        const next = { ...loadSettings(), splashLogoUrl: safeLogoUrl(splashLogoInput.value) };
        splashLogoInput.value = next.splashLogoUrl;
        saveSettings(next);
        syncControls(next);
      });
      splashTextInput.type = 'text';
      splashTextInput.id = 'mistral-splash-text';
      splashTextInput.maxLength = 40;
      splashTextInput.className = 'mistral-settings__url-input mistral-settings__splash-text';
      splashTextInput.placeholder = german ? 'Leer = nur Logo' : 'Empty = logo only';
      splashTextInput.addEventListener('input', () => {
        const next = { ...loadSettings(), splashText: splashTextInput.value };
        saveSettings(next);
        syncControls(next);
      });
      const textRow = el('div', 'preset-row');
      const textLabel = document.createElement('label');
      textLabel.className = 'mistral-settings__preset-label';
      textLabel.htmlFor = splashTextInput.id;
      textLabel.textContent = 'Text';
      textRow.append(textLabel, splashTextInput);
      splashOptions.append(
        makePillRow('Glow', 'splashGlow', [
          ['mistral', 'Mistral'],
          ['white', german ? 'Weiß' : 'White'],
          ['gold', 'Gold'],
          ['blue', german ? 'Blau' : 'Blue'],
          ['violet', german ? 'Violett' : 'Violet'],
          ['off', german ? 'Aus' : 'Off']
        ]),
        makePillRow('Logo', 'splashLogo', [
          ['mistral', 'Mistral'],
          ['custom', german ? 'Eigenes Logo' : 'Custom logo']
        ]),
        splashLogoInput,
        textRow,
        makePillRow(german ? 'Ladeanzeige' : 'Spinner', 'splashSpinner', [
          ['ring', 'Ring'],
          ['line', german ? 'Linie' : 'Line'],
          ['off', german ? 'Aus' : 'Off']
        ])
      );
      if (!splash.own) {
        splashSection.append(
          makePillRow(german ? 'Stil' : 'Style', 'splashStyle', [
            ['mistral', german ? 'Mistral (Standard)' : 'Mistral (Default)'],
            ['jellyfin', 'Jellyfin']
          ]),
          splashPreview,
          splashOptions
        );
      }
    }

    function syncSplash(settings) {
      if (!splash || splash.own) return;
      const active = settings.splashStyle !== 'jellyfin';
      splashPreview.hidden = !active;
      splashOptions.hidden = !active;
      splashLogoInput.hidden = settings.splashLogo !== 'custom';
      if (document.activeElement !== splashLogoInput) splashLogoInput.value = settings.splashLogoUrl;
      if (document.activeElement !== splashTextInput) splashTextInput.value = settings.splashText;
      const key = JSON.stringify(splash.normalize(settings));
      if (key === splashPreviewKey) return;
      splashPreviewKey = key;
      splashPreview.replaceChildren(splash.render(settings));
    }

    tabPanels.get('appearance').append(bgSection, logoSection, splashSection, layoutSection);

    // --- Tab 2: Home & Spotlight ---
    const spotlightSection = el('section', 'section');
    spotlightSection.append(
      el('h3', 'heading', 'Spotlight'),
      makePillRow(german ? 'Automatisch wechseln' : 'Auto-advance', 'spotlightInterval', [
        [0, german ? 'Aus' : 'Off'],
        [8000, '8 s'],
        [10500, '10 s'],
        [18000, '18 s']
      ]),
      makeToggle(
        'spotlightTrailers',
        german ? 'Lokale Trailer im Spotlight' : 'Local trailers in Spotlight',
        german ? 'Spielt vorhandene lokale Trailer stumm im Hintergrund des Hero-Banners ab.' : 'Plays available local trailers muted in the hero banner background.'
      )
    );

    const homeSection = el('section', 'section');
    homeSection.append(
      el('h3', 'heading', t.motionHeading),
      makeToggle('pageTransitions', t.transitionsTitle, t.transitionsDesc),
      makeToggle('detailParallax', t.parallaxTitle, t.parallaxDesc),
      makeToggle('hideMyMedia', t.hideMyMediaTitle, t.hideMyMediaDesc)
    );
    tabPanels.get('home').append(spotlightSection, homeSection);

    // --- Tab 3: Playback & Series ---
    const playbackSection = el('section', 'section');
    const playerBarSection = el('section', 'section');
    const playerBarHeading = german ? 'Player-Leiste' : 'Player bar';
    playerBarSection.append(
      el('h3', 'heading', playerBarHeading),
      makeChoices(playerBarHeading, 'playerBar', [
        ['default', german ? 'Klassisch' : 'Classic', german ? 'Die bisherige Leiste mit Tasten links.' : 'The familiar bar with controls on the left.', true],
        ['modern', 'Modern', german ? 'Tasten in der Mitte, große Pause-Taste.' : 'Centered controls with a large pause button.'],
        ['slim', german ? 'Schlank' : 'Slim', german ? 'Alles in einer schmalen Zeile.' : 'Everything in one thin row.']
      ], 'player-')
    );
    const skipSection = el('section', 'section');
    const skipModes = [
      ['button', german ? 'Button zeigen' : 'Show button'],
      ['auto', german ? 'Automatisch' : 'Automatic'],
      ['off', german ? 'Aus' : 'Off']
    ];
    skipSection.append(
      el('h3', 'heading', german ? 'Überspringen' : 'Skipping'),
      el('p', 'sub', german
        ? 'Automatisch springt direkt weiter, mit kurzer Rückgängig-Option.'
        : 'Automatic jumps ahead right away, with a brief undo option.'),
      makePillRow('Intro', 'skipIntro', skipModes),
      makePillRow('Recap', 'skipRecap', skipModes)
    );

    const nextSection = el('section', 'section');
    nextSection.append(
      el('h3', 'heading', german ? 'Abspann & nächste Folge' : 'Credits & next episode'),
      el('p', 'sub', german
        ? 'Automatisch startet die nächste Folge 5 Sekunden nach Beginn eines erkannten Abspanns. Bei „Aus“ gilt Jellyfins eigener Hinweis.'
        : 'Automatic starts the next episode 5 seconds into detected credits. With “Off”, Jellyfin shows its own prompt.'),
      makePillRow('', 'nextMode', [
        ['card', german ? 'Karte zeigen' : 'Show card'],
        ['auto', german ? 'Automatisch' : 'Automatic'],
        ['off', german ? 'Aus' : 'Off']
      ])
    );
    nextSection.querySelector('[role="radiogroup"]').setAttribute('aria-label', german ? 'Abspann & nächste Folge' : 'Credits & next episode');

    playbackSection.append(
      el('h3', 'heading', german ? 'Player & Wiedergabe' : 'Player & playback'),
      makeToggle(
        'intermissionEnabled',
        german ? 'Pausenbildschirm (Intermission)' : 'Pause overlay (Intermission)',
        german ? 'Zeigt beim Pausieren ein ruhiges Overlay mit Restlaufzeit und Endzeit.' : 'Displays a calm pause screen with remaining runtime and estimated finish time.'
      )
    );

    const seriesSection = el('section', 'section');
    seriesSection.append(
      el('h3', 'heading', german ? 'Serien & Anime' : 'Series & anime'),
      makeToggle(
        'showFillerBadges',
        german ? 'Anime Filler- & Recap-Badges' : 'Anime filler & recap badges',
        german ? 'Markiert Filler- und Recap-Episoden auf Serienseiten (via AniList / Jikan).' : 'Labels filler and recap episodes on anime series pages (via AniList / Jikan).'
      )
    );
    tabPanels.get('playback').append(playerBarSection, skipSection, nextSection, playbackSection, seriesSection);

    // --- Tab 4: Libraries ---
    const iconsSection = el('section', 'section');
    iconsSection.append(
      el('h3', 'heading', german ? 'Bibliotheks-Icons' : 'Library icons'),
      el('p', 'sub', german ? 'Wähle für jede Bibliothek dein eigenes Symbol in der oberen Leiste.' : 'Pick a custom icon for each library in your top bar.')
    );
    const iconsList = el('div', 'lib-icons');
    iconsSection.append(iconsList);
    tabPanels.get('libraries').append(iconsSection);

    // --- Tab 5: Server (Admins only) ---
    const pluginsSection = el('section', 'section');
    pluginsSection.hidden = true;
    pluginsSection.append(el('h3', 'heading', t.pluginsHeading));
    const linksWrap = el('div', 'links');
    pluginsSection.append(linksWrap);
    tabPanels.get('server').append(pluginsSection);

    // Footer with Reset button
    const footer = el('footer', 'footer');
    const resetBtn = el('button', 'reset', german ? 'Auf Standard zurücksetzen' : 'Reset to defaults');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      const defaults = { ...SETTINGS_DEFAULTS, libraryIcons: {} };
      saveSettings(defaults);
      syncControls(defaults);
      syncLibraryIconPicker();
    });
    footer.append(resetBtn);

    const panelsWrap = el('div', 'panels');
    panelsWrap.append(...tabPanels.values());
    dialog.append(header, tabBar, panelsWrap, footer);
    document.body.append(dialog);
    selectTab(activeTabKey);

    let activeTrigger = null;

    function syncControls(settings = loadSettings()) {
      for (const [key, map] of [...choiceGroups, ...pillGroups]) {
        for (const [val, btn] of map) {
          btn.setAttribute('aria-checked', String(settings[key] === val));
        }
      }
      customLogoInput.hidden = settings.brandLogo !== 'custom';
      if (document.activeElement !== customLogoInput) {
        customLogoInput.value = settings.customLogoUrl || '';
      }
      syncSplash(settings);
      for (const [key, row] of toggles) {
        row.setAttribute('aria-checked', String(Boolean(settings[key])));
      }
      toggles.get('pageTransitions').hidden = !document.getElementById('mistral-transitions-styles');
      toggles.get('detailParallax').hidden = !document.getElementById('mistral-seasons-styles') && !document.getElementById('mistral-spotlight-styles');
      skipSection.hidden = nextSection.hidden = !document.getElementById('mistral-upnext-styles');
      playerBarSection.hidden = !document.getElementById('mistral-theme-styles');
      playbackSection.hidden = !document.getElementById('mistral-intermission-styles');
      toggles.get('showFillerBadges').hidden = !document.getElementById('mistral-seasons-styles');
      spotlightSection.hidden = !document.getElementById('mistral-spotlight-styles');
    }

    function syncLibraryIconPicker() {
      const api = window.ApiClient;
      const userId = api?.getCurrentUserId?.();
      if (!api || !userId || typeof api.getUserViews !== 'function') {
        iconsSection.hidden = true;
        return;
      }
      api.getUserViews({}, userId).then(res => {
        const views = (res?.Items || []).filter(v => {
          const ct = String(v.CollectionType || '').toLowerCase();
          return ct !== 'boxsets' && v.Type !== 'BoxSet' && v.Id && v.Name;
        });
        if (!views.length) {
          iconsSection.hidden = true;
          return;
        }
        iconsSection.hidden = false;
        const currentIcons = loadSettings().libraryIcons || {};
        iconsList.replaceChildren();
        let openPanel = null;
        for (const view of views) {
          const vid = String(view.Id).toLowerCase();
          const card = el('div', 'lib-card');
          const row = el('div', 'lib-row');
          row.append(el('span', 'lib-name', view.Name));

          const chosenKey = currentIcons[vid] || 'default';
          const trigger = el('button', 'lib-trigger');
          trigger.type = 'button';
          trigger.setAttribute('aria-expanded', 'false');

          function renderTrigger(key) {
            trigger.replaceChildren();
            const entry = LIBRARY_ICONS.find(i => i[0] === key);
            if (key === 'default') {
              trigger.append(el('span', 'lib-trigger-text', 'Auto'));
            } else if (key === 'none') {
              trigger.append(el('span', 'lib-trigger-text', german ? 'Kein Icon' : 'No icon'));
            } else {
              const glyph = entry ? entry[3] : key;
              const ic = document.createElement('span');
              ic.className = 'material-icons mistral-settings__lib-glyph';
              ic.textContent = glyph;
              trigger.append(ic, el('span', 'lib-trigger-text', entry ? (german ? entry[1] : entry[2]) : key));
            }
          }
          renderTrigger(chosenKey);

          const drawer = el('div', 'lib-drawer');
          drawer.hidden = true;
          const searchInput = el('input', 'lib-search');
          searchInput.type = 'search';
          searchInput.placeholder = german ? 'Icon suchen (z. B. anime, kino, 4k) …' : 'Search icon (e.g. anime, movie, 4k)…';

          const picker = el('div', 'lib-picker');
          const btnRefs = [];
          for (const [key, deLabel, enLabel, glyph] of LIBRARY_ICONS) {
            const btn = el('button', 'lib-icon-btn');
            btn.type = 'button';
            const label = german ? deLabel : enLabel;
            btn.title = label;
            btn.setAttribute('aria-label', `${view.Name}: ${label}`);
            btn.setAttribute('aria-pressed', String(chosenKey === key));
            btn.dataset.search = `${key} ${deLabel} ${enLabel} ${glyph}`.toLowerCase();
            if (key === 'default') btn.textContent = 'Auto';
            else if (key === 'none') btn.textContent = '∅';
            else {
              const ic = document.createElement('span');
              ic.className = 'material-icons';
              ic.textContent = glyph;
              btn.append(ic);
            }
            btn.addEventListener('click', () => {
              const cur = loadSettings();
              const nextMap = { ...(cur.libraryIcons || {}) };
              if (key === 'default') delete nextMap[vid];
              else nextMap[vid] = key;
              saveSettings({ ...cur, libraryIcons: nextMap });
              renderTrigger(key);
              for (const b of btnRefs) b.setAttribute('aria-pressed', String(b === btn));
            });
            btnRefs.push(btn);
            picker.append(btn);
          }

          searchInput.addEventListener('input', () => {
            const q = searchInput.value.trim().toLowerCase();
            for (const b of btnRefs) {
              b.hidden = Boolean(q) && !b.dataset.search.includes(q);
            }
          });

          trigger.addEventListener('click', () => {
            const willOpen = drawer.hidden;
            if (openPanel && openPanel !== drawer) {
              openPanel.hidden = true;
              openPanel.previousElementSibling?.querySelector('.mistral-settings__lib-trigger')?.setAttribute('aria-expanded', 'false');
            }
            drawer.hidden = !willOpen;
            trigger.setAttribute('aria-expanded', String(willOpen));
            openPanel = willOpen ? drawer : null;
            if (willOpen) searchInput.focus();
          });

          drawer.append(searchInput, picker);
          row.append(trigger);
          card.append(row, drawer);
          iconsList.append(card);
        }
      }).catch(() => { iconsSection.hidden = true; });
    }

    function syncModulesAndAdmin() {
      const serverTabBtn = tabButtons.get('server');
      const api = window.ApiClient;
      const userId = api?.getCurrentUserId?.();
      if (!api || !userId || typeof api.getUser !== 'function') {
        pluginsSection.hidden = true;
        serverTabBtn.hidden = true;
        if (activeTabKey === 'server') selectTab('appearance');
        return;
      }
      api.getUser(userId).then(user => {
        if (!user?.Policy?.IsAdministrator) {
          pluginsSection.hidden = true;
          serverTabBtn.hidden = true;
          if (activeTabKey === 'server') selectTab('appearance');
          return;
        }
        linksWrap.replaceChildren();
        const addLink = (label, sub, hash) => {
          const a = el('a', 'link');
          a.href = hash;
          a.append(el('span', 'link-title', label), el('span', 'link-sub', sub));
          a.addEventListener('click', () => close(false));
          linksWrap.append(a);
        };
        addLink('Mistral', german ? 'Module & MDBList-/OMDb-Keys verwalten' : 'Toggle modules & MDBList / OMDb keys', '#/configurationpage?name=Mistral');
        if (document.getElementById('mistral-requests-styles')) {
          addLink('Mistral Requests', 'Jellyseerr / Seerr URL & API-Key', '#/configurationpage?name=Mistral%20Requests');
        }
        if (document.getElementById('mistral-radar-styles')) {
          addLink('Mistral Release Radar', t.radarSub, '#/configurationpage?name=Mistral%20Release%20Radar');
        }
        addLink(t.allPlugins, t.allPluginsSub, '#/dashboard/plugins');
        pluginsSection.hidden = false;
        serverTabBtn.hidden = false;
        updateTabSlider(false);
      }).catch(() => {
        pluginsSection.hidden = true;
        serverTabBtn.hidden = true;
        if (activeTabKey === 'server') selectTab('appearance');
      });
    }

    function close(restoreFocus = true) {
      if (!dialog.hasAttribute('open')) return;
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      activeTrigger?.setAttribute('aria-expanded', 'false');
      if (restoreFocus && activeTrigger?.isConnected) activeTrigger.focus();
    }

    function open(trigger) {
      if (dialog.hasAttribute('open')) return;
      activeTrigger = trigger || null;
      syncControls();
      syncLibraryIconPicker();
      syncModulesAndAdmin();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      activeTrigger?.setAttribute('aria-expanded', 'true');
      panelsWrap.scrollTop = 0;
      requestAnimationFrame(() => updateTabSlider(false));
      closeBtn.focus();
    }

    closeBtn.addEventListener('click', () => close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) close();
    });
    window.addEventListener('resize', () => {
      if (dialog.hasAttribute('open')) updateTabSlider(false);
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    window.addEventListener('keydown', event => {
      if (!dialog.hasAttribute('open')
        || (!['Escape', 'BrowserBack', 'GoBack'].includes(event.key) && event.keyCode !== 10009)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    }, true);
    window.addEventListener('hashchange', () => close(false));

    return { open, close, id: dialog.id };
  }

  function createStatsDialog() {
    const german = /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language);
    const t = german ? {
      title: 'Dein Kino-Profil',
      close: 'Schließen',
      refresh: 'Aktualisieren',
      tabOverview: 'Übersicht',
      tabTaste: 'Geschmack',
      tabHistory: 'Verlauf',
      loading: 'Statistiken werden berechnet …',
      error: 'Statistiken konnten nicht geladen werden.',
      empty: 'Noch keine gesehenen Titel vorhanden.',
      emptyTaste: 'Noch keine Genre- oder Personen-Daten vorhanden.',
      emptyHistory: 'Noch kein Verlauf vorhanden.',
      watchTime: 'Geschaute Zeit',
      movies: 'Filme gesehen',
      episodes: 'Episoden gesehen',
      thisMonth: 'Diesen Monat',
      avgRating: 'Ø Bewertung',
      longestBinge: 'Längster Binge',
      bingeEpisodes: n => `${n} Ep.`,
      activity12m: 'Aktivität (12 Monate)',
      topGenres: 'Top-Genres',
      topStudios: 'Top-Studios',
      topDirectors: 'Top-Regisseure',
      topActors: 'Top-Schauspieler',
      recentlyWatched: 'Zuletzt gesehen',
      itemsUnit: n => n === 1 ? '1 Titel' : `${n} Titel`,
      hours: h => `${h} Std.`,
      days: d => `${d} Tage`,
      rank: h => h >= 500 ? 'Heimkino-Legende' : h >= 200 ? 'Kino-Kenner' : h >= 60 ? 'Film-Enthusiast' : h >= 15 ? 'Stammgast' : 'Einsteiger'
    } : {
      title: 'Your Cinema Profile',
      close: 'Close',
      refresh: 'Refresh',
      tabOverview: 'Overview',
      tabTaste: 'Taste',
      tabHistory: 'History',
      loading: 'Calculating stats…',
      error: 'Could not load statistics.',
      empty: 'No watched items yet.',
      emptyTaste: 'No genre or cast statistics yet.',
      emptyHistory: 'No watch history yet.',
      watchTime: 'Watch time',
      movies: 'Movies watched',
      episodes: 'Episodes watched',
      thisMonth: 'This month',
      avgRating: 'Avg. rating',
      longestBinge: 'Longest binge',
      bingeEpisodes: n => `${n} ep.`,
      activity12m: 'Activity (12 months)',
      topGenres: 'Top genres',
      topStudios: 'Top studios',
      topDirectors: 'Top directors',
      topActors: 'Top actors',
      recentlyWatched: 'Recently watched',
      itemsUnit: n => n === 1 ? '1 title' : `${n} titles`,
      hours: h => `${h} h`,
      days: d => `${d} days`,
      rank: h => h >= 500 ? 'Cinema Legend' : h >= 200 ? 'Cinephile' : h >= 60 ? 'Film Enthusiast' : h >= 15 ? 'Regular' : 'Newcomer'
    };

    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = `mistral-stats__${cls}`;
      if (text) n.textContent = text;
      return n;
    };

    const dialog = document.createElement('dialog');
    dialog.className = 'mistral-settings mistral-stats';
    dialog.id = 'mistral-stats-dialog';
    dialog.setAttribute('aria-label', t.title);

    const header = document.createElement('header');
    header.className = 'mistral-settings__header';
    const titleEl = document.createElement('h2');
    titleEl.className = 'mistral-settings__title';
    titleEl.textContent = t.title;
    const headActions = document.createElement('div');
    headActions.className = 'mistral-settings__head-actions';
    const refreshBtn = el('button', 'refresh', t.refresh);
    refreshBtn.type = 'button';
    refreshBtn.addEventListener('click', () => load(true));
    const closeBtn = document.createElement('button');
    closeBtn.className = 'mistral-settings__close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.close);
    headActions.append(refreshBtn, closeBtn);
    header.append(titleEl, headActions);

    const tabBar = document.createElement('div');
    tabBar.className = 'mistral-settings__tabs';
    tabBar.setAttribute('role', 'tablist');
    const tabButtons = new Map();
    const tabPanels = new Map();
    let activeTabKey = 'overview';

    function updateTabSlider(animate = true) {
      const btn = tabButtons.get(activeTabKey);
      if (!btn || btn.hidden) {
        tabBar.removeAttribute('data-slider-visible');
        return;
      }
      const barRect = tabBar.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      if (!barRect.width || !btnRect.width) return;
      const x = Math.round(btnRect.left - barRect.left + tabBar.scrollLeft);
      const w = Math.round(btnRect.width);
      if (!animate) tabBar.removeAttribute('data-slider-ready');
      tabBar.style.setProperty('--tab-slider-x', `${x}px`);
      tabBar.style.setProperty('--tab-slider-w', `${w}px`);
      tabBar.setAttribute('data-slider-visible', '');
      if (!animate) {
        void tabBar.offsetWidth;
        tabBar.setAttribute('data-slider-ready', '');
      }
    }

    function selectTab(key, animate = true) {
      activeTabKey = key;
      for (const [k, btn] of tabButtons) {
        const active = k === key;
        btn.setAttribute('aria-selected', String(active));
        btn.tabIndex = active ? 0 : -1;
      }
      for (const [k, panel] of tabPanels) {
        panel.hidden = k !== key;
      }
      panelsWrap.scrollTop = 0;
      updateTabSlider(animate);
    }

    const panelsWrap = document.createElement('div');
    panelsWrap.className = 'mistral-settings__panels mistral-stats__panels';

    for (const [key, label] of [
      ['overview', t.tabOverview],
      ['taste', t.tabTaste],
      ['history', t.tabHistory]
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mistral-settings__tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', 'false');
      btn.textContent = label;
      btn.addEventListener('click', () => selectTab(key, true));
      tabButtons.set(key, btn);
      tabBar.append(btn);

      const panel = document.createElement('div');
      panel.className = 'mistral-settings__panel mistral-stats__body';
      panel.setAttribute('role', 'tabpanel');
      panel.hidden = true;
      tabPanels.set(key, panel);
      panelsWrap.append(panel);
    }

    const statusNote = el('p', 'note');
    statusNote.hidden = true;
    dialog.append(header, tabBar, statusNote, panelsWrap);
    selectTab('overview', false);

    let cache = null;
    let activeTrigger = null;

    function close(restoreFocus = true) {
      if (dialog.open) dialog.close();
      else dialog.removeAttribute('open');
      if (restoreFocus) activeTrigger?.focus?.();
    }

    function showNote(text) {
      statusNote.textContent = text;
      statusNote.hidden = false;
      tabBar.hidden = true;
      panelsWrap.hidden = true;
    }

    function render(data, api) {
      if (!data.movies && !data.episodes) {
        showNote(t.empty);
        return;
      }
      statusNote.hidden = true;
      tabBar.hidden = false;
      panelsWrap.hidden = false;

      const overviewPanel = tabPanels.get('overview');
      const tastePanel = tabPanels.get('taste');
      const historyPanel = tabPanels.get('history');
      overviewPanel.replaceChildren();
      tastePanel.replaceChildren();
      historyPanel.replaceChildren();

      const locale = german ? 'de-DE' : 'en-US';
      const totalHours = Math.round(data.totalTicks / 36_000_000_000);
      const totalDays = (totalHours / 24).toLocaleString(locale, { maximumFractionDigits: 1 });

      const hero = el('div', 'hero');
      const avatar = el('div', 'avatar');
      if (data.userImage) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = data.userImage;
        img.addEventListener('error', () => { img.remove(); avatar.textContent = (data.userName || '?')[0].toUpperCase(); }, { once: true });
        avatar.append(img);
      } else {
        avatar.textContent = (data.userName || '?')[0].toUpperCase();
      }
      const heroInfo = el('div', 'hero-info');
      const heroTop = el('div', 'hero-top');
      heroTop.append(el('strong', 'user', data.userName || t.title), el('span', 'rank', t.rank(totalHours)));
      const favGenre = data.genres[0]?.[0];
      heroInfo.append(heroTop);
      if (favGenre) {
        heroInfo.append(el('span', 'hero-sub', `${t.hours(totalHours.toLocaleString(locale))} · #1 ${favGenre}`));
      }
      hero.append(avatar, heroInfo);
      overviewPanel.append(hero);

      const kpis = el('div', 'kpis');
      const cards = [
        [t.watchTime, t.hours(totalHours.toLocaleString(locale)), totalHours >= 48 ? t.days(totalDays) : ''],
        [t.movies, data.movies.toLocaleString(locale), data.avgRating ? `★ ${data.avgRating.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${t.avgRating}` : ''],
        [t.episodes, data.episodes.toLocaleString(locale), data.longestBinge.count >= 2 ? `${t.longestBinge}: ${t.bingeEpisodes(data.longestBinge.count)}` : ''],
        [t.thisMonth, data.thisMonth.toLocaleString(locale), data.longestBinge.date && data.longestBinge.count >= 2 ? data.longestBinge.date : '']
      ];
      for (const [label, value, sub] of cards) {
        const card = el('div', 'kpi');
        card.append(el('span', 'kpi-val', value), el('span', 'kpi-label', label));
        if (sub) card.append(el('span', 'kpi-sub', sub));
        kpis.append(card);
      }
      overviewPanel.append(kpis);

      if (data.months.length) {
        const sec = el('div', 'section');
        sec.append(el('h3', 'heading', t.activity12m));
        const maxMonth = Math.max(1, ...data.months.map(m => m.count));
        const grid = el('div', 'heatmap');
        for (const m of data.months) {
          const level = m.count === 0 ? 0 : Math.min(4, Math.ceil((m.count / maxMonth) * 4));
          const cell = el('div', 'heat-cell');
          cell.dataset.level = String(level);
          cell.title = `${m.fullLabel}: ${t.itemsUnit(m.count)}`;
          cell.append(
            el('span', 'heat-val', m.count ? String(m.count) : '·'),
            el('span', 'heat-label', m.label)
          );
          grid.append(cell);
        }
        sec.append(grid);
        overviewPanel.append(sec);
      }

      const cols = el('div', 'cols');
      if (data.genres.length) {
        const sec = el('div', 'section');
        sec.append(el('h3', 'heading', t.topGenres));
        const max = data.genres[0][1] || 1;
        const bars = el('div', 'bars');
        for (const [name, count] of data.genres) {
          const row = el('div', 'bar-row');
          const top = el('div', 'bar-top');
          top.append(el('span', 'bar-name', name), el('span', 'bar-count', String(count)));
          const track = el('div', 'bar-track');
          const fill = el('div', 'bar-fill');
          fill.style.width = `${Math.max(8, Math.round((count / max) * 100))}%`;
          track.append(fill);
          row.append(top, track);
          bars.append(row);
        }
        sec.append(bars);
        cols.append(sec);
      }

      if (data.studios.length) {
        const sec = el('div', 'section');
        sec.append(el('h3', 'heading', t.topStudios));
        const chips = el('div', 'chips');
        data.studios.forEach(([name, count], idx) => {
          const chip = el('span', 'chip');
          chip.append(el('span', 'chip-rank', `#${idx + 1}`), document.createTextNode(` ${name}`), el('span', 'chip-count', String(count)));
          chips.append(chip);
        });
        sec.append(chips);
        cols.append(sec);
      }
      if (cols.childNodes.length) tastePanel.append(cols);

      const peopleCols = el('div', 'cols');
      const renderChipSection = (headingText, entries) => {
        if (!entries.length) return;
        const sec = el('div', 'section');
        sec.append(el('h3', 'heading', headingText));
        const chips = el('div', 'chips');
        entries.forEach(([name, count], idx) => {
          const chip = el('span', 'chip');
          chip.append(el('span', 'chip-rank', `#${idx + 1}`), document.createTextNode(` ${name}`), el('span', 'chip-count', String(count)));
          chips.append(chip);
        });
        sec.append(chips);
        peopleCols.append(sec);
      };
      renderChipSection(t.topDirectors, data.directors);
      renderChipSection(t.topActors, data.actors);
      if (peopleCols.childNodes.length) tastePanel.append(peopleCols);
      if (!tastePanel.childNodes.length) tastePanel.append(el('p', 'note', t.emptyTaste));

      if (data.recent.length && api) {
        const sec = el('div', 'section');
        sec.append(el('h3', 'heading', t.recentlyWatched));
        const strip = el('div', 'recent');
        for (const it of data.recent) {
          const a = el('a', 'recent-card');
          a.href = '#/details?' + new URLSearchParams({ id: it.id, serverId: api.serverId() });
          a.addEventListener('click', () => close(false));
          const art = el('span', 'recent-art');
          if (it.tag) {
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.decoding = 'async';
            img.src = api.getImageUrl(it.imgId, { type: 'Primary', tag: it.tag, maxWidth: 220, quality: 80 });
            img.addEventListener('error', () => img.remove(), { once: true });
            art.append(img);
          }
          a.append(art, el('span', 'recent-title', it.title));
          strip.append(a);
        }
        sec.append(strip);
        historyPanel.append(sec);
      } else {
        historyPanel.append(el('p', 'note', t.emptyHistory));
      }

      requestAnimationFrame(() => updateTabSlider(false));
    }

    async function load(force) {
      const api = window.ApiClient;
      const userId = api?.getCurrentUserId?.();
      if (!api || !userId) return;

      if (!force && cache && cache.userId === userId && Date.now() - cache.ts < 120_000) {
        render(cache.data, api);
        return;
      }

      showNote(t.loading);
      try {
        const [userObj, movRes, epRes] = await Promise.all([
          api.getCurrentUser?.().catch(() => null),
          api.getItems(userId, {
            IncludeItemTypes: 'Movie',
            Filters: 'IsPlayed',
            Recursive: true,
            Fields: 'Genres,Studios,RunTimeTicks,People,CommunityRating',
            Limit: 1000,
            EnableUserData: true,
            EnableTotalRecordCount: true
          }),
          api.getItems(userId, {
            IncludeItemTypes: 'Episode',
            Filters: 'IsPlayed',
            Recursive: true,
            Fields: 'Genres,Studios,RunTimeTicks',
            Limit: 1500,
            EnableUserData: true,
            EnableTotalRecordCount: true
          })
        ]);

        const moviesList = movRes.Items || [];
        const episodesList = epRes.Items || [];
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

        let totalTicks = 0;
        let thisMonth = 0;
        let ratingSum = 0;
        let ratingCount = 0;
        const genreCounts = new Map();
        const studioCounts = new Map();
        const directorCounts = new Map();
        const actorCounts = new Map();
        const monthCounts = new Map();
        const episodeDayCounts = new Map();
        const combined = [...moviesList, ...episodesList];

        for (const it of moviesList) {
          if (Number.isFinite(it.CommunityRating) && it.CommunityRating > 0 && it.CommunityRating <= 10) {
            ratingSum += it.CommunityRating;
            ratingCount++;
          }
          for (const p of it.People || []) {
            if (!p?.Name) continue;
            if (p.Type === 'Director') directorCounts.set(p.Name, (directorCounts.get(p.Name) || 0) + 1);
            else if (p.Type === 'Actor') actorCounts.set(p.Name, (actorCounts.get(p.Name) || 0) + 1);
          }
        }

        for (const it of combined) {
          totalTicks += Number(it.RunTimeTicks) || 0;
          const lp = it.UserData?.LastPlayedDate || '';
          if (lp) {
            const monthKey = lp.slice(0, 7);
            monthCounts.set(monthKey, (monthCounts.get(monthKey) || 0) + 1);
            if (lp.startsWith(ym)) thisMonth++;
            if (it.Type === 'Episode') {
              const dayKey = lp.slice(0, 10);
              episodeDayCounts.set(dayKey, (episodeDayCounts.get(dayKey) || 0) + 1);
            }
          }
          for (const g of it.Genres || []) {
            genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
          }
          for (const s of it.Studios || []) {
            const name = typeof s === 'string' ? s : s?.Name;
            if (name) studioCounts.set(name, (studioCounts.get(name) || 0) + 1);
          }
        }

        const monthFmt = new Intl.DateTimeFormat(german ? 'de-DE' : 'en-US', { month: 'short' });
        const fullMonthFmt = new Intl.DateTimeFormat(german ? 'de-DE' : 'en-US', { month: 'long', year: 'numeric' });
        const months = [];
        for (let offset = 11; offset >= 0; offset--) {
          const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          months.push({
            key,
            label: monthFmt.format(d).replace('.', ''),
            fullLabel: fullMonthFmt.format(d),
            count: monthCounts.get(key) || 0
          });
        }

        let longestBinge = { count: 0, date: '' };
        for (const [dayKey, count] of episodeDayCounts) {
          if (count > longestBinge.count) {
            const parsed = Date.parse(dayKey);
            const label = Number.isFinite(parsed)
              ? new Date(parsed).toLocaleDateString(german ? 'de-DE' : 'en-US', { day: '2-digit', month: 'short', year: '2-digit' })
              : dayKey;
            longestBinge = { count, date: label };
          }
        }

        const seenRecent = new Set();
        const recent = combined
          .filter(it => it.UserData?.LastPlayedDate)
          .sort((a, b) => String(b.UserData.LastPlayedDate).localeCompare(String(a.UserData.LastPlayedDate)))
          .map(it => ({
            id: it.Type === 'Episode' && it.SeriesId ? it.SeriesId : it.Id,
            imgId: it.Type === 'Episode' && it.SeriesId ? it.SeriesId : it.Id,
            tag: it.Type === 'Episode' ? (it.SeriesPrimaryImageTag || it.ImageTags?.Primary) : it.ImageTags?.Primary,
            title: it.Type === 'Episode' && it.SeriesName ? it.SeriesName : (it.Name || '')
          }))
          .filter(it => {
            if (!it.id || seenRecent.has(it.id)) return false;
            seenRecent.add(it.id);
            return true;
          })
          .slice(0, 10);

        const userImage = userObj?.PrimaryImageTag && typeof api.getUserImageUrl === 'function'
          ? api.getUserImageUrl(userId, { tag: userObj.PrimaryImageTag, maxWidth: 120, quality: 85 })
          : '';

        const data = {
          userName: userObj?.Name || '',
          userImage,
          movies: Number(movRes.TotalRecordCount) || moviesList.length,
          episodes: Number(epRes.TotalRecordCount) || episodesList.length,
          totalTicks,
          thisMonth,
          avgRating: ratingCount ? ratingSum / ratingCount : 0,
          longestBinge,
          months,
          genres: [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7),
          studios: [...studioCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
          directors: [...directorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
          actors: [...actorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
          recent
        };
        cache = { userId, ts: Date.now(), data };
        render(data, api);
      } catch {
        showNote(t.error);
      }
    }

    function open(trigger) {
      activeTrigger = trigger || null;
      if (!dialog.isConnected) document.body.append(dialog);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      panelsWrap.scrollTop = 0;
      requestAnimationFrame(() => updateTabSlider(false));
      load(false);
    }

    window.addEventListener('resize', () => {
      if (dialog.hasAttribute('open')) updateTabSlider(false);
    });

    closeBtn.addEventListener('click', () => close());
    dialog.addEventListener('click', ev => { if (ev.target === dialog) close(); });
    dialog.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
    window.addEventListener('hashchange', () => close(false));

    // Also add "Dein Kino-Profil" entry into Jellyfin's user profile popover menu.
    const menuObserver = new MutationObserver(() => {
      const list = document.querySelector('#app-user-menu .MuiList-root');
      if (!list || list.querySelector('[data-mistral-stats-entry]')) return;
      const item = document.createElement('li');
      item.className = 'MuiButtonBase-root MuiMenuItem-root MuiMenuItem-gutters mistral-stats__menu-item';
      item.setAttribute('role', 'menuitem');
      item.setAttribute('tabindex', '-1');
      item.setAttribute('data-mistral-stats-entry', '');

      const iconWrap = document.createElement('div');
      iconWrap.className = 'MuiListItemIcon-root';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'MuiSvgIcon-root MuiSvgIcon-fontSizeMedium');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M4 9h4v11H4zm6-5h4v16h-4zm6 8h4v8h-4z');
      path.setAttribute('fill', 'currentColor');
      svg.append(path);
      iconWrap.append(svg);

      const textWrap = document.createElement('div');
      textWrap.className = 'MuiListItemText-root';
      const labelSpan = document.createElement('span');
      labelSpan.className = 'MuiTypography-root MuiTypography-body1 MuiListItemText-primary';
      labelSpan.textContent = t.title;
      textWrap.append(labelSpan);

      item.append(iconWrap, textWrap);
      item.addEventListener('click', () => {
        document.body.click();
        open();
      });
      const firstItem = list.querySelector(':scope > .MuiMenuItem-root');
      if (firstItem) firstItem.after(item);
      else list.prepend(item);
      const paper = list.closest('.MuiMenu-paper');
      if (paper) requestAnimationFrame(() => { paper.scrollTop = 0; });
    });
    menuObserver.observe(document.body, { childList: true });

    return { open, close, id: dialog.id };
  }

  function createShortcutsDialog() {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const t = german ? {
      title: 'Tastatur-Shortcuts',
      subtitle: 'Schneller durch Mistral und den Video-Player navigieren.',
      close: 'Schließen',
      groups: [
        {
          heading: 'Navigation & Mistral',
          items: [
            [['Ctrl', 'K'], 'Command Palette öffnen / schließen'],
            [['/'], 'Schnellsuche / Command Palette öffnen'],
            [['?'], 'Diese Shortcut-Übersicht öffnen / schließen'],
            [['Esc'], 'Aktiven Dialog oder Overlay schließen'],
            [['Tab'], 'Zum nächsten interaktiven Element springen'],
            [['Enter'], 'Fokussierten Titel oder Aktion öffnen']
          ]
        },
        {
          heading: 'Video-Player',
          items: [
            [['Space', 'K'], 'Wiedergabe starten / pausieren'],
            [['F'], 'Vollbild umschalten'],
            [['M'], 'Ton stummschalten'],
            [['←', '→'], '10 Sekunden zurück / vor'],
            [['↑', '↓'], 'Lautstärke anpassen'],
            [['C'], 'Untertitel umschalten']
          ]
        }
      ]
    } : {
      title: 'Keyboard Shortcuts',
      subtitle: 'Navigate Mistral and the video player faster.',
      close: 'Close',
      groups: [
        {
          heading: 'Navigation & Mistral',
          items: [
            [['Ctrl', 'K'], 'Open or close Command Palette'],
            [['/'], 'Open quick search / Command Palette'],
            [['?'], 'Open or close this shortcuts guide'],
            [['Esc'], 'Close active dialog or overlay'],
            [['Tab'], 'Move to next interactive control'],
            [['Enter'], 'Open focused title or control']
          ]
        },
        {
          heading: 'Video Player',
          items: [
            [['Space', 'K'], 'Play or pause playback'],
            [['F'], 'Toggle fullscreen'],
            [['M'], 'Mute or unmute audio'],
            [['←', '→'], 'Seek backward / forward 10s'],
            [['↑', '↓'], 'Adjust volume'],
            [['C'], 'Toggle subtitles']
          ]
        }
      ]
    };

    const dialog = document.createElement('dialog');
    dialog.className = 'mistral-settings mistral-shortcuts';
    dialog.id = 'mistral-shortcuts-dialog';
    dialog.setAttribute('aria-label', t.title);

    const header = document.createElement('header');
    header.className = 'mistral-settings__header';
    const titleWrap = document.createElement('div');
    const titleEl = document.createElement('h2');
    titleEl.className = 'mistral-settings__title';
    titleEl.textContent = t.title;
    const subEl = document.createElement('p');
    subEl.className = 'mistral-shortcuts__sub';
    subEl.textContent = t.subtitle;
    titleWrap.append(titleEl, subEl);
    const closeBtn = document.createElement('button');
    closeBtn.className = 'mistral-settings__close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.close);
    header.append(titleWrap, closeBtn);

    const grid = document.createElement('div');
    grid.className = 'mistral-shortcuts__grid';
    for (const group of t.groups) {
      const sec = document.createElement('section');
      sec.className = 'mistral-stats__section';
      const h3 = document.createElement('h3');
      h3.className = 'mistral-stats__heading';
      h3.textContent = group.heading;
      const list = document.createElement('ul');
      list.className = 'mistral-shortcuts__list';
      for (const [keys, desc] of group.items) {
        const li = document.createElement('li');
        li.className = 'mistral-shortcuts__row';
        const descEl = document.createElement('span');
        descEl.className = 'mistral-shortcuts__desc';
        descEl.textContent = desc;
        const keysWrap = document.createElement('span');
        keysWrap.className = 'mistral-shortcuts__keys';
        for (const k of keys) {
          const kbd = document.createElement('kbd');
          kbd.className = 'mistral-shortcuts__kbd';
          kbd.textContent = k;
          keysWrap.append(kbd);
        }
        li.append(descEl, keysWrap);
        list.append(li);
      }
      sec.append(h3, list);
      grid.append(sec);
    }

    dialog.append(header, grid);
    let activeTrigger = null;

    function close(restoreFocus = true) {
      if (dialog.open) dialog.close();
      else dialog.removeAttribute('open');
      if (restoreFocus) activeTrigger?.focus?.();
    }
    function open(trigger) {
      activeTrigger = trigger || document.activeElement;
      if (!dialog.isConnected) document.body.append(dialog);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }

    closeBtn.addEventListener('click', () => close());
    dialog.addEventListener('click', ev => { if (ev.target === dialog) close(); });
    dialog.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
    window.addEventListener('hashchange', () => close(false));

    document.addEventListener('keydown', ev => {
      if (ev.key !== '?' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (document.body?.classList.contains('dashboardDocument')) return;
      const target = ev.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      ev.preventDefault();
      if (dialog.open) close();
      else open();
    });

    return { open, close, id: dialog.id };
  }

  function createCommandPalette() {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const t = german ? {
      placeholder: 'Filme, Serien, Sammlungen oder Aktionen suchen …',
      actionsHeading: 'Schnellaktionen',
      resultsHeading: 'Mediathek',
      empty: 'Keine passenden Einträge gefunden.',
      searching: 'Suche läuft …',
      hint: '↑↓ Navigieren · Enter Öffnen · Esc Schließen',
      movie: 'Film',
      series: 'Serie',
      boxset: 'Sammlung',
      home: 'Startseite / Discover',
      favorites: 'Favoriten öffnen',
      search: 'Suche öffnen',
      collections: 'Sammlungen öffnen',
      settings: 'Mistral Einstellungen',
      stats: 'Dein Kino-Profil',
      shortcuts: 'Tastatur-Shortcuts (?)',
      randomMovie: 'Zufälligen ungesehenen Film öffnen',
      randomEmpty: 'Kein ungesehener Film gefunden.'
    } : {
      placeholder: 'Search movies, series, collections, or actions…',
      actionsHeading: 'Quick actions',
      resultsHeading: 'Library',
      empty: 'No matching entries found.',
      searching: 'Searching…',
      hint: '↑↓ Navigate · Enter Open · Esc Close',
      movie: 'Movie',
      series: 'Series',
      boxset: 'Collection',
      home: 'Home / Discover',
      favorites: 'Open Favorites',
      search: 'Open Search',
      collections: 'Open Collections',
      settings: 'Mistral Settings',
      stats: 'Your Cinema Profile',
      shortcuts: 'Keyboard Shortcuts (?)',
      randomMovie: 'Open random unwatched movie',
      randomEmpty: 'No unwatched movies found.'
    };

    const dialog = document.createElement('dialog');
    dialog.className = 'mistral-cmd';
    dialog.id = 'mistral-command-palette';
    dialog.setAttribute('aria-label', 'Command Palette');

    const inputWrap = document.createElement('div');
    inputWrap.className = 'mistral-cmd__input-wrap';
    const input = document.createElement('input');
    input.className = 'mistral-cmd__input';
    input.type = 'search';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = t.placeholder;
    input.setAttribute('aria-label', t.placeholder);
    const escBadge = document.createElement('kbd');
    escBadge.className = 'mistral-cmd__kbd';
    escBadge.textContent = 'ESC';
    inputWrap.append(input, escBadge);

    const list = document.createElement('div');
    list.className = 'mistral-cmd__list';
    list.setAttribute('role', 'listbox');

    const footer = document.createElement('div');
    footer.className = 'mistral-cmd__footer';
    footer.textContent = t.hint;

    dialog.append(inputWrap, list, footer);

    let activeIndex = 0;
    let currentEntries = [];
    let searchTimer;
    let searchGen = 0;
    let activeTrigger = null;

    async function openRandomUnwatched() {
      const api = window.ApiClient;
      const userId = api?.getCurrentUserId?.();
      if (!api || !userId) return;
      try {
        const res = await api.getItems(userId, {
          IncludeItemTypes: 'Movie',
          Recursive: true,
          IsPlayed: false,
          SortBy: 'Random',
          Limit: 1,
          EnableTotalRecordCount: false
        });
        const pick = res?.Items?.[0];
        if (pick?.Id) {
          close(false);
          location.hash = `#/details?${new URLSearchParams({ id: pick.Id, serverId: api.serverId() })}`;
        } else {
          footer.textContent = t.randomEmpty;
        }
      } catch {}
    }

    const staticActions = [
      { id: 'home', label: t.home, keywords: 'home discover startseite', run: () => { close(false); location.hash = '#/'; } },
      { id: 'favorites', label: t.favorites, keywords: 'favorites favoriten', run: () => { close(false); location.hash = '#/home?tab=1'; } },
      { id: 'search', label: t.search, keywords: 'search suche', run: () => { close(false); location.hash = '#/search'; } },
      {
        id: 'collections',
        label: t.collections,
        keywords: 'collections sammlungen boxsets',
        run: () => {
          close(false);
          document.querySelector('.mistral-collections__trigger')?.click();
        }
      },
      { id: 'settings', label: t.settings, keywords: 'settings einstellungen theme', run: () => { close(false); settingsDialog.open(); } },
      { id: 'stats', label: t.stats, keywords: 'stats kino profil profile', run: () => { close(false); statsDialog.open(); } },
      { id: 'shortcuts', label: t.shortcuts, keywords: 'shortcuts tastatur keyboard help ?', run: () => { close(false); shortcutsDialog.open(); } },
      { id: 'random', label: t.randomMovie, keywords: 'random zufall film movie unwatched', run: openRandomUnwatched }
    ];

    function close(restoreFocus = true) {
      clearTimeout(searchTimer);
      searchGen++;
      if (dialog.open) dialog.close();
      else dialog.removeAttribute('open');
      if (restoreFocus) activeTrigger?.focus?.();
    }

    function updateActive(nextIndex) {
      if (!currentEntries.length) { activeIndex = -1; return; }
      activeIndex = (nextIndex + currentEntries.length) % currentEntries.length;
      const rows = list.querySelectorAll('.mistral-cmd__item');
      rows.forEach((row, idx) => {
        const selected = idx === activeIndex;
        row.setAttribute('aria-selected', String(selected));
        if (selected) row.scrollIntoView({ block: 'nearest' });
      });
    }

    function renderEntries(actions, libraryItems, searching) {
      list.replaceChildren();
      currentEntries = [];

      const addSection = (headingText, items) => {
        if (!items.length) return;
        const heading = document.createElement('div');
        heading.className = 'mistral-cmd__heading';
        heading.textContent = headingText;
        list.append(heading);
        for (const entry of items) {
          const idx = currentEntries.length;
          currentEntries.push(entry);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mistral-cmd__item';
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', String(idx === 0));
          if (entry.thumb) {
            const img = document.createElement('img');
            img.className = 'mistral-cmd__thumb';
            img.alt = '';
            img.decoding = 'async';
            img.src = entry.thumb;
            img.addEventListener('error', () => img.remove(), { once: true });
            btn.append(img);
          }
          const textWrap = document.createElement('span');
          textWrap.className = 'mistral-cmd__text';
          const titleSpan = document.createElement('span');
          titleSpan.className = 'mistral-cmd__title';
          titleSpan.textContent = entry.label;
          textWrap.append(titleSpan);
          if (entry.meta) {
            const metaSpan = document.createElement('span');
            metaSpan.className = 'mistral-cmd__meta';
            metaSpan.textContent = entry.meta;
            textWrap.append(metaSpan);
          }
          btn.append(textWrap);
          btn.addEventListener('mouseenter', () => updateActive(idx));
          btn.addEventListener('click', () => entry.run());
          list.append(btn);
        }
      };

      addSection(t.resultsHeading, libraryItems);
      addSection(t.actionsHeading, actions);

      if (!currentEntries.length) {
        const note = document.createElement('div');
        note.className = 'mistral-cmd__empty';
        note.textContent = searching ? t.searching : t.empty;
        list.append(note);
        activeIndex = -1;
      } else {
        activeIndex = 0;
      }
    }

    function runQuery() {
      const q = input.value.trim();
      const lower = q.toLowerCase();
      footer.textContent = t.hint;
      const matchedActions = lower
        ? staticActions.filter(a => a.label.toLowerCase().includes(lower) || a.keywords.includes(lower))
        : staticActions;

      if (q.length < 2) {
        clearTimeout(searchTimer);
        searchGen++;
        renderEntries(matchedActions, [], false);
        return;
      }

      renderEntries(matchedActions, [], true);
      const gen = ++searchGen;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const api = window.ApiClient;
        const userId = api?.getCurrentUserId?.();
        if (!api || !userId) {
          if (gen === searchGen) renderEntries(matchedActions, [], false);
          return;
        }
        try {
          const res = await api.getItems(userId, {
            SearchTerm: q,
            IncludeItemTypes: 'Movie,Series,BoxSet',
            Recursive: true,
            Limit: 10,
            EnableImageTypes: 'Primary',
            ImageTypeLimit: 1,
            EnableTotalRecordCount: false
          });
          if (gen !== searchGen) return;
          const libraryItems = (res?.Items || []).map(item => {
            const typeLabel = item.Type === 'Series' ? t.series : item.Type === 'BoxSet' ? t.boxset : t.movie;
            const meta = [typeLabel, item.ProductionYear].filter(Boolean).join(' · ');
            const thumb = item.ImageTags?.Primary
              ? api.getImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth: 80, quality: 75 })
              : '';
            return {
              label: item.Name || '',
              meta,
              thumb,
              run: () => {
                close(false);
                if (item.Type === 'BoxSet' && typeof window.MistralCollections?.openCollectionById === 'function') {
                  window.MistralCollections.openCollectionById(item.Id);
                } else {
                  location.hash = `#/details?${new URLSearchParams({ id: item.Id, serverId: api.serverId() })}`;
                }
              }
            };
          });
          renderEntries(matchedActions, libraryItems, false);
        } catch {
          if (gen === searchGen) renderEntries(matchedActions, [], false);
        }
      }, 160);
    }

    function open() {
      activeTrigger = document.activeElement;
      if (!dialog.isConnected) document.body.append(dialog);
      input.value = '';
      runQuery();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      requestAnimationFrame(() => input.focus());
    }

    input.addEventListener('input', runQuery);
    input.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        updateActive(activeIndex + 1);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        updateActive(activeIndex - 1);
      } else if (ev.key === 'Enter' && activeIndex >= 0 && currentEntries[activeIndex]) {
        ev.preventDefault();
        currentEntries[activeIndex].run();
      }
    });
    dialog.addEventListener('click', ev => { if (ev.target === dialog) close(); });
    dialog.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
    window.addEventListener('hashchange', () => close(false));

    document.addEventListener('keydown', ev => {
      if (document.body?.classList.contains('dashboardDocument')) return;
      const isCtrlK = (ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === 'k';
      const isSlash = ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey;
      if (!isCtrlK && !isSlash) return;
      const target = ev.target;
      if (isSlash && target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      ev.preventDefault();
      if (dialog.open) close();
      else open();
    });

    return { open, close, id: dialog.id };
  }

  applyThemeSettings(loadSettings());
  const ambient = createAmbient();
  const statsDialog = createStatsDialog();
  const shortcutsDialog = createShortcutsDialog();
  const settingsDialog = createSettingsDialog();
  createCommandPalette();

  let scrollFrame;
  function updateScrolled() {
    scrollFrame = undefined;
    const y = Math.max(window.scrollY || 0, document.documentElement.scrollTop || 0);
    document.body.toggleAttribute('data-mistral-scrolled', y > 24);
  }
  function scheduleScrolled() {
    if (scrollFrame === undefined) scrollFrame = requestAnimationFrame(updateScrolled);
  }
  window.addEventListener('scroll', scheduleScrolled, { passive: true });
  window.addEventListener('hashchange', scheduleScrolled);
  updateScrolled();

  function icon(paths, viewBox = '0 0 24 24') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    for (const data of paths) {
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', data);
      svg.append(path);
    }
    return svg;
  }

  function shortcut(className, href, label, paths) {
    const node = document.createElement('a');
    node.className = 'mistral-navigation__shortcut ' + className;
    node.href = href;
    node.setAttribute('aria-label', label);
    node.title = label;
    node.append(icon(paths));
    return node;
  }

  function isUserSettingsRoute(hash) {
    const route = hash.replace(/^#!?/, '').split('?')[0];
    return /^\/?(mypreferences|userprofile|userpreferences|quickconnect)/i.test(route);
  }

  function isFavoritesRoute(hash) {
    const [route, query] = hash.replace(/^#!?/, '').split('?');
    return route === '/home' && new URLSearchParams(query).get('tab') === '1';
  }

  function createFavoritesEmptyMonitor() {
    let timer;
    let checkToken = 0;

    function buildEmptyState() {
      const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
      const wrap = document.createElement('div');
      wrap.className = 'mistral-favorites-empty';
      wrap.setAttribute('role', 'status');

      const badge = document.createElement('div');
      badge.className = 'mistral-favorites-empty__icon';
      badge.append(icon(['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z']));

      const title = document.createElement('h2');
      title.className = 'mistral-favorites-empty__title';
      title.textContent = german ? 'Noch keine Favoriten' : 'No favorites yet';

      const desc = document.createElement('p');
      desc.className = 'mistral-favorites-empty__desc';
      desc.textContent = german
        ? 'Markiere Filme, Serien oder Episoden mit dem Herz-Symbol, um sie hier schnell wiederzufinden.'
        : 'Mark movies, shows, or episodes with the heart icon to find them quickly here.';

      const cta = document.createElement('a');
      cta.className = 'mistral-favorites-empty__cta';
      cta.href = '#/';
      cta.textContent = german ? 'Discover entdecken' : 'Explore Discover';

      wrap.append(badge, title, desc, cta);
      return wrap;
    }

    function hasFavoriteContent(tab) {
      return Boolean(tab.querySelector('.card, .listItem, .verticalSection:not(.hide) .itemsContainer > *'));
    }

    function clearPending() {
      checkToken++;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    }

    function showIfStillEmpty(tab, token) {
      if (token !== checkToken || !tab.isConnected || !tab.classList.contains('is-active')) return;
      if (hasFavoriteContent(tab)) {
        tab.querySelector('.mistral-favorites-empty')?.remove();
        return;
      }
      if (!tab.querySelector('.mistral-favorites-empty')) {
        tab.append(buildEmptyState());
      }
    }

    function sync() {
      const tab = document.querySelector('#favoritesTab.is-active');
      if (!tab || !isFavoritesRoute(location.hash)) {
        clearPending();
        document.querySelector('#favoritesTab .mistral-favorites-empty')?.remove();
        return;
      }
      if (hasFavoriteContent(tab)) {
        clearPending();
        tab.querySelector('.mistral-favorites-empty')?.remove();
        return;
      }
      if (tab.querySelector('.mistral-favorites-empty') || timer) return;

      const token = ++checkToken;
      const api = window.ApiClient;
      const uid = api?.getCurrentUserId?.();
      if (api && uid && typeof api.getItems === 'function') {
        api.getItems(uid, { Filters: 'IsFavorite', Recursive: true, Limit: 1 })
          .then(res => {
            if (token !== checkToken) return;
            const total = Number(res?.TotalRecordCount ?? res?.Items?.length ?? 0);
            if (total === 0) showIfStillEmpty(tab, token);
          })
          .catch(() => {
            if (token !== checkToken) return;
            timer = setTimeout(() => { timer = undefined; showIfStillEmpty(tab, token); }, 700);
          });
      } else {
        timer = setTimeout(() => { timer = undefined; showIfStillEmpty(tab, token); }, 700);
      }
    }

    return { sync };
  }
  const favoritesEmpty = createFavoritesEmptyMonitor();

  const boxsetViewIds = new Set();
  let boxsetViewsUser = '';
  let boxsetViewsPending = false;

  function ensureBoxsetViews(onLoaded) {
    const api = window.ApiClient;
    const uid = api?.getCurrentUserId?.();
    if (!api || !uid || typeof api.getUserViews !== 'function') return;
    if (boxsetViewsUser === uid || boxsetViewsPending) return;
    boxsetViewsPending = true;
    api.getUserViews({}, uid).then(res => {
      boxsetViewIds.clear();
      boxsetViewsUser = uid;
      for (const view of res?.Items || []) {
        const ct = String(view.CollectionType || '').toLowerCase();
        if (ct === 'boxsets' || view.Type === 'BoxSet') {
          if (view.Id) boxsetViewIds.add(String(view.Id).toLowerCase());
        }
      }
      onLoaded?.();
    }).catch(() => {}).finally(() => { boxsetViewsPending = false; });
  }

  function isCollectionsTab(link) {
    const hash = link.hash || '';
    const [route, query] = hash.replace(/^#!?/, '').split('?');
    if (/\/collections\b/i.test(route)) return true;
    const params = new URLSearchParams(query);
    if ((params.get('collectionType') || '').toLowerCase() === 'boxsets') return true;
    const pid = (params.get('parentId') || params.get('topParentId') || '').toLowerCase();
    if (pid && boxsetViewIds.has(pid)) return true;
    const label = (link.textContent || '').trim().toLowerCase();
    return label === 'collections' || label === 'sammlungen';
  }

  function mount(toolbar, rail) {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const discover = rail.querySelector('a[href="#/"]');
    const discoverLabel = discover.getAttribute('aria-label');
    discover.setAttribute('aria-label', 'Discover');
    discover.querySelector('.mistral-nav-discover-icon')?.remove();
    const discoverIcon = document.createElement('span');
    discoverIcon.className = 'mistral-nav-discover-icon';
    discoverIcon.setAttribute('aria-hidden', 'true');
    const discoverSvg = icon([
      'M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z'
    ]);
    discoverSvg.setAttribute('fill', 'currentColor');
    discoverIcon.append(discoverSvg);
    discover.prepend(discoverIcon);
    const home = shortcut('mistral-navigation__home', '#/', german ? 'Startseite' : 'Home',
      ['M3.5 10 12 3l8.5 7v9a2 2 0 0 1-2 2h-4v-7h-5v7h-4a2 2 0 0 1-2-2z']);
    const favorites = shortcut('mistral-navigation__favorites', '#/home?tab=1', german ? 'Favoriten' : 'Favorites',
      ['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z']);
    const utilityToggle = document.createElement('button');
    utilityToggle.type = 'button';
    utilityToggle.className = 'mistral-navigation__shortcut mistral-navigation__utility-toggle show-focus';
    const utilityLabel = german ? 'Werkzeuge ein-/ausklappen' : 'Toggle tools';
    utilityToggle.setAttribute('aria-label', utilityLabel);
    utilityToggle.title = utilityLabel;
    utilityToggle.setAttribute('aria-expanded', 'false');
    utilityToggle.append(icon(['m6 15 6-6 6 6']));
    const setUtilitiesOpen = open => {
      toolbar.toggleAttribute('data-mistral-utilities-open', open);
      utilityToggle.setAttribute('aria-expanded', String(open));
      try { sessionStorage.setItem('mistral:utilities-open', open ? '1' : '0'); } catch {}
    };
    try {
      if (sessionStorage.getItem('mistral:utilities-open') === '1') setUtilitiesOpen(true);
    } catch {}
    utilityToggle.addEventListener('click', ev => {
      ev.stopPropagation();
      setUtilitiesOpen(!toolbar.hasAttribute('data-mistral-utilities-open'));
    });
    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'mistral-navigation__shortcut mistral-navigation__settings';
    const settingsLabel = german ? 'Mistral Einstellungen' : 'Mistral Settings';
    settingsBtn.setAttribute('aria-label', settingsLabel);
    settingsBtn.title = settingsLabel;
    settingsBtn.setAttribute('aria-haspopup', 'dialog');
    settingsBtn.setAttribute('aria-controls', settingsDialog.id);
    settingsBtn.setAttribute('aria-expanded', 'false');
    settingsBtn.append(icon([
      'M12 8.75a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5Z',
      'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z'
    ]));
    settingsBtn.addEventListener('click', () => settingsDialog.open(settingsBtn));
    const brand = document.createElement('a');
    brand.href = '#/';
    brand.className = 'mistral-navigation__brand';
    const nativeLogo = discover.querySelector('img');
    const nativeLogoSrc = nativeLogo?.getAttribute('src') || nativeLogo?.src || '';

    function renderBrandLogo(settings = loadSettings()) {
      const mode = settings.brandLogo || 'mistral';
      brand.dataset.mistralLogo = mode;
      brand.replaceChildren();
      const img = document.createElement('img');
      img.alt = '';
      if (mode === 'jellyfin') {
        brand.setAttribute('aria-label', 'Jellyfin');
        brand.title = 'Jellyfin';
        if (nativeLogoSrc) {
          img.src = nativeLogoSrc;
          brand.append(img);
        } else {
          brand.textContent = 'J';
        }
      } else if (mode === 'custom' && settings.customLogoUrl) {
        brand.setAttribute('aria-label', 'Home');
        brand.title = 'Home';
        img.referrerPolicy = 'no-referrer';
        img.src = settings.customLogoUrl;
        img.addEventListener('error', () => {
          img.src = MISTRAL_LOGO_URI;
          brand.dataset.mistralLogo = 'mistral';
        }, { once: true });
        brand.append(img);
      } else {
        brand.setAttribute('aria-label', 'Mistral');
        brand.title = 'Mistral';
        brand.dataset.mistralLogo = 'mistral';
        img.src = MISTRAL_LOGO_URI;
        brand.append(img);
      }
    }
    renderBrandLogo();
    toolbar.append(brand, home, favorites, utilityToggle, settingsBtn);
    toolbar.setAttribute('data-mistral-navigation', '');
    toolbar.setAttribute('data-mistral-taskbar', '');
    rail.setAttribute('data-mistral-topbar', '');
    document.body.setAttribute('data-mistral-taskbar-active', '');

    let activeTab;
    let selectionFrame;

    function showSelection(tab, shortcut) {
      home.toggleAttribute('data-mistral-shortcut-active', shortcut === 'home');
      favorites.toggleAttribute('data-mistral-shortcut-active', shortcut === 'favorites');
      toolbar.querySelector('.MuiBox-root a[href^="#/search"]')?.toggleAttribute('data-mistral-shortcut-active', shortcut === 'search');
      if (activeTab !== tab) {
        activeTab?.removeAttribute('data-mistral-selected');
        activeTab = tab;
        if (activeTab) activeTab.setAttribute('data-mistral-selected', '');
      }
      if (!tab) {
        rail.removeAttribute('data-mistral-slider-visible');
        return;
      }
      const bounds = rail.getBoundingClientRect();
      const target = tab.getBoundingClientRect();
      rail.style.setProperty('--mistral-slider-x', `${target.left - bounds.left - rail.clientLeft + rail.scrollLeft}px`);
      rail.style.setProperty('--mistral-slider-y', `${target.top - bounds.top - rail.clientTop + rail.scrollTop}px`);
      rail.style.setProperty('--mistral-slider-width', `${target.width}px`);
      rail.style.setProperty('--mistral-slider-height', `${target.height}px`);
      rail.setAttribute('data-mistral-slider-visible', '');
      if (!rail.hasAttribute('data-mistral-slider-ready')) {
        // Establish the initial marker position before enabling transitions.
        rail.getBoundingClientRect();
        rail.setAttribute('data-mistral-slider-ready', '');
      }
    }

    function updateSelection() {
      document.body.toggleAttribute('data-mistral-hide-topbar', isUserSettingsRoute(location.hash));
      const [route, query] = location.hash.replace(/^#!?/, '').split('?');
      const tab = new URLSearchParams(query).get('tab');
      const homeActive = (!route || route === '/' || route === '/home') && (!tab || tab === '0');
      const links = [...rail.querySelectorAll(':scope > a[href]')];
      ensureBoxsetViews(scheduleSelection);
      const customIcons = loadSettings().libraryIcons || {};
      for (const link of links) {
        link.toggleAttribute('data-mistral-favorites-tab', isFavoritesRoute(link.hash));
        link.toggleAttribute('data-mistral-collections-tab', isCollectionsTab(link));
        const q = (link.hash || '').split('?')[1] || '';
        const qp = new URLSearchParams(q);
        const viewId = (qp.get('topParentId') || qp.get('parentId') || '').toLowerCase();
        const iconKey = viewId ? customIcons[viewId] : '';
        const existing = link.querySelector('.mistral-nav-custom-icon');
        if (iconKey && (LIBRARY_ICON_MAP.has(iconKey) || /^[a-z0-9_]{2,32}$/.test(iconKey))) {
          link.setAttribute('data-mistral-custom-icon', iconKey);
          const glyph = LIBRARY_ICON_MAP.has(iconKey) ? LIBRARY_ICON_MAP.get(iconKey) : iconKey;
          if (glyph) {
            if (!existing || existing.dataset.key !== iconKey) {
              existing?.remove();
              const wrap = document.createElement('span');
              wrap.className = 'mistral-nav-custom-icon material-icons';
              wrap.dataset.key = iconKey;
              wrap.setAttribute('aria-hidden', 'true');
              wrap.textContent = glyph;
              link.prepend(wrap);
            }
          } else {
            existing?.remove();
          }
        } else {
          link.removeAttribute('data-mistral-custom-icon');
          existing?.remove();
        }
      }
      if (homeActive) {
        showSelection(links.find(link => link.getAttribute('href') === '#/'), 'home');
        return;
      }
      if (isFavoritesRoute(location.hash)) {
        showSelection(undefined, 'favorites');
        return;
      }
      if (route === '/search' || route === '/search/') {
        showSelection(undefined, 'search');
        return;
      }
      const candidates = links.filter(link => link.hash.startsWith('#/') && link.hash !== '#/' && !link.hasAttribute('data-mistral-favorites-tab') && !link.hasAttribute('data-mistral-collections-tab'));
      const current = candidates.find(link => link.hash === location.hash) ||
        candidates.find(link => link.matches('.MuiButton-colorPrimary, [aria-current="page"]'));
      showSelection(current);
    }
    function scheduleSelection() {
      if (selectionFrame !== undefined) return;
      selectionFrame = requestAnimationFrame(() => { selectionFrame = undefined; updateSelection(); });
    }
    function selectOnClick(event) {
      const tab = event.target.closest('a[href^="#/"]');
      if (!tab || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (tab === home || tab === brand || tab.getAttribute('href') === '#/') {
        showSelection(rail.querySelector('a[href="#/"]'), 'home');
      } else if (tab === favorites || isFavoritesRoute(tab.hash)) {
        showSelection(undefined, 'favorites');
      } else if (tab.matches('a[href^="#/search"]')) {
        showSelection(undefined, 'search');
      } else if (tab.parentElement === rail) {
        showSelection(tab);
      }
    }
    toolbar.addEventListener('click', selectOnClick);
    const selectionObserver = new MutationObserver(scheduleSelection);
    selectionObserver.observe(toolbar, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-current', 'href'] });
    const selectionLayout = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleSelection) : null;
    selectionLayout?.observe(rail);
    window.addEventListener('resize', scheduleSelection);
    updateSelection();

    const onSettingsChanged = ev => {
      renderBrandLogo(ev?.detail || loadSettings());
      scheduleSelection();
    };
    window.addEventListener('hashchange', scheduleSelection);
    window.addEventListener('popstate', scheduleSelection);
    window.addEventListener('mistral:settings-changed', onSettingsChanged);
    function dispose() {
      window.removeEventListener('hashchange', scheduleSelection);
      window.removeEventListener('popstate', scheduleSelection);
      window.removeEventListener('mistral:settings-changed', onSettingsChanged);
      toolbar.removeAttribute('data-mistral-utilities-open');
      toolbar.removeAttribute('data-mistral-navigation');
      toolbar.removeAttribute('data-mistral-taskbar');
      toolbar.removeEventListener('click', selectOnClick);
      window.removeEventListener('resize', scheduleSelection);
      selectionObserver.disconnect();
      selectionLayout?.disconnect();
      if (selectionFrame !== undefined) cancelAnimationFrame(selectionFrame);
      activeTab?.removeAttribute('data-mistral-selected');
      toolbar.querySelector('.MuiBox-root a[href^="#/search"]')?.removeAttribute('data-mistral-shortcut-active');
      for (const link of rail.querySelectorAll('[data-mistral-favorites-tab], [data-mistral-collections-tab]')) {
        link.removeAttribute('data-mistral-favorites-tab');
        link.removeAttribute('data-mistral-collections-tab');
      }
      if (discoverLabel === null) discover.removeAttribute('aria-label');
      else discover.setAttribute('aria-label', discoverLabel);
      discoverIcon.remove();
      rail.removeAttribute('data-mistral-slider-visible');
      rail.removeAttribute('data-mistral-slider-ready');
      rail.removeAttribute('data-mistral-topbar');
      for (const property of ['x', 'y', 'width', 'height']) rail.style.removeProperty(`--mistral-slider-${property}`);
      for (const link of rail.querySelectorAll('[data-mistral-custom-icon]')) {
        link.removeAttribute('data-mistral-custom-icon');
        link.querySelector('.mistral-nav-custom-icon')?.remove();
      }
      document.body.removeAttribute('data-mistral-hide-topbar');
      document.body.removeAttribute('data-mistral-taskbar-active');
      brand.remove();
      home.remove();
      favorites.remove();
      utilityToggle.remove();
      settingsBtn.remove();
    }
    return { dispose, refresh: scheduleSelection };
  }

  function createMobileNav() {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const nav = document.createElement('nav');
    nav.className = 'mistral-mobile-nav';
    nav.setAttribute('aria-label', 'Navigation');

    function navLink(href, label, paths, onClick) {
      const node = document.createElement(onClick ? 'button' : 'a');
      if (onClick) {
        node.type = 'button';
        node.addEventListener('click', () => onClick(node));
      } else {
        node.href = href;
      }
      node.className = 'mistral-mobile-nav__item';
      node.setAttribute('aria-label', label);
      node.append(icon(paths));
      const text = document.createElement('span');
      text.className = 'mistral-mobile-nav__label';
      text.textContent = label;
      node.append(text);
      return node;
    }

    const homeItem = navLink('#/', 'Discover', ['M3.5 10 12 3l8.5 7v9a2 2 0 0 1-2 2h-4v-7h-5v7h-4a2 2 0 0 1-2-2z']);
    const searchItem = navLink('#/search', german ? 'Suche' : 'Search', ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'm20 20-3.5-3.5']);
    const favItem = navLink('#/home?tab=1', german ? 'Favoriten' : 'Favorites', ['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z']);
    const settingsItem = navLink('', german ? 'Mistral' : 'Settings', [
      'M12 8.75a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5Z',
      'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z'
    ], btn => settingsDialog.open(btn));

    nav.append(homeItem, searchItem, favItem, settingsItem);

    function syncMobile() {
      const userId = window.ApiClient?.getCurrentUserId?.();
      const hidden = wideHeader.matches
        || !userId
        || document.documentElement.classList.contains('layout-tv')
        || document.body.classList.contains('dashboardDocument')
        || Boolean(document.querySelector(':is(#loginPage, #selectServerPage, #forgotPasswordPage, #videoOsdPage):not(.hide)'));

      if (hidden) {
        if (nav.isConnected) nav.remove();
        document.body.removeAttribute('data-mistral-mobile-nav');
        return;
      }

      if (!nav.isConnected) document.body.append(nav);
      document.body.setAttribute('data-mistral-mobile-nav', '');

      const hash = location.hash || '#/';
      const [route, query] = hash.replace(/^#!?/, '').split('?');
      const params = new URLSearchParams(query || '');
      const isFav = route === '/home' && params.get('tab') === '1';
      const isHome = route === '' || route === '/' || (route === '/home' && !isFav);
      const isSearch = route.startsWith('/search');

      homeItem.setAttribute('aria-current', isHome ? 'page' : 'false');
      searchItem.setAttribute('aria-current', isSearch ? 'page' : 'false');
      favItem.setAttribute('aria-current', isFav ? 'page' : 'false');
    }

    return { sync: syncMobile };
  }

  let attached;
  let frame;
  const wideHeader = matchMedia('(min-width: 720px) and (min-height: 460px)');
  const mobileNav = createMobileNav();
  function sync() {
    ambient.sync();
    favoritesEmpty.sync();
    mobileNav.sync();
    const inPlayer = Boolean(document.querySelector('#videoOsdPage:not(.hide), .videoPlayerContainer'));
    // Keeps Jellyfin's bare header hidden after the player closes until the taskbar is back.
    document.body.toggleAttribute('data-mistral-in-player', inPlayer);
    const canUseTaskbar = wideHeader.matches && !document.documentElement.classList.contains('layout-tv') &&
      !document.body.classList.contains('dashboardDocument') && !inPlayer;
    const rail = canUseTaskbar ? document.querySelector('header.MuiAppBar-root > .MuiToolbar-root:first-child > .MuiStack-root:has(> a[href="#/"]):has(> a[href^="#/"]:not([href="#/"]))') : null;
    if (attached?.rail === rail) {
      if (attached.hash !== location.hash) {
        attached.hash = location.hash;
        attached.refresh();
      }
      return;
    }
    if (attached) attached.dispose();
    attached = rail ? { rail, hash: location.hash, ...mount(rail.parentElement, rail) } : null;
  }
  let syncTimer;
  function scheduleSync(immediate = false) {
    if (immediate) {
      clearTimeout(syncTimer);
      syncTimer = undefined;
      if (frame === undefined) frame = requestAnimationFrame(() => { frame = undefined; sync(); });
      return;
    }
    if (syncTimer !== undefined || frame !== undefined) return;
    syncTimer = setTimeout(() => {
      syncTimer = undefined;
      sync();
    }, 100);
  }
  const bus = window.MistralBus;
  if (bus) {
    bus.on('dom', () => scheduleSync(false));
    bus.on('route', () => scheduleSync(true));
  } else {
    const observer = new MutationObserver(records => {
      if (attached?.hash === location.hash && !records.some(record => record.type === 'childList' && !record.target.closest?.('.itemsContainer, .card, .mistral-ambient, .mistral-spotlight'))) return;
      scheduleSync(false);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    const layoutObserver = new MutationObserver(() => scheduleSync(true));
    layoutObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    layoutObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  if (wideHeader.addEventListener) wideHeader.addEventListener('change', () => scheduleSync(true));
  else wideHeader.addListener(() => scheduleSync(true));
  sync();
})();
