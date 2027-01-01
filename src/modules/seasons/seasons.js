(() => {
  'use strict';

  window.MistralSeasons?.destroy();

  const german = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('de');
  const labels = german ? {
    heading: 'Staffeln & Folgen', episodes: 'Folgen', season: 'Staffel', episode: 'Folge', specials: 'Specials',
    spoilers: 'Spoiler ausblenden', hidden: 'Vorschau ausgeblendet',
    spoilerHint: 'Titel, Bild und Beschreibung ungesehener Folgen sind ausgeblendet.',
    watched: 'Gesehen', current: 'Aktuelle Folge', loading: 'Folgen werden geladen …', empty: 'Keine Folgen in dieser Staffel.',
    error: 'Die Folgen konnten nicht geladen werden.', retry: 'Erneut versuchen', minutes: 'Min.', hours: 'Std.',
    filler: 'Filler', recap: 'Recap', hideFiller: 'Filler ausblenden', allFiller: 'Alle Folgen in dieser Staffel sind als Filler markiert.',
    playEpisode: 'Folge abspielen', resumeEpisode: 'Folge fortsetzen',
    markWatched: 'Als gesehen markieren', markUnwatched: 'Als ungesehen markieren',
    remaining: (n, time) => time ? `Noch ${n} offen · ${time}` : `Noch ${n} offen`,
    allWatched: 'Alle gesehen ✓'
  } : {
    heading: 'Seasons & episodes', episodes: 'Episodes', season: 'Season', episode: 'Episode', specials: 'Specials',
    spoilers: 'Hide spoilers', hidden: 'Preview hidden',
    spoilerHint: 'Titles, images, and descriptions of unwatched episodes are hidden.',
    watched: 'Watched', current: 'Current episode', loading: 'Loading episodes …', empty: 'No episodes in this season.',
    error: 'Episodes could not be loaded.', retry: 'Try again', minutes: 'min', hours: 'h',
    filler: 'Filler', recap: 'Recap', hideFiller: 'Hide filler', allFiller: 'All episodes in this season are marked as filler.',
    playEpisode: 'Play episode', resumeEpisode: 'Resume episode',
    markWatched: 'Mark as watched', markUnwatched: 'Mark as unwatched',
    remaining: (n, time) => time ? `${n} left · ${time}` : `${n} left`,
    allWatched: 'All watched ✓'
  };
  const paths = {
    eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z',
    private: 'M3 3l18 18M9 6.4a11 11 0 0 1 3-.4c6.5 0 10 6 10 6a17 17 0 0 1-3.4 3.8M6.2 7.8A18 18 0 0 0 2 12s3.5 6 10 6c1 0 2-.1 2.8-.4',
    picture: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15.5 9h.01',
    check: 'm5 12 4 4L19 6',
    play: 'm8 5 12 7-12 7z',
    list: 'M5 6h2m4 0h8M5 12h2m4 0h8M5 18h2m4 0h8',
    down: 'm6 9 6 6 6-6'
  };
  const style = document.createElement('style');
  style.id = 'mistral-seasons-styles';
  style.textContent = '__MISTRAL_SEASONS_STYLES__';
  document.head.append(style);

  let session;
  let queuedUpdate;
  let fastBackdrop;
  let fastBackdropId = '';

  // Whether Jellyfin shows backdrops depends on the device and the user's display settings.
  // The last detail page tells if one may already be visible while the next page loads.
  const backdropKey = 'mistral-seasons:backdrops';
  let backdropCheck;
  function setBackdrops(on) {
    document.documentElement.toggleAttribute('data-mistral-backdrops', on);
  }
  try { setBackdrops(localStorage.getItem(backdropKey) === '1'); } catch { /* Storage is optional. */ }

  function learnBackdrops(active) {
    clearTimeout(backdropCheck);
    backdropCheck = setTimeout(() => {
      if (!matches(active) || !document.querySelector('.backdropContainer .mistral-detail__fast-backdrop--ready')) return;
      const on = Boolean(document.querySelector('.backgroundContainer.withBackdrop'));
      setBackdrops(on);
      try { localStorage.setItem(backdropKey, on ? '1' : '0'); } catch { /* Storage is optional. */ }
    }, 1200);
  }

  function removeFastBackdrop() {
    fastBackdrop?.remove();
    fastBackdrop = undefined;
    fastBackdropId = '';
  }

  function showFastBackdrop(api, itemId) {
    if (!api || !itemId || !/^[A-Za-z0-9-]{1,64}$/.test(itemId) || itemId === fastBackdropId) return;
    const container = document.querySelector('.backdropContainer');
    if (!container) return;
    removeFastBackdrop();
    fastBackdropId = itemId;
    const img = document.createElement('img');
    img.className = 'backdropImage mistral-detail__fast-backdrop';
    img.alt = '';
    img.decoding = 'async';
    try { img.fetchPriority = 'high'; } catch {}
    img.src = api.getImageUrl(itemId, { type: 'Backdrop', index: 0, maxWidth: 1600, quality: 78 });
    img.addEventListener('load', () => {
      if (fastBackdrop === img) img.classList.add('mistral-detail__fast-backdrop--ready');
    }, { once: true });
    img.addEventListener('error', () => {
      if (fastBackdrop === img) removeFastBackdrop();
    }, { once: true });
    container.prepend(img);
    fastBackdrop = img;
    if (img.complete && img.naturalWidth > 0) img.classList.add('mistral-detail__fast-backdrop--ready');
  }

  function el(tag, name, text = '') {
    const node = document.createElement(tag);
    node.className = name ? `mistral-seasons__${name}` : 'mistral-seasons';
    node.textContent = text;
    return node;
  }

  function icon(path) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const stroke = document.createElementNS(ns, 'path');
    stroke.setAttribute('d', path);
    stroke.setAttribute('fill', 'none');
    stroke.setAttribute('stroke', 'currentColor');
    stroke.setAttribute('stroke-width', '1.7');
    stroke.setAttribute('stroke-linecap', 'round');
    stroke.setAttribute('stroke-linejoin', 'round');
    svg.append(stroke);
    return svg;
  }

  function seasonName(season) {
    if (season.IndexNumber === 0 && (!season.Name || /^specials$/i.test(season.Name))) return labels.specials;
    if (Number.isInteger(season.IndexNumber) &&
      (!season.Name || /^(?:season|staffel)\s+\d+$/i.test(season.Name))) {
      return `${labels.season} ${season.IndexNumber}`;
    }
    return season.Name || labels.season;
  }

  function available(items, type) {
    return (items ?? []).filter(item =>
      item.Type === type && item.Id && item.LocationType !== 'Virtual' && !item.IsPlaceHolder);
  }

  function readEpisodes(active, season) {
    return active.api.getEpisodes(active.seriesId, {
      userId: active.user,
      seasonId: season.Id,
      Fields: 'Overview',
      EnableImages: true,
      EnableImageTypes: 'Primary',
      ImageTypeLimit: 1,
      EnableUserData: true,
      IsMissing: false
    }).then(result => available(result.Items, 'Episode'));
  }

  function detailUrl(active, id, showPanel = false) {
    const params = new URLSearchParams({ id, serverId: active.api.serverId() });
    if (showPanel) params.set('mistralSeasons', '1');
    return `#/details?${params}`;
  }

  function mountDetailHero(active, item) {
    const page = active.page;
    const detailType = item.Type.toLowerCase();
    page.dataset.mistralDetailType = detailType;
    document.documentElement.dataset.mistralDetailType = detailType;
    document.body?.setAttribute('data-mistral-detail-active', detailType);
    let names;
    let disposed = false;
    let logoReady = false;
    let logoHeading;
    let logo;
    let episodeContext;
    let episodeTitle;

    if (item.Type === 'Episode' && item.Name) {
      episodeContext = document.createElement('div');
      episodeContext.className = 'mistral-detail__episode-context';
      const season = Number.isInteger(item.ParentIndexNumber)
        ? (item.ParentIndexNumber === 0 ? labels.specials : `${labels.season} ${item.ParentIndexNumber}`)
        : item.SeasonName;
      if (season) {
        const label = document.createElement(item.SeasonId ? 'a' : 'span');
        label.textContent = season;
        if (item.SeasonId) label.href = detailUrl(active, item.SeasonId);
        episodeContext.append(label);
      }
      if (Number.isInteger(item.IndexNumber)) {
        const label = document.createElement('span');
        const range = item.IndexNumberEnd > item.IndexNumber ? `–${item.IndexNumberEnd}` : '';
        label.textContent = `${labels.episode} ${item.IndexNumber}${range}`;
        episodeContext.append(label);
      }
      episodeTitle = document.createElement('h2');
      episodeTitle.className = 'mistral-detail__episode-title';
      episodeTitle.textContent = item.Name;
    } else if (['Movie', 'Series'].includes(item.Type) && item.ImageTags?.Logo && item.Name) {
      logoHeading = document.createElement('h1');
      logoHeading.className = 'mistral-detail__logo-heading';
      logo = document.createElement('img');
      logo.className = 'mistral-detail__logo';
      logo.alt = item.Name;
      logo.decoding = 'async';
      logoHeading.append(logo);
      logo.onload = () => {
        if (!disposed && matches(active) && logo.naturalWidth) {
          logoReady = true;
          refresh();
        }
      };
      try {
        logo.src = active.api.getImageUrl(item.Id, { type: 'Logo', tag: item.ImageTags.Logo, maxWidth: 720 });
      } catch {
        // The native title stays visible when artwork cannot be requested.
      }
    }

    function refresh() {
      if (disposed || !matches(active)) return;
      const art = page.querySelector('.detailPagePrimaryContainer > .detailImageContainer:not(.hide) .card');
      page.toggleAttribute('data-mistral-detail-art', Boolean(art));
      const container = page.querySelector('.nameContainer');
      const nativeTitle = container?.querySelector('.itemName:not(.originalTitle)');
      if (!nativeTitle || !nativeTitle.textContent.includes(item.Name ?? '')) return;
      if (names !== container) {
        names?.removeAttribute('data-mistral-episode-title');
        names?.removeAttribute('data-mistral-detail-logo');
        names = container;
      }
      if (episodeTitle && !names.contains(episodeTitle)) {
        names.append(episodeContext, episodeTitle);
        names.setAttribute('data-mistral-episode-title', '');
      }
      if (logoReady && !names.contains(logoHeading)) {
        names.prepend(logoHeading);
        names.setAttribute('data-mistral-detail-logo', '');
      }
    }

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let parallaxFrame;
    let parallaxOn = true;
    let backdropHost = null;
    let lastTransform = '';
    let parallaxListening = false;
    function readParallaxSetting() {
      if (reduceMotion.matches || document.documentElement.classList.contains('layout-tv')) return false;
      try {
        const key = `mistral:settings:${active.api.serverId()}:${active.user}`;
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (saved && typeof saved.detailParallax === 'boolean') return saved.detailParallax;
      } catch {}
      return true;
    }
    function getBackdropHost() {
      if (!backdropHost || !backdropHost.isConnected) {
        backdropHost = document.querySelector('.backdropContainer');
      }
      return backdropHost;
    }
    function applyBackdropTransform(transform) {
      if (transform === lastTransform) return;
      const host = getBackdropHost();
      if (!host) return;
      lastTransform = transform;
      for (const img of host.querySelectorAll('.backdropImage')) {
        img.style.setProperty('transform', transform, 'important');
      }
    }
    function updateParallax() {
      parallaxFrame = undefined;
      if (disposed || !parallaxOn) {
        applyBackdropTransform('translate3d(0, 0px, 0) scale(1)');
        return;
      }
      const scrollY = Math.max(window.scrollY || 0, document.documentElement.scrollTop || 0, page.scrollTop || 0);
      const maxShift = Math.round(Math.max(160, Math.min(280, window.innerHeight * 0.24)));
      const shift = -Math.min(maxShift, Math.round(scrollY * 0.38 * 10) / 10);
      const progress = Math.min(1, scrollY / Math.max(500, window.innerHeight * 0.85));
      const scale = (1.16 + progress * 0.08).toFixed(4);
      applyBackdropTransform(`translate3d(0, ${shift}px, 0) scale(${scale})`);
    }
    function scheduleParallax(event) {
      if (event && event.type === 'scroll') {
        const t = event.target;
        if (t && t !== document && t !== window && t !== document.documentElement && t !== document.body && t !== page) return;
      }
      if (parallaxFrame === undefined) parallaxFrame = requestAnimationFrame(updateParallax);
    }
    function syncParallaxListeners() {
      if (parallaxOn && !parallaxListening) {
        window.addEventListener('scroll', scheduleParallax, { passive: true, capture: true });
        window.addEventListener('resize', scheduleParallax, { passive: true });
        parallaxListening = true;
      } else if (!parallaxOn && parallaxListening) {
        window.removeEventListener('scroll', scheduleParallax, { capture: true });
        window.removeEventListener('resize', scheduleParallax);
        parallaxListening = false;
      }
    }
    function onParallaxSettingChange() {
      parallaxOn = readParallaxSetting();
      syncParallaxListeners();
      scheduleParallax();
    }
    parallaxOn = readParallaxSetting();
    syncParallaxListeners();
    window.addEventListener('mistral:settings-changed', onParallaxSettingChange);
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onParallaxSettingChange);
    updateParallax();

    function enhanceTrackSelects() {
      if (document.documentElement.classList.contains('layout-tv')) return () => {};
      const enhanced = [];
      let openMenu = null;

      function closeAll() {
        if (!openMenu) return;
        openMenu.menu.hidden = true;
        openMenu.trigger.setAttribute('aria-expanded', 'false');
        openMenu = null;
      }

      function onDocClick(event) {
        if (openMenu && !openMenu.wrap.contains(event.target)) closeAll();
      }
      function onDocKey(event) {
        if (event.key === 'Escape' && openMenu) {
          const trigger = openMenu.trigger;
          closeAll();
          trigger.focus();
        }
      }

      function mountSelect(select) {
        if (!(select instanceof HTMLSelectElement) || select.dataset.mistralEnhanced) return;
        if (select.disabled || select.options.length <= 1) return;
        select.dataset.mistralEnhanced = '1';

        const wrap = document.createElement('div');
        wrap.className = 'mistral-select';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'mistral-select__trigger';
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        const labelSpan = document.createElement('span');
        labelSpan.className = 'mistral-select__label';
        const chevron = icon(paths.down);
        chevron.classList.add('mistral-select__chevron');
        trigger.append(labelSpan, chevron);

        const menu = document.createElement('div');
        menu.className = 'mistral-select__menu';
        menu.setAttribute('role', 'listbox');
        menu.hidden = true;
        wrap.append(trigger, menu);
        select.after(wrap);

        const entry = { select, wrap, trigger, menu };

        function syncOptions() {
          if (select.disabled || select.options.length <= 1) {
            wrap.hidden = true;
            delete select.dataset.mistralEnhanced;
            if (openMenu === entry) closeAll();
            return;
          }
          select.dataset.mistralEnhanced = '1';
          wrap.hidden = false;
          const selected = select.options[select.selectedIndex] || select.options[0];
          labelSpan.textContent = selected ? selected.textContent.trim() : '';
          trigger.title = labelSpan.textContent;
          menu.replaceChildren();
          for (const opt of select.options) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mistral-select__option';
            btn.setAttribute('role', 'option');
            const isSelected = opt.value === select.value;
            btn.setAttribute('aria-selected', String(isSelected));
            const text = document.createElement('span');
            text.textContent = opt.textContent.trim();
            const check = icon(paths.check);
            check.classList.add('mistral-select__check');
            btn.append(text, check);
            btn.addEventListener('click', () => {
              if (select.value !== opt.value) {
                select.value = opt.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
              }
              syncOptions();
              closeAll();
              trigger.focus();
            });
            menu.append(btn);
          }
        }

        trigger.addEventListener('click', event => {
          event.stopPropagation();
          const wasOpen = openMenu === entry;
          closeAll();
          if (!wasOpen) {
            syncOptions();
            menu.hidden = false;
            trigger.setAttribute('aria-expanded', 'true');
            openMenu = entry;
            menu.querySelector('[aria-selected="true"]')?.focus();
          }
        });

        select.addEventListener('change', syncOptions);
        const optObserver = new MutationObserver(syncOptions);
        optObserver.observe(select, { childList: true, attributes: true, attributeFilter: ['disabled'] });
        syncOptions();
        enhanced.push({ ...entry, syncOptions, optObserver });
      }

      function scan() {
        for (const select of page.querySelectorAll('.trackSelections .selectContainer select.detailTrackSelect')) {
          mountSelect(select);
        }
      }

      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onDocKey);
      const trackHost = page.querySelector('.trackSelections');
      const trackObserver = trackHost ? new MutationObserver(scan) : null;
      trackObserver?.observe(trackHost, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'class'] });
      scan();

      return () => {
        closeAll();
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onDocKey);
        trackObserver?.disconnect();
        for (const item of enhanced) {
          item.select.removeEventListener('change', item.syncOptions);
          item.optObserver.disconnect();
          delete item.select.dataset.mistralEnhanced;
          item.wrap.remove();
        }
      };
    }

    const disposeTracks = enhanceTrackSelects();

    refresh();
    return {
      refresh,
      dispose() {
        disposed = true;
        disposeTracks();
        if (parallaxListening) {
          window.removeEventListener('scroll', scheduleParallax, true);
          window.removeEventListener('resize', scheduleParallax);
          parallaxListening = false;
        }
        window.removeEventListener('mistral:settings-changed', onParallaxSettingChange);
        if (reduceMotion.removeEventListener) reduceMotion.removeEventListener('change', onParallaxSettingChange);
        if (parallaxFrame !== undefined) cancelAnimationFrame(parallaxFrame);
        if (backdropHost) {
          for (const img of backdropHost.querySelectorAll('.backdropImage')) {
            img.style.removeProperty('transform');
          }
        }
        if (logo) logo.onload = null;
        logoHeading?.remove();
        episodeContext?.remove();
        episodeTitle?.remove();
        names?.removeAttribute('data-mistral-episode-title');
        names?.removeAttribute('data-mistral-detail-logo');
        delete page.dataset.mistralDetailType;
        delete document.documentElement.dataset.mistralDetailType;
        document.body?.removeAttribute('data-mistral-detail-active');
        page.removeAttribute('data-mistral-detail-art');
      }
    };
  }

  function looksLikeAnime(item) {
    if (!item) return false;
    const ids = item.ProviderIds || {};
    if (ids.MyAnimeList || ids.Mal || ids.mal || ids.AniList || ids.Anilist || ids.anilist) return true;
    const genres = (item.Genres || []).map(g => String(g).toLowerCase());
    if (genres.includes('anime')) return true;
    if (genres.includes('animation') && /[\u3040-\u30ff\u4e00-\u9faf]/.test(String(item.OriginalTitle || ''))) return true;
    return false;
  }

  async function fetchFiller(active, seriesItem) {
    try {
      const key = `mistral:settings:${active.api.serverId()}:${active.user}`;
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.showFillerBadges === false) return null;
    } catch {}
    if (!looksLikeAnime(seriesItem)) return null;
    const ids = seriesItem.ProviderIds || {};
    const mal = String(ids.MyAnimeList ?? ids.Mal ?? ids.mal ?? '').trim();
    const anilist = String(ids.AniList ?? ids.Anilist ?? ids.anilist ?? '').trim();
    const params = {};
    if (/^\d{1,12}$/.test(mal)) params.mal = mal;
    else if (/^\d{1,12}$/.test(anilist)) params.anilist = anilist;
    else if (seriesItem.OriginalTitle || seriesItem.Name) params.title = seriesItem.OriginalTitle || seriesItem.Name;
    else return null;
    try {
      const res = await fetch(active.api.getUrl('Mistral/Filler', params), {
        headers: { Authorization: `MediaBrowser Token="${active.api.accessToken()}"` }
      });
      if (!res.ok) return null;
      const data = await res.json();
      const filler = new Set(Array.isArray(data.filler) ? data.filler : []);
      const recap = new Set(Array.isArray(data.recap) ? data.recap : []);
      return filler.size || recap.size ? { filler, recap } : null;
    } catch {
      return null;
    }
  }

  function formatRemainingTime(ticks) {
    const mins = Math.round((Number(ticks) || 0) / 600_000_000);
    if (mins <= 0) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (!h) return `${m} ${labels.minutes}`;
    if (!m) return `${h} ${labels.hours}`;
    return `${h} ${labels.hours} ${m} ${labels.minutes}`;
  }

  function tryNativePlayEpisode(api, item, resume) {
    const bridge = document.querySelector('[is="emby-itemscontainer"]');
    if (!bridge || !item?.Id) return false;
    const trigger = document.createElement('button');
    trigger.hidden = true;
    trigger.type = 'button';
    trigger.className = 'itemAction';
    Object.assign(trigger.dataset, {
      action: resume ? 'resume' : 'play',
      id: item.Id,
      type: 'Episode',
      mediatype: 'Video',
      serverid: api.serverId()
    });
    bridge.append(trigger);
    try {
      return !trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    } finally {
      trigger.remove();
    }
  }

  function episodeRow(active, item, hideSpoilers, fillerInfo, onMutated) {
    const watched = item.UserData?.Played === true;
    const covered = hideSpoilers && !watched;
    const episodeNumber = item.IndexNumber ?? '';
    const ordinal = `${labels.episode} ${episodeNumber}`.trim();
    const minutes = Math.round((item.RunTimeTicks ?? 0) / 600000000);
    const ratio = item.UserData?.PlayedPercentage ??
      (item.RunTimeTicks > 0 ? (item.UserData?.PlaybackPositionTicks ?? 0) / item.RunTimeTicks * 100 : 0);
    const progress = Math.max(0, Math.min(100, Math.round(ratio)));

    const row = el('li', 'row');
    const link = el('a', 'episode');
    const current = item.Id === active.id;
    link.href = detailUrl(active, item.Id);
    if (current) link.setAttribute('aria-current', 'page');
    const art = el('span', 'art');
    art.setAttribute('aria-hidden', 'true');
    art.append(icon(covered ? paths.private : paths.picture));
    if (!covered && item.ImageTags?.Primary) {
      const image = el('img', 'image');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = active.api.getImageUrl(item.Id, {
        type: 'Primary', tag: item.ImageTags.Primary, maxWidth: 480, quality: 80
      });
      image.addEventListener('error', () => image.remove(), { once: true });
      art.append(image);
    }
    if (!watched && progress > 0 && progress < 100) {
      const track = el('span', 'progress');
      const fill = document.createElement('span');
      fill.style.inlineSize = `${progress}%`;
      track.append(fill);
      art.append(track);
    }
    if (watched) {
      const indicator = el('span', 'watched-indicator');
      indicator.append(icon(paths.check));
      art.append(indicator);
    }

    const quick = el('span', 'quick-actions');
    const hasResume = !watched && (item.UserData?.PlaybackPositionTicks || 0) > 0;
    const playBtn = el('button', 'quick-btn mistral-seasons__quick-play');
    playBtn.type = 'button';
    playBtn.title = hasResume ? labels.resumeEpisode : labels.playEpisode;
    playBtn.setAttribute('aria-label', playBtn.title);
    playBtn.append(icon(paths.play));
    playBtn.addEventListener('click', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!tryNativePlayEpisode(active.api, item, hasResume)) {
        location.hash = detailUrl(active, item.Id);
      }
    });

    const watchBtn = el('button', 'quick-btn mistral-seasons__quick-watch');
    watchBtn.type = 'button';
    watchBtn.title = watched ? labels.markUnwatched : labels.markWatched;
    watchBtn.setAttribute('aria-label', watchBtn.title);
    watchBtn.setAttribute('aria-pressed', String(watched));
    watchBtn.append(icon(paths.check));
    watchBtn.addEventListener('click', async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      if (watchBtn.disabled) return;
      watchBtn.disabled = true;
      const nextWatched = !(item.UserData?.Played === true);
      try {
        if (nextWatched && typeof active.api.markPlayed === 'function') {
          await active.api.markPlayed(active.user, item.Id);
        } else if (!nextWatched && typeof active.api.markUnplayed === 'function') {
          await active.api.markUnplayed(active.user, item.Id);
        } else {
          return;
        }
        item.UserData = {
          ...(item.UserData || {}),
          Played: nextWatched,
          PlaybackPositionTicks: nextWatched ? 0 : (item.UserData?.PlaybackPositionTicks || 0),
          PlayedPercentage: nextWatched ? 100 : 0
        };
        onMutated?.();
      } catch {
        watchBtn.disabled = false;
      }
    });

    quick.append(playBtn, watchBtn);
    art.append(quick);

    const text = el('span', 'text');
    const title = el('strong', 'title', !covered && item.Name ? item.Name : ordinal);
    const secondary = el('span', 'meta');
    const facts = [
      title.textContent !== ordinal && episodeNumber !== '' ? ordinal : '',
      minutes > 0 ? `${minutes} ${labels.minutes}` : ''
    ];
    for (const fact of facts.filter(Boolean)) secondary.append(el('span', 'metric', fact));
    if (watched) {
      const badge = el('span', 'badge', labels.watched);
      badge.dataset.state = 'watched';
      secondary.append(badge);
    } else if (progress > 0) {
      const badge = el('span', 'badge', `${progress}%`);
      badge.dataset.state = 'progress';
      secondary.append(badge);
    }
    if (current) {
      const badge = el('span', 'badge', labels.current);
      badge.dataset.state = 'current';
      secondary.append(badge);
    }
    if (fillerInfo) {
      const nums = [item.IndexNumber, item.AbsoluteEpisodeNumber].filter(n => Number.isInteger(n) && n > 0);
      if (nums.some(n => fillerInfo.filler.has(n))) {
        row.dataset.filler = 'true';
        const badge = el('span', 'badge', labels.filler);
        badge.dataset.state = 'filler';
        secondary.append(badge);
      } else if (nums.some(n => fillerInfo.recap.has(n))) {
        const badge = el('span', 'badge', labels.recap);
        badge.dataset.state = 'recap';
        secondary.append(badge);
      }
    }
    secondary.hidden = !secondary.childElementCount;
    text.append(title, secondary);
    if (covered || item.Overview) {
      text.append(el('span', 'overview', covered ? labels.hidden : item.Overview));
    }

    link.append(art, text);
    row.append(link);
    return row;
  }

  function skeletonRows(count) {
    return Array.from({ length: count }, () => {
      const row = el('li');
      row.setAttribute('aria-hidden', 'true');
      const line = el('div', 'skeleton-line');
      const short = el('div', 'skeleton-line');
      short.classList.add('mistral-seasons__skeleton-line--short');
      row.append(el('div', 'skeleton-art'), line, short);
      for (const block of row.children) block.classList.add('mistral-skeleton');
      return row;
    });
  }

  // Keeps the room for the episode browser while its data is on the way.
  function showPlaceholder(active) {
    const panel = el('section');
    panel.setAttribute('aria-hidden', 'true');
    const toolbar = el('div', 'toolbar');
    const heading = el('div', 'skeleton-heading');
    heading.classList.add('mistral-skeleton');
    toolbar.append(heading);
    const list = el('ol', 'list');
    list.append(...skeletonRows(active.itemType === 'Episode' ? 4 : 8));
    panel.append(toolbar, list);
    active.host.prepend(panel);
    active.page.dataset.mistralSeasons = 'visible';
    active.placeholder = panel;
  }

  function removePlaceholder(active) {
    if (!active?.placeholder) return;
    active.placeholder.remove();
    active.placeholder = undefined;
    if (!active.dispose) delete active.page.dataset.mistralSeasons;
  }

  function render(active, seasons, initialSeason, initialEpisodes) {
    const panel = el('section');
    panel.id = 'mistral-seasons-panel';
    panel.setAttribute('aria-label', labels.heading);
    panel.tabIndex = -1;
    const toolbar = el('div', 'toolbar');
    const heading = el('div', 'heading-group');
    const count = el('p', 'count');
    count.setAttribute('aria-live', 'polite');
    heading.append(el('h2', 'heading', labels.heading), count);
    const tools = el('div', 'tools');
    tools.classList.add('focuscontainer-x');
    const selectWrap = el('div', 'select-wrap');
    const select = el('select', 'select');
    select.setAttribute('aria-label', labels.season);
    for (const season of seasons) {
      const option = document.createElement('option');
      option.value = season.Id;
      option.textContent = seasonName(season);
      select.append(option);
    }
    select.value = initialSeason.Id;
    selectWrap.append(select, icon(paths.down));

    const spoilerButton = el('button', 'button');
    spoilerButton.type = 'button';
    const fillerButton = el('button', 'button', labels.hideFiller);
    fillerButton.type = 'button';
    fillerButton.hidden = true;
    tools.append(selectWrap, fillerButton, spoilerButton);
    toolbar.append(heading, tools);
    const hint = el('p', 'hint', labels.spoilerHint);
    hint.id = 'mistral-seasons-spoiler-hint';

    const list = el('ol', 'list');
    list.setAttribute('aria-label', labels.episodes);
    const status = el('p', 'status');
    status.setAttribute('role', 'status');
    const retry = el('button', 'button', labels.retry);
    retry.type = 'button';
    panel.append(toolbar, hint, status, retry, list);

    function openPanel() {
      const bar = document.querySelector('header.MuiAppBar-root, .skinHeader');
      const pinned = bar && ['fixed', 'sticky'].includes(getComputedStyle(bar).position);
      panel.style.scrollMarginBlockStart = `${(pinned ? bar.getBoundingClientRect().height : 0) + 18}px`;
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    }

    const jump = el('button', 'jump', labels.heading);
    jump.type = 'button';
    jump.setAttribute('aria-controls', panel.id);
    jump.prepend(icon(paths.list));
    jump.addEventListener('click', openPanel);

    const storageKey = `mistral-seasons:spoilers:${active.api.serverId()}:${active.user}`;
    const fillerKey = `mistral-seasons:hide-filler:${active.api.serverId()}:${active.user}`;
    let hideSpoilers = false;
    let hideFiller = false;
    let fillerInfo = null;
    try {
      hideSpoilers = localStorage.getItem(storageKey) === '1';
      hideFiller = localStorage.getItem(fillerKey) === '1';
    } catch { /* Storage is optional. */ }

    const cache = new Map([[initialSeason.Id, initialEpisodes]]);
    let episodes = initialEpisodes;
    let request = 0;
    let disposed = false;

    function showEpisodes() {
      spoilerButton.setAttribute('aria-pressed', String(hideSpoilers));
      spoilerButton.replaceChildren(icon(hideSpoilers ? paths.private : paths.eye), labels.spoilers);
      fillerButton.setAttribute('aria-pressed', String(hideFiller));
      fillerButton.hidden = !(fillerInfo && fillerInfo.filler.size > 0);
      hint.hidden = !hideSpoilers;
      if (hideSpoilers) spoilerButton.setAttribute('aria-describedby', hint.id);
      else spoilerButton.removeAttribute('aria-describedby');
      active.page.dataset.mistralSeasons = hideSpoilers ? 'private' : 'visible';
      if (!episodes) return;
      const rows = episodes.map(item => episodeRow(active, item, hideSpoilers, fillerInfo, showEpisodes));
      let visibleCount = 0;
      let remainingCount = 0;
      let remainingTicks = 0;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const ep = episodes[i];
        const hiddenByFiller = hideFiller && row.dataset.filler === 'true';
        row.hidden = hiddenByFiller;
        if (!hiddenByFiller) {
          visibleCount++;
          if (ep.UserData?.Played !== true) {
            remainingCount++;
            const total = Number(ep.RunTimeTicks) || 0;
            const pos = Number(ep.UserData?.PlaybackPositionTicks) || 0;
            remainingTicks += Math.max(0, total - pos);
          }
        }
      }
      const baseCount = `${visibleCount} ${visibleCount === 1 ? labels.episode : labels.episodes}`;
      const extraCount = visibleCount === 0
        ? ''
        : remainingCount === 0
          ? labels.allWatched
          : labels.remaining(remainingCount, formatRemainingTime(remainingTicks));
      count.textContent = extraCount ? `${baseCount} · ${extraCount}` : baseCount;
      list.replaceChildren(...rows);
      list.removeAttribute('aria-busy');
      status.classList.remove('mistral-seasons__status--quiet');
      list.hidden = visibleCount === 0;
      status.textContent = episodes.length === 0 ? labels.empty : (visibleCount === 0 ? labels.allFiller : '');
      status.hidden = visibleCount > 0;
    }

    async function selectSeason() {
      const current = ++request;
      const shown = list.children.length;
      const season = seasons.find(item => item.Id === select.value);
      if (!season) return;
      if (active.itemType === 'Season' && season.Id !== active.id) {
        location.hash = detailUrl(active, season.Id, true);
        return;
      }
      episodes = undefined;
      retry.hidden = true;
      list.replaceChildren(...(cache.has(season.Id) ? [] : skeletonRows(Math.min(Math.max(shown, 4), 12))));
      list.hidden = false;
      list.setAttribute('aria-busy', 'true');
      count.textContent = '';
      status.textContent = labels.loading;
      status.hidden = false;
      status.classList.add('mistral-seasons__status--quiet');
      try {
        const selected = cache.get(season.Id) ?? await readEpisodes(active, season);
        if (disposed || current !== request || !matches(active)) return;
        cache.set(season.Id, selected);
        episodes = selected;
        showEpisodes();
      } catch {
        if (disposed || current !== request || !matches(active)) return;
        list.hidden = true;
        list.replaceChildren();
        list.removeAttribute('aria-busy');
        status.classList.remove('mistral-seasons__status--quiet');
        status.textContent = labels.error;
        retry.hidden = false;
      }
    }

    retry.hidden = true;
    retry.addEventListener('click', selectSeason);
    select.addEventListener('change', selectSeason);
    spoilerButton.addEventListener('click', () => {
      hideSpoilers = !hideSpoilers;
      try { localStorage.setItem(storageKey, hideSpoilers ? '1' : '0'); } catch { /* Storage is optional. */ }
      showEpisodes();
    });
    fillerButton.addEventListener('click', () => {
      hideFiller = !hideFiller;
      try { localStorage.setItem(fillerKey, hideFiller ? '1' : '0'); } catch { /* Storage is optional. */ }
      showEpisodes();
    });

    active.host.prepend(panel);
    active.page.querySelector('.mainDetailButtons')?.append(jump);
    showEpisodes();

    if (active.seriesItem) {
      fetchFiller(active, active.seriesItem).then(info => {
        if (!disposed && info && matches(active)) {
          fillerInfo = info;
          showEpisodes();
        }
      });
    }
    const jumpFrame = active.openPanel ? requestAnimationFrame(openPanel) : 0;
    return () => {
      disposed = true;
      cancelAnimationFrame(jumpFrame);
      delete active.page.dataset.mistralSeasons;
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
    return host ? {
      page, host, api, user, id, openPanel: params.get('mistralSeasons') === '1',
      key: `${api.serverId()}:${user}:${params.toString()}`
    } : null;
  }

  function matches(active) {
    const context = getContext();
    return session === active && context?.key === active.key && context.host === active.host;
  }

  function clear() {
    session?.page?.removeAttribute('data-mistral-detail-pending');
    document.documentElement.removeAttribute('data-mistral-detail-pending');
    removePlaceholder(session);
    session?.dispose?.();
    session?.hero?.dispose();
    session = undefined;
  }

  async function sync() {
    const context = getContext();
    if (!context) { clear(); removeFastBackdrop(); return; }
    if (session?.host === context.host && session.key === context.key) {
      session.hero?.refresh();
      return;
    }
    clear();
    const active = session = context;
    active.page.setAttribute('data-mistral-detail-pending', '');
    document.documentElement.setAttribute('data-mistral-detail-pending', '');
    showFastBackdrop(active.api, active.id);
    try {
      const item = await active.api.getItem(active.user, active.id);
      if (!matches(active)) return;
      const backdropTarget = item.Type === 'Person'
        ? ''
        : (item.BackdropImageTags?.length ? item.Id : (item.ParentBackdropItemId || item.SeriesId || ''));
      if (backdropTarget && backdropTarget !== fastBackdropId) {
        showFastBackdrop(active.api, backdropTarget);
      } else if (!backdropTarget) {
        removeFastBackdrop();
      }
      if (['Movie', 'Series', 'Season', 'Episode', 'Person'].includes(item.Type)) {
        active.hero = mountDetailHero(active, item);
        learnBackdrops(active);
      }
      active.page.removeAttribute('data-mistral-detail-pending');
      document.documentElement.removeAttribute('data-mistral-detail-pending');
      if (!['Series', 'Season', 'Episode'].includes(item.Type)) return;
      active.itemType = item.Type;
      active.seriesId = item.Type === 'Series' ? item.Id : item.SeriesId;
      if (!active.seriesId) return;
      showPlaceholder(active);
      active.seriesItem = item.Type === 'Series'
        ? item
        : await active.api.getItem(active.user, active.seriesId).catch(() => null);
      if (!matches(active)) return;
      const result = await active.api.getSeasons(active.seriesId, { userId: active.user, EnableUserData: true });
      const seasons = available(result.Items, 'Season');
      const currentSeason = item.Type === 'Season' ? item.Id : item.SeasonId;
      const first = seasons.find(season => season.Id === currentSeason) ??
        seasons.find(season => season.IndexNumber > 0) ?? seasons[0];
      if (!first) removePlaceholder(active);
      if (!first || !matches(active)) return;
      const episodes = await readEpisodes(active, first);
      if (!matches(active)) return;
      removePlaceholder(active);
      active.dispose = render(active, seasons, first, episodes);
    } catch {
      removePlaceholder(active);
      active.page.removeAttribute('data-mistral-detail-pending');
      document.documentElement.removeAttribute('data-mistral-detail-pending');
      // The native series page stays available when the API or module cannot load.
    }
  }

  function queue() {
    if (queuedUpdate) return;
    queuedUpdate = setTimeout(() => {
      queuedUpdate = undefined;
      sync();
    }, 65);
  }

  function onRouteChange() {
    if (getContext()?.key !== session?.key) {
      clear();
      removeFastBackdrop();
    }
    const [route, query] = location.hash.replace(/^#!?/, '').split('?');
    if (route === '/details') {
      const detailPage = document.querySelector('#itemDetailPage');
      if (detailPage && getContext()?.key !== session?.key) {
        detailPage.setAttribute('data-mistral-detail-pending', '');
        document.documentElement.setAttribute('data-mistral-detail-pending', '');
      }
      const id = new URLSearchParams(query).get('id');
      if (id && window.ApiClient) showFastBackdrop(window.ApiClient, id);
      clearTimeout(queuedUpdate);
      queuedUpdate = undefined;
      requestAnimationFrame(sync);
      return;
    }
    document.querySelector('#itemDetailPage[data-mistral-detail-pending]')?.removeAttribute('data-mistral-detail-pending');
    document.documentElement.removeAttribute('data-mistral-detail-pending');
    queue();
  }

  const bus = window.MistralBus;
  let observer = null;
  let unsubDom = null;
  let unsubRoute = null;
  if (bus) {
    unsubDom = bus.on('dom', () => {
      if (!session && !/^#!?\/details\b/.test(location.hash)) return;
      queue();
    });
    unsubRoute = bus.on('route', onRouteChange);
  } else {
    observer = new MutationObserver(records => {
      if (!session && !/^#!?\/details\b/.test(location.hash)) return;
      if (records.some(record => !record.target.closest?.('.mistral-seasons, .mistral-seasons__jump, .mistral-select, .itemsContainer, .card'))) queue();
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden']
    });
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
  }
  window.MistralSeasons = {
    destroy() {
      observer?.disconnect();
      unsubDom?.();
      unsubRoute?.();
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
      clearTimeout(queuedUpdate);
      clearTimeout(backdropCheck);
      document.documentElement.removeAttribute('data-mistral-backdrops');
      clear();
      removeFastBackdrop();
      style.remove();
      delete window.MistralSeasons;
    }
  };
  onRouteChange();
})();
