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

  function syncUserSettings() {
    const page = document.querySelector('.userPreferencesPage:not(.hide)');
    if (!page) return;
    const [path, query] = location.hash.replace(/^#!?\/?/, '').split('?');
    const route = path.toLowerCase();
    if (!SETTINGS_TABS.some(([id]) => id === route)) return;
    const userId = new URLSearchParams(query).get('userId') || window.ApiClient?.getCurrentUserId?.() || '';
    const key = `${route}|${userId}`;
    let header = page.querySelector(':scope > .mistral-user-settings');
    if (header?.dataset.key === key) return;
    header?.remove();
    loadQuickConnectState();

    header = document.createElement('div');
    header.className = 'mistral-user-settings';
    header.dataset.key = key;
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
      if (id === route) link.setAttribute('aria-current', 'page');
      else if (id === 'quickconnect') link.hidden = !quickConnectEnabled;
      else if (id === 'mypreferencescontrols') link.hidden = document.documentElement.classList.contains('layout-mobile');
      nav.append(link);
    }
    header.append(title, nav);
    page.prepend(header);
    const active = nav.querySelector('[aria-current]');
    nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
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
  const HIDE_TOPBAR_SELECTOR = ':is(#searchPage, .userPreferencesPage):not(.hide)';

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
