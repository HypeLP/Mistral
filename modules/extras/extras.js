(() => {
  'use strict';

  window.MistralExtras?.destroy();

  const german = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('de');
  const labels = german ? { heading: 'Extras', all: 'Alle', open: 'Öffnen', filter: 'Extras filtern' } :
    { heading: 'Extras', all: 'All', open: 'Open', filter: 'Filter extras' };
  const groups = new Map([
    ['Trailer', 'Trailer'],
    ['BehindTheScenes', german ? 'Hinter den Kulissen' : 'Behind the scenes'],
    ['Interview', 'Interviews'],
    ['DeletedScene', german ? 'Entfernte Szenen' : 'Deleted scenes'],
    ['Featurette', german ? 'Making-ofs' : 'Featurettes'],
    ['Scene', german ? 'Szenen' : 'Scenes'],
    ['Clip', 'Clips'],
    ['Short', german ? 'Kurzfilme' : 'Shorts'],
    ['Sample', german ? 'Ausschnitte' : 'Samples'],
    ['Other', german ? 'Weitere Extras' : 'Other extras']
  ]);
  const paths = {
    extras: 'M4 5h16v14H4zM4 9h16M8 5l3 4m3-4 3 4',
    play: 'm9 5 10 7-10 7z'
  };
  const style = document.createElement('style');
  style.id = 'mistral-extras-styles';
  style.textContent = '__MISTRAL_EXTRAS_STYLES__';
  document.head.append(style);

  let session;
  let scheduled;

  function el(tag, name, text = '') {
    const node = document.createElement(tag);
    node.className = name ? `mistral-extras__${name}` : 'mistral-extras';
    node.textContent = text;
    return node;
  }

  function icon(path) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', path);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1.7');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');
    svg.append(line);
    return svg;
  }

  function runtime(ticks) {
    const seconds = Math.round((ticks ?? 0) / 10000000);
    return seconds > 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '';
  }

  function isLocalVideo(item) {
    return item.Id && item.MediaType === 'Video' && item.ExtraType !== 'ThemeVideo' &&
      !item.IsPlaceHolder && item.LocationType === 'FileSystem';
  }

  function catalogue(trailers, specials) {
    const result = new Map();
    for (const item of trailers.filter(isLocalVideo)) {
      result.set(item.Id, { item, group: 'Trailer' });
    }
    for (const item of specials.filter(isLocalVideo)) {
      if (result.has(item.Id)) continue;
      const group = groups.has(item.ExtraType) ? item.ExtraType : 'Other';
      result.set(item.Id, { item, group });
    }
    return [...result.values()];
  }

  function playNative(active, item, event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !matches(active)) return;
    const bridge = active.page.querySelector('#specialsContent[is="emby-itemscontainer"]');
    if (!bridge) return;

    // Let Jellyfin's own item container handle the play action and device setup.
    // If the host has no compatible handler, the link opens the native details.
    const trigger = document.createElement('button');
    trigger.hidden = true;
    trigger.type = 'button';
    trigger.className = 'itemAction';
    Object.assign(trigger.dataset, {
      action: 'play',
      id: item.Id,
      type: item.Type,
      mediatype: item.MediaType,
      serverid: active.api.serverId()
    });
    bridge.append(trigger);
    try {
      const unhandled = trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      if (!unhandled) event.preventDefault();
    } finally {
      trigger.remove();
    }
  }

  function makeCard(active, { item, group }) {
    const name = item.Name || groups.get(group);
    const row = el('li', 'item');
    row.dataset.group = group;
    const card = el('a', 'card');
    const params = new URLSearchParams({ id: item.Id, serverId: active.api.serverId() });
    card.href = `#/details?${params}`;
    card.setAttribute('aria-label', `${labels.open} ${name}`);
    card.addEventListener('click', event => playNative(active, item, event));

    const art = el('span', 'art');
    art.setAttribute('aria-hidden', 'true');
    const tag = item.ImageTags?.Primary;
    if (tag) {
      const image = el('img', 'image');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = active.api.getImageUrl(item.Id, { type: 'Primary', tag, maxWidth: 400, quality: 80 });
      image.addEventListener('error', () => image.remove(), { once: true });
      art.append(image);
    }
    const play = el('span', 'play');
    play.append(icon(paths.play));
    art.append(play);
    const caption = el('span', 'caption');
    const details = [groups.get(group), runtime(item.RunTimeTicks)].filter(Boolean).join(' · ');
    caption.append(el('strong', 'title', name), el('span', 'meta', details));
    card.append(art, caption);
    row.append(card);
    return row;
  }

  function render(active, entries, replaceSpecials) {
    const panel = el('section');
    panel.id = 'mistral-extras-panel';
    panel.tabIndex = -1;
    panel.setAttribute('aria-label', labels.heading);
    const header = el('div', 'toolbar');
    const filters = el('div', 'filters');
    filters.classList.add('focuscontainer-x');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', labels.filter);
    header.append(el('h2', 'heading', labels.heading), filters);

    const list = el('ul', 'list');
    list.id = 'mistral-extras-items';
    const rows = entries.map(entry => makeCard(active, entry));
    list.append(...rows);
    panel.append(header, list);

    const availableGroups = new Set(entries.map(entry => entry.group));
    if (availableGroups.size > 1) {
      const names = [['all', labels.all], ...[...groups].filter(([group]) => availableGroups.has(group))];
      for (const [group, label] of names) {
        const filter = el('button', 'filter', label);
        filter.type = 'button';
        filter.setAttribute('aria-controls', list.id);
        filter.setAttribute('aria-pressed', String(group === 'all'));
        filter.addEventListener('click', () => {
          for (const other of filters.children) other.setAttribute('aria-pressed', String(other === filter));
          for (const row of rows) row.hidden = group !== 'all' && row.dataset.group !== group;
        });
        filters.append(filter);
      }
    }

    const jump = el('button', 'jump', labels.heading);
    jump.type = 'button';
    jump.setAttribute('aria-controls', panel.id);
    jump.prepend(icon(paths.extras));
    jump.addEventListener('click', () => {
      const bar = document.querySelector('header.MuiAppBar-root, .skinHeader');
      const pinned = bar && ['fixed', 'sticky'].includes(getComputedStyle(bar).position);
      panel.style.scrollMarginBlockStart = `${(pinned ? bar.getBoundingClientRect().height : 0) + 18}px`;
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    });

    const first = active.host.firstElementChild;
    if (first?.classList.contains('mistral-seasons')) first.after(panel);
    else active.host.prepend(panel);
    active.page.querySelector('.mainDetailButtons')?.append(jump);
    active.page.toggleAttribute('data-mistral-extras', replaceSpecials);

    return () => {
      active.page.removeAttribute('data-mistral-extras');
      jump.remove();
      panel.remove();
    };
  }

  function getContext() {
    const [route, query] = location.hash.replace(/^#!?/, '').split('?');
    if (route !== '/details') return null;
    const params = new URLSearchParams(query);
    const id = params.get('id');
    const api = window.ApiClient;
    const user = api?.getCurrentUserId?.();
    if (!user || !id || (params.has('serverId') && params.get('serverId') !== api.serverId())) return null;
    const page = document.querySelector('#itemDetailPage:not(.hide)');
    const host = page?.querySelector('.detailPageSecondaryContainer');
    return host ? { page, host, api, user, id, key: `${api.serverId()}:${user}:${id}` } : null;
  }

  function matches(active) {
    const now = getContext();
    return session === active && now?.key === active.key && now.host === active.host;
  }

  function clear() {
    session?.dispose?.();
    session = undefined;
  }

  async function sync() {
    const context = getContext();
    if (!context) { clear(); return; }
    if (session?.host === context.host && session.key === context.key) return;
    clear();
    const active = session = context;
    try {
      const title = await active.api.getItem(active.user, active.id);
      if (!matches(active) || !['Movie', 'Series', 'Season', 'Episode'].includes(title.Type)) return;
      const [trailers, specials] = await Promise.allSettled([
        active.api.getLocalTrailers(active.user, active.id),
        active.api.getSpecialFeatures(active.user, active.id)
      ]);
      if (!matches(active)) return;
      const nativeSpecials = specials.value ?? [];
      const entries = catalogue(trailers.value ?? [], nativeSpecials);
      const replaceSpecials = nativeSpecials.length > 0 && nativeSpecials.every(isLocalVideo);
      if (entries.length) active.dispose = render(active, entries, replaceSpecials);
    } catch {
      // Keep native extras and playback available when the module cannot load.
    }
  }

  function queue() {
    if (scheduled) return;
    scheduled = setTimeout(() => {
      scheduled = undefined;
      sync();
    }, 65);
  }

  function onRouteChange() {
    if (getContext()?.key !== session?.key) clear();
    queue();
  }

  const bus = window.MistralBus;
  let observer = null;
  let unsubDom = null;
  let unsubRoute = null;
  if (bus) {
    unsubDom = bus.on('dom', () => {
      if (!session && !/^#!?\/details\b/.test(location.hash)) return;
      if (session?.host?.isConnected && !session.page.classList.contains('hide') && location.hash.includes(session.id)) return;
      queue();
    });
    unsubRoute = bus.on('route', onRouteChange);
  } else {
    observer = new MutationObserver(records => {
      if (!session && !/^#!?\/details\b/.test(location.hash)) return;
      if (session?.host?.isConnected && !session.page.classList.contains('hide') && location.hash.includes(session.id)) return;
      if (records.some(record => !record.target.closest?.('.mistral-extras, .mistral-extras__jump, .itemsContainer, .card'))) queue();
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden']
    });
    window.addEventListener('hashchange', onRouteChange);
  }
  window.MistralExtras = {
    destroy() {
      observer?.disconnect();
      unsubDom?.();
      unsubRoute?.();
      window.removeEventListener('hashchange', onRouteChange);
      clearTimeout(scheduled);
      clear();
      style.remove();
      delete window.MistralExtras;
    }
  };
  queue();
})();
