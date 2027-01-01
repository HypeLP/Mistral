(() => {
  'use strict';

  // Runs synchronously in <head>, before Jellyfin's own bundles, so its banner is never painted.
  if (window.MistralSplash) return;

  const LOGO_URI = '__MISTRAL_LOGO_URI__';
  const STORAGE_KEY = 'mistral:splash';
  const MIN_VISIBLE_MS = 500;
  const EMPTY_APP_TIMEOUT_MS = 6000;
  const HEADER_TIMEOUT_MS = 1500;
  const CONTENT_TIMEOUT_MS = 12000;
  const QUIET_MS = 320;
  const LEAVE_MS = 900;
  const SPINNERS = ['ring', 'line', 'off'];
  const GLOWS = ['mistral', 'white', 'gold', 'blue', 'violet', 'off'];
  const DEFAULTS = {
    splashStyle: 'mistral',
    splashGlow: 'mistral',
    splashLogo: 'mistral',
    splashLogoUrl: '',
    splashText: 'Mistral',
    splashSpinner: 'ring'
  };

  // The server adds own=1 when an admin has set a splash screen or styled .splashLogo in Custom CSS.
  let own = false;
  try { own = new URL(document.currentScript.src).searchParams.get('own') === '1'; } catch {}

  function normalize(raw) {
    const value = raw && typeof raw === 'object' ? raw : {};
    const url = typeof value.splashLogoUrl === 'string' ? value.splashLogoUrl.trim() : '';
    return {
      splashStyle: value.splashStyle === 'jellyfin' ? 'jellyfin' : DEFAULTS.splashStyle,
      splashGlow: GLOWS.includes(value.splashGlow) ? value.splashGlow : DEFAULTS.splashGlow,
      splashLogo: value.splashLogo === 'custom' ? 'custom' : DEFAULTS.splashLogo,
      splashLogoUrl: url.length <= 500 && /^(?:https?:\/\/|\/(?!\/))/i.test(url) ? url : '',
      splashText: typeof value.splashText === 'string' ? value.splashText.trim().slice(0, 40) : DEFAULTS.splashText,
      splashSpinner: SPINNERS.includes(value.splashSpinner) ? value.splashSpinner : DEFAULTS.splashSpinner
    };
  }

  function load() {
    try { return normalize(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')); } catch { return normalize(); }
  }

  // Personal settings are keyed by user, who is unknown this early. Keep a copy per browser.
  function remember(settings) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalize(settings))); } catch {}
  }

  function render(raw) {
    const settings = normalize(raw);
    const host = document.createElement('div');
    host.className = 'mistral-splash';
    host.dataset.glow = settings.splashGlow;
    host.setAttribute('aria-hidden', 'true');
    const glow = document.createElement('div');
    glow.className = 'mistral-splash__glow';
    const brand = document.createElement('div');
    brand.className = 'mistral-splash__brand';
    const img = document.createElement('img');
    img.className = 'mistral-splash__logo';
    img.alt = '';
    if (settings.splashLogo === 'custom' && settings.splashLogoUrl) {
      img.addEventListener('error', () => { img.src = LOGO_URI; }, { once: true });
      img.src = settings.splashLogoUrl;
    } else {
      img.src = LOGO_URI;
    }
    brand.append(img);
    if (settings.splashText) {
      const text = document.createElement('span');
      text.className = 'mistral-splash__text';
      text.textContent = settings.splashText;
      brand.append(text);
    }
    if (settings.splashSpinner !== 'off') {
      const spinner = document.createElement('span');
      spinner.className = `mistral-splash__spinner mistral-splash__spinner--${settings.splashSpinner}`;
      brand.append(spinner);
    }
    host.append(glow, brand);
    return host;
  }

  window.MistralSplash = { own, defaults: { ...DEFAULTS }, normalize, remember, render };

  const style = document.createElement('style');
  style.id = 'mistral-splash-styles';
  style.textContent = '__MISTRAL_SPLASH_STYLES__';
  document.head.append(style);

  const settings = load();
  if (own || settings.splashStyle === 'jellyfin') return;
  // Loaded too late to replace the banner, for example deferred by an older companion plugin.
  if (document.readyState !== 'loading') return;

  const root = document.documentElement;
  root.setAttribute('data-mistral-splash', '');
  const overlay = render(settings);
  const started = performance.now();
  let pageSince = 0;
  let appSince = 0;
  let quietSince = 0;
  let ticker;
  let leaving = false;

  // Count the data requests behind the first page, so the screen outlasts slow servers too.
  const active = new Set();
  // Mistral's own endpoints only enrich a finished page and can wait on other services.
  const counts = (method, url) => /^get$/i.test(method || 'GET') && !/\/Mistral\//i.test(String(url));
  const nativeFetch = window.fetch;
  const trackedFetch = nativeFetch && function (input, init) {
    const result = nativeFetch.apply(this, arguments);
    if (!leaving && counts(init?.method || input?.method, input?.url || input)) {
      const token = {};
      active.add(token);
      const done = () => active.delete(token);
      result.then(done, done);
    }
    return result;
  };
  if (trackedFetch) window.fetch = trackedFetch;
  const xhr = window.XMLHttpRequest.prototype;
  const nativeOpen = xhr.open;
  const trackedOpen = function (method, url) {
    if (!leaving && counts(method, url)) {
      this.addEventListener('loadstart', () => active.add(this), { once: true });
      this.addEventListener('loadend', () => active.delete(this), { once: true });
    }
    return nativeOpen.apply(this, arguments);
  };
  xhr.open = trackedOpen;

  // Finished downloads, failed ones included, so a missing poster never holds the screen.
  const finished = new Set();
  let resources;
  try {
    resources = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) finished.add(entry.name);
    });
    resources.observe({ type: 'resource', buffered: true });
  } catch {}

  function inView(node) {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 &&
      box.top < window.innerHeight && box.left < window.innerWidth;
  }

  function imagesPending() {
    for (const node of document.querySelectorAll('.lazy[data-src]')) {
      if (inView(node) && !finished.has(new URL(node.dataset.src, document.baseURI).href)) return true;
    }
    for (const img of document.images) {
      if (!img.complete && !overlay.contains(img) && inView(img)) return true;
    }
    return false;
  }

  // Navigation rebuilds Jellyfin's header right after the page appears. Keep that covered.
  function headerPending() {
    return Boolean(document.getElementById('mistral-navigation-styles') &&
      window.ApiClient?.getCurrentUserId?.() &&
      document.querySelector('header.MuiAppBar-root') &&
      !document.querySelector('[data-mistral-taskbar]'));
  }

  function leave() {
    if (leaving) return;
    leaving = true;
    clearInterval(ticker);
    observer.disconnect();
    resources?.disconnect();
    if (window.fetch === trackedFetch) window.fetch = nativeFetch;
    if (xhr.open === trackedOpen) xhr.open = nativeOpen;
    // Start on a fresh frame, so the animation does not begin with a dropped one.
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('mistral-splash--leaving')));
    setTimeout(() => {
      overlay.remove();
      root.removeAttribute('data-mistral-splash');
    }, LEAVE_MS + 50);
  }

  function tick() {
    if (document.readyState === 'loading' || document.querySelector('.splashLogo')) return;
    const now = performance.now();
    appSince ||= now;
    if (!document.querySelector('.page:not(.hide), [data-role="page"]:not(.hide)')) {
      // Never cover an app that started without showing a page we recognize.
      if (now - appSince > EMPTY_APP_TIMEOUT_MS) leave();
      return;
    }
    pageSince ||= now;
    const waited = now - pageSince;
    const busy = active.size > 0 ||
      (waited < HEADER_TIMEOUT_MS && headerPending()) ||
      document.querySelector('[data-mistral-spotlight-loading], .mdlSpinnerActive') ||
      imagesPending();
    if (busy) quietSince = 0;
    else quietSince ||= now;
    if (waited > CONTENT_TIMEOUT_MS || (quietSince && now - quietSince >= QUIET_MS && now - started >= MIN_VISIBLE_MS)) leave();
  }

  const observer = new MutationObserver(() => {
    if (!document.body) return;
    document.body.prepend(overlay);
    observer.disconnect();
  });
  observer.observe(root, { childList: true });
  ticker = setInterval(tick, 80);
})();
