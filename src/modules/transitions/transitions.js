(() => {
  'use strict';

  if (window.MistralTransitions) return;

  const style = document.createElement('style');
  style.id = 'mistral-transitions-styles';
  style.textContent = '__MISTRAL_TRANSITIONS_STYLES__';
  document.head.append(style);

  const root = document.documentElement;
  const STORE_KEY = 'mistral:placeholders';
  const EASE = 'cubic-bezier(.22, .8, .24, 1)';
  const FLIGHT_MS = 460;
  const RETURN_MS = 380;
  const CLICK_VALID_MS = 1500;
  const DETAIL_TIMEOUT_MS = 12000;
  const LIST_TIMEOUT_MS = 6000;
  const CINEMA_TYPES = ['Movie', 'Series', 'Season', 'Episode', 'Person'];
  const LIBRARY_CARD = ':is([data-type="CollectionFolder"], [data-type="UserView"])';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let lastHash = location.hash;
  let clicked = null;
  let detail = null;
  let list = null;
  let flight = null;
  let shownPage = null;
  let arrived = null;
  let leaving = null;
  let arriveTimer;
  let listTimer;

  /* ---------- helpers ---------- */

  function el(name, ...children) {
    const node = document.createElement('div');
    node.className = name;
    node.append(...children);
    return node;
  }

  const bone = name => el(`mistral-skeleton mistral-placeholder__${name}`);
  const visible = rect => rect.width > 1 && rect.height > 1 && rect.bottom > 0 && rect.right > 0 &&
    rect.top < innerHeight && rect.left < innerWidth;

  function parseHash(hash = location.hash) {
    const [route, query] = hash.replace(/^#!?\/?/, '').split('?');
    return { route: route.toLowerCase(), params: new URLSearchParams(query) };
  }

  function motionEnabled() {
    if (reducedMotion.matches || root.classList.contains('layout-tv')) return false;
    try {
      const api = window.ApiClient;
      const saved = JSON.parse(localStorage.getItem(`mistral:settings:${api.serverId()}:${api.getCurrentUserId()}`) || 'null');
      return saved?.pageTransitions !== false;
    } catch {
      return true;
    }
  }

  function remembered() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || {}; } catch { return {}; }
  }
  function remember(key, value) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...remembered(), [key]: value })); } catch {}
  }

  function detailPage() {
    return document.querySelector('#itemDetailPage:not(.hide)');
  }

  const pageTop = page => Math.min(200, Math.max(0, Math.round(page.getBoundingClientRect().top + scrollY)));

  function detailArt(page = detailPage()) {
    return page?.querySelector('.detailPagePrimaryContainer > .detailImageContainer:not(.hide) .cardScalable') || null;
  }

  function imageOf(node) {
    for (const candidate of [node, ...node.querySelectorAll('.cardImageContainer, img')]) {
      if (candidate instanceof HTMLImageElement) {
        if (candidate.complete && candidate.naturalWidth && !/logo/i.test(candidate.className)) return candidate.currentSrc || candidate.src;
      } else {
        const match = /^url\("(.+)"\)$/.exec(candidate.style?.backgroundImage || '');
        if (match) return match[1];
      }
    }
    return '';
  }

  function arrive(kind) {
    if (!motionEnabled()) return;
    clearTimeout(arriveTimer);
    root.setAttribute('data-mistral-arrive', kind);
    arriveTimer = setTimeout(() => root.removeAttribute('data-mistral-arrive'), 650);
  }

  function showLayer(layer) {
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
    root.setAttribute('data-mistral-placeholder', '');
  }

  function dropLayer(layer) {
    if (!layer?.isConnected || layer.hasAttribute('data-leaving')) return;
    layer.setAttribute('data-leaving', '');
    setTimeout(() => layer.remove(), 200);
    if (!document.querySelector('.mistral-placeholder:not([data-leaving])')) root.removeAttribute('data-mistral-placeholder');
  }

  /* ---------- flying poster ---------- */

  function endFlight(fade = 0) {
    const current = flight;
    if (!current) return;
    flight = null;
    root.removeAttribute('data-mistral-landing');
    if (current.card) current.card.style.opacity = '';
    if (!fade) { current.node.remove(); return; }
    current.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' });
    setTimeout(() => current.node.remove(), fade);
  }

  function startFlight(id, image, rect, radius) {
    endFlight();
    const node = el('mistral-flight');
    node.setAttribute('aria-hidden', 'true');
    node.style.backgroundImage = `url("${image.replace(/["\\\n]/g, encodeURIComponent)}")`;
    node.style.borderRadius = radius;
    flight = { id, node, target: null, landed: false };
    place(rect);
    document.body.append(node);
  }

  function place(rect) {
    const { node } = flight;
    node.style.width = `${rect.width}px`;
    node.style.height = `${rect.height}px`;
    node.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
  }

  // Always continues from where the poster is on screen, so a corrected target causes no jump.
  function flyTo(rect, duration) {
    const current = flight;
    const last = current.target;
    if (last && Math.abs(last.left - rect.left) < 1 && Math.abs(last.top - rect.top) < 1 && Math.abs(last.width - rect.width) < 1) return;
    const from = current.node.getBoundingClientRect();
    current.animation?.cancel();
    current.target = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    current.landed = false;
    place(rect);
    current.animation = current.node.animate([
      { transform: `translate(${from.left}px, ${from.top}px) scale(${from.width / rect.width}, ${from.height / rect.height})` },
      { transform: `translate(${rect.left}px, ${rect.top}px)` }
    ], { duration, easing: EASE });
    const animation = current.animation;
    animation.onfinish = () => { if (flight === current && current.animation === animation) current.landed = true; };
  }

  // A landed poster is fixed to the screen and would not follow the page.
  addEventListener('scroll', () => {
    if (flight && flight.landed) endFlight();
    queuePoster();
  }, { passive: true, capture: true });

  /* ---------- detail page ---------- */

  function sourceOf(target) {
    if (!(target instanceof Element)) return null;
    const node = target.closest('.card[data-id]') || target.closest('a[href*="#/details?"]');
    if (!node || node.closest('.mistral-placeholder')) return null;
    const id = node.dataset.id || parseHash(node.hash).params.get('id');
    if (!id) return null;
    const art = node.matches('.card')
      ? node.querySelector('.cardScalable')
      : node.querySelector('[class*="__art"], [class*="__poster"]') || (node.querySelector('img') && node);
    const image = art ? imageOf(art) : '';
    const rect = art?.getBoundingClientRect();
    return {
      id, time: performance.now(), image,
      type: node.dataset.type || (node.matches('.mistral-seasons__episode') ? 'Episode' : ''),
      rect: image && visible(rect) ? rect : null,
      radius: art ? getComputedStyle(art).borderRadius : ''
    };
  }

  function buildDetail(type) {
    const shape = type === 'Episode' ? 'landscape' : 'portrait';
    const art = bone('art');
    const copy = el('mistral-placeholder__copy',
      bone('title'), bone('meta'), bone('line'), bone('line'), bone('line mistral-placeholder__line--short'),
      el('mistral-placeholder__actions', bone('button'), bone('button'), bone('button')));
    const grid = el('mistral-placeholder__detail', copy, art);
    grid.dataset.shape = shape;
    const layer = el('mistral-placeholder mistral-placeholder--detail', grid);
    if (!window.MistralSeasons || (type && !CINEMA_TYPES.includes(type))) layer.classList.add('mistral-placeholder--classic');
    layer.style.top = `${remembered().detailTop || 0}px`;
    return { layer, art };
  }

  function startDetail(id) {
    stopDetail();
    stopList();
    const source = clicked?.id === id && performance.now() - clicked.time < CLICK_VALID_MS ? clicked : null;
    clicked = null;
    arrived = null;
    leaving = null;
    endFlight();
    detail = { id, source, start: performance.now(), previous: shownPage, top: remembered().detailTop };
    shownPage = null;
    requestAnimationFrame(tickDetail);
    tickDetail();
  }

  function stopDetail() {
    if (!detail) return;
    dropLayer(detail.layer);
    detail = null;
  }

  function detailReady(page) {
    return Boolean(page && page !== detail.previous && !page.hasAttribute('data-mistral-detail-pending') &&
      page.querySelector('.nameContainer .itemName')?.textContent.trim());
  }

  function tickDetail() {
    const current = detail;
    if (!current) return;
    const page = detailPage();
    const elapsed = performance.now() - current.start;
    if (detailReady(page)) {
      finishDetail(page);
      return;
    }
    if (elapsed > DETAIL_TIMEOUT_MS || (page && page === current.previous && elapsed > CLICK_VALID_MS)) {
      stopDetail();
      endFlight(160);
      return;
    }
    // The page left behind can still be there for a moment.
    if (!current.layer && (!page || page !== current.previous)) {
      const { layer, art } = buildDetail(current.source?.type);
      current.layer = layer;
      current.art = art;
      showLayer(layer);
      const slot = art.getBoundingClientRect();
      const { source } = current;
      if (source?.rect && motionEnabled() && visible(slot) &&
        Math.abs(source.rect.width / source.rect.height / (slot.width / slot.height) - 1) < .12) {
        startFlight(current.id, source.image, source.rect, source.radius);
        layer.setAttribute('data-flight', '');
        flyTo(slot, FLIGHT_MS);
      }
    }
    // Only the first visit has to find out how far the header pushes the page down.
    if (current.layer && page && page !== current.previous && current.top === undefined) {
      const top = pageTop(page);
      if (top !== current.measured) {
        current.measured = top;
        current.layer.style.top = `${top}px`;
        if (flight?.id === current.id) flyTo(current.art.getBoundingClientRect(), Math.max(200, FLIGHT_MS - elapsed));
      }
    }
    requestAnimationFrame(() => { if (detail === current) tickDetail(); });
  }

  function finishDetail(page) {
    const { id, layer } = detail;
    const top = pageTop(page);
    if (remembered().detailTop !== top) remember('detailTop', top);
    shownPage = page;
    arrived = id;
    detail = null;
    // The poster's own image follows the text by a moment.
    setTimeout(() => { if (arrived === id) rememberPoster(); }, 900);
    if (!layer) return;
    dropLayer(layer);
    arrive('detail');
    if (flight?.id === id) land(flight, page, performance.now());
  }

  // Follows the real poster until its image is there, then hands over.
  function land(current, page, start) {
    if (flight !== current) return;
    const art = detailArt(page);
    const rect = art?.getBoundingClientRect();
    const elapsed = performance.now() - start;
    if (!page.isConnected || page.classList.contains('hide') || elapsed > 2500) { endFlight(160); return; }
    if (rect && visible(rect)) {
      root.setAttribute('data-mistral-landing', '');
      flyTo(rect, current.landed ? 220 : Math.max(220, FLIGHT_MS - elapsed));
      const image = imageOf(art);
      if (image && !current.loading) {
        current.loading = true;
        const probe = new Image();
        probe.onload = probe.onerror = () => { current.loaded = true; };
        probe.src = image;
      }
      if (current.loaded && current.landed) { endFlight(140); return; }
    } else if (elapsed > 500) {
      endFlight(160);
      return;
    }
    requestAnimationFrame(() => land(current, page, start));
  }

  // Jellyfin hides the page before the new address can be noticed, so the poster is recorded beforehand.
  function rememberPoster() {
    const art = arrived && !detail && detailArt();
    const image = art && imageOf(art);
    if (!image) return;
    const rect = art.getBoundingClientRect();
    leaving = visible(rect) ? { id: arrived, image, rect, radius: getComputedStyle(art).borderRadius } : null;
  }
  let posterFrame;
  function queuePoster() {
    if (!arrived) return;
    posterFrame ??= requestAnimationFrame(() => { posterFrame = undefined; rememberPoster(); });
  }

  // Toolbars above a list can still move it while the poster is on its way.
  function follow(current, scalable, start) {
    if (flight !== current) return;
    const elapsed = performance.now() - start;
    const rect = scalable.getBoundingClientRect();
    if (!scalable.isConnected || !visible(rect) || elapsed > 1500) { endFlight(120); return; }
    flyTo(rect, Math.max(160, RETURN_MS - elapsed));
    if (current.landed) { endFlight(); return; }
    requestAnimationFrame(() => follow(current, scalable, start));
  }

  // Going back: the poster returns to its card if that card is on screen.
  function startReturn() {
    const poster = leaving;
    leaving = null;
    arrived = null;
    shownPage = null;
    // Someone who goes back before the page has loaded still has a poster in the air.
    if (!poster || !motionEnabled()) { endFlight(120); return; }
    const { id, rect } = poster;
    startFlight(id, poster.image, rect, poster.radius);
    const current = flight;
    const start = performance.now();
    let seen;
    (function find() {
      if (flight !== current) return;
      const card = [...document.querySelectorAll('.page:not(.hide):not(#itemDetailPage) .card[data-id]')]
        .find(node => node.dataset.id === id && node.offsetParent);
      const scalable = card?.querySelector('.cardScalable');
      const target = scalable?.getBoundingClientRect();
      const fits = target && visible(target) && Math.abs(target.width / target.height / (rect.width / rect.height) - 1) < .12;
      // Wait for one unchanged frame, because the scroll position is restored late.
      if (fits && seen && Math.abs(seen.top - target.top) < 1 && Math.abs(seen.left - target.left) < 1) {
        current.card = scalable;
        scalable.style.opacity = '0';
        current.node.style.borderRadius = getComputedStyle(scalable).borderRadius;
        follow(current, scalable, performance.now());
        return;
      }
      seen = fits ? target : null;
      if (performance.now() - start > 320) { endFlight(160); return; }
      requestAnimationFrame(find);
    })();
  }

  /* ---------- lists and shelves ---------- */

  const spinning = () => Boolean(document.querySelector('.docspinner.mdlSpinnerActive'));

  // Returns where cards are missing at the moment, or null.
  function findLoading() {
    if (document.body.classList.contains('dashboardDocument')) return null;
    const page = document.querySelector('.page:not(.hide):not(#itemDetailPage)');
    if (!page) return null;
    if (page.id === 'indexPage') {
      const tab = page.querySelector('.tabContent.is-active');
      const host = tab?.querySelector(':scope > .sections');
      if (!host) return null;
      const key = tab.id === 'favoritesTab' ? 'favorites' : 'home';
      if (host.querySelector(`.verticalSection:not(.hide) .card:not(${LIBRARY_CARD})`)) return null;
      return { kind: 'shelves', host, key };
    }
    if (!spinning() || page.querySelector('.itemsContainer > *, .noItemsMessage:not(.hide), .listItem, table')) return null;
    const key = parseHash().route.replace(/\.html$/, '');
    const container = [...page.querySelectorAll('.itemsContainer')].find(node => node.offsetParent && node.clientWidth);
    if (container) return { kind: 'grid', host: container, key };
    const body = page.querySelector(':scope > .padded-bottom-page');
    return body && /^(?:movies|tv|music|livetv|homevideos|collections|boxsets|books|musicvideos|mixed|playlists)/.test(key)
      ? { kind: 'grid', host: body, key, below: true } : null;
  }

  function firstCard(host, kind) {
    return [...host.querySelectorAll(kind === 'shelves'
      ? `.verticalSection:not(.hide) .card:not(${LIBRARY_CARD})` : '.itemsContainer > .card')].find(node => node.offsetWidth) || null;
  }

  function buildList(found) {
    const size = remembered()[found.key];
    const fragment = [];
    const cards = count => Array.from({ length: count }, () =>
      el('mistral-placeholder__card', bone('poster'), bone('caption')));
    if (found.kind === 'shelves') {
      for (let i = 0; i < 2; i++) fragment.push(el('mistral-placeholder__shelf', bone('heading'), el('mistral-placeholder__grid', ...cards(12))));
    } else {
      fragment.push(el('mistral-placeholder__grid', ...cards(40)));
    }
    const layer = el(`mistral-placeholder mistral-placeholder--${found.kind}`, ...fragment);
    if (size?.width) {
      layer.style.setProperty('--placeholder-card', `${size.width}px`);
      layer.style.setProperty('--placeholder-ratio', String(size.ratio));
      layer.style.setProperty('--placeholder-gap', `${size.gap}px`);
    }
    return layer;
  }

  function alignList() {
    const { host, layer, key, below } = list;
    const box = host.getBoundingClientRect();
    const size = remembered()[key];
    const css = getComputedStyle(host);
    let edge = parseFloat(css.paddingLeft) || 0;
    if (size?.inset !== undefined) edge = size.inset;
    else if (list.kind === 'shelves') edge += Math.min(80, Math.max(22, innerWidth * .04));
    else if (edge < 12) edge += Math.max(12, innerWidth * .033);
    const top = (below ? box.top + (size?.offset ?? 86) : box.top) + scrollY;
    layer.style.top = `${top}px`;
    layer.style.left = `${box.left + edge}px`;
    layer.style.right = `${Math.max(0, root.clientWidth - box.right) + (list.kind === 'grid' ? edge : 0)}px`;
    layer.style.height = `${Math.max(0, innerHeight + scrollY - top)}px`;
  }

  function measure({ host, kind, key, below }) {
    const card = firstCard(host, kind);
    const art = card?.querySelector('.cardScalable')?.getBoundingClientRect();
    if (!art?.width || !art.height) return;
    const next = card.nextElementSibling?.querySelector('.cardScalable')?.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    const round = value => Math.round(value * 100) / 100;
    remember(key, {
      width: round(art.width), ratio: round(art.width / art.height),
      gap: next && next.left > art.right ? round(next.left - art.right) : 16,
      inset: Math.max(0, round(art.left - box.left)),
      ...(below ? { offset: Math.max(0, round(art.top - box.top)) } : {})
    });
  }

  function stopList(content = false) {
    if (!list) return;
    const current = list;
    list = null;
    dropLayer(current.layer);
    if (content) {
      if (current.layer) arrive('cards');
      requestAnimationFrame(() => { if (current.host.isConnected) measure(current); });
    }
  }

  function tickList() {
    const current = list;
    if (!current) return;
    const found = current.host.isConnected ? findLoading() : null;
    if (!found || found.host !== current.host) {
      stopList(Boolean(current.host.isConnected && firstCard(current.host, current.kind)));
      if (found) syncList();
      return;
    }
    if (performance.now() - current.start > LIST_TIMEOUT_MS) {
      // Nothing to show here. Shelves then stay without a placeholder until they have content.
      if (current.kind === 'shelves') remember(current.key, { empty: true });
      current.host.setAttribute('data-mistral-loaded', '');
      stopList();
      return;
    }
    if (current.layer) alignList();
    else if (!current.quiet) {
      current.layer = buildList(current);
      showLayer(current.layer);
      alignList();
    }
    requestAnimationFrame(() => { if (list === current) tickList(); });
  }

  function syncList() {
    listTimer = undefined;
    if (list || detail) return;
    const found = findLoading();
    if (!found || found.host.hasAttribute('data-mistral-loaded')) return;
    list = { ...found, start: performance.now(), quiet: found.kind === 'shelves' && remembered()[found.key]?.empty === true };
    tickList();
  }

  /* ---------- routing ---------- */

  function onRoute() {
    if (location.hash === lastHash) return;
    const before = parseHash(lastHash);
    lastHash = location.hash;
    const now = parseHash();
    if (now.route === 'details' && now.params.get('id')) {
      startDetail(now.params.get('id'));
      return;
    }
    stopDetail();
    stopList();
    if (before.route === 'details' && now.route !== 'video') startReturn();
    else { endFlight(); shownPage = null; arrived = null; leaving = null; }
    queueList();
  }

  function queueList() {
    listTimer ??= setTimeout(syncList, 30);
  }

  // Links inside Jellyfin change the address without an event. Watch it for a moment after a click.
  function onClick(event) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    clicked = sourceOf(event.target);
    rememberPoster();
    const start = performance.now();
    (function watch() {
      if (location.hash !== lastHash) { onRoute(); return; }
      if (performance.now() - start < CLICK_VALID_MS) requestAnimationFrame(watch);
    })();
  }

  document.addEventListener('click', onClick, true);
  addEventListener('hashchange', onRoute);
  addEventListener('resize', queuePoster);
  window.navigation?.addEventListener('navigate', rememberPoster);
  addEventListener('popstate', onRoute);

  const onDom = () => { onRoute(); queueList(); };
  const bus = window.MistralBus;
  if (bus) {
    bus.on('dom', onDom);
    bus.on('route', onDom);
  } else {
    let timer;
    new MutationObserver(() => {
      timer ??= setTimeout(() => { timer = undefined; onDom(); }, 80);
    }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  window.MistralTransitions = { version: 1 };
  if (parseHash().route === 'details' && parseHash().params.get('id')) startDetail(parseHash().params.get('id'));
  else queueList();
})();
