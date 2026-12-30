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
    nextTitle: 'Als Nächstes',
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
    nextTitle: 'Up next',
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

  const AUTO_NEXT_SECONDS = 5;
  const RETRY_DELAYS = [1000, 3000, 8000];
  const listeners = new AbortController();
  const wrappedClients = new Map();

  // Everything known about the item that is playing. A new object per playback, so late answers
  // for an earlier episode can never end up on the current one.
  let playback = null;
  let currentVideo = null;
  let fallbackTimer = null;
  let skipPill = null;
  let activeSkipSeg = null;
  let undoToast = null;
  let undoTimer = null;
  let card = null;
  let barFill = null;
  let countdownNode = null;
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

  function sameId(a, b) {
    const plain = id => String(id || '').replace(/-/g, '').toLowerCase();
    return plain(a) === plain(b);
  }

  // On TVs the overlay buttons take the focus; hand it back to the player afterwards.
  function removeOverlay(node) {
    const hadFocus = node?.contains(document.activeElement);
    node?.remove();
    if (hadFocus) document.querySelector('#videoOsdPage:not(.hide) .btnPause')?.focus();
  }

  function focusOnTv(node) {
    if (document.documentElement.classList.contains('layout-tv')) node.focus();
  }

  function removeCard() {
    removeOverlay(card);
    card = null;
    barFill = null;
    countdownNode = null;
    document.body.classList.remove('mistral-upnext-active');
  }

  function removeSkipPill() {
    removeOverlay(skipPill);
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

  function readUserSettings() {
    try {
      const api = window.ApiClient;
      const key = `mistral:settings:${api?.serverId?.() || 'default'}:${api?.getCurrentUserId?.() || 'anon'}`;
      return JSON.parse(localStorage.getItem(key) || 'null') || {};
    } catch {
      return {};
    }
  }

  // Up to 2.2 one switch covered intros and recaps, and another the credits card.
  function skipModeFor(type) {
    const raw = readUserSettings();
    const mode = type === 'recap' ? raw.skipRecap : raw.skipIntro;
    if (['button', 'auto', 'off'].includes(mode)) return mode;
    return raw.autoSkipIntro === true ? 'auto' : 'button';
  }

  function nextMode() {
    const raw = readUserSettings();
    if (['card', 'auto', 'off'].includes(raw.nextMode)) return raw.nextMode;
    return raw.upNextEnabled === false ? 'off' : 'card';
  }

  function clearOverlays() {
    removeCard();
    removeSkipPill();
    removeUndoToast();
  }

  function stopPlayback() {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
    clearOverlays();
    playback = null;
  }

  function detailHref(api, id) {
    return `#/details?${new URLSearchParams({ id, serverId: api.serverId() })}`;
  }

  function dismissCard() {
    if (playback) playback.dismissed = true;
    removeCard();
  }

  function playThroughShortcut(api, item) {
    for (const bridge of document.querySelectorAll('[is="emby-itemscontainer"], .itemsContainer')) {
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
        if (!trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))) return true;
      } finally {
        trigger.remove();
      }
    }
    return false;
  }

  async function playItem(api, candidate) {
    const { item, queued } = candidate;
    if (!item || !validId(item.Id)) return;
    dismissCard();

    // Jellyfin already has the item in its queue: use the player's own "next" button.
    const next = queued && document.querySelector('#videoOsdPage:not(.hide) .btnNextTrack');
    if (next && !next.disabled) {
      next.click();
      return;
    }
    if (playThroughShortcut(api, item)) return;

    // No Jellyfin list on the page that could start it: let the server tell this player to.
    try {
      const session = await findSession(api);
      if (session?.Id) {
        await api.sendPlayCommand(session.Id, { ItemIds: item.Id, PlayCommand: 'PlayNow' });
        return;
      }
    } catch {}
    location.hash = detailHref(api, item.Id);
  }

  async function findSession(api) {
    const userId = api.getCurrentUserId();
    const sessions = await api.getSessions({ deviceId: api.deviceId() });
    return (sessions || []).find(s => s.NowPlayingItem && s.UserId === userId) || null;
  }

  function parseSegments(items) {
    const list = [];
    for (const seg of items || []) {
      const type = String(seg.Type || '').toLowerCase();
      const start = Number(seg.StartTicks) / 10_000_000;
      const end = Number(seg.EndTicks) / 10_000_000;
      if (!['intro', 'recap', 'outro'].includes(type) || !(start >= 0) || !(end - start >= 2)) continue;
      list.push({ type, start, end });
    }
    list.sort((a, b) => a.start - b.start);

    // Two providers can describe the same intro slightly differently.
    const merged = [];
    for (const seg of list) {
      const same = merged.find(other => other.type === seg.type && seg.start <= other.end);
      if (same) same.end = Math.max(same.end, seg.end);
      else merged.push(seg);
    }
    for (const seg of merged) seg.id = `${seg.type}:${Math.round(seg.start)}`;
    return merged;
  }

  async function fetchSegments(api, id) {
    const res = await fetch(api.getUrl(`MediaSegments/${encodeURIComponent(id)}`), {
      headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
    });
    // Not a library item (or no such endpoint): there is nothing to retry.
    if (res.status === 400 || res.status === 404) return [];
    if (!res.ok) throw new Error(`MediaSegments ${res.status}`);
    return parseSegments((await res.json()).Items);
  }

  async function findNextMovie(api, userId, movie) {
    try {
      if (!boxSetCache) {
        const sets = await api.getItems(userId, { IncludeItemTypes: 'BoxSet', Recursive: true, Limit: 40 });
        boxSetCache = (sets.Items || []).map(set => ({ ParentId: set.Id }));
        // Detected film collections come first, so a mixed collection does not decide what follows.
        try {
          const res = await fetch(api.getUrl('Mistral/Collections'), {
            headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
          });
          const groups = res.ok ? (await res.json()).collections || [] : [];
          boxSetCache.unshift(...groups
            .filter(group => !group.boxSetId && group.itemIds.length > 1)
            .map(group => ({ Ids: group.itemIds.join(','), itemIds: group.itemIds })));
        } catch {}
      }
      for (const { itemIds, ...query } of boxSetCache) {
        if (itemIds && !itemIds.includes(movie.Id)) continue;
        const children = await api.getItems(userId, {
          ...query,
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

  async function findNext(api, userId, state) {
    if (state.repeatOne) return null;
    const item = await api.getItem(userId, state.itemId);
    if (item.Type !== 'Episode' && item.Type !== 'Movie') return null;

    // The queue is what Jellyfin plays next, also for playlists and shuffle.
    const position = state.queue.findIndex(entry => entry.PlaylistItemId === state.playlistItemId);
    const queuedId = position >= 0 ? state.queue[position + 1]?.Id : '';
    if (validId(queuedId)) {
      const next = await api.getItem(userId, queuedId);
      return { item: next, kind: next.Type === 'Episode' ? 'episode' : 'queue', queued: true };
    }

    if (item.Type === 'Movie') return findNextMovie(api, userId, item);
    if (!validId(item.SeriesId)) return null;
    const eps = await api.getEpisodes(item.SeriesId, {
      userId, startItemId: item.Id, limit: 2,
      Fields: 'RunTimeTicks', EnableImageTypes: 'Primary', ImageTypeLimit: 1, IsMissing: false
    });
    const next = (eps.Items || []).find(ep => !sameId(ep.Id, item.Id));
    return next ? { item: next, kind: 'episode', queued: false } : null;
  }

  async function load(state, task, apply) {
    for (let attempt = 0; state === playback; attempt++) {
      try {
        const value = await task();
        if (state === playback) apply(value);
        return;
      } catch (error) {
        if (attempt >= RETRY_DELAYS.length) {
          console.warn('[Mistral Up Next] request failed', error);
          return;
        }
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS[attempt]));
      }
    }
  }

  function loadNext(api, state) {
    const run = ++state.nextRun;
    load(state, () => findNext(api, api.getCurrentUserId(), state), value => {
      if (run !== state.nextRun) return;
      removeCard();
      state.next = value;
    });
  }

  function startPlayback(api, info) {
    stopPlayback();
    if (!validId(info.ItemId)) return;
    const state = playback = {
      itemId: info.ItemId,
      playlistItemId: info.PlaylistItemId,
      queue: info.NowPlayingQueue || [],
      repeatOne: info.RepeatMode === 'RepeatOne',
      segments: [],
      next: null,
      nextRun: 0,
      autoplay: true,
      dismissed: false,
      autoNextFrom: null,
      autoTriggered: false,
      handledSkips: new Set(),
      dismissedSkips: new Set()
    };
    // Segments belong to the version that is playing, which can differ from the item.
    const segmentId = validId(info.MediaSourceId) ? info.MediaSourceId : info.ItemId;
    load(state, () => fetchSegments(api, segmentId), value => { state.segments = value; });
    load(state, () => api.getCurrentUser(), user => {
      state.autoplay = user?.Configuration?.EnableNextEpisodeAutoPlay !== false;
    });
    loadNext(api, state);
  }

  function updatePlayback(api, info) {
    if (!playback || !sameId(playback.itemId, info.ItemId)) {
      startPlayback(api, info);
      return;
    }
    const repeatOne = info.RepeatMode === 'RepeatOne';
    const queue = info.NowPlayingQueue;
    if (!queue && repeatOne === playback.repeatOne) return;
    playback.repeatOne = repeatOne;
    if (queue) playback.queue = queue;
    if (info.PlaylistItemId) playback.playlistItemId = info.PlaylistItemId;
    loadNext(api, playback);
  }

  // Jellyfin Web reports every start, change and stop through the ApiClient, with the item and
  // the queue. Reading it there is exact, while asking the server for this device's session
  // can still return the previous episode, or nothing at all.
  function watchClient() {
    const api = window.ApiClient;
    if (!api || wrappedClients.has(api) || typeof api.reportPlaybackStart !== 'function') return;
    const handlers = {
      reportPlaybackStart: info => startPlayback(api, info),
      reportPlaybackProgress: info => updatePlayback(api, info),
      reportPlaybackStopped: info => {
        if (playback && sameId(playback.itemId, info.ItemId)) stopPlayback();
      }
    };
    const restore = [];
    for (const [name, handler] of Object.entries(handlers)) {
      const original = api[name];
      const own = Object.hasOwn(api, name);
      const wrapper = function (info, ...rest) {
        try {
          if (info && !listeners.signal.aborted) handler(info);
        } catch (error) {
          console.warn('[Mistral Up Next] playback report ignored', error);
        }
        return original.call(this, info, ...rest);
      };
      api[name] = wrapper;
      restore.push(() => {
        if (api[name] !== wrapper) return;
        if (own) api[name] = original;
        else delete api[name];
      });
    }
    wrappedClients.set(api, restore);
  }

  // Only for a playback that began before this module could listen.
  function scheduleFallback(api) {
    if (fallbackTimer) return;
    fallbackTimer = setTimeout(async () => {
      try {
        const session = playback ? null : await findSession(api);
        if (session && !playback) {
          startPlayback(api, {
            ItemId: session.NowPlayingItem.Id,
            MediaSourceId: session.PlayState?.MediaSourceId,
            RepeatMode: session.PlayState?.RepeatMode,
            PlaylistItemId: session.PlaylistItemId,
            NowPlayingQueue: session.NowPlayingQueue
          });
        }
      } catch {} finally {
        fallbackTimer = null;
      }
    }, 3000);
  }

  function countdownText(candidate, remaining, autoNext) {
    const mins = Math.round((candidate.item.RunTimeTicks || 0) / 600_000_000);
    const parts = candidate.kind === 'episode' ? [] : [candidate.item.ProductionYear];
    if (mins) parts.push(`${mins} ${t.min}`);
    if (autoNext || startsAlone(candidate)) parts.push(t.startsIn(Math.max(1, Math.ceil(remaining))));
    return parts.filter(Boolean).join(' · ');
  }

  // Suggested films wait for a click. Queued titles and episodes follow Jellyfin's autoplay setting.
  function startsAlone(candidate) {
    return Boolean(playback?.autoplay) && (candidate.queued || candidate.kind === 'episode');
  }

  function showCard(api, candidate, remaining, autoNext) {
    if (card) return;
    const { item, kind } = candidate;
    const isMovie = kind !== 'episode';
    card = el('aside');
    if (isMovie) card.classList.add('mistral-upnext--movie');
    card.setAttribute('role', 'region');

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
    let eyebrow = kind === 'queue' ? t.nextTitle : t.nextEpisode;
    if (kind === 'episode' && Number.isInteger(item.ParentIndexNumber) && Number.isInteger(item.IndexNumber)) {
      eyebrow = `${t.nextEpisode} · S${String(item.ParentIndexNumber).padStart(2, '0')} E${String(item.IndexNumber).padStart(2, '0')}`;
    } else if (kind === 'collection') {
      eyebrow = t.nextInSeries;
    } else if (kind === 'similar') {
      eyebrow = t.similarMovie;
    }
    card.setAttribute('aria-label', eyebrow);
    body.append(el('span', 'eyebrow', eyebrow), el('h3', 'title', item.Name || ''));

    countdownNode = el('span', 'meta', countdownText(candidate, remaining, autoNext));
    body.append(countdownNode);

    const actions = el('div', 'actions');
    const playBtn = el('button', 'play show-focus', t.playNow);
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => playItem(api, candidate));
    actions.append(playBtn);

    if (isMovie) {
      const details = el('a', 'dismiss show-focus', t.openDetails);
      details.href = detailHref(api, item.Id);
      details.addEventListener('click', dismissCard);
      actions.append(details);
    } else {
      const dismissBtn = el('button', 'dismiss show-focus', t.dismiss);
      dismissBtn.type = 'button';
      dismissBtn.addEventListener('click', dismissCard);
      actions.append(dismissBtn);
    }
    body.append(actions);

    const bar = el('div', 'bar');
    barFill = el('div', 'bar-fill');
    bar.append(barFill);

    card.append(art, body, bar);
    document.body.append(card);
    document.body.classList.add('mistral-upnext-active');
    focusOnTv(playBtn);
  }

  function skipTo(video, seg) {
    playback?.handledSkips.add(seg.id);
    removeSkipPill();
    video.currentTime = Number.isFinite(video.duration) ? Math.min(video.duration - 0.5, seg.end) : seg.end;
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
      skipTo(video, seg);
    });
    skipPill = btn;
    document.body.classList.add('mistral-skip-active');
    document.body.append(btn);
    focusOnTv(btn);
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
    const now = video.currentTime;
    const seg = playback.segments.find(s => s.type !== 'outro' && now >= s.start && now < s.end - 0.8);
    const mode = seg && skipModeFor(seg.type);
    if (!seg || mode === 'off' || playback.dismissedSkips.has(seg.id)) {
      if (skipPill) removeSkipPill();
      // Dismissed or switched off means Jellyfin's own button stays away as well.
      document.body.classList.toggle('mistral-skip-active', Boolean(seg));
      return;
    }
    if (mode === 'auto' && !playback.handledSkips.has(seg.id) && !video.paused) {
      skipTo(video, seg);
      showUndoToast(video, seg);
      return;
    }
    showSkipPill(video, seg);
  }

  // The card replaces Jellyfin's own dialog. Close that one with its button, because Jellyfin
  // keeps the player controls hidden for as long as it believes the dialog is open.
  function closeNativeDialog(player) {
    player.querySelector('.upNextContainer:not(.hide):not(.upNextDialog-hidden) .btnHide')?.click();
  }

  function updateNext(api, video, player) {
    const candidate = playback.next;
    const mode = nextMode();
    if (!candidate || mode === 'off' || !Number.isFinite(video.duration) || video.duration < 90) {
      removeCard();
      return;
    }

    const remaining = video.duration - video.currentTime;
    const outro = playback.segments.findLast(s => s.type === 'outro' && s.start > video.duration / 2);
    const threshold = outro ? outro.start : video.duration - (candidate.kind === 'episode' ? 45 : 90);
    if (video.currentTime < threshold) {
      removeCard();
      playback.autoNextFrom = null;
      return;
    }

    closeNativeDialog(player);
    if (playback.dismissed) return;

    // Automatic: leave detected credits after a short countdown that can still be dismissed.
    // Suggested films always wait for a click.
    const autoNext = mode === 'auto' && outro && (candidate.queued || candidate.kind === 'episode');
    let from = threshold;
    let until = video.duration;
    if (autoNext) {
      const last = playback.autoNextFrom;
      // Seeking within the credits starts the countdown again.
      if (last === null || video.currentTime < last || video.currentTime > last + AUTO_NEXT_SECONDS + 2) {
        playback.autoNextFrom = video.currentTime;
      }
      from = playback.autoNextFrom;
      until = Math.min(video.duration, from + AUTO_NEXT_SECONDS);
    }
    const left = until - video.currentTime;
    showCard(api, candidate, left, autoNext);
    const span = Math.max(1, until - from);
    if (barFill) barFill.style.width = `${Math.min(100, Math.max(0, ((video.currentTime - from) / span) * 100))}%`;
    if (countdownNode) countdownNode.textContent = countdownText(candidate, left, autoNext);
    if (autoNext && left <= 0 && !video.paused) {
      playItem(api, candidate);
      return;
    }

    // Jellyfin starts queued titles itself when the video ends.
    if (!candidate.queued && startsAlone(candidate) && remaining <= 1.2 && !playback.autoTriggered && !video.paused) {
      playback.autoTriggered = true;
      playItem(api, candidate);
    }
  }

  function onTimeUpdate(event) {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || !video.closest('.videoPlayerContainer')) return;
    watchClient();
    const player = document.querySelector('#videoOsdPage:not(.hide)');
    const api = window.ApiClient;
    if (!player || !api?.getCurrentUserId?.()) return;
    currentVideo = video;
    if (!playback) {
      scheduleFallback(api);
      return;
    }
    updateSkip(video);
    updateNext(api, video, player);
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      if (card) dismissCard();
      if (skipPill && activeSkipSeg) {
        playback?.dismissedSkips.add(activeSkipSeg.id);
        removeSkipPill();
        document.body.classList.add('mistral-skip-active');
      }
      if (undoToast) removeUndoToast();
    } else if ((event.key === 's' || event.key === 'S') && skipPill && activeSkipSeg && currentVideo && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select')) return;
      event.preventDefault();
      skipTo(currentVideo, activeSkipSeg);
    }
  }

  const { signal } = listeners;
  watchClient();
  // The ApiClient can appear after this script; it is always there before a video starts.
  for (const type of ['loadstart', 'play', 'playing']) document.addEventListener(type, watchClient, { capture: true, signal });
  document.addEventListener('timeupdate', onTimeUpdate, { capture: true, signal });
  // A new source is loading (next episode, or another quality). What is known about the item stays.
  document.addEventListener('emptied', event => { if (event.target === currentVideo) clearOverlays(); }, { capture: true, signal });
  window.addEventListener('keydown', onKeyDown, { capture: true, signal });
  window.addEventListener('hashchange', clearOverlays, { signal });

  window.MistralUpNext = {
    destroy() {
      listeners.abort();
      for (const restore of wrappedClients.values()) restore.forEach(undo => undo());
      wrappedClients.clear();
      stopPlayback();
      style.remove();
      delete window.MistralUpNext;
    }
  };
})();
