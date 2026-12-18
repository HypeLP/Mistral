(() => {
  'use strict';

  window.MistralUpNext?.destroy();

  const styleId = 'mistral-upnext-styles';
  document.getElementById(styleId)?.remove();
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = '__MISTRAL_UPNEXT_STYLES__';
  document.head.append(style);

  const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
  const t = german ? {
    nextEpisode: 'Als Nächstes',
    nextInSeries: 'Nächster Teil der Reihe',
    similarMovie: 'Ähnlicher Film',
    playNow: 'Jetzt abspielen',
    openDetails: 'Details',
    dismiss: 'Schließen',
    min: 'Min.',
    startsIn: s => `Startet in ${s} s`,
    skipIntro: 'Intro überspringen',
    skipRecap: 'Recap überspringen',
    skippedIntro: 'Intro übersprungen',
    skippedRecap: 'Recap übersprungen',
    undo: 'Rückgängig'
  } : {
    nextEpisode: 'Up next',
    nextInSeries: 'Next in collection',
    similarMovie: 'Similar movie',
    playNow: 'Play now',
    openDetails: 'Details',
    dismiss: 'Dismiss',
    min: 'min',
    startsIn: s => `Starts in ${s}s`,
    skipIntro: 'Skip intro',
    skipRecap: 'Skip recap',
    skippedIntro: 'Intro skipped',
    skippedRecap: 'Recap skipped',
    undo: 'Undo'
  };

  let currentVideo = null;
  let currentSrc = '';
  let currentItemId = '';
  let lookupPending = false;
  let outroStart = null;
  let skipSegments = [];
  let skipPill = null;
  let activeSkipSeg = null;
  let undoToast = null;
  let undoTimer = null;
  const autoSkippedIds = new Set();
  const dismissedSkipIds = new Set();
  let nextCandidate = null;
  let dismissedForId = '';
  let card = null;
  let barFill = null;
  let countdownNode = null;
  let autoTriggered = false;
  let boxSetCache = null;

  function el(tag, name, text = '') {
    const node = document.createElement(tag);
    node.className = name ? `mistral-upnext__${name}` : 'mistral-upnext';
    if (text) node.textContent = text;
    return node;
  }

  function validId(id) {
    return typeof id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(id);
  }

  function removeCard() {
    card?.remove();
    card = null;
    barFill = null;
    countdownNode = null;
  }

  function removeSkipPill() {
    skipPill?.remove();
    skipPill = null;
    activeSkipSeg = null;
    document.body.classList.remove('mistral-skip-active');
  }

  function removeUndoToast() {
    clearTimeout(undoTimer);
    undoTimer = null;
    undoToast?.remove();
    undoToast = null;
  }

  let cachedAutoSkip = null;
  let cachedAutoSkipKey = '';
  function isAutoSkipEnabled() {
    try {
      const api = window.ApiClient;
      const key = `mistral:settings:${api?.serverId?.() || 'default'}:${api?.getCurrentUserId?.() || 'anon'}`;
      if (cachedAutoSkip !== null && cachedAutoSkipKey === key) return cachedAutoSkip;
      cachedAutoSkipKey = key;
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      cachedAutoSkip = Boolean(raw?.autoSkipIntro);
      return cachedAutoSkip;
    } catch {
      return false;
    }
  }
  function onSettingsChanged() { cachedAutoSkip = null; }

  function reset() {
    removeCard();
    removeSkipPill();
    removeUndoToast();
    currentSrc = '';
    currentItemId = '';
    lookupPending = false;
    outroStart = null;
    skipSegments = [];
    autoSkippedIds.clear();
    dismissedSkipIds.clear();
    nextCandidate = null;
    autoTriggered = false;
  }

  function detailHref(api, id) {
    return `#/details?${new URLSearchParams({ id, serverId: api.serverId() })}`;
  }

  function playItem(api, item) {
    if (!item || !validId(item.Id)) return;
    dismissedForId = currentItemId;
    removeCard();
    const bridge = document.querySelector('[is="emby-itemscontainer"]');
    if (bridge) {
      const trigger = document.createElement('button');
      trigger.hidden = true;
      trigger.type = 'button';
      trigger.className = 'itemAction';
      Object.assign(trigger.dataset, {
        action: 'play',
        id: item.Id,
        type: item.Type,
        mediatype: item.MediaType || 'Video',
        serverid: api.serverId()
      });
      bridge.append(trigger);
      try {
        const handled = !trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        if (handled) return;
      } finally {
        trigger.remove();
      }
    }
    location.hash = detailHref(api, item.Id);
  }

  async function findNowPlaying(api, userId) {
    if (typeof api.getSessions !== 'function') return null;
    try {
      const sessions = await api.getSessions({ deviceId: api.deviceId?.() });
      const active = (sessions || []).find(s => s.NowPlayingItem && (!userId || s.UserId === userId))
        || (sessions || []).find(s => s.NowPlayingItem);
      return active?.NowPlayingItem || null;
    } catch {
      return null;
    }
  }

  async function fetchSegments(api, itemId) {
    const out = { outro: null, skips: [] };
    if (!validId(itemId)) return out;
    try {
      const res = await fetch(api.getUrl(`MediaSegments/${encodeURIComponent(itemId)}`), {
        headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
      });
      if (!res.ok) return out;
      const data = await res.json();
      for (const seg of data.Items || []) {
        const type = String(seg.Type || '').toLowerCase();
        const start = Number(seg.StartTicks) / 10_000_000;
        const end = Number(seg.EndTicks) / 10_000_000;
        if (!Number.isFinite(start) || start < 0) continue;
        if (type === 'outro' && start > 0 && out.outro === null) {
          out.outro = start;
        } else if ((type === 'intro' || type === 'recap') && Number.isFinite(end) && end - start >= 2) {
          out.skips.push({ id: `${type}:${Math.round(start)}`, type, start, end });
        }
      }
    } catch {
      // MediaSegments optional.
    }
    return out;
  }

  async function findNextMovie(api, userId, movie) {
    try {
      if (!boxSetCache) {
        const sets = await api.getItems(userId, { IncludeItemTypes: 'BoxSet', Recursive: true, Limit: 40 });
        boxSetCache = sets.Items || [];
      }
      for (const set of boxSetCache) {
        const children = await api.getItems(userId, {
          ParentId: set.Id,
          SortBy: 'PremiereDate,ProductionYear,SortName',
          SortOrder: 'Ascending',
          Fields: 'RunTimeTicks,ProductionYear',
          EnableImageTypes: 'Primary',
          ImageTypeLimit: 1
        });
        const list = children.Items || [];
        const idx = list.findIndex(entry => entry.Id === movie.Id);
        if (idx >= 0 && idx + 1 < list.length) {
          return { item: list[idx + 1], kind: 'collection' };
        }
      }
    } catch {}

    if (typeof api.getSimilarItems === 'function') {
      try {
        const sim = await api.getSimilarItems(movie.Id, {
          userId, limit: 1, Fields: 'RunTimeTicks,ProductionYear', EnableImageTypes: 'Primary', ImageTypeLimit: 1
        });
        if (sim.Items?.[0]) return { item: sim.Items[0], kind: 'similar' };
      } catch {}
    }
    return null;
  }

  async function resolveNext(api, userId, video) {
    lookupPending = true;
    const src = video.currentSrc || video.src;
    try {
      const playing = await findNowPlaying(api, userId);
      if (!playing || (video.currentSrc || video.src) !== src || !validId(playing.Id)) return;
      currentItemId = playing.Id;
      const segs = await fetchSegments(api, playing.Id);
      if ((video.currentSrc || video.src) !== src) return;
      outroStart = segs.outro;
      skipSegments = segs.skips;

      if (playing.Type === 'Episode' && validId(playing.SeriesId)) {
        const eps = await api.getEpisodes(playing.SeriesId, {
          userId, startItemId: playing.Id, limit: 2,
          Fields: 'RunTimeTicks', EnableImageTypes: 'Primary', ImageTypeLimit: 1, IsMissing: false
        });
        const next = (eps.Items || []).find(ep => ep.Id !== playing.Id);
        if (next) nextCandidate = { item: next, kind: 'episode' };
      } else if (playing.Type === 'Movie') {
        nextCandidate = await findNextMovie(api, userId, playing);
      }
    } finally {
      lookupPending = false;
    }
  }

  function showCard(api, candidate, remaining) {
    if (card) return;
    const { item, kind } = candidate;
    const isMovie = kind !== 'episode';
    card = el('aside');
    if (isMovie) card.classList.add('mistral-upnext--movie');
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', kind === 'episode' ? t.nextEpisode : t.nextInSeries);

    const art = el('div', 'art');
    if (validId(item.Id) && item.ImageTags?.Primary) {
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = api.getImageUrl(item.Id, { type: 'Primary', tag: item.ImageTags.Primary, maxWidth: 320, quality: 82 });
      img.addEventListener('error', () => img.remove(), { once: true });
      art.append(img);
    }

    const body = el('div', 'body');
    let eyebrow = t.nextEpisode;
    if (kind === 'episode' && Number.isInteger(item.ParentIndexNumber) && Number.isInteger(item.IndexNumber)) {
      eyebrow = `${t.nextEpisode} · S${String(item.ParentIndexNumber).padStart(2, '0')} E${String(item.IndexNumber).padStart(2, '0')}`;
    } else if (kind === 'collection') {
      eyebrow = t.nextInSeries;
    } else if (kind === 'similar') {
      eyebrow = t.similarMovie;
    }
    body.append(el('span', 'eyebrow', eyebrow), el('h3', 'title', item.Name || ''));

    const mins = Math.round((item.RunTimeTicks || 0) / 600_000_000);
    countdownNode = el('span', 'meta');
    countdownNode.textContent = kind === 'episode'
      ? [mins ? `${mins} ${t.min}` : '', t.startsIn(Math.max(1, Math.ceil(remaining)))].filter(Boolean).join(' · ')
      : [item.ProductionYear ? String(item.ProductionYear) : '', mins ? `${mins} ${t.min}` : ''].filter(Boolean).join(' · ');
    body.append(countdownNode);

    const actions = el('div', 'actions');
    const playBtn = el('button', 'play show-focus', t.playNow);
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => playItem(api, item));
    actions.append(playBtn);

    if (isMovie) {
      const details = el('a', 'dismiss show-focus', t.openDetails);
      details.href = detailHref(api, item.Id);
      details.addEventListener('click', () => { dismissedForId = currentItemId; removeCard(); });
      actions.append(details);
    } else {
      const dismissBtn = el('button', 'dismiss show-focus', t.dismiss);
      dismissBtn.type = 'button';
      dismissBtn.addEventListener('click', () => { dismissedForId = currentItemId; removeCard(); });
      actions.append(dismissBtn);
    }
    body.append(actions);

    const bar = el('div', 'bar');
    barFill = el('div', 'bar-fill');
    bar.append(barFill);

    card.append(art, body, bar);
    document.body.append(card);
  }

  function showSkipPill(video, seg) {
    if (skipPill && activeSkipSeg?.id === seg.id) return;
    removeSkipPill();
    activeSkipSeg = seg;
    const btn = el('button', 'skip show-focus');
    btn.type = 'button';
    const label = seg.type === 'recap' ? t.skipRecap : t.skipIntro;
    btn.append(document.createTextNode(label));
    const arrow = el('span', 'skip-icon', '⏭');
    arrow.setAttribute('aria-hidden', 'true');
    btn.append(arrow);
    btn.addEventListener('pointerdown', ev => ev.stopPropagation());
    btn.addEventListener('click', ev => {
      ev.stopPropagation();
      autoSkippedIds.add(seg.id);
      video.currentTime = Math.min(video.duration - 0.5, seg.end);
      removeSkipPill();
    });
    skipPill = btn;
    document.body.classList.add('mistral-skip-active');
    document.body.append(btn);
  }

  function showUndoToast(video, seg) {
    removeUndoToast();
    const toast = el('div', 'undo');
    toast.setAttribute('role', 'status');
    toast.append(el('span', 'undo-text', seg.type === 'recap' ? t.skippedRecap : t.skippedIntro));
    const undoBtn = el('button', 'undo-btn show-focus', t.undo);
    undoBtn.type = 'button';
    undoBtn.addEventListener('pointerdown', ev => ev.stopPropagation());
    undoBtn.addEventListener('click', ev => {
      ev.stopPropagation();
      video.currentTime = Math.max(0, seg.start);
      removeUndoToast();
    });
    toast.append(undoBtn);
    undoToast = toast;
    document.body.append(toast);
    undoTimer = setTimeout(removeUndoToast, 4500);
  }

  function updateSkip(video) {
    if (!skipSegments.length) {
      removeSkipPill();
      return;
    }
    const now = video.currentTime;
    const seg = skipSegments.find(s => now >= s.start && now < s.end - 0.8);
    if (!seg || dismissedSkipIds.has(seg.id)) {
      removeSkipPill();
      return;
    }
    if (isAutoSkipEnabled() && !autoSkippedIds.has(seg.id) && !video.paused) {
      autoSkippedIds.add(seg.id);
      removeSkipPill();
      video.currentTime = Math.min(video.duration - 0.5, seg.end);
      showUndoToast(video, seg);
      return;
    }
    showSkipPill(video, seg);
  }

  function onTimeUpdate(event) {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || !video.closest('.videoPlayerContainer')) return;
    const player = document.querySelector('#videoOsdPage:not(.hide)');
    if (!player || !Number.isFinite(video.duration) || video.duration < 90) return;

    // Yield to Jellyfin's native Up Next dialog if it is already visible.
    if (player.querySelector('.upNextContainer:not(.hide):not(.upNextDialog-hidden)')) {
      removeCard();
      return;
    }

    const src = video.currentSrc || video.src;
    if (!src) return;
    if (src !== currentSrc || video !== currentVideo) {
      reset();
      currentVideo = video;
      currentSrc = src;
    }

    const remaining = video.duration - video.currentTime;
    const api = window.ApiClient;
    const userId = api?.getCurrentUserId?.();
    if (!api || !userId) return;

    if (!currentItemId && !lookupPending && video.currentTime > 0.5) {
      resolveNext(api, userId, video);
      return;
    }

    updateSkip(video);

    if (!nextCandidate || !currentItemId || dismissedForId === currentItemId) return;

    const isEpisode = nextCandidate.kind === 'episode';
    const threshold = outroStart !== null ? outroStart : video.duration - (isEpisode ? 45 : 90);
    if (video.currentTime < threshold) {
      removeCard();
      return;
    }

    showCard(api, nextCandidate, remaining);
    const span = Math.max(1, video.duration - threshold);
    const pct = Math.min(1, Math.max(0, (video.currentTime - threshold) / span));
    if (barFill) barFill.style.transform = `scaleX(${pct.toFixed(4)})`;
    if (isEpisode && countdownNode) {
      const mins = Math.round((nextCandidate.item.RunTimeTicks || 0) / 600_000_000);
      countdownNode.textContent = [mins ? `${mins} ${t.min}` : '', t.startsIn(Math.max(1, Math.ceil(remaining)))].filter(Boolean).join(' · ');
    }
    if (isEpisode && remaining <= 1.2 && !autoTriggered && !video.paused) {
      autoTriggered = true;
      playItem(api, nextCandidate.item);
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      if (card) {
        dismissedForId = currentItemId;
        removeCard();
      }
      if (skipPill && activeSkipSeg) {
        dismissedSkipIds.add(activeSkipSeg.id);
        removeSkipPill();
      }
      if (undoToast) removeUndoToast();
    } else if ((event.key === 's' || event.key === 'S') && skipPill && activeSkipSeg && currentVideo && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select')) return;
      event.preventDefault();
      autoSkippedIds.add(activeSkipSeg.id);
      currentVideo.currentTime = Math.min(currentVideo.duration - 0.5, activeSkipSeg.end);
      removeSkipPill();
    }
  }

  function onHashChange() { removeCard(); removeSkipPill(); removeUndoToast(); }
  document.addEventListener('timeupdate', onTimeUpdate, true);
  document.addEventListener('emptied', event => { if (event.target === currentVideo) reset(); }, true);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('mistral:settings-changed', onSettingsChanged);

  window.MistralUpNext = {
    destroy() {
      document.removeEventListener('timeupdate', onTimeUpdate, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('mistral:settings-changed', onSettingsChanged);
      reset();
      style.remove();
      delete window.MistralUpNext;
    }
  };
})();
