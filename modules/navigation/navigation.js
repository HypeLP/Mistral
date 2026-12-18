(() => {
  const styles = '__MISTRAL_NAVIGATION_STYLES__';
  const styleId = 'mistral-navigation-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

  const SETTINGS_DEFAULTS = {
    libraryBackground: 'backdrop',
    detailParallax: true,
    hideMyMedia: false,
    themeSurface: 'oled',
    themeAccent: 'white'
  };
  const KNOWN_MODULES = [
    ['theme', 'Theme'],
    ['spotlight', 'Spotlight'],
    ['seasons', 'Seasons'],
    ['specs', 'Specs & Ratings'],
    ['collections', 'Collections'],
    ['upnext', 'Up Next'],
    ['requests', 'Requests'],
    ['extras', 'Extras'],
    ['search', 'Search'],
    ['navigation', 'Navigation'],
    ['intermission', 'Intermission'],
    ['preview', 'Preview'],
    ['radar', 'Release Radar']
  ];

  function settingsKey() {
    const api = window.ApiClient;
    const server = api?.serverId?.() || 'default';
    const user = api?.getCurrentUserId?.() || 'anon';
    return `mistral:settings:${server}:${user}`;
  }

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(settingsKey()) || 'null');
      if (raw && typeof raw === 'object') {
        const bg = ['backdrop', 'glow', 'studio'].includes(raw.libraryBackground)
          ? raw.libraryBackground : SETTINGS_DEFAULTS.libraryBackground;
        const surface = ['oled', 'graphite', 'midnight'].includes(raw.themeSurface)
          ? raw.themeSurface : SETTINGS_DEFAULTS.themeSurface;
        const accent = ['white', 'gold', 'ice'].includes(raw.themeAccent)
          ? raw.themeAccent : SETTINGS_DEFAULTS.themeAccent;
        return {
          libraryBackground: bg,
          detailParallax: typeof raw.detailParallax === 'boolean' ? raw.detailParallax : SETTINGS_DEFAULTS.detailParallax,
          hideMyMedia: typeof raw.hideMyMedia === 'boolean' ? raw.hideMyMedia : SETTINGS_DEFAULTS.hideMyMedia,
          themeSurface: surface,
          themeAccent: accent
        };
      }
    } catch {}
    return { ...SETTINGS_DEFAULTS };
  }

  function applyThemeSettings(settings) {
    document.body.toggleAttribute('data-mistral-hide-my-media', Boolean(settings.hideMyMedia));
    if (settings.themeSurface && settings.themeSurface !== 'oled') {
      document.documentElement.dataset.mistralSurface = settings.themeSurface;
    } else {
      delete document.documentElement.dataset.mistralSurface;
    }
    if (settings.themeAccent && settings.themeAccent !== 'white') {
      document.documentElement.dataset.mistralAccent = settings.themeAccent;
    } else {
      delete document.documentElement.dataset.mistralAccent;
    }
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
    const layerA = document.createElement('img');
    const layerB = document.createElement('img');
    for (const img of [layerA, layerB]) {
      img.className = 'mistral-ambient__layer';
      img.alt = '';
      img.decoding = 'async';
    }
    const vignette = document.createElement('div');
    vignette.className = 'mistral-ambient__vignette';
    const grain = document.createElement('div');
    grain.className = 'mistral-ambient__grain';
    host.append(studio, layerA, layerB, vignette, grain);
    document.body.prepend(host);

    let lastSettingsKey = settingsKey();
    let mode = loadSettings().libraryBackground;
    host.dataset.mode = mode;
    let activeLayer = 0;
    let currentId = '';
    let currentUrl = '';
    let lastRoute = location.hash;
    let staleFirstId = '';
    let staleUntil = 0;
    let hoverTimer;
    let seedTimer;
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
      return document.querySelector(LIBRARY_SELECTOR);
    }

    function imageUrlFor(itemId, fallbackPrimary) {
      const api = window.ApiClient;
      if (!api || !itemId || !/^[A-Za-z0-9-]{1,64}$/.test(itemId)) return '';
      if (!fallbackPrimary && !failedBackdrops.has(itemId)) {
        return api.getImageUrl(itemId, { type: 'Backdrop', index: 0, maxWidth: 1920, quality: 80 });
      }
      return api.getImageUrl(itemId, { type: 'Primary', maxWidth: 640, quality: 80 });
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

    function showItem(itemId, fallbackPrimary = false) {
      if (!itemId || mode === 'studio') return;
      if (itemId === currentId && !fallbackPrimary) return;
      const url = imageUrlFor(itemId, fallbackPrimary);
      if (!url || url === currentUrl) return;
      currentId = itemId;
      const seq = ++loadSeq;
      const next = activeLayer === 0 ? layerB : layerA;
      const prev = activeLayer === 0 ? layerA : layerB;
      const probe = new Image();
      probe.decoding = 'async';
      probe.onload = () => {
        if (seq !== loadSeq || mode === 'studio' || !activeLibraryPage()) return;
        currentUrl = url;
        next.src = url;
        next.classList.add('mistral-ambient__layer--visible');
        prev.classList.remove('mistral-ambient__layer--visible');
        activeLayer = activeLayer === 0 ? 1 : 0;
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
      const card = page.querySelector(CARD_SELECTOR);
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
        mode = loaded.libraryBackground;
        applyThemeSettings(loaded);
      }
      const page = activeLibraryPage();
      const active = Boolean(page);
      document.body.toggleAttribute('data-mistral-ambient-active', active);
      host.dataset.mode = mode;
      if (active && mode !== 'studio') {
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

    function onInteract(event) {
      if (mode === 'studio') return;
      const page = activeLibraryPage();
      if (!page) return;
      const card = event.target?.closest?.(CARD_SELECTOR);
      if (!card || !card.dataset.id || !page.contains(card)) return;
      const id = card.dataset.id;
      if (id === currentId) return;
      staleFirstId = '';
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => showItem(id), 100);
    }

    function onPointerDown(event) {
      const card = event.target?.closest?.(CARD_SELECTOR);
      const id = card?.dataset?.id;
      if (!id || failedBackdrops.has(id)) return;
      const url = imageUrlFor(id, false);
      if (url) {
        const warm = new Image();
        warm.decoding = 'async';
        warm.src = url;
      }
    }

    document.addEventListener('pointerover', onInteract, { passive: true });
    document.addEventListener('focusin', onInteract, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });

    const onSettings = event => {
      const nextMode = event.detail?.libraryBackground || loadSettings().libraryBackground;
      if (nextMode === mode) return;
      mode = nextMode;
      host.dataset.mode = mode;
      if (mode === 'studio') {
        clearLayers();
      } else {
        clearLayers();
        staleFirstId = '';
        syncState();
      }
    };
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
      parallaxTitle: 'Detailseiten-Parallax',
      parallaxDesc: 'Bewegt das Hintergrundbild auf Detailseiten und im Spotlight beim Scrollen sanft mit.',
      hideMyMediaTitle: '„Meine Medien“ auf Discover ausblenden',
      hideMyMediaDesc: 'Blendet die Bibliotheks-Kacheln auf der Startseite aus, da sie oben in der Leiste stehen.',
      themeHeading: 'Theme & Farben',
      surfaceLabel: 'Hintergrund',
      accentLabel: 'Akzentfarbe',
      surfaceOled: 'OLED Schwarz',
      surfaceGraphite: 'Warmes Graphit',
      surfaceMidnight: 'Mitternachtsblau',
      accentWhite: 'Weiß',
      accentGold: 'Kino-Gold',
      accentIce: 'Eisblau',
      pluginsHeading: 'Server-Plugin-Einstellungen',
      specsSub: 'MDBList- & OMDb-API-Keys für Plattform-Ratings',
      radarSub: 'TMDB API Read Access Token',
      allPlugins: 'Alle Jellyfin-Plugins',
      allPluginsSub: 'Installierte Plugins verwalten',
      modulesHeading: 'Mistral-Module in dieser Sitzung'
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
      parallaxTitle: 'Backdrop parallax',
      parallaxDesc: 'Gently shifts the backdrop while scrolling detail pages and Spotlight.',
      hideMyMediaTitle: 'Hide “My Media” on Discover',
      hideMyMediaDesc: 'Hides the library tile row on Home since libraries are already in the top bar.',
      themeHeading: 'Theme & colors',
      surfaceLabel: 'Surface',
      accentLabel: 'Accent',
      surfaceOled: 'OLED Black',
      surfaceGraphite: 'Warm Graphite',
      surfaceMidnight: 'Midnight Blue',
      accentWhite: 'White',
      accentGold: 'Cinema Gold',
      accentIce: 'Ice Blue',
      pluginsHeading: 'Server plugin settings',
      specsSub: 'MDBList & OMDb API keys for platform ratings',
      radarSub: 'TMDB API Read Access Token',
      allPlugins: 'All Jellyfin plugins',
      allPluginsSub: 'Manage installed plugins',
      modulesHeading: 'Mistral modules in this session'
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
    const closeBtn = el('button', 'close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.close);
    header.append(title, closeBtn);

    // Section 1: Library background
    const bgSection = el('section', 'section');
    bgSection.append(el('h3', 'heading', t.bgHeading), el('p', 'sub', t.bgSub));
    const choicesWrap = el('div', 'choices');
    choicesWrap.setAttribute('role', 'radiogroup');
    choicesWrap.setAttribute('aria-label', t.bgHeading);

    const choiceButtons = new Map();
    const options = [
      ['backdrop', t.bgBackdrop, t.bgBackdropDesc, true],
      ['glow', t.bgGlow, t.bgGlowDesc, false],
      ['studio', t.bgStudio, t.bgStudioDesc, false]
    ];
    for (const [value, label, desc, isDefault] of options) {
      const btn = el('button', 'choice');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      const swatch = el('span', `swatch mistral-settings__swatch--${value}`);
      swatch.setAttribute('aria-hidden', 'true');
      const cTitle = el('span', 'choice-title');
      cTitle.append(document.createTextNode(label));
      if (isDefault) cTitle.append(el('span', 'badge', t.defaultBadge));
      btn.append(swatch, cTitle, el('span', 'choice-desc', desc));
      btn.addEventListener('click', () => {
        const next = { ...loadSettings(), libraryBackground: value };
        saveSettings(next);
        syncControls(next);
      });
      choiceButtons.set(value, btn);
      choicesWrap.append(btn);
    }
    bgSection.append(choicesWrap);

    // Section 2: Appearance & motion
    const motionSection = el('section', 'section');
    motionSection.append(el('h3', 'heading', t.motionHeading));
    const parallaxRow = el('button', 'toggle-row');
    parallaxRow.type = 'button';
    parallaxRow.setAttribute('role', 'switch');
    parallaxRow.setAttribute('aria-checked', 'true');
    const pText = el('span', 'toggle-text');
    pText.append(el('span', 'choice-title', t.parallaxTitle), el('span', 'choice-desc', t.parallaxDesc));
    const pSwitch = el('span', 'switch');
    pSwitch.setAttribute('aria-hidden', 'true');
    parallaxRow.append(pText, pSwitch);
    parallaxRow.addEventListener('click', () => {
      const current = loadSettings();
      const next = { ...current, detailParallax: !current.detailParallax };
      saveSettings(next);
      syncControls(next);
    });
    motionSection.append(parallaxRow);

    const hideMediaRow = el('button', 'toggle-row');
    hideMediaRow.type = 'button';
    hideMediaRow.setAttribute('role', 'switch');
    hideMediaRow.setAttribute('aria-checked', 'false');
    const hmText = el('span', 'toggle-text');
    hmText.append(el('span', 'choice-title', t.hideMyMediaTitle), el('span', 'choice-desc', t.hideMyMediaDesc));
    const hmSwitch = el('span', 'switch');
    hmSwitch.setAttribute('aria-hidden', 'true');
    hideMediaRow.append(hmText, hmSwitch);
    hideMediaRow.addEventListener('click', () => {
      const current = loadSettings();
      const next = { ...current, hideMyMedia: !current.hideMyMedia };
      saveSettings(next);
      syncControls(next);
    });
    motionSection.append(hideMediaRow);

    // Theme & colors section
    const themeSection = el('section', 'section');
    themeSection.append(el('h3', 'heading', t.themeHeading));

    function makePresetGroup(label, key, items) {
      const row = el('div', 'preset-row');
      row.append(el('span', 'preset-label', label));
      const pills = el('div', 'pills');
      pills.setAttribute('role', 'radiogroup');
      pills.setAttribute('aria-label', label);
      const map = new Map();
      for (const [value, text, color] of items) {
        const btn = el('button', 'pill');
        btn.type = 'button';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        const dot = el('span', 'dot');
        dot.style.background = color;
        dot.setAttribute('aria-hidden', 'true');
        btn.append(dot, document.createTextNode(text));
        btn.addEventListener('click', () => {
          const next = { ...loadSettings(), [key]: value };
          saveSettings(next);
          syncControls(next);
        });
        map.set(value, btn);
        pills.append(btn);
      }
      row.append(pills);
      themeSection.append(row);
      return map;
    }

    const surfaceButtons = makePresetGroup(t.surfaceLabel, 'themeSurface', [
      ['oled', t.surfaceOled, '#080809'],
      ['graphite', t.surfaceGraphite, '#222024'],
      ['midnight', t.surfaceMidnight, '#0f182a']
    ]);
    const accentButtons = makePresetGroup(t.accentLabel, 'themeAccent', [
      ['white', t.accentWhite, '#ffffff'],
      ['gold', t.accentGold, '#f0b94a'],
      ['ice', t.accentIce, '#6ec1ff']
    ]);

    // Section 3: Server plugin settings (admins)
    const pluginsSection = el('section', 'section');
    pluginsSection.hidden = true;
    pluginsSection.append(el('h3', 'heading', t.pluginsHeading));
    const linksWrap = el('div', 'links');
    pluginsSection.append(linksWrap);

    // Section 4: Loaded modules
    const modulesSection = el('section', 'section');
    modulesSection.append(el('h3', 'heading', t.modulesHeading));
    const modulesWrap = el('div', 'modules');
    modulesSection.append(modulesWrap);

    dialog.append(header, bgSection, themeSection, motionSection, pluginsSection, modulesSection);
    document.body.append(dialog);

    let activeTrigger = null;

    function syncControls(settings = loadSettings()) {
      for (const [val, btn] of choiceButtons) {
        btn.setAttribute('aria-checked', String(settings.libraryBackground === val));
      }
      parallaxRow.setAttribute('aria-checked', String(settings.detailParallax));
      parallaxRow.hidden = !document.getElementById('mistral-seasons-styles') && !document.getElementById('mistral-spotlight-styles');
      hideMediaRow.setAttribute('aria-checked', String(Boolean(settings.hideMyMedia)));
      for (const [val, btn] of surfaceButtons) btn.setAttribute('aria-checked', String(settings.themeSurface === val));
      for (const [val, btn] of accentButtons) btn.setAttribute('aria-checked', String(settings.themeAccent === val));
    }

    function syncModulesAndAdmin() {
      modulesWrap.replaceChildren();
      for (const [id, name] of KNOWN_MODULES) {
        const loaded = Boolean(document.getElementById(`mistral-${id}-styles`));
        const pill = el('span', `module${loaded ? '' : ' mistral-settings__module--off'}`, name);
        modulesWrap.append(pill);
      }

      const api = window.ApiClient;
      const userId = api?.getCurrentUserId?.();
      if (!api || !userId || typeof api.getUser !== 'function') {
        pluginsSection.hidden = true;
        return;
      }
      api.getUser(userId).then(user => {
        if (!user?.Policy?.IsAdministrator) {
          pluginsSection.hidden = true;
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
        if (document.getElementById('mistral-specs-styles')) {
          addLink('Mistral Specs & Ratings', t.specsSub, '#/configurationpage?name=Mistral%20Specs%20%26%20Ratings');
        }
        if (document.getElementById('mistral-requests-styles')) {
          addLink('Mistral Requests', 'Jellyseerr / Seerr URL & API-Key', '#/configurationpage?name=Mistral%20Requests');
        }
        if (document.getElementById('mistral-radar-styles')) {
          addLink('Mistral Release Radar', t.radarSub, '#/configurationpage?name=Mistral%20Release%20Radar');
        }
        addLink(t.allPlugins, t.allPluginsSub, '#/dashboard/plugins');
        pluginsSection.hidden = false;
      }).catch(() => {
        pluginsSection.hidden = true;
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
      syncModulesAndAdmin();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      activeTrigger?.setAttribute('aria-expanded', 'true');
      closeBtn.focus();
      dialog.scrollTop = 0;
    }

    closeBtn.addEventListener('click', () => close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) close();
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

  applyThemeSettings(loadSettings());
  const ambient = createAmbient();
  const settingsDialog = createSettingsDialog();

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

  function isFavoritesRoute(hash) {
    const [route, query] = hash.replace(/^#!?/, '').split('?');
    return route === '/home' && new URLSearchParams(query).get('tab') === '1';
  }

  function mount(toolbar, rail) {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const discover = rail.querySelector('a[href="#/"]');
    const discoverLabel = discover.getAttribute('aria-label');
    discover.setAttribute('aria-label', 'Discover');
    const home = shortcut('mistral-navigation__home', '#/', german ? 'Startseite' : 'Home',
      ['M3.5 10 12 3l8.5 7v9a2 2 0 0 1-2 2h-4v-7h-5v7h-4a2 2 0 0 1-2-2z']);
    const favorites = shortcut('mistral-navigation__favorites', '#/home?tab=1', german ? 'Favoriten' : 'Favorites',
      ['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z']);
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
    brand.setAttribute('aria-label', 'Jellyfin');
    brand.title = 'Jellyfin';
    const logo = discover.querySelector('img');
    if (logo) {
      const image = logo.cloneNode(true);
      image.removeAttribute('style');
      brand.append(image);
    } else {
      brand.textContent = 'J';
    }
    toolbar.append(brand, home, favorites, settingsBtn);
    toolbar.setAttribute('data-mistral-navigation', '');
    toolbar.setAttribute('data-mistral-taskbar', '');
    rail.setAttribute('data-mistral-topbar', '');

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
      const [route, query] = location.hash.replace(/^#!?/, '').split('?');
      const tab = new URLSearchParams(query).get('tab');
      const homeActive = (!route || route === '/' || route === '/home') && (!tab || tab === '0');
      const links = [...rail.querySelectorAll(':scope > a[href]')];
      for (const link of links) {
        link.toggleAttribute('data-mistral-favorites-tab', isFavoritesRoute(link.hash));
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
      const candidates = links.filter(link => link.hash.startsWith('#/') && link.hash !== '#/' && !link.hasAttribute('data-mistral-favorites-tab'));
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

    window.addEventListener('hashchange', scheduleSelection);
    window.addEventListener('popstate', scheduleSelection);
    function dispose() {
      window.removeEventListener('hashchange', scheduleSelection);
      window.removeEventListener('popstate', scheduleSelection);
      toolbar.removeAttribute('data-mistral-navigation');
      toolbar.removeAttribute('data-mistral-taskbar');
      toolbar.removeEventListener('click', selectOnClick);
      window.removeEventListener('resize', scheduleSelection);
      selectionObserver.disconnect();
      selectionLayout?.disconnect();
      if (selectionFrame !== undefined) cancelAnimationFrame(selectionFrame);
      activeTab?.removeAttribute('data-mistral-selected');
      toolbar.querySelector('.MuiBox-root a[href^="#/search"]')?.removeAttribute('data-mistral-shortcut-active');
      for (const link of rail.querySelectorAll('[data-mistral-favorites-tab]')) link.removeAttribute('data-mistral-favorites-tab');
      if (discoverLabel === null) discover.removeAttribute('aria-label');
      else discover.setAttribute('aria-label', discoverLabel);
      rail.removeAttribute('data-mistral-slider-visible');
      rail.removeAttribute('data-mistral-slider-ready');
      rail.removeAttribute('data-mistral-topbar');
      for (const property of ['x', 'y', 'width', 'height']) rail.style.removeProperty(`--mistral-slider-${property}`);
      brand.remove();
      home.remove();
      favorites.remove();
      settingsBtn.remove();
    }
    return { dispose, refresh: scheduleSelection };
  }

  let attached;
  let frame;
  const wideHeader = matchMedia('(min-width: 720px) and (min-height: 460px)');
  function sync() {
    ambient.sync();
    const canUseTaskbar = wideHeader.matches && !document.documentElement.classList.contains('layout-tv') &&
      !document.body.classList.contains('dashboardDocument');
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
  const observer = new MutationObserver(records => {
    if (attached?.hash === location.hash && !records.some(record => record.type === 'childList')) return;
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = undefined; sync(); });
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  const layoutObserver = new MutationObserver(sync);
  layoutObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  layoutObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (wideHeader.addEventListener) wideHeader.addEventListener('change', sync);
  else wideHeader.addListener(sync);
  sync();
})();
