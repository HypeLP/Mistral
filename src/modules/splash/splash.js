(() => {
  'use strict';

  // Runs synchronously in <head>, before Jellyfin's own bundles, so its banner is never painted.
  if (window.MistralSplash) return;

  const LOGO_URI = '__MISTRAL_LOGO_URI__';
  const STORAGE_KEY = 'mistral:splash';
  const MIN_VISIBLE_MS = 500;
  const EMPTY_APP_TIMEOUT_MS = 6000;
  const HEADER_TIMEOUT_MS = 1500;
  const FADE_MS = 420;
  const GLOWS = ['mistral', 'white', 'gold', 'blue', 'violet', 'off'];
  const DEFAULTS = {
    splashStyle: 'mistral',
    splashGlow: 'mistral',
    splashLogo: 'mistral',
    splashLogoUrl: '',
    splashText: 'Mistral'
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
      splashText: typeof value.splashText === 'string' ? value.splashText.trim().slice(0, 40) : DEFAULTS.splashText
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
  let emptyTimer;
  let headerTimer;
  let leaving = false;

  function leave() {
    if (leaving) return;
    leaving = true;
    clearTimeout(emptyTimer);
    clearTimeout(headerTimer);
    observer.disconnect();
    setTimeout(() => {
      overlay.classList.add('mistral-splash--leaving');
      setTimeout(() => {
        overlay.remove();
        root.removeAttribute('data-mistral-splash');
      }, FADE_MS);
    }, Math.max(0, MIN_VISIBLE_MS - (performance.now() - started)));
  }

  // Navigation rebuilds Jellyfin's header right after the page appears. Keep that covered.
  function headerPending() {
    return Boolean(document.getElementById('mistral-navigation-styles') &&
      window.ApiClient?.getCurrentUserId?.() &&
      document.querySelector('header.MuiAppBar-root') &&
      !document.querySelector('[data-mistral-taskbar]'));
  }

  function check() {
    if (!document.body) return;
    if (!overlay.isConnected) document.body.prepend(overlay);
    if (document.readyState === 'loading' || document.querySelector('.splashLogo')) return;
    if (document.querySelector('.page:not(.hide), [data-role="page"]:not(.hide)')) {
      if (headerPending()) headerTimer ??= setTimeout(leave, HEADER_TIMEOUT_MS);
      else leave();
      return;
    }
    // Never cover an app that started without showing a page we recognize.
    emptyTimer ??= setTimeout(leave, EMPTY_APP_TIMEOUT_MS);
  }

  const observer = new MutationObserver(check);
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-mistral-taskbar'] });
  document.addEventListener('DOMContentLoaded', check, { once: true });
})();
