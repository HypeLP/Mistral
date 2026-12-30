(() => {
  'use strict';

  const styleId = 'mistral-theme-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = '__MISTRAL_THEME_STYLES__';

  // Insert after Jellyfin's own styles, but before any other Mistral module styles
  // so every Mistral plugin inherits Mistral Theme as the shared base layer.
  const firstModuleStyle = document.head.querySelector('style[id^="mistral-"]');
  if (firstModuleStyle) firstModuleStyle.before(style);
  else document.head.append(style);

  // Render the instance icon and server name inside standalone auth cards.
  let cachedServerName = '';
  let fetchingName = false;

  function updateServerName(label) {
    if (cachedServerName) {
      label.textContent = cachedServerName;
      return;
    }
    const api = window.ApiClient;
    if (!api || fetchingName) return;
    if (typeof api.serverName === 'function' && api.serverName()) {
      cachedServerName = api.serverName();
      label.textContent = cachedServerName;
      return;
    }
    if (typeof api.getPublicSystemInfo === 'function') {
      fetchingName = true;
      api.getPublicSystemInfo().then(info => {
        if (info?.ServerName) {
          cachedServerName = String(info.ServerName);
          for (const node of document.querySelectorAll('.mistral-login-brand__name')) {
            node.textContent = cachedServerName;
          }
        }
      }).catch(() => {}).finally(() => { fetchingName = false; });
    }
  }

  function syncAuthBrand() {
    const page = document.querySelector(':is(#loginPage, #selectServerPage, #forgotPasswordPage, #forgotPasswordPinPage, .standalonePage:not(.wizardPage)):not(.hide)');
    if (!page || page.querySelector('.mistral-login-brand')) return;

    const brand = document.createElement('div');
    brand.className = 'mistral-login-brand';

    const iconWrap = document.createElement('div');
    iconWrap.className = 'mistral-login-brand__icon';
    iconWrap.setAttribute('aria-hidden', 'true');

    const headerLogo = document.querySelector('header.MuiAppBar-root a[href="#/"] img, .skinHeader img');
    const img = document.createElement('img');
    img.alt = '';
    img.src = headerLogo?.src && (headerLogo.src.startsWith(location.origin) || headerLogo.src.startsWith('/'))
      ? headerLogo.src
      : 'assets/img/icon-transparent.png';
    img.addEventListener('error', () => img.remove(), { once: true });
    iconWrap.append(img);

    const name = document.createElement('span');
    name.className = 'mistral-login-brand__name';
    name.textContent = cachedServerName || document.title || 'Jellyfin';
    updateServerName(name);

    brand.append(iconWrap, name);
    page.prepend(brand);
  }

  // Tab bar that joins Jellyfin's separate user settings pages into one Mistral settings panel.
  const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
  const SETTINGS_TABS = [
    ['mypreferencesmenu', 'Übersicht', 'Overview'],
    ['userprofile', 'Profil', 'Profile'],
    ['mypreferencesdisplay', 'Anzeige', 'Display'],
    ['mypreferenceshome', 'Startseite', 'Home'],
    ['mypreferencesplayback', 'Wiedergabe', 'Playback'],
    ['mypreferencessubtitles', 'Untertitel', 'Subtitles'],
    ['mypreferencescontrols', 'Steuerung', 'Controls'],
    ['quickconnect', 'Quick Connect', 'Quick Connect']
  ];
  let quickConnectEnabled;

  function loadQuickConnectState() {
    const api = window.ApiClient;
    if (quickConnectEnabled !== undefined || typeof api?.getJSON !== 'function') return;
    quickConnectEnabled = false;
    api.getJSON(api.getUrl('QuickConnect/Enabled')).then(enabled => {
      quickConnectEnabled = enabled === true;
      for (const link of document.querySelectorAll('.mistral-user-settings__tab[data-route="quickconnect"]')) {
        link.hidden = !quickConnectEnabled && !link.hasAttribute('aria-current');
      }
    }).catch(() => { quickConnectEnabled = undefined; });
  }

  /* Jellyfin replaces the whole page on every tab change. The header is therefore placed
     before the next paint, a shell bridges the moment without any page, and the pill's
     slide is a shared animation that each new header picks up where the last one was. */
  const SETTINGS_SHELL = 'mistral-user-settings-shell';
  const SLIDE_MS = 300;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let settingsState = null;
  let settingsShell = null;

  function settingsLocation() {
    const [path, query] = location.hash.replace(/^#!?\/?/, '').split('?');
    const route = path.toLowerCase();
    if (!SETTINGS_TABS.some(([id]) => id === route)) return null;
    const userId = new URLSearchParams(query).get('userId') || window.ApiClient?.getCurrentUserId?.() || '';
    return { route, userId };
  }

  function buildSettingsHeader(userId) {
    const header = document.createElement('div');
    header.className = 'mistral-user-settings';
    header.dataset.user = userId;
    const title = document.createElement('h1');
    title.className = 'mistral-user-settings__title';
    title.textContent = german ? 'Einstellungen' : 'Settings';
    const nav = document.createElement('nav');
    nav.className = 'mistral-user-settings__tabs';
    nav.setAttribute('aria-label', title.textContent);
    for (const [id, de, en] of SETTINGS_TABS) {
      const link = document.createElement('a');
      link.className = 'mistral-user-settings__tab';
      link.dataset.route = id;
      link.href = `#/${id}${userId ? `?${new URLSearchParams({ userId })}` : ''}`;
      link.textContent = german ? de : en;
      nav.append(link);
    }
    nav.addEventListener('scroll', () => {
      if (settingsState && nav.isConnected) settingsState.scroll = nav.scrollLeft;
    }, { passive: true });
    header.append(title, nav);
    return header;
  }

  function markSettingsTab(nav, route) {
    for (const link of nav.querySelectorAll('.mistral-user-settings__tab')) {
      const id = link.dataset.route;
      if (id === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
      link.hidden = id !== route && (
        (id === 'quickconnect' && !quickConnectEnabled) ||
        (id === 'mypreferencescontrols' && document.documentElement.classList.contains('layout-mobile'))
      );
    }
  }

  function startSettingsSlide(nav, from, to) {
    const tabs = [...nav.children];
    const previous = nav.querySelector(`[data-route="${from}"]`);
    const pill = nav.querySelector('.mistral-user-settings__pill');
    // A click during a running slide continues from wherever the pill is.
    const origin = pill
      ? { x: pill.getBoundingClientRect().left - nav.getBoundingClientRect().left - nav.clientLeft + nav.scrollLeft, w: pill.offsetWidth }
      : { x: previous.offsetLeft, w: previous.offsetWidth };
    const forward = tabs.indexOf(nav.querySelector(`[data-route="${to}"]`)) > tabs.indexOf(previous);
    document.documentElement.style.setProperty('--settings-slide', forward ? '1' : '-1');
    settingsState.slide = { origin, start: document.timeline.currentTime ?? performance.now() };
  }

  function playSettingsSlide(nav) {
    nav.querySelector('.mistral-user-settings__pill')?.remove();
    nav.removeAttribute('data-sliding');
    const slide = settingsState.slide;
    const active = nav.querySelector('[aria-current]');
    const target = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
    const elapsed = slide ? (document.timeline.currentTime ?? performance.now()) - slide.start : Infinity;
    if (elapsed >= SLIDE_MS || reducedMotion.matches) {
      settingsState.slide = null;
      nav.scrollLeft = settingsState.scroll = target;
      return;
    }
    nav.scrollLeft = settingsState.scroll;
    nav.scrollTo({ left: target, behavior: 'smooth' });
    const pill = document.createElement('span');
    pill.className = 'mistral-user-settings__pill';
    pill.setAttribute('aria-hidden', 'true');
    nav.append(pill);
    nav.setAttribute('data-sliding', '');
    const animation = pill.animate([
      { transform: `translateX(${slide.origin.x}px)`, width: `${slide.origin.w}px` },
      { transform: `translateX(${active.offsetLeft}px)`, width: `${active.offsetWidth}px` }
    ], { duration: SLIDE_MS, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' });
    animation.startTime = slide.start;
    animation.onfinish = () => {
      pill.remove();
      nav.removeAttribute('data-sliding');
      if (settingsState?.slide === slide) settingsState.slide = null;
    };
  }

  function placeSettingsHeader(host, { route, userId }) {
    let header = host.querySelector(':scope > .mistral-user-settings');
    if (header && header.dataset.user !== userId) {
      header.remove();
      header = null;
    }
    if (header?.dataset.route === route) return header;
    const isNew = !header;
    if (isNew) {
      header = buildSettingsHeader(userId);
      host.prepend(header);
    }
    const nav = header.lastElementChild;
    settingsState ??= { route, scroll: 0, slide: null };
    // Both tabs have to be visible while the distance between them is measured.
    if (isNew) markSettingsTab(nav, settingsState.route);
    if (settingsState.route !== route) {
      startSettingsSlide(nav, settingsState.route, route);
      settingsState.route = route;
    }
    markSettingsTab(nav, route);
    header.dataset.route = route;
    playSettingsSlide(nav);
    return header;
  }

  function removeSettingsShell() {
    settingsShell?.remove();
    settingsShell = null;
  }

  function syncUserSettings() {
    const target = settingsLocation();
    if (!target) {
      settingsState = null;
      removeSettingsShell();
      return;
    }
    const page = document.querySelector('.userPreferencesPage:not(.hide)');
    if (page) {
      loadQuickConnectState();
      const header = placeSettingsHeader(page, target);
      removeSettingsShell();
      const box = header.getBoundingClientRect();
      if (box.width) {
        settingsState.box = {
          left: box.left, top: box.top + window.scrollY, width: box.width,
          height: header.nextElementSibling?.getBoundingClientRect().height || 0
        };
      }
      return;
    }
    if (!settingsState?.box) return;
    if (!settingsShell) {
      const { left, top, width, height } = settingsState.box;
      settingsShell = document.createElement('div');
      settingsShell.className = SETTINGS_SHELL;
      Object.assign(settingsShell.style, { left: `${left}px`, top: `${top}px`, width: `${width}px` });
      const panel = document.createElement('div');
      panel.style.height = `${Math.min(height, window.innerHeight)}px`;
      settingsShell.append(panel);
      document.body.append(settingsShell);
    }
    placeSettingsHeader(settingsShell, target);
  }

  const DASHBOARD_ROUTE = /^\/?(dashboard|configurationpage|addplugin|plugins|users|libraries|scheduledtasks|networking|playback|logs|apikeys|devices|activity|branding|server|metadata|dlna|livetvsetup|encodingsettings|wizard)\b/i;

  function isDashboardView() {
    if (document.body?.classList.contains('dashboardDocument')) return true;
    const route = location.hash.replace(/^#!?/, '').split('?')[0];
    return DASHBOARD_ROUTE.test(route);
  }

  function syncDashboardBypass() {
    style.disabled = isDashboardView();
  }

  let timer;
  let busTimer;
  const AUTH_IDS = new Set(['loginPage', 'selectServerPage', 'forgotPasswordPage', 'forgotPasswordPinPage']);
  const NOISE_SELECTOR = '.itemsContainer, .card, .cardBox, .cardScalable, .cardImageContainer, .mistral-ambient, .mistral-spotlight, .mistral-seasons, .mistral-extras, .mistral-specs, .mistral-select';
  const HIDE_TOPBAR_SELECTOR = `:is(#searchPage, .userPreferencesPage):not(.hide), .${SETTINGS_SHELL}`;

  const listeners = { route: new Set(), dom: new Set() };
  function emit(type, detail) {
    const set = listeners[type];
    if (!set || !set.size) return;
    for (const fn of [...set]) {
      try { fn(detail); } catch {}
    }
  }

  let lastView = '';
  let lastHideTopbarPage = false;
  let lastSpotlightActive = false;

  function syncViewState() {
    const body = document.body;
    if (!body) return;
    let view = '';
    if (document.querySelector(':is(#moviesPage, #tvshowsPage, #tvRecommendedPage):not(.hide)')) {
      view = 'library';
    } else if (document.querySelector('#itemDetailPage:not(.hide)')) {
      view = 'detail';
    } else if (document.querySelector('#favoritesTab.is-active')) {
      view = 'favorites';
    } else if (document.querySelector('#homeTab.is-active')) {
      view = 'home';
    } else if (document.querySelector('#searchPage:not(.hide)')) {
      view = 'search';
    }
    if (view !== lastView) {
      lastView = view;
      if (view) body.dataset.mistralView = view;
      else delete body.dataset.mistralView;
    }
    const hideTopbar = Boolean(document.querySelector(HIDE_TOPBAR_SELECTOR));
    if (hideTopbar !== lastHideTopbarPage) {
      lastHideTopbarPage = hideTopbar;
      body.toggleAttribute('data-mistral-hide-topbar-page', hideTopbar);
    }
    const hasSpotlight = view === 'home' && Boolean(document.querySelector('#homeTab.is-active > .mistral-spotlight'));
    if (hasSpotlight !== lastSpotlightActive) {
      lastSpotlightActive = hasSpotlight;
      body.toggleAttribute('data-mistral-spotlight-active', hasSpotlight);
    }
  }

  function run() {
    timer = undefined;
    syncDashboardBypass();
    syncViewState();
    syncAuthBrand();
    syncUserSettings();
  }
  function schedule(immediate = false) {
    if (immediate) {
      clearTimeout(timer);
      timer = undefined;
      requestAnimationFrame(run);
      return;
    }
    if (timer === undefined) timer = setTimeout(run, 100);
  }
  function scheduleBusDom() {
    if (busTimer !== undefined) return;
    busTimer = setTimeout(() => {
      busTimer = undefined;
      syncViewState();
      syncUserSettings();
      emit('dom', { hash: location.hash });
    }, 80);
  }

  window.MistralBus = {
    version: 1,
    on(type, fn) {
      if (listeners[type] && typeof fn === 'function') listeners[type].add(fn);
      return () => listeners[type]?.delete(fn);
    },
    off(type, fn) {
      listeners[type]?.delete(fn);
    },
    notify() {
      syncViewState();
      scheduleBusDom();
    }
  };

  const bodyObserver = new MutationObserver(() => {
    schedule(true);
    scheduleBusDom();
  });
  if (document.body) bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  const pageObserver = new MutationObserver(records => {
    const signedIn = Boolean(window.ApiClient?.getCurrentUserId?.());
    let shouldNotifyDom = false;
    let shouldCheckAuth = false;
    // Runs before the browser paints, so a new settings page never shows without its header.
    if (settingsState || document.querySelector('.userPreferencesPage')) syncUserSettings();
    for (const record of records) {
      const target = record.target;
      if (record.type === 'attributes') {
        if (AUTH_IDS.has(target.id) || target.matches('.standalonePage:not(.wizardPage)')) shouldCheckAuth = true;
        if (record.attributeName === 'data-mistral-taskbar' || target.id === 'indexPage' || target.id === 'homeTab' || target.id === 'itemDetailPage' || target.id === 'moviesPage' || target.id === 'tvshowsPage' || target.id === 'tvRecommendedPage' || target.id === 'searchPage' || target.id === 'favoritesTab' || target.classList.contains('userPreferencesPage')) {
          shouldNotifyDom = true;
        }
      } else if (record.addedNodes.length || record.removedNodes.length) {
        if (!target.closest?.(NOISE_SELECTOR)) {
          shouldNotifyDom = true;
          if (!signedIn && record.addedNodes.length) {
            for (const node of record.addedNodes) {
              if (node instanceof Element && (AUTH_IDS.has(node.id) || node.matches('.standalonePage:not(.wizardPage)') || node.querySelector?.('#loginPage, #selectServerPage, #forgotPasswordPage, #forgotPasswordPinPage, .standalonePage:not(.wizardPage)'))) {
                shouldCheckAuth = true;
                break;
              }
            }
          }
        }
      }
      if (shouldNotifyDom && (signedIn || shouldCheckAuth)) break;
    }
    if (shouldCheckAuth) schedule(false);
    if (shouldNotifyDom) scheduleBusDom();
  });
  pageObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'hidden', 'data-mistral-taskbar']
  });

  function onRoute() {
    syncUserSettings();
    schedule(true);
    clearTimeout(busTimer);
    busTimer = undefined;
    requestAnimationFrame(() => {
      syncViewState();
      emit('route', { hash: location.hash });
    });
  }
  window.addEventListener('hashchange', onRoute);
  window.addEventListener('popstate', onRoute);
  syncDashboardBypass();
  syncViewState();
  schedule(true);
})();
