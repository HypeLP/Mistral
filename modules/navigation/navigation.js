(() => {
  const styles = '__MISTRAL_NAVIGATION_STYLES__';
  const styleId = 'mistral-navigation-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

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
    toolbar.append(brand, home, favorites);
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
    }
    return { dispose, refresh: scheduleSelection };
  }

  let attached;
  let frame;
  const wideHeader = matchMedia('(min-width: 1000px) and (min-height: 500px)');
  function sync() {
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
