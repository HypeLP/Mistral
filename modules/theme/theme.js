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
    const page = document.querySelector(':is(#loginPage, #selectServerPage, #forgotPasswordPage, #forgotPasswordPinPage):not(.hide)');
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

  const DASHBOARD_ROUTE = /^\/?(dashboard|configurationpage|addplugin|plugins|users|libraries|scheduledtasks|networking|playback|logs|apikeys|devices|activity|branding|server|metadata|dlna|livetvsetup|encodingsettings|wizard)\b/i;

  function isDashboardView() {
    if (document.body?.classList.contains('dashboardDocument')) return true;
    const route = location.hash.replace(/^#!?/, '').split('?')[0];
    return DASHBOARD_ROUTE.test(route);
  }

  let savedSurface = null;
  let savedAccent = null;

  function syncDashboardBypass() {
    const onDash = isDashboardView();
    style.disabled = onDash;
    const root = document.documentElement;
    if (onDash) {
      if (root.dataset.mistralSurface) {
        savedSurface = root.dataset.mistralSurface;
        delete root.dataset.mistralSurface;
      }
      if (root.dataset.mistralAccent) {
        savedAccent = root.dataset.mistralAccent;
        delete root.dataset.mistralAccent;
      }
    } else {
      if (savedSurface && !root.dataset.mistralSurface) root.dataset.mistralSurface = savedSurface;
      if (savedAccent && !root.dataset.mistralAccent) root.dataset.mistralAccent = savedAccent;
    }
  }

  let timer;
  const AUTH_IDS = new Set(['loginPage', 'selectServerPage', 'forgotPasswordPage', 'forgotPasswordPinPage']);
  function run() {
    timer = undefined;
    syncDashboardBypass();
    syncAuthBrand();
  }
  function schedule(immediate = false) {
    if (immediate) {
      clearTimeout(timer);
      timer = undefined;
      requestAnimationFrame(run);
      return;
    }
    if (timer === undefined) timer = setTimeout(run, 120);
  }
  const bodyObserver = new MutationObserver(() => schedule(true));
  if (document.body) bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const pageObserver = new MutationObserver(records => {
    // Once signed in, auth cards are not mounted during normal library/home browsing.
    const signedIn = Boolean(window.ApiClient?.getCurrentUserId?.());
    for (const record of records) {
      if (record.type === 'attributes') {
        if (AUTH_IDS.has(record.target.id)) { schedule(false); return; }
      } else if (!signedIn && record.addedNodes.length) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && (AUTH_IDS.has(node.id) || node.querySelector?.('#loginPage, #selectServerPage, #forgotPasswordPage, #forgotPasswordPinPage'))) {
            schedule(false);
            return;
          }
        }
      }
    }
  });
  pageObserver.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('hashchange', () => schedule(true));
  syncDashboardBypass();
  schedule(true);
})();
