(() => {
  'use strict';

  window.MistralCollections?.destroy();

  const styleId = 'mistral-collections-styles';
  document.getElementById(styleId)?.remove();
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = '__MISTRAL_COLLECTIONS_STYLES__';
  document.head.append(style);

  const locale = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language) ? 'de' : 'en';
  const t = locale === 'de' ? {
    title: 'Sammlungen',
    launch: 'Sammlungen',
    close: 'Schließen',
    back: 'Alle Sammlungen',
    searchPlaceholder: 'Sammlung suchen …',
    filterAll: 'Alle',
    filterProgress: 'In Arbeit',
    filterUnwatched: 'Ungesehen',
    filterDone: 'Abgeschlossen',
    sortName: 'Name (A–Z)',
    sortNewest: 'Neueste',
    sortCount: 'Meiste Titel',
    sortProgress: 'Fortschritt',
    loading: 'Sammlungen werden geladen …',
    loadingItems: 'Titel werden geladen …',
    empty: 'Keine Sammlungen gefunden.',
    emptyFilter: 'Keine Sammlung passt zum aktuellen Filter.',
    error: 'Die Sammlungen konnten nicht geladen werden.',
    retry: 'Erneut versuchen',
    items: n => n === 1 ? '1 Titel' : `${n} Titel`,
    watchedOf: (w, total) => `${w} von ${total} gesehen`,
    collectionsCount: n => n === 1 ? '1 Sammlung' : `${n} Sammlungen`,
    hoursShort: 'Std.',
    minutesShort: 'Min.',
    playNext: name => `Nächsten Teil starten: ${name}`,
    resumeNext: name => `Fortsetzen: ${name}`,
    openInJellyfin: 'In Jellyfin öffnen',
    orderHeading: 'Reihenfolge',
    orderChronological: 'Chronologisch',
    orderDefault: 'Standard',
    watched: 'Gesehen',
    nextUp: 'Als Nächstes',
    inProgress: pct => `${pct} %`,
    completed: 'Komplett',
    partOf: name => `Teil von ${name}`,
    detected: 'Automatisch erkannt',
    ownedOf: (owned, total) => `${owned} von ${total} Teilen vorhanden`,
    missingCount: n => n === 1 ? '1 fehlt' : `${n} fehlen`,
    missing: 'Fehlt',
    upcoming: 'Angekündigt',
    upcomingOn: date => `Ab ${date}`,
    elsewhere: 'In deiner Bibliothek',
    requestMissing: 'Anfragen',
    requestedMissing: 'Angefragt ✓',
    processingMissing: 'In Bearbeitung'
  } : {
    title: 'Collections',
    launch: 'Collections',
    close: 'Close',
    back: 'All collections',
    searchPlaceholder: 'Search collections …',
    filterAll: 'All',
    filterProgress: 'In progress',
    filterUnwatched: 'Unwatched',
    filterDone: 'Completed',
    sortName: 'Name (A–Z)',
    sortNewest: 'Newest',
    sortCount: 'Most titles',
    sortProgress: 'Progress',
    loading: 'Loading collections …',
    loadingItems: 'Loading titles …',
    empty: 'No collections found.',
    emptyFilter: 'No collections match the current filter.',
    error: 'Collections could not be loaded.',
    retry: 'Try again',
    items: n => n === 1 ? '1 title' : `${n} titles`,
    watchedOf: (w, total) => `${w} of ${total} watched`,
    collectionsCount: n => n === 1 ? '1 collection' : `${n} collections`,
    hoursShort: 'h',
    minutesShort: 'min',
    playNext: name => `Play next: ${name}`,
    resumeNext: name => `Resume: ${name}`,
    openInJellyfin: 'Open in Jellyfin',
    orderHeading: 'Order',
    orderChronological: 'Chronological',
    orderDefault: 'Default',
    watched: 'Watched',
    nextUp: 'Up next',
    inProgress: pct => `${pct}%`,
    completed: 'Completed',
    partOf: name => `Part of ${name}`,
    detected: 'Detected automatically',
    ownedOf: (owned, total) => `${owned} of ${total} parts available`,
    missingCount: n => `${n} missing`,
    missing: 'Missing',
    upcoming: 'Announced',
    upcomingOn: date => `From ${date}`,
    elsewhere: 'In your library',
    requestMissing: 'Request',
    requestedMissing: 'Requested ✓',
    processingMissing: 'Processing'
  };

  function el(tag, name, text = '') {
    const node = document.createElement(tag);
    if (name) node.className = `mistral-collections__${name}`;
    if (text) node.textContent = text;
    return node;
  }

  function svg(paths, viewBox = '0 0 24 24') {
    const ns = 'http://www.w3.org/2000/svg';
    const node = document.createElementNS(ns, 'svg');
    node.setAttribute('viewBox', viewBox);
    node.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      node.append(path);
    }
    return node;
  }

  function formatDuration(ticks) {
    const totalMinutes = Math.round((Number(ticks) || 0) / 600_000_000);
    if (totalMinutes <= 0) return '';
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (!hours) return `${minutes} ${t.minutesShort}`;
    if (!minutes) return `${hours} ${t.hoursShort}`;
    return `${hours} ${t.hoursShort} ${minutes} ${t.minutesShort}`;
  }

  function detailHref(api, id) {
    return `#/details?${new URLSearchParams({ id, serverId: api.serverId() })}`;
  }

  function itemImage(api, item, type, maxWidth) {
    if (!item?.Id || !/^[A-Za-z0-9-]{1,64}$/.test(String(item.Id))) return '';
    let tag;
    if (type === 'Backdrop') tag = item.BackdropImageTags?.[0];
    else tag = item.ImageTags?.[type];
    if (!tag) return '';
    return api.getImageUrl(item.Id, { type, tag, maxWidth, quality: 80 });
  }

  function makeImg(src, className) {
    if (!src) return null;
    const img = document.createElement('img');
    if (className) img.className = `mistral-collections__${className}`;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = src;
    img.addEventListener('error', () => img.remove(), { once: true });
    return img;
  }

  function makeProgress(pct, extraClass = '') {
    const bar = el('div', `progress${extraClass ? ' ' + extraClass : ''}`);
    const fill = el('div', 'progress-fill');
    fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    bar.append(fill);
    return bar;
  }

  function computeStats(boxSet, children) {
    if (Array.isArray(children)) {
      const total = children.length;
      const watched = children.filter(item => item.UserData?.Played).length;
      const runtimeTicks = children.reduce((sum, item) => sum + (Number(item.RunTimeTicks) || 0), 0);
      const pct = total > 0 ? Math.round((watched / total) * 100) : 0;
      const status = total > 0 && watched === total ? 'done'
        : watched > 0 || children.some(item => (item.UserData?.PlaybackPositionTicks || 0) > 0) ? 'progress'
        : 'unwatched';
      return { total, watched, runtimeTicks, pct, status, loaded: true };
    }
    const total = Number(boxSet.ChildCount ?? boxSet.RecursiveItemCount) || 0;
    const unplayed = boxSet.UserData?.UnplayedItemCount;
    const played = Boolean(boxSet.UserData?.Played);
    const watched = typeof unplayed === 'number' && total >= unplayed ? total - unplayed : (played ? total : 0);
    const pct = total > 0 ? Math.round((watched / total) * 100) : 0;
    const status = total > 0 && (played || (typeof unplayed === 'number' && unplayed === 0)) ? 'done'
      : watched > 0 ? 'progress' : 'unwatched';
    return { total, watched, runtimeTicks: 0, pct, status, loaded: false };
  }

  function releaseTime(item) {
    if (item.PremiereDate) return Date.parse(item.PremiereDate);
    return item.ProductionYear ? Date.UTC(item.ProductionYear, 0, 1) : Number.MAX_SAFE_INTEGER;
  }

  function sortChronological(items) {
    return [...items].sort((a, b) => {
      const da = releaseTime(a);
      const db = releaseTime(b);
      if (da !== db) return da - db;
      return String(a.SortName || a.Name || '').localeCompare(String(b.SortName || b.Name || ''), locale);
    });
  }

  async function fetchJson(api, path, params) {
    const res = await fetch(api.getUrl(path, params), {
      headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
    });
    if (!res.ok) throw new Error(`${path} ${res.status}`);
    return res.json();
  }

  // Splits the films of a franchise that are not in the collection into missing, upcoming and elsewhere in the library.
  function compareParts(parts, children) {
    const itemIds = new Set(children.map(child => child.Id));
    const tmdbIds = new Set(children.map(child => String(child.ProviderIds?.Tmdb || '')).filter(Boolean));
    const titles = new Set(children.map(child => (child.Name || '').trim().toLowerCase()).filter(Boolean));
    const result = { missing: [], upcoming: [], elsewhere: [] };
    for (const part of parts || []) {
      if (part.itemId
        ? itemIds.has(part.itemId) || tmdbIds.has(String(part.id))
        : tmdbIds.has(String(part.id)) || titles.has((part.title || '').trim().toLowerCase())) continue;
      (part.itemId ? result.elsewhere : part.released ? result.missing : result.upcoming).push(part);
    }
    return result;
  }

  function detectQuickRes(item) {
    const streams = item.MediaSources?.[0]?.MediaStreams || item.MediaStreams || [];
    const video = streams.find(s => s.Type === 'Video' && !s.IsExternal);
    const w = Number(video?.Width) || 0;
    if (w >= 7000) return '8K';
    if (w >= 3600) return '4K';
    if (w >= 1800) return '1080p';
    return '';
  }

  function tryNativePlay(api, item, resume) {
    const bridge = document.querySelector('[is="emby-itemscontainer"]');
    if (!bridge || !item?.Id) return false;
    const trigger = document.createElement('button');
    trigger.hidden = true;
    trigger.type = 'button';
    trigger.className = 'itemAction';
    Object.assign(trigger.dataset, {
      action: resume ? 'resume' : 'play',
      id: item.Id,
      type: item.Type,
      mediatype: item.MediaType || 'Video',
      serverid: api.serverId()
    });
    bridge.append(trigger);
    try {
      return !trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    } finally {
      trigger.remove();
    }
  }

  function mount(api, user) {
    const launcher = el('div', 'launch');
    const trigger = el('button', 'trigger');
    trigger.type = 'button';
    trigger.classList.add('show-focus');
    trigger.append(
      svg([
        'M12 3 3 7.5 12 12l9-4.5L12 3Z',
        'm3 12 9 4.5 9-4.5',
        'm3 16.5 9 4.5 9-4.5'
      ]),
      el('span', 'trigger-label', t.launch)
    );
    trigger.setAttribute('aria-label', t.title);
    trigger.title = t.title;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'mistral-collections-dialog');
    trigger.setAttribute('aria-expanded', 'false');
    launcher.append(trigger);

    const dialog = document.createElement('dialog');
    dialog.className = 'mistral-collections';
    dialog.id = 'mistral-collections-dialog';
    dialog.setAttribute('aria-labelledby', 'mistral-collections-title');

    const header = el('header', 'header');
    const backBtn = el('button', 'back');
    backBtn.type = 'button';
    backBtn.hidden = true;
    backBtn.append(svg(['m15 18-6-6 6-6']), document.createTextNode(t.back));

    const heading = el('h2', 'title', t.title);
    heading.id = 'mistral-collections-title';
    const countLabel = el('span', 'count');
    const closeBtn = el('button', 'close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.close);
    header.append(backBtn, heading, countLabel, closeBtn);

    const controls = el('div', 'controls');
    const filtersWrap = el('div', 'filters');
    filtersWrap.setAttribute('role', 'group');
    let activeFilter = 'all';
    const filterButtons = new Map();
    for (const [key, label] of [
      ['all', t.filterAll],
      ['progress', t.filterProgress],
      ['unwatched', t.filterUnwatched],
      ['done', t.filterDone]
    ]) {
      const btn = el('button', 'tab', label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(key === activeFilter));
      btn.addEventListener('click', () => {
        activeFilter = key;
        for (const [k, other] of filterButtons) other.setAttribute('aria-pressed', String(k === key));
        renderGrid();
      });
      filterButtons.set(key, btn);
      filtersWrap.append(btn);
    }

    const tools = el('div', 'tools');
    const searchInput = el('input', 'search');
    searchInput.type = 'search';
    searchInput.placeholder = t.searchPlaceholder;
    searchInput.setAttribute('aria-label', t.searchPlaceholder);
    searchInput.addEventListener('input', () => renderGrid());

    const sortWrap = el('span', 'select-wrap');
    const sortSelect = el('select', 'select');
    sortSelect.setAttribute('aria-label', 'Sort');
    for (const [value, label] of [
      ['name', t.sortName],
      ['newest', t.sortNewest],
      ['count', t.sortCount],
      ['progress', t.sortProgress]
    ]) {
      sortSelect.add(new Option(label, value));
    }
    sortSelect.addEventListener('change', () => renderGrid());
    sortWrap.append(sortSelect);

    tools.append(searchInput, sortWrap);
    controls.append(filtersWrap, tools);

    const statusBox = el('div', 'status');
    statusBox.setAttribute('role', 'status');

    const gridView = el('div', 'grid');
    const detailView = el('div', 'detail');
    detailView.hidden = true;

    dialog.append(header, controls, statusBox, gridView, detailView);
    document.body.append(dialog);

    let collections = [];
    // Collections that Mistral found itself, by id. Single films are kept here for the detail page only.
    let detected = new Map();
    // Detected TMDB collection ids by the Jellyfin collection that already covers them.
    const boxSetTmdbIds = new Map();
    // Films of a franchise by TMDB collection id; null when the server could not look them up.
    const partsCache = new Map();
    const childCache = new Map();
    const cardRefs = new Map();
    let activeCollection = null;
    let detailOrder = 'chronological';
    let loadToken = 0;
    let detailToken = 0;
    let destroyed = false;

    function getCachedChildren(id) {
      const entry = childCache.get(id);
      return entry ? entry.items : undefined;
    }

    function tmdbIdOf(boxSet) {
      return boxSet.tmdbId || Number(boxSet.ProviderIds?.Tmdb) || boxSetTmdbIds.get(boxSet.Id) || 0;
    }

    function childQuery(boxSet) {
      return boxSet.itemIds ? { Ids: boxSet.itemIds.join(',') } : { ParentId: boxSet.Id };
    }

    function missingCount(boxSet) {
      const parts = partsCache.get(tmdbIdOf(boxSet));
      const children = getCachedChildren(boxSet.Id);
      return parts && children ? compareParts(parts, children).missing.length : 0;
    }

    // Detail pages ask again on every page change, so a failed lookup pauses for a minute.
    let partsRetryAt = 0;
    async function loadParts(ids, isCurrent, onBatch) {
      if (Date.now() < partsRetryAt) return;
      const queue = [...new Set(ids)].filter(id => id > 0 && !partsCache.has(id));
      for (let i = 0; i < queue.length; i += 20) {
        if (destroyed || !isCurrent()) return;
        const batch = queue.slice(i, i + 20);
        let data;
        try {
          data = await fetchJson(api, 'Mistral/Collections/Parts', { ids: batch.join(','), language: locale });
        } catch {
          partsRetryAt = Date.now() + 60_000;
          return;
        }
        const found = new Map((data?.collections || []).map(entry => [entry.tmdbId, entry]));
        for (const id of batch) partsCache.set(id, found.get(id)?.parts || null);
        if (destroyed || !isCurrent()) return;
        onBatch?.();
      }
    }

    function applyWatched(items, watchedTmdb) {
      for (const item of items) {
        if (watchedTmdb?.has(item.ProviderIds?.Tmdb)) item.UserData = { ...item.UserData, Played: true, PlaybackPositionTicks: 0 };
      }
    }

    async function fetchDetected() {
      const groups = (await fetchJson(api, 'Mistral/Collections'))?.collections || [];
      const own = groups.filter(group => !group.boxSetId);
      for (const group of groups) {
        if (group.boxSetId && group.tmdbId) boxSetTmdbIds.set(group.boxSetId, group.tmdbId);
      }
      const ids = own.flatMap(group => [...group.itemIds, ...group.copyIds]);
      const chunks = [];
      for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
      const films = new Map();
      let cursor = 0;
      async function worker() {
        while (cursor < chunks.length) {
          const res = await api.getItems(user, {
            Ids: chunks[cursor++].join(','),
            Fields: 'RunTimeTicks,ProductionYear,PremiereDate,DateCreated,ProviderIds',
            EnableImageTypes: 'Primary,Backdrop,Thumb',
            ImageTypeLimit: 1,
            EnableUserData: true
          });
          for (const item of res.Items || []) films.set(item.Id, item);
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, chunks.length) }, worker));

      const sets = new Map();
      own.forEach((group, index) => {
        const items = group.itemIds.map(id => films.get(id)).filter(Boolean);
        if (!items.length) return;
        // A film counts as watched when any of its copies was, for example the 4K version.
        const watchedTmdb = new Set(group.copyIds.map(id => films.get(id))
          .filter(copy => copy?.UserData?.Played).map(copy => copy.ProviderIds?.Tmdb).filter(Boolean));
        applyWatched(items, watchedTmdb);
        const Id = `mistral-${group.tmdbId || `name-${index}`}`;
        const cached = childCache.get(Id);
        if (!cached || cached.lite || cached.items.length !== items.length) childCache.set(Id, { lite: true, items });
        sets.set(Id, {
          Id,
          Name: group.name || items[0].Name,
          tmdbId: group.tmdbId || 0,
          itemIds: items.map(item => item.Id),
          copyIds: group.copyIds,
          watchedTmdb,
          artItem: items.find(item => item.BackdropImageTags?.length) || items[0],
          DateCreated: items.map(item => item.DateCreated || '').sort().at(-1)
        });
      });
      return sets;
    }

    async function fetchCollections() {
      const [res, own] = await Promise.all([
        api.getItems(user, {
          IncludeItemTypes: 'BoxSet',
          Recursive: true,
          SortBy: 'SortName',
          SortOrder: 'Ascending',
          Fields: 'Overview,ChildCount,RecursiveItemCount,DateCreated,ProductionYear,ProviderIds',
          EnableImageTypes: 'Primary,Backdrop,Logo,Thumb',
          ImageTypeLimit: 1,
          EnableUserData: true
        }),
        // Jellyfin's own collections still work when detection does not.
        fetchDetected().catch(() => detected)
      ]);
      detected = own;
      return [...(res.Items || []), ...[...own.values()].filter(set => set.itemIds.length > 1)];
    }

    function updateCardStats(boxSet) {
      const ref = cardRefs.get(boxSet.Id);
      if (!ref) return;
      const stats = computeStats(boxSet, getCachedChildren(boxSet.Id));
      const parts = [t.items(stats.total)];
      const missing = missingCount(boxSet);
      if (missing) parts.push(t.missingCount(missing));
      if (stats.total > 0) parts.push(t.watchedOf(stats.watched, stats.total));
      const dur = formatDuration(stats.runtimeTicks);
      if (dur && !missing) parts.push(dur);
      ref.meta.textContent = parts.join(' · ');
      ref.fill.style.width = `${stats.pct}%`;
      ref.badge.textContent = stats.status === 'done' && !missing ? t.completed : `${stats.pct} %`;
      ref.badge.hidden = stats.total === 0;
    }

    function filteredCollections() {
      const query = searchInput.value.trim().toLowerCase();
      const sortBy = sortSelect.value;
      const list = collections.filter(item => {
        if (query && !String(item.Name || '').toLowerCase().includes(query)) return false;
        if (activeFilter !== 'all') {
          const stats = computeStats(item, getCachedChildren(item.Id));
          if (stats.status !== activeFilter) return false;
        }
        return true;
      });
      list.sort((a, b) => {
        const sa = computeStats(a, getCachedChildren(a.Id));
        const sb = computeStats(b, getCachedChildren(b.Id));
        if (sortBy === 'newest') {
          return (Date.parse(b.DateCreated || 0) || 0) - (Date.parse(a.DateCreated || 0) || 0);
        }
        if (sortBy === 'count') {
          return sb.total - sa.total || String(a.Name || '').localeCompare(String(b.Name || ''), locale);
        }
        if (sortBy === 'progress') {
          return sb.pct - sa.pct || String(a.Name || '').localeCompare(String(b.Name || ''), locale);
        }
        return String(a.SortName || a.Name || '').localeCompare(String(b.SortName || b.Name || ''), locale);
      });
      return list;
    }

    function renderGrid() {
      if (activeCollection) return;
      cardRefs.clear();
      gridView.replaceChildren();
      const list = filteredCollections();
      countLabel.textContent = collections.length ? t.collectionsCount(list.length) : '';
      if (!collections.length) {
        statusBox.textContent = t.empty;
        return;
      }
      if (!list.length) {
        statusBox.textContent = t.emptyFilter;
        return;
      }
      statusBox.textContent = '';
      for (const boxSet of list) {
        const card = el('button', 'card');
        card.type = 'button';
        card.classList.add('show-focus');

        const art = el('div', 'card-art');
        const artItem = boxSet.artItem || boxSet;
        const src = itemImage(api, artItem, 'Backdrop', 480)
          || itemImage(api, artItem, 'Thumb', 480)
          || itemImage(api, artItem, 'Primary', 360);
        const img = makeImg(src, 'card-img');
        if (img) art.append(img);

        const badge = el('span', 'card-badge');
        art.append(badge);

        const body = el('div', 'card-body');
        const name = el('h3', 'card-title', boxSet.Name || '');
        const meta = el('div', 'card-meta');
        const progress = makeProgress(0);
        const fill = progress.firstElementChild;
        body.append(name, meta, progress);
        card.append(art, body);

        card.addEventListener('click', () => openCollection(boxSet));
        cardRefs.set(boxSet.Id, { meta, fill, badge });
        updateCardStats(boxSet);
        gridView.append(card);
      }
    }

    async function enrichStats(token, list) {
      const queue = list.filter(item => !childCache.has(item.Id));
      const concurrency = 6;
      let cursor = 0;
      async function worker() {
        while (cursor < queue.length) {
          if (destroyed || token !== loadToken || !dialog.hasAttribute('open')) return;
          const item = queue[cursor++];
          try {
            const res = await api.getItems(user, {
              ...childQuery(item),
              Fields: 'RunTimeTicks,ProductionYear,PremiereDate,ProviderIds',
              EnableImages: false,
              EnableUserData: true
            });
            if (destroyed || token !== loadToken) return;
            childCache.set(item.Id, { lite: true, items: res.Items || [] });
            updateCardStats(item);
          } catch {
            // Keep basic counts when an individual collection fails.
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
      if (!destroyed && token === loadToken && !activeCollection && (activeFilter !== 'all' || sortSelect.value === 'progress')) {
        renderGrid();
      }
      await loadParts(list.map(tmdbIdOf), () => token === loadToken && dialog.hasAttribute('open'), () => {
        for (const item of list) updateCardStats(item);
      });
    }

    function renderDetail(boxSet, children) {
      detailView.replaceChildren();
      const ordered = detailOrder === 'chronological' ? sortChronological(children) : [...children];
      const stats = computeStats(boxSet, children);
      const nextItem = ordered.find(item => !item.UserData?.Played && (item.UserData?.PlaybackPositionTicks || 0) > 0)
        || ordered.find(item => !item.UserData?.Played);

      const hero = el('section', 'hero');
      const backdropSrc = itemImage(api, boxSet.artItem || boxSet, 'Backdrop', 1280)
        || itemImage(api, ordered[0] || boxSet, 'Backdrop', 1280)
        || itemImage(api, boxSet, 'Primary', 640);
      const backdrop = makeImg(backdropSrc, 'hero-backdrop');
      if (backdrop) hero.append(backdrop);

      const heroContent = el('div', 'hero-content');
      const logoSrc = itemImage(api, boxSet, 'Logo', 560);
      if (logoSrc) {
        const logo = document.createElement('img');
        logo.className = 'mistral-collections__hero-logo';
        logo.alt = boxSet.Name || '';
        logo.decoding = 'async';
        logo.src = logoSrc;
        logo.addEventListener('error', () => {
          logo.replaceWith(el('h3', 'hero-title', boxSet.Name || ''));
        }, { once: true });
        heroContent.append(logo);
      } else {
        heroContent.append(el('h3', 'hero-title', boxSet.Name || ''));
      }

      const statLine = el('p', 'hero-stats');
      function updateStatLine(missing) {
        const statParts = [missing ? t.ownedOf(stats.total, stats.total + missing) : t.items(stats.total)];
        if (stats.total > 0) statParts.push(t.watchedOf(stats.watched, stats.total));
        const dur = formatDuration(stats.runtimeTicks);
        if (dur) statParts.push(dur);
        if (stats.total > 0) statParts.push(`${stats.pct} %`);
        if (boxSet.itemIds) statParts.push(t.detected);
        statLine.textContent = statParts.join(' · ');
      }
      updateStatLine(0);
      heroContent.append(statLine);

      if (stats.total > 0) {
        heroContent.append(makeProgress(stats.pct, 'mistral-collections__hero-progress'));
      }

      if (boxSet.Overview) {
        heroContent.append(el('p', 'hero-overview', boxSet.Overview));
      }

      const actions = el('div', 'actions');
      if (nextItem) {
        const resume = (nextItem.UserData?.PlaybackPositionTicks || 0) > 0;
        const playBtn = el('button', 'cta');
        playBtn.type = 'button';
        playBtn.append(
          svg(['m8 5 12 7-12 7z']),
          document.createTextNode(resume ? t.resumeNext(nextItem.Name || '') : t.playNext(nextItem.Name || ''))
        );
        playBtn.addEventListener('click', () => {
          dismiss(false);
          if (!tryNativePlay(api, nextItem, resume)) {
            location.hash = detailHref(api, nextItem.Id);
          }
        });
        actions.append(playBtn);
      }

      if (!boxSet.itemIds) {
        const openLink = el('a', 'cta mistral-collections__cta--secondary', t.openInJellyfin);
        openLink.href = detailHref(api, boxSet.Id);
        openLink.addEventListener('click', () => dismiss(false));
        actions.append(openLink);
      }

      heroContent.append(actions);
      hero.append(heroContent);
      detailView.append(hero);

      const listHead = el('div', 'list-head');
      listHead.append(el('h3', 'list-title', t.orderHeading));
      const orderToggle = el('div', 'filters');
      for (const [mode, label] of [
        ['chronological', t.orderChronological],
        ['default', t.orderDefault]
      ]) {
        const btn = el('button', 'tab', label);
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(detailOrder === mode));
        btn.addEventListener('click', () => {
          if (detailOrder === mode) return;
          detailOrder = mode;
          renderDetail(boxSet, children);
        });
        orderToggle.append(btn);
      }
      listHead.append(orderToggle);
      detailView.append(listHead);

      const list = el('ol', 'list');
      const ratingFmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const rows = ordered.map(item => {
        const li = document.createElement('li');
        const row = el('a', 'entry');
        const isNext = nextItem && item.Id === nextItem.Id;
        if (isNext) row.classList.add('mistral-collections__entry--next');
        row.href = detailHref(api, item.Id);
        row.addEventListener('click', () => dismiss(false));

        row.append(el('span', 'index'));

        const poster = el('span', 'poster');
        const posterSrc = itemImage(api, item, 'Primary', 200) || itemImage(api, item, 'Thumb', 240);
        const posterImg = makeImg(posterSrc);
        if (posterImg) poster.append(posterImg);
        row.append(poster);

        const info = el('span', 'entry-info');
        info.append(el('strong', 'entry-title', item.Name || ''));
        const metaParts = [
          item.ProductionYear ? String(item.ProductionYear) : '',
          formatDuration(item.RunTimeTicks),
          Number.isFinite(item.CommunityRating) && item.CommunityRating > 0 ? `★ ${ratingFmt.format(item.CommunityRating)}` : '',
          detectQuickRes(item)
        ].filter(Boolean);
        if (metaParts.length) info.append(el('span', 'entry-meta', metaParts.join(' · ')));
        if (item.Overview) info.append(el('p', 'entry-overview', item.Overview));

        const posTicks = Number(item.UserData?.PlaybackPositionTicks) || 0;
        const runTicks = Number(item.RunTimeTicks) || 0;
        if (!item.UserData?.Played && posTicks > 0 && runTicks > 0) {
          const pct = Math.min(99, Math.max(1, Math.round((posTicks / runTicks) * 100)));
          info.append(makeProgress(pct, 'mistral-collections__entry-progress'));
        }
        row.append(info);

        if (item.UserData?.Played) {
          const pill = el('span', 'pill mistral-collections__pill--done');
          pill.append(svg(['m5 12 4 4L19 6']), document.createTextNode(t.watched));
          row.append(pill);
        } else if (isNext) {
          const pill = el('span', 'pill mistral-collections__pill--next', t.nextUp);
          row.append(pill);
        } else if (posTicks > 0 && runTicks > 0) {
          const pct = Math.min(99, Math.max(1, Math.round((posTicks / runTicks) * 100)));
          row.append(el('span', 'pill', t.inProgress(pct)));
        }

        li.append(row);
        return { li, time: releaseTime(item) };
      });

      // Missing films are placed where they belong in the order, without rebuilding the rows that may have focus.
      function placeRows(extra) {
        const all = [...rows];
        for (const entry of extra) {
          const at = detailOrder === 'chronological' ? all.findIndex(other => other.time > entry.time) : -1;
          all.splice(at < 0 ? all.length : at, 0, entry);
        }
        all.forEach((entry, index) => {
          entry.li.querySelector('.mistral-collections__index').textContent = String(index + 1).padStart(2, '0');
          if (list.children[index] !== entry.li) list.insertBefore(entry.li, list.children[index] || null);
        });
      }
      placeRows([]);
      detailView.append(list);

      const token = detailToken;
      resolveParts(boxSet, children, () => !destroyed && token === detailToken).then(result => {
        if (!result || destroyed || token !== detailToken || !list.isConnected) return;
        updateStatLine(result.missing.length);
        placeRows([...result.missing, ...result.elsewhere, ...result.upcoming]
          .map(part => ({
            li: makePartRow(part),
            time: part.date ? Date.parse(part.date) : releaseTime({ ProductionYear: Number(part.year) || 0 })
          }))
          .sort((x, y) => x.time - y.time));
      });
    }

    const requestCache = new Map();
    // Request states come from the optional Requests plugin. Its list also stands in when the TMDB lookup failed.
    async function loadRequestParts(tmdbId, children) {
      if (!window.MistralSeerr?.openRequest) return null;
      const movieId = Number(children.find(child => child.Type === 'Movie' && Number(child.ProviderIds?.Tmdb) > 0)?.ProviderIds.Tmdb) || 0;
      if (!tmdbId && !movieId) return null;
      const key = tmdbId ? `c${tmdbId}` : `m${movieId}`;
      if (!requestCache.has(key)) {
        try {
          const data = await fetchJson(api, 'Mistral/Seerr/Collection', {
            language: locale, ...(tmdbId ? { collectionId: String(tmdbId) } : { movieId: String(movieId) })
          });
          requestCache.set(key, Array.isArray(data?.parts) ? data.parts : []);
        } catch {
          return null;
        }
      }
      return requestCache.get(key);
    }

    async function resolveParts(boxSet, children, isCurrent) {
      const tmdbId = tmdbIdOf(boxSet);
      const [requestParts] = await Promise.all([loadRequestParts(tmdbId, children), loadParts([tmdbId], isCurrent)]);
      const requests = new Map((requestParts || []).map(part => [Number(part.id), part]));
      const known = partsCache.get(tmdbId);
      const year = new Date().getFullYear();
      const parts = known
        ? known.map(part => ({ ...part, request: requests.get(part.id) }))
        : [...requests.values()]
          .filter(part => part.status !== 5)
          .map(part => ({ ...part, released: Number(part.year) > 0 && Number(part.year) <= year, request: part }));
      return parts.length ? compareParts(parts, children) : null;
    }

    function makePartRow(part) {
      const li = document.createElement('li');
      const row = el(part.itemId ? 'a' : 'div', `entry${part.itemId ? '' : ' mistral-collections__entry--missing'}`);
      if (part.itemId) {
        row.href = detailHref(api, part.itemId);
        row.addEventListener('click', () => dismiss(false));
      }
      row.append(el('span', 'index'));

      const poster = el('span', 'poster');
      if (part.poster && /^https:\/\/image\.tmdb\.org\//i.test(part.poster)) {
        const img = makeImg(part.poster);
        if (img) {
          img.referrerPolicy = 'no-referrer';
          poster.append(img);
        }
      }
      row.append(poster);

      const info = el('span', 'entry-info');
      info.append(el('strong', 'entry-title', part.title || ''));
      const year = part.year || part.date?.slice(0, 4);
      if (year) info.append(el('span', 'entry-meta', year));
      row.append(info);

      const request = part.request;
      if (part.itemId) {
        row.append(el('span', 'pill', t.elsewhere));
      } else if (request && request.status !== 5) {
        const btn = el('button', 'req-btn');
        btn.type = 'button';
        if (request.status === 2 || request.status === 3) {
          btn.textContent = request.status === 2 ? t.requestedMissing : t.processingMissing;
          btn.disabled = true;
        } else {
          btn.textContent = t.requestMissing;
          btn.addEventListener('click', () => {
            window.MistralSeerr.openRequest(request, btn, () => {
              request.status = 2;
            });
          });
        }
        row.append(btn);
      } else if (part.released) {
        row.append(el('span', 'pill', t.missing));
      } else {
        const date = part.date && new Date(`${part.date}T00:00:00`);
        row.append(el('span', 'pill', date
          ? t.upcomingOn(date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }))
          : t.upcoming));
      }
      li.append(row);
      return li;
    }

    async function openCollection(boxSet) {
      activeCollection = boxSet;
      detailOrder = 'chronological';
      const token = ++detailToken;
      backBtn.hidden = false;
      controls.hidden = true;
      gridView.hidden = true;
      detailView.hidden = false;
      heading.textContent = boxSet.Name || t.title;
      countLabel.textContent = '';
      dialog.scrollTop = 0;

      const cached = childCache.get(boxSet.Id);
      if (cached && !cached.lite) {
        statusBox.textContent = '';
        renderDetail(boxSet, cached.items);
        return;
      }

      detailView.replaceChildren();
      statusBox.textContent = '';
      for (let i = 0; i < 4; i++) {
        detailView.append(el('div', 'skeleton-row'));
      }
      try {
        const res = await api.getItems(user, {
          ...childQuery(boxSet),
          Fields: 'Overview,RunTimeTicks,ProductionYear,PremiereDate,CommunityRating,MediaSources,MediaStreams,ProviderIds',
          EnableImageTypes: 'Primary,Backdrop,Thumb',
          ImageTypeLimit: 1,
          EnableUserData: true
        });
        if (destroyed || token !== detailToken || activeCollection?.Id !== boxSet.Id) return;
        const items = res.Items || [];
        applyWatched(items, boxSet.watchedTmdb);
        childCache.set(boxSet.Id, { lite: false, items });
        statusBox.textContent = '';
        renderDetail(boxSet, items);
      } catch {
        if (destroyed || token !== detailToken) return;
        const retry = el('button', 'tab', t.retry);
        retry.type = 'button';
        retry.addEventListener('click', () => openCollection(boxSet));
        statusBox.replaceChildren(el('p', null, t.error), retry);
      }
    }

    function showOverview() {
      activeCollection = null;
      detailToken++;
      backBtn.hidden = true;
      controls.hidden = false;
      detailView.hidden = true;
      detailView.replaceChildren();
      gridView.hidden = false;
      heading.textContent = t.title;
      renderGrid();
      dialog.scrollTop = 0;
    }

    async function load() {
      const token = ++loadToken;
      activeCollection = null;
      backBtn.hidden = true;
      controls.hidden = false;
      detailView.hidden = true;
      detailView.replaceChildren();
      gridView.hidden = false;
      gridView.replaceChildren();
      heading.textContent = t.title;
      countLabel.textContent = '';
      statusBox.textContent = '';
      for (let i = 0; i < 8; i++) {
        const sk = el('div', 'skeleton-card');
        const lines = el('div', 'skeleton-lines');
        lines.append(el('div', 'skeleton-bar'), el('div', 'skeleton-bar mistral-collections__skeleton-bar--short'));
        sk.append(el('div', 'skeleton-art'), lines);
        gridView.append(sk);
      }
      try {
        for (const [id, parts] of partsCache) if (!parts) partsCache.delete(id);
        const list = await fetchCollections();
        if (destroyed || token !== loadToken) return;
        collections = list;
        renderGrid();
        enrichStats(token, collections);
      } catch {
        if (destroyed || token !== loadToken) return;
        const retry = el('button', 'tab', t.retry);
        retry.type = 'button';
        retry.addEventListener('click', load);
        statusBox.replaceChildren(el('p', null, t.error), retry);
      }
    }

    function onClose(restoreFocus = true) {
      loadToken++;
      detailToken++;
      trigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus && trigger.isConnected) trigger.focus();
    }

    function dismiss(restoreFocus = true) {
      if (!dialog.hasAttribute('open')) return;
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      onClose(restoreFocus);
    }

    function onBack(event) {
      if (!dialog.hasAttribute('open')
        || (!['Escape', 'BrowserBack', 'GoBack'].includes(event.key) && event.keyCode !== 10009)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (activeCollection) showOverview();
      else dismiss();
    }

    backBtn.addEventListener('click', showOverview);
    closeBtn.addEventListener('click', () => dismiss());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dismiss();
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (activeCollection) showOverview();
      else dismiss();
    });
    window.addEventListener('keydown', onBack, true);
    const onHashChange = () => dismiss(false);
    window.addEventListener('hashchange', onHashChange);

    trigger.addEventListener('click', () => {
      if (dialog.hasAttribute('open')) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      trigger.setAttribute('aria-expanded', 'true');
      closeBtn.focus();
      dialog.scrollTop = 0;
      load();
    });

    async function openById(boxSetId) {
      if (!boxSetId || !/^[A-Za-z0-9-]{1,64}$/.test(boxSetId)) return;
      if (!dialog.hasAttribute('open')) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
        trigger.setAttribute('aria-expanded', 'true');
      }
      closeBtn.focus();
      dialog.scrollTop = 0;
      let target = collections.find(c => c.Id === boxSetId) || detected.get(boxSetId);
      if (!target) {
        try {
          const list = await fetchCollections();
          if (destroyed) return;
          collections = list;
          target = collections.find(c => c.Id === boxSetId) || detected.get(boxSetId);
        } catch {}
      }
      if (!target) {
        try { target = await api.getItem(user, boxSetId); } catch {}
      }
      if (destroyed || !dialog.hasAttribute('open')) return;
      if (target) openCollection(target);
      else load();
    }

    // Session-cached index mapping item IDs to their BoxSet for detail-page franchise chips.
    let membershipPromise = null;
    const membershipMap = new Map();
    function loadMembership() {
      if (membershipPromise) return membershipPromise;
      membershipPromise = (async () => {
        const all = await fetchCollections();
        if (!collections.length) collections = all;
        const sets = all.filter(set => !set.itemIds);
        let cursor = 0;
        const concurrency = 6;
        async function worker() {
          while (cursor < sets.length) {
            if (destroyed) return;
            const set = sets[cursor++];
            try {
              const res = await api.getItems(user, {
                ParentId: set.Id,
                Fields: 'RunTimeTicks,ProductionYear,PremiereDate,ProviderIds',
                EnableImages: false,
                EnableUserData: true
              });
              const items = res.Items || [];
              if (!childCache.has(set.Id)) childCache.set(set.Id, { lite: true, items });
              const watched = items.filter(i => i.UserData?.Played).length;
              for (const child of items) {
                if (child.Id && !membershipMap.has(child.Id)) {
                  membershipMap.set(child.Id, { boxSet: set, total: items.length, watched });
                }
              }
            } catch {}
          }
        }
        await Promise.all(Array.from({ length: Math.min(concurrency, sets.length) }, worker));
        for (const set of detected.values()) {
          const items = getCachedChildren(set.Id) || [];
          const watched = items.filter(item => item.UserData?.Played).length;
          for (const id of [...set.itemIds, ...set.copyIds]) {
            // The franchise says more about a film than a mixed collection such as "Favourites".
            const current = membershipMap.get(id);
            if (!current || (items.length > 1 && !tmdbIdOf(current.boxSet))) membershipMap.set(id, { boxSet: set, total: items.length, watched });
          }
        }
        return membershipMap;
      })().catch(() => {
        membershipPromise = null;
        return membershipMap;
      });
      return membershipPromise;
    }

    let chipNode = null;
    let chipKey = '';
    let chipPending = false;
    function removeChip() {
      chipNode?.remove();
      chipNode = null;
      chipKey = '';
    }

    async function syncDetailChip() {
      const [route, query] = location.hash.replace(/^#!?/, '').split('?');
      if (route !== '/details') { removeChip(); return; }
      const params = new URLSearchParams(query);
      const id = params.get('id');
      if (!id || !/^[A-Za-z0-9-]{1,64}$/.test(id)) { removeChip(); return; }
      const page = document.querySelector('#itemDetailPage:not(.hide)');
      const host = page?.querySelector('.detailPagePrimaryContainer .infoWrapper');
      if (!host) { removeChip(); return; }
      const key = `${id}`;
      if (chipKey === key && (chipPending || chipNode?.isConnected)) return;
      removeChip();
      chipKey = key;
      chipPending = true;
      try {
        await addDetailChip(id, key);
      } finally {
        if (chipKey === key) chipPending = false;
      }
    }

    async function addDetailChip(id, key) {
      const map = await loadMembership();
      if (destroyed || chipKey !== key) return;
      const info = map.get(id);
      if (!info) return;
      const partsLoaded = loadParts([tmdbIdOf(info.boxSet)], () => chipKey === key);
      // A lone film only counts as part of a franchise when other parts are known.
      if (info.total < 2) {
        await partsLoaded;
        if (destroyed || chipKey !== key || !missingCount(info.boxSet)) return;
      }
      const stillHost = document.querySelector('#itemDetailPage:not(.hide) .detailPagePrimaryContainer .infoWrapper');
      if (!stillHost) return;

      const meta = el('span', 'franchise-meta', `${info.watched}/${info.total}`);
      partsLoaded.then(() => {
        const missing = missingCount(info.boxSet);
        if (missing) meta.textContent = `${info.watched}/${info.total} · ${t.missingCount(missing)}`;
      });
      const chip = el('button', 'franchise-chip');
      chip.type = 'button';
      chip.append(
        svg([
          'M12 3 3 7.5 12 12l9-4.5L12 3Z',
          'm3 12 9 4.5 9-4.5',
          'm3 16.5 9 4.5 9-4.5'
        ]),
        document.createTextNode(t.partOf(info.boxSet.Name || '')),
        meta,
        svg(['m9 18 6-6-6-6'])
      );
      chip.addEventListener('click', () => openById(info.boxSet.Id));
      const anchor = stillHost.querySelector('.mistral-specs')
        || stillHost.querySelector('.itemMiscInfo.itemMiscInfo-primary')
        || stillHost.querySelector('.itemMiscInfo');
      if (anchor) anchor.after(chip);
      else stillHost.append(chip);
      chipNode = chip;
    }

    return {
      openById,
      syncDetailChip,
      updateLauncher(host, taskbar) {
        if (taskbar) {
          if (trigger.parentElement !== taskbar) taskbar.append(trigger);
          launcher.remove();
        } else if (host) {
          if (trigger.parentElement !== launcher) launcher.append(trigger);
          if (launcher.nextElementSibling !== host) host.before(launcher);
        }
      },
      destroy() {
        destroyed = true;
        loadToken++;
        detailToken++;
        removeChip();
        window.removeEventListener('keydown', onBack, true);
        window.removeEventListener('hashchange', onHashChange);
        trigger.remove();
        launcher.remove();
        dialog.remove();
      }
    };
  }

  let mounted;
  let frame;
  function sync() {
    frame = undefined;
    const host = document.querySelector('#homeTab.is-active .homeSectionsContainer');
    const taskbar = document.querySelector('header.MuiAppBar-root > [data-mistral-taskbar]');
    const api = window.ApiClient;
    const user = api?.getCurrentUserId?.();
    if (mounted && ((!host && !taskbar) || mounted.user !== user || mounted.api !== api)) {
      mounted.destroy();
      mounted = undefined;
    }
    if (!mounted && (host || taskbar) && user) mounted = { user, api, ...mount(api, user) };
    mounted?.updateLauncher(host, taskbar);
    mounted?.syncDetailChip();
  }

  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(sync);
  }

  const bus = window.MistralBus;
  let observer = null;
  let unsubDom = null;
  let unsubRoute = null;
  if (bus) {
    unsubDom = bus.on('dom', schedule);
    unsubRoute = bus.on('route', schedule);
  } else {
    observer = new MutationObserver(records => {
      if (records.some(record => (record.type === 'childList' && !record.target.closest?.('.itemsContainer, .card')) || record.attributeName === 'data-mistral-taskbar' || record.target.id === 'homeTab' || record.target.id === 'itemDetailPage')) {
        schedule();
      }
    });
    observer.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-mistral-taskbar']
    });
    window.addEventListener('hashchange', schedule);
  }

  window.MistralCollections = {
    openCollectionById(id) {
      mounted?.openById(id);
    },
    destroy() {
      observer?.disconnect();
      unsubDom?.();
      unsubRoute?.();
      window.removeEventListener('hashchange', schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
      mounted?.destroy();
      mounted = undefined;
      style.remove();
      delete window.MistralCollections;
    }
  };
  schedule();
})();
