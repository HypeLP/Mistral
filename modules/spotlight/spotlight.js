(() => {
  'use strict';

  window.MistralSpotlight?.destroy();

  const stylesheet = '__MISTRAL_SPOTLIGHT_STYLES__';
  const config = window.MistralSpotlightConfig ?? {};
  const limit = bounded(config.limit, 6, 1, 12);
  const interval = bounded(config.intervalMs, 10500, 3000, 60000);
  const trailerTime = bounded(config.trailerMs, 24000, 5000, 60000);
  const autoplay = config.autoplay !== false;
  const german = (config.language ?? navigator.language).toLowerCase().startsWith('de');
  const labels = german ? {
    spotlight: 'Aus deiner Mediathek', details: 'Details', movie: 'Film', series: 'Serie',
    browse: 'Titel auswählen', rating: 'Community-Bewertung', critics: 'Kritik'
  } : {
    spotlight: 'From your library', details: 'Details', movie: 'Film', series: 'Series',
    browse: 'Select a title', rating: 'Community rating', critics: 'Critics'
  };
  const scoreFormat = new Intl.NumberFormat(german ? 'de' : 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const styles = document.createElement('style');
  styles.id = 'mistral-spotlight-styles';
  styles.textContent = stylesheet;
  document.head.append(styles);

  let session;
  let queuedUpdate;

  function bounded(value, fallback, min, max) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
  }

  function el(tag, name, text = '') {
    const node = document.createElement(tag);
    node.className = name ? `mistral-spotlight__${name}` : 'mistral-spotlight';
    node.textContent = text;
    return node;
  }

  function imageWidth(media) {
    const { width, height } = media.getBoundingClientRect();
    const pixels = Math.max(width, height * 16 / 9) * (window.devicePixelRatio || 1);
    return [640, 960, 1280, 1920, 2560, 3840].find(size => size >= pixels) ?? 3840;
  }

  function loadImage(url, signal) {
    return new Promise(resolve => {
      if (signal.aborted) {
        resolve();
        return;
      }

      const image = el('img', 'image');
      image.alt = '';
      image.decoding = 'async';
      function finish(result) {
        image.onload = image.onerror = null;
        signal.removeEventListener('abort', abort);
        resolve(result);
      }
      function abort() {
        finish();
        image.removeAttribute('src');
      }
      image.onload = () => finish(image);
      image.onerror = () => finish();
      signal.addEventListener('abort', abort, { once: true });
      image.src = url;
    });
  }

  async function loadArtwork(api, item, width, signal) {
    const sources = (item.BackdropImageTags ?? []).slice(0, 3)
      .map((tag, index) => ({ type: 'Backdrop', tag, index }));
    if (item.ImageTags?.Primary) sources.push({ type: 'Primary', tag: item.ImageTags.Primary, index: 0 });

    let best;
    let bestScore = 0;
    for (const source of sources) {
      if (signal.aborted) break;
      const maxWidth = source.type === 'Backdrop' ? width : Math.min(width, 1280);
      const image = await loadImage(api.getImageUrl(item.Id, { ...source, maxWidth, quality: 92 }), signal);
      if (!image?.naturalHeight) continue;

      const isWide = image.naturalWidth >= image.naturalHeight * 1.25;
      image.classList.toggle('mistral-spotlight__image--portrait', !isWide);
      const score = image.naturalWidth * (isWide ? 2 : 1);
      if (score > bestScore) {
        best = image;
        bestScore = score;
      }
      if (isWide && image.naturalWidth >= width * .65) break;
    }

    if (best?.decode) await best.decode().catch(() => {});
    return best;
  }

  function renderMetadata(metadata, item) {
    const isMovie = item.Type === 'Movie';
    const minutes = isMovie && item.RunTimeTicks > 0 ? Math.round(item.RunTimeTicks / 600000000) : 0;
    const facts = [item.ProductionYear, isMovie ? labels.movie : labels.series, minutes ? `${minutes} min` : '', item.Genres?.[0]]
      .filter(Boolean);
    const nodes = facts.map(value => el('span', 'fact', String(value)));
    if (Number.isFinite(item.CommunityRating) && item.CommunityRating > 0 && item.CommunityRating <= 10) {
      const score = scoreFormat.format(item.CommunityRating);
      const rating = el('span', 'rating');
      const star = el('span', 'star', '★');
      star.setAttribute('aria-hidden', 'true');
      rating.append(star, score);
      rating.title = labels.rating;
      rating.setAttribute('role', 'img');
      rating.setAttribute('aria-label', `${labels.rating}: ${score}/10`);
      nodes.push(rating);
    }
    if (Number.isFinite(item.CriticRating) && item.CriticRating >= 0 && item.CriticRating <= 100) {
      nodes.push(el('span', 'rating', `${labels.critics} ${Math.round(item.CriticRating)} %`));
    }
    const imdbId = item.ProviderIds?.Imdb ?? item.ProviderIds?.imdb;
    if (/^tt\d{7,}$/.test(imdbId ?? '')) {
      const imdb = el('a', 'imdb', 'IMDb');
      imdb.href = `https://www.imdb.com/title/${imdbId}/`;
      imdb.target = '_blank';
      imdb.rel = 'noopener noreferrer';
      nodes.push(imdb);
    }
    metadata.replaceChildren(...nodes);
  }

  function render(host, api, user, items) {
    const tv = document.documentElement.classList.contains('layout-tv');
    const previousFocus = document.activeElement;
    const setInitialFocus = tv && window.scrollY < 2 &&
      (previousFocus === document.body || host.contains(previousFocus));
    const hero = el('section');
    hero.classList.add('focuscontainer-x');
    hero.setAttribute('aria-label', labels.spotlight);
    if (tv) hero.setAttribute('data-scroll-mode-y', 'custom');
    const media = el('div', 'media');
    media.setAttribute('aria-hidden', 'true');

    const body = el('div', 'body');
    const title = el('h2', 'title');
    const metadata = el('div', 'meta');
    const overview = el('p', 'overview');
    const details = el('a', 'link');
    details.hidden = true;
    const info = el('span', 'info', 'i');
    info.setAttribute('aria-hidden', 'true');
    details.append(info, labels.details);
    body.append(title, metadata, overview, details);

    const controls = el('div', 'controls');
    const markers = el('div', 'markers');
    markers.setAttribute('role', 'group');
    markers.setAttribute('aria-label', labels.browse);
    const picks = items.map((item, position) => {
      const marker = el('button', 'marker');
      marker.type = 'button';
      marker.title = item.Name;
      marker.setAttribute('aria-label', item.Name);
      marker.addEventListener('click', () => {
        if (index === position) return;
        index = position;
        show();
      });
      return marker;
    });
    controls.hidden = items.length < 2;
    markers.append(...picks);
    controls.append(markers);
    hero.append(media, body, controls);
    host.prepend(hero);
    const background = document.querySelector('.backgroundContainer');
    const nativeColor = background && getComputedStyle(background).backgroundColor;
    if (nativeColor && nativeColor !== 'rgba(0, 0, 0, 0)') {
      hero.style.setProperty('--spotlight-native-bg', nativeColor);
    }

    // Modern Jellyfin reserves space above the page, while legacy TV layouts
    // add padding inside it. The page stays in place as the hero moves up.
    const page = host.closest('#indexPage');
    function alignToViewport() {
      let top = page.getBoundingClientRect().top + parseFloat(getComputedStyle(page).paddingTop);
      for (let ancestor = page.parentElement; ancestor; ancestor = ancestor.parentElement) {
        top += ancestor.scrollTop;
      }
      const offset = `${Math.max(0, Math.round(top))}px`;
      if (hero.style.getPropertyValue('--spotlight-top') !== offset) {
        hero.style.setProperty('--spotlight-top', offset);
      }

      const library = host.querySelector('.homeSectionsContainer .itemsContainer > .card:is([data-type="CollectionFolder"], [data-type="UserView"]) .cardScalable')
        || host.querySelector('.homeSectionsContainer .homeLibraryButton');
      const card = library?.getBoundingClientRect();
      const fit = card?.height
        ? `${Math.max(0, Math.floor(window.innerHeight - (card.bottom - hero.getBoundingClientRect().bottom) - 16))}px`
        : '';
      if (hero.style.getPropertyValue('--spotlight-fit-height') !== fit) {
        hero.style.setProperty('--spotlight-fit-height', fit);
      }
    }
    alignToViewport();
    const layout = new ResizeObserver(alignToViewport);
    layout.observe(page);
    layout.observe(host);
    const header = document.querySelector('header.MuiAppBar-root, .skinHeader');
    if (header) layout.observe(header);

    const localTrailers = new Map();
    let index = 0;
    let rotation;
    let trailerStop;
    let trailerRequest = 0;
    let video;
    let inView = false;
    let paused = !autoplay;
    let trailerAttempted = false;
    let image;
    let outgoingImage;
    let artworkTransition;
    let artworkRequest;
    let requestedWidth = 0;
    let initialFocus = setInitialFocus;

    function updatePause() {
      body.setAttribute('aria-live', paused ? 'polite' : 'off');
    }

    function stopVideo() {
      trailerRequest++;
      clearTimeout(trailerStop);
      if (video) {
        const old = video;
        video = undefined;
        old.pause();
        old.removeAttribute('src');
        old.load();
        old.remove();
      }
    }

    function rotateAfter(delay) {
      clearTimeout(rotation);
      if (inView && !document.hidden && !paused && items.length > 1) {
        rotation = setTimeout(() => change(1), delay);
      }
    }

    async function startTrailer() {
      if (config.mode === 'image' || trailerAttempted || typeof api.getLocalTrailers !== 'function') return;
      trailerAttempted = true;
      const request = ++trailerRequest;
      const item = items[index];
      try {
        if (!localTrailers.has(item.Id)) {
          localTrailers.set(item.Id, api.getLocalTrailers(user, item.Id).catch(() => []));
        }
        const trailers = await localTrailers.get(item.Id);
        const trailer = trailers.find(entry => entry.Id && !entry.IsPlaceHolder && entry.LocationType !== 'Virtual');
        if (request !== trailerRequest || !trailer || !inView || document.hidden || paused) return;
        const token = api.accessToken?.();
        if (!token) return;

        const preview = el('video', 'video');
        preview.muted = preview.defaultMuted = true;
        preview.playsInline = true;
        preview.disablePictureInPicture = true;
        preview.preload = 'none';
        preview.addEventListener('playing', () => {
          if (video !== preview || preview.hasAttribute('data-playing')) return;
          preview.setAttribute('data-playing', '');
          rotateAfter(trailerTime);
          trailerStop = setTimeout(stopVideo, trailerTime);
        });
        preview.addEventListener('error', () => {
          if (video !== preview) return;
          stopVideo();
          rotateAfter(interval);
        });
        preview.addEventListener('ended', () => {
          if (video !== preview) return;
          stopVideo();
          if (!paused && items.length > 1) change(1);
        });
        video = preview;
        media.append(preview);
        // Use the active Jellyfin connection's normal authenticated stream URL.
        // No remote or embedded third-party trailer is loaded.
        preview.src = api.getUrl(`Videos/${encodeURIComponent(trailer.Id)}/stream`, {
          static: true, api_key: token
        });
        await preview.play();
      } catch {
        if (request === trailerRequest) stopVideo();
      }
    }

    function refresh() {
      if (!inView || document.hidden || paused || artworkRequest) {
        clearTimeout(rotation);
        stopVideo();
        trailerAttempted = false;
        return;
      }
      rotateAfter(interval);
      startTrailer();
    }

    function settleArtwork() {
      clearTimeout(artworkTransition);
      outgoingImage?.remove();
      outgoingImage = undefined;
      image?.classList.remove('mistral-spotlight__image--incoming');
    }

    function displayArtwork(nextImage) {
      settleArtwork();
      if (nextImage && image && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        outgoingImage = image;
        image = nextImage;
        image.classList.add('mistral-spotlight__image--incoming');
        image.addEventListener('animationend', () => {
          if (image === nextImage) settleArtwork();
        }, { once: true });
        artworkTransition = setTimeout(settleArtwork, 850);
        media.append(image);
        return;
      }

      image?.remove();
      if (nextImage) media.prepend(nextImage);
      image = nextImage;
    }

    async function show() {
      artworkRequest?.abort();
      const request = new AbortController();
      artworkRequest = request;
      stopVideo();
      clearTimeout(rotation);
      trailerAttempted = false;
      const item = items[index];
      const timeout = setTimeout(() => request.abort(), 6500);
      let nextImage;
      try {
        requestedWidth = imageWidth(media);
        nextImage = await loadArtwork(api, item, requestedWidth, request.signal);
      } catch {
        // The slide can still show its title and detail link without artwork.
      } finally {
        clearTimeout(timeout);
      }
      if (artworkRequest !== request) return;
      artworkRequest = undefined;

      displayArtwork(nextImage);
      title.textContent = item.Name;
      renderMetadata(metadata, item);
      overview.textContent = item.Overview ?? '';
      overview.hidden = !overview.textContent;
      details.href = `#/details?id=${encodeURIComponent(item.Id)}&serverId=${encodeURIComponent(api.serverId())}`;
      details.hidden = false;
      picks.forEach((marker, position) => {
        if (position === index) marker.setAttribute('aria-current', 'true');
        else marker.removeAttribute('aria-current');
      });
      if (initialFocus && (document.activeElement === previousFocus || document.activeElement === document.body)) {
        details.focus({ preventScroll: true });
      }
      initialFocus = false;
      refresh();
    }

    function change(offset) {
      index = (index + offset + items.length) % items.length;
      show();
    }

    function setPaused(value) {
      paused = value;
      updatePause();
      refresh();
    }

    function resize() {
      alignToViewport();
      if (!artworkRequest && !video && imageWidth(media) > requestedWidth) show();
    }

    hero.addEventListener('focusin', event => {
      if (tv && !hero.contains(event.relatedTarget) && window.scrollY > 0) window.scrollTo(0, 0);
      if (!paused) setPaused(true);
    });
    hero.addEventListener('focusout', event => {
      if (!hero.contains(event.relatedTarget)) setPaused(!autoplay);
    });
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('resize', resize);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.25;
      refresh();
    }, { threshold: 0.25 });
    visibility.observe(hero);
    updatePause();
    show();

    return () => {
      inView = false;
      layout.disconnect();
      window.removeEventListener('resize', resize);
      visibility.disconnect();
      clearTimeout(rotation);
      artworkRequest?.abort();
      artworkRequest = undefined;
      settleArtwork();
      stopVideo();
      document.removeEventListener('visibilitychange', refresh);
      hero.remove();
    };
  }

  function getContext() {
    const [route, query] = location.hash.replace(/^#!?/, '').split('?');
    const tab = new URLSearchParams(query).get('tab');
    if (!/^\/?(?:home)?$/.test(route) || (tab && tab !== '0')) return null;

    const api = window.ApiClient;
    const user = api?.getCurrentUserId?.();
    const host = document.querySelector('#indexPage:not(.hide) #homeTab.is-active');
    return user && host ? { api, user, host, key: `${api.serverId()}:${user}` } : null;
  }

  function clear() {
    clearTimeout(session?.retry);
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
      const result = await active.api.getItems(active.user, {
        IncludeItemTypes: 'Movie,Series', Recursive: true, IsPlayed: false,
        SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 60,
        Fields: 'Overview,Genres,ProviderIds', EnableImageTypes: 'Backdrop,Primary', ImageTypeLimit: 3,
        EnableImages: true, EnableUserData: true, EnableTotalRecordCount: false
      });
      const now = getContext();
      if (session !== active || now?.key !== active.key || now?.host !== active.host) return;
      const items = (result.Items ?? []).filter(item => item.Id && item.Name &&
        !item.IsPlaceHolder && item.LocationType !== 'Virtual' &&
        !(Date.parse(item.PremiereDate) > Date.now()) &&
        !item.UserData?.Played && !(item.UserData?.PlayedPercentage > 0) &&
        !(item.UserData?.PlaybackPositionTicks > 0) &&
        (item.BackdropImageTags?.length || item.ImageTags?.Primary));
      if (items.length) active.dispose = render(active.host, active.api, active.user, items.slice(0, limit));
    } catch {
      // An unavailable or restricted library should leave the normal page usable.
      if (session === active) active.retry = setTimeout(() => {
        if (session === active) { clear(); sync(); }
      }, 12000);
    }
  }

  function queue() {
    if (queuedUpdate) return;
    queuedUpdate = setTimeout(() => {
      queuedUpdate = undefined;
      sync();
    }, 80);
  }

  const observer = new MutationObserver(records => {
    if (records.some(record => !record.target.closest?.('.mistral-spotlight'))) queue();
  });
  observer.observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden']
  });
  window.addEventListener('hashchange', queue);
  window.MistralSpotlight = {
    destroy() {
      observer.disconnect();
      window.removeEventListener('hashchange', queue);
      clearTimeout(queuedUpdate);
      clear();
      styles.remove();
      delete window.MistralSpotlight;
    }
  };
  queue();
})();
