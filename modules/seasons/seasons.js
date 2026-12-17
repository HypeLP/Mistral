(() => {
  'use strict';

  window.MistralSeasons?.destroy();

  const german = (document.documentElement.lang || navigator.language).toLowerCase().startsWith('de');
  const labels = german ? {
    heading: 'Staffeln & Folgen', episodes: 'Folgen', season: 'Staffel', episode: 'Folge', specials: 'Specials',
    spoilers: 'Spoiler ausblenden', hidden: 'Vorschau ausgeblendet',
    spoilerHint: 'Titel, Bild und Beschreibung ungesehener Folgen sind ausgeblendet.',
    watched: 'Gesehen', current: 'Aktuelle Folge', loading: 'Folgen werden geladen …', empty: 'Keine Folgen in dieser Staffel.',
    error: 'Die Folgen konnten nicht geladen werden.', retry: 'Erneut versuchen', minutes: 'Min.'
  } : {
    heading: 'Seasons & episodes', episodes: 'Episodes', season: 'Season', episode: 'Episode', specials: 'Specials',
    spoilers: 'Hide spoilers', hidden: 'Preview hidden',
    spoilerHint: 'Titles, images, and descriptions of unwatched episodes are hidden.',
    watched: 'Watched', current: 'Current episode', loading: 'Loading episodes …', empty: 'No episodes in this season.',
    error: 'Episodes could not be loaded.', retry: 'Try again', minutes: 'min'
  };
  const paths = {
    eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z',
    private: 'M3 3l18 18M9 6.4a11 11 0 0 1 3-.4c6.5 0 10 6 10 6a17 17 0 0 1-3.4 3.8M6.2 7.8A18 18 0 0 0 2 12s3.5 6 10 6c1 0 2-.1 2.8-.4',
    picture: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15.5 9h.01',
    check: 'm5 12 4 4L19 6',
    list: 'M5 6h2m4 0h8M5 12h2m4 0h8M5 18h2m4 0h8',
    down: 'm6 9 6 6 6-6'
  };
  const style = document.createElement('style');
  style.id = 'mistral-seasons-styles';
  style.textContent = '__MISTRAL_SEASONS_STYLES__';
  document.head.append(style);

  let session;
  let queuedUpdate;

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
    page.dataset.mistralDetailType = item.Type.toLowerCase();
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
        logo.src = active.api.getImageUrl(item.Id, { type: 'Logo', tag: item.ImageTags.Logo, maxWidth: 1280 });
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

    refresh();
    return {
      refresh,
      dispose() {
        disposed = true;
        if (logo) logo.onload = null;
        logoHeading?.remove();
        episodeContext?.remove();
        episodeTitle?.remove();
        names?.removeAttribute('data-mistral-episode-title');
        names?.removeAttribute('data-mistral-detail-logo');
        delete page.dataset.mistralDetailType;
        page.removeAttribute('data-mistral-detail-art');
      }
    };
  }

  function episodeRow(active, item, hideSpoilers) {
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
        type: 'Primary', tag: item.ImageTags.Primary, maxWidth: 960, quality: 88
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
    secondary.hidden = !secondary.childElementCount;
    text.append(title, secondary);
    if (covered || item.Overview) {
      text.append(el('span', 'overview', covered ? labels.hidden : item.Overview));
    }

    link.append(art, text);
    row.append(link);
    return row;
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
    tools.append(selectWrap, spoilerButton);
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
    let hideSpoilers = false;
    try { hideSpoilers = localStorage.getItem(storageKey) === '1'; } catch { /* Storage is optional. */ }

    const cache = new Map([[initialSeason.Id, initialEpisodes]]);
    let episodes = initialEpisodes;
    let request = 0;
    let disposed = false;

    function showEpisodes() {
      spoilerButton.setAttribute('aria-pressed', String(hideSpoilers));
      spoilerButton.replaceChildren(icon(hideSpoilers ? paths.private : paths.eye), labels.spoilers);
      hint.hidden = !hideSpoilers;
      if (hideSpoilers) spoilerButton.setAttribute('aria-describedby', hint.id);
      else spoilerButton.removeAttribute('aria-describedby');
      active.page.dataset.mistralSeasons = hideSpoilers ? 'private' : 'visible';
      if (!episodes) return;
      count.textContent = `${episodes.length} ${episodes.length === 1 ? labels.episode : labels.episodes}`;
      list.replaceChildren(...episodes.map(item => episodeRow(active, item, hideSpoilers)));
      list.hidden = episodes.length === 0;
      status.textContent = episodes.length ? '' : labels.empty;
      status.hidden = episodes.length > 0;
    }

    async function selectSeason() {
      const current = ++request;
      const season = seasons.find(item => item.Id === select.value);
      if (!season) return;
      if (active.itemType === 'Season' && season.Id !== active.id) {
        location.hash = detailUrl(active, season.Id, true);
        return;
      }
      episodes = undefined;
      retry.hidden = true;
      list.hidden = true;
      list.replaceChildren();
      count.textContent = '';
      status.textContent = labels.loading;
      status.hidden = false;
      try {
        const selected = cache.get(season.Id) ?? await readEpisodes(active, season);
        if (disposed || current !== request || !matches(active)) return;
        cache.set(season.Id, selected);
        episodes = selected;
        showEpisodes();
      } catch {
        if (disposed || current !== request || !matches(active)) return;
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

    active.host.prepend(panel);
    active.page.querySelector('.mainDetailButtons')?.append(jump);
    showEpisodes();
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
    session?.dispose?.();
    session?.hero?.dispose();
    session = undefined;
  }

  async function sync() {
    const context = getContext();
    if (!context) { clear(); return; }
    if (session?.host === context.host && session.key === context.key) {
      session.hero?.refresh();
      return;
    }
    clear();
    const active = session = context;
    try {
      const item = await active.api.getItem(active.user, active.id);
      if (!matches(active)) return;
      if (['Movie', 'Series', 'Season', 'Episode'].includes(item.Type)) active.hero = mountDetailHero(active, item);
      if (!['Series', 'Season', 'Episode'].includes(item.Type)) return;
      active.itemType = item.Type;
      active.seriesId = item.Type === 'Series' ? item.Id : item.SeriesId;
      if (!active.seriesId) return;
      const result = await active.api.getSeasons(active.seriesId, { userId: active.user, EnableUserData: true });
      const seasons = available(result.Items, 'Season');
      const currentSeason = item.Type === 'Season' ? item.Id : item.SeasonId;
      const first = seasons.find(season => season.Id === currentSeason) ??
        seasons.find(season => season.IndexNumber > 0) ?? seasons[0];
      if (!first || !matches(active)) return;
      const episodes = await readEpisodes(active, first);
      if (matches(active)) active.dispose = render(active, seasons, first, episodes);
    } catch {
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
    if (getContext()?.key !== session?.key) clear();
    queue();
  }

  const observer = new MutationObserver(records => {
    if (records.some(record => !record.target.closest?.('.mistral-seasons, .mistral-seasons__jump'))) queue();
  });
  observer.observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden']
  });
  window.addEventListener('hashchange', onRouteChange);
  window.addEventListener('popstate', onRouteChange);
  window.MistralSeasons = {
    destroy() {
      observer.disconnect();
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
      clearTimeout(queuedUpdate);
      clear();
      style.remove();
      delete window.MistralSeasons;
    }
  };
  queue();
})();
