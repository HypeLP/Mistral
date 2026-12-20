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
  let destroyed = false;
  let recentItems;
  let firstArtwork;
  let firstLogo;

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

  function loadImage(url, signal, name = 'image') {
    return new Promise(resolve => {
      if (signal.aborted) {
        resolve();
        return;
      }

      const image = el('img', name);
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

  async function loadTitleLogo(api, item, width, signal) {
    const url = api.getImageUrl(item.Id, { type: 'Logo', tag: item.ImageTags.Logo, maxWidth: width });
    const logo = await loadImage(url, signal, 'logo');
    if (!logo?.naturalWidth || !logo.naturalHeight) return undefined;
    logo.alt = item.Name;
    if (logo.decode) await logo.decode().catch(() => {});
    return logo;
  }

  function renderMetadata(metadata, item) {
    const isMovie = item.Type === 'Movie';
    const minutes = isMovie && item.RunTimeTicks > 0 ? Math.round(item.RunTimeTicks / 600000000) : 0;
    const duration = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : minutes ? `${minutes} min` : '';
    const facts = [item.OfficialRating, duration, item.ProductionYear, isMovie ? labels.movie : labels.series, item.Genres?.[0]]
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

  function createHero(host) {
    const tv = document.documentElement.classList.contains('layout-tv');
    const hero = el('section');
    hero.classList.add('focuscontainer-x');
    hero.setAttribute('aria-label', labels.spotlight);
    hero.setAttribute('aria-busy', 'true');
    hero.setAttribute('data-mistral-spotlight-pending', '');
    if (tv) hero.setAttribute('data-scroll-mode-y', 'custom');
    const media = el('div', 'media');
    media.setAttribute('aria-hidden', 'true');
    hero.append(media);
    host.classList.add('mistral-spotlight-host');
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

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let parallaxFrame;
    function parallaxEnabled() {
      if (tv || reduceMotion.matches) return false;
      try {
        const api = window.ApiClient;
        const key = `mistral:settings:${api?.serverId?.() || 'default'}:${api?.getCurrentUserId?.() || 'anon'}`;
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (saved && typeof saved.detailParallax === 'boolean') return saved.detailParallax;
      } catch {}
      return true;
    }
    function updateParallax() {
      parallaxFrame = undefined;
      if (!parallaxEnabled()) {
        hero.style.setProperty('--spotlight-parallax', '0px');
        hero.style.setProperty('--spotlight-scale', '1');
        return;
      }
      const scrollY = Math.max(window.scrollY || 0, document.documentElement.scrollTop || 0);
      const maxShift = Math.round(Math.max(110, Math.min(220, window.innerHeight * 0.16)));
      const shift = Math.min(maxShift, Math.round(scrollY * 0.34 * 10) / 10);
      const progress = Math.min(1, scrollY / Math.max(480, window.innerHeight * 0.8));
      hero.style.setProperty('--spotlight-parallax', `${shift}px`);
      hero.style.setProperty('--spotlight-scale', (1.14 + progress * 0.06).toFixed(4));
    }
    function scheduleParallax() {
      if (parallaxFrame === undefined) parallaxFrame = requestAnimationFrame(updateParallax);
    }
    function onSettingsChanged() {
      alignToViewport();
      scheduleParallax();
    }
    window.addEventListener('scroll', scheduleParallax, { passive: true });
    window.addEventListener('resize', scheduleParallax, { passive: true });
    window.addEventListener('mistral:settings-changed', onSettingsChanged);
    updateParallax();

    return {
      hero, media, alignToViewport,
      dispose() {
        window.removeEventListener('scroll', scheduleParallax);
        window.removeEventListener('resize', scheduleParallax);
        window.removeEventListener('mistral:settings-changed', onSettingsChanged);
        if (parallaxFrame !== undefined) cancelAnimationFrame(parallaxFrame);
        layout.disconnect();
        hero.remove();
        host.classList.remove('mistral-spotlight-host');
      }
    };
  }

  function render(host, api, user, items, spotlight) {
    const tv = document.documentElement.classList.contains('layout-tv');
    const previousFocus = document.activeElement;
    const setInitialFocus = tv && window.scrollY < 2 &&
      (previousFocus === document.body || host.contains(previousFocus));
    const { hero, media, alignToViewport } = spotlight;

    const body = el('div', 'body');
    const title = el('h2', 'title');
    const metadata = el('div', 'meta');
    const overview = el('p', 'overview');
    const actions = el('div', 'actions');
    actions.hidden = true;
    const play = el('button', 'play');
    play.type = 'button';
    const playIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    playIcon.setAttribute('viewBox', '0 0 24 24');
    playIcon.setAttribute('aria-hidden', 'true');
    const playPath = document.createElementNS(playIcon.namespaceURI, 'path');
    playPath.setAttribute('d', 'm8 5 12 7-12 7z');
    playIcon.append(playPath);
    const playText = document.createElement('span');
    playText.textContent = german ? 'Abspielen' : 'Play';
    play.append(playIcon, playText);

    const details = el('a', 'link');
    const info = el('span', 'info', 'i');
    info.setAttribute('aria-hidden', 'true');
    details.append(info, labels.details);
    actions.append(play, details);
    body.append(title, metadata, overview, actions);

    let currentSpotlightItem = null;
    play.addEventListener('click', () => {
      const item = currentSpotlightItem;
      if (!item?.Id) return;
      const resume = (item.UserData?.PlaybackPositionTicks || 0) > 0;
      const bridge = document.querySelector('[is="emby-itemscontainer"]');
      if (bridge) {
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
          const handled = !trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          if (handled) return;
        } finally {
          trigger.remove();
        }
      }
      location.hash = details.href;
    });

    const controls = el('div', 'controls');
    const markers = el('div', 'markers');
    markers.setAttribute('role', 'group');
    markers.setAttribute('aria-label', labels.browse);

    function arrowButton(direction, label, pathData) {
      const btn = el('button', 'arrow');
      btn.type = 'button';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const p = document.createElementNS(svg.namespaceURI, 'path');
      p.setAttribute('d', pathData);
      svg.append(p);
      btn.append(svg);
      btn.addEventListener('click', () => {
        if (items.length < 2) return;
        paused = !autoplay;
        updatePause();
        change(direction);
      });
      return btn;
    }

    const prevBtn = arrowButton(-1, german ? 'Vorheriger Titel' : 'Previous title', 'M15 18l-6-6 6-6');
    const nextBtn = arrowButton(1, german ? 'Nächster Titel' : 'Next title', 'M9 18l6-6-6-6');

    const picks = items.map((item, position) => {
      const marker = el('button', 'marker');
      marker.type = 'button';
      marker.title = item.Name;
      marker.setAttribute('aria-label', item.Name);
      marker.addEventListener('click', () => {
        paused = !autoplay;
        updatePause();
        if (index === position) {
          refresh();
          return;
        }
        index = position;
        show();
      });
      return marker;
    });
    controls.hidden = items.length < 2;
    markers.append(prevBtn, ...picks, nextBtn);
    controls.append(markers);
    hero.append(body, controls);
    hero.removeAttribute('data-mistral-spotlight-pending');
    alignToViewport();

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
    let artworkAnimationEnd;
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

    function userSettings() {
      try {
        const key = `mistral:settings:${api?.serverId?.() || 'default'}:${api?.getCurrentUserId?.() || 'anon'}`;
        return JSON.parse(localStorage.getItem(key) || 'null') || {};
      } catch {
        return {};
      }
    }

    function effectiveInterval() {
      const saved = userSettings().spotlightInterval;
      if (saved === 0) return 0;
      if (typeof saved === 'number' && saved >= 3000) return saved;
      return interval;
    }

    function trailersAllowed() {
      const saved = userSettings().spotlightTrailers;
      return typeof saved === 'boolean' ? saved : true;
    }

    function rotateAfter(delay) {
      clearTimeout(rotation);
      const ms = delay ?? effectiveInterval();
      if (ms > 0 && inView && !document.hidden && !paused && items.length > 1) {
        rotation = setTimeout(() => change(1), ms);
      }
    }

    async function startTrailer() {
      if (config.mode === 'image' || !trailersAllowed() || trailerAttempted || typeof api.getLocalTrailers !== 'function') return;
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
      rotateAfter(effectiveInterval());
      startTrailer();
    }

    function settleArtwork() {
      clearTimeout(artworkTransition);
      if (artworkAnimationEnd) image?.removeEventListener('animationend', artworkAnimationEnd);
      artworkAnimationEnd = undefined;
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
        artworkAnimationEnd = () => {
          if (image === nextImage) settleArtwork();
        };
        image.addEventListener('animationend', artworkAnimationEnd, { once: true });
        artworkTransition = setTimeout(settleArtwork, 850);
        media.append(image);
        return;
      }

      image?.remove();
      if (nextImage) media.prepend(nextImage);
      image = nextImage;
    }

    function renderTitle(item, logo) {
      if (logo) {
        logo.alt = item.Name;
        title.replaceChildren(logo);
      } else {
        title.textContent = item.Name;
      }
    }

    function renderItem(item, logo) {
      currentSpotlightItem = item;
      renderTitle(item, logo);
      renderMetadata(metadata, item);
      overview.textContent = item.Overview ?? '';
      overview.hidden = !overview.textContent;
      const resume = (item.UserData?.PlaybackPositionTicks || 0) > 0;
      playText.textContent = resume ? (german ? 'Fortsetzen' : 'Resume') : (german ? 'Abspielen' : 'Play');
      details.href = `#/details?id=${encodeURIComponent(item.Id)}&serverId=${encodeURIComponent(api.serverId())}`;
      actions.hidden = false;
      picks.forEach((marker, position) => {
        if (position === index) marker.setAttribute('aria-current', 'true');
        else marker.removeAttribute('aria-current');
      });
      hero.removeAttribute('aria-busy');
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
      requestedWidth = imageWidth(media);
      const artworkKey = JSON.stringify([api.serverId(), user, item.Id, requestedWidth,
        item.BackdropImageTags, item.ImageTags?.Primary]);
      const logoTag = item.ImageTags?.Logo;
      const logoWidth = Math.max(240, Math.min(1280, Math.ceil(Math.min(520, body.getBoundingClientRect().width) * (window.devicePixelRatio || 1))));
      const logoKey = JSON.stringify([api.serverId(), user, item.Id, logoTag, logoWidth]);
      const cachedLogo = logoTag && firstLogo?.key === logoKey &&
        (!firstLogo.image.isConnected || title.contains(firstLogo.image)) ? firstLogo.image : undefined;
      const logoPromise = logoTag && !cachedLogo
        ? loadTitleLogo(api, item, logoWidth, request.signal).catch(() => undefined)
        : undefined;
      try {
        try {
          if (firstArtwork?.key === artworkKey && !firstArtwork.image.isConnected) {
            nextImage = firstArtwork.image;
          } else {
            nextImage = await loadArtwork(api, item, requestedWidth, request.signal);
          }
        } catch {
          // A title remains usable when its backdrop cannot be loaded.
        }
        if (artworkRequest !== request) return;
        if (index === 0 && nextImage) firstArtwork = { key: artworkKey, image: nextImage };
        displayArtwork(nextImage);
        renderItem(item, cachedLogo);

        if (logoPromise) {
          const logo = await logoPromise;
          if (artworkRequest !== request) return;
          if (logo) {
            if (index === 0) firstLogo = { key: logoKey, image: logo };
            renderTitle(item, logo);
          }
        }

        if (initialFocus && (document.activeElement === previousFocus || document.activeElement === document.body)) {
          details.focus({ preventScroll: true });
        }
        initialFocus = false;
      } finally {
        clearTimeout(timeout);
        if (artworkRequest === request) {
          artworkRequest = undefined;
          refresh();
        }
      }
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

    function onFocusIn(event) {
      if (tv && !hero.contains(event.relatedTarget) && window.scrollY > 0) window.scrollTo(0, 0);
      const keyboardFocus = tv || Boolean(event.target?.matches?.(':focus-visible'));
      if (keyboardFocus && !paused) setPaused(true);
    }
    function onFocusOut(event) {
      if (!hero.contains(event.relatedTarget)) setPaused(!autoplay);
    }

    let swipeStart = null;
    function onTouchStart(event) {
      if (items.length < 2 || event.touches.length !== 1) {
        swipeStart = null;
        return;
      }
      const touch = event.touches[0];
      swipeStart = { x: touch.clientX, y: touch.clientY };
    }
    function onTouchEnd(event) {
      if (!swipeStart || event.changedTouches.length !== 1) {
        swipeStart = null;
        return;
      }
      const touch = event.changedTouches[0];
      const dx = touch.clientX - swipeStart.x;
      const dy = touch.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        paused = !autoplay;
        updatePause();
        change(dx < 0 ? 1 : -1);
      }
    }

    function onSpotlightSettings() {
      if (!trailersAllowed()) stopVideo();
      refresh();
    }

    hero.addEventListener('focusin', onFocusIn);
    hero.addEventListener('focusout', onFocusOut);
    hero.addEventListener('touchstart', onTouchStart, { passive: true });
    hero.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('mistral:settings-changed', onSpotlightSettings);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('resize', resize);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= 0.25;
      refresh();
    }, { threshold: 0.25 });
    visibility.observe(hero);
    updatePause();
    renderItem(items[0]);
    show();

    return () => {
      inView = false;
      window.removeEventListener('resize', resize);
      visibility.disconnect();
      clearTimeout(rotation);
      artworkRequest?.abort();
      artworkRequest = undefined;
      settleArtwork();
      stopVideo();
      document.removeEventListener('visibilitychange', refresh);
      hero.removeEventListener('focusin', onFocusIn);
      hero.removeEventListener('focusout', onFocusOut);
      hero.removeEventListener('touchstart', onTouchStart);
      hero.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('mistral:settings-changed', onSpotlightSettings);
      body.remove();
      controls.remove();
      media.replaceChildren();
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
    session?.spotlight?.dispose();
    session = undefined;
  }

  function setItems(active, items) {
    if (JSON.stringify(active.items) === JSON.stringify(items)) return;
    active.dispose?.();
    active.dispose = undefined;
    active.items = items;
    if (!items.length) {
      active.spotlight?.dispose();
      active.spotlight = undefined;
      return;
    }
    active.spotlight ??= createHero(active.host);
    active.dispose = render(active.host, active.api, active.user, items, active.spotlight);
  }

  async function sync() {
    const context = getContext();
    if (!context) { clear(); return; }
    if (session?.host === context.host && session.key === context.key && session.api === context.api) return;

    clear();
    const active = session = context;
    try {
      if (recentItems?.key === active.key && recentItems.api === active.api) {
        setItems(active, recentItems.items);
      } else {
        recentItems = undefined;
        firstArtwork = undefined;
        firstLogo = undefined;
        active.spotlight = createHero(active.host);
      }
      const result = await active.api.getItems(active.user, {
        IncludeItemTypes: 'Movie,Series', Recursive: true, IsPlayed: false,
        SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 60,
        Fields: 'Overview,Genres,ProviderIds', EnableImageTypes: 'Backdrop,Primary,Logo', ImageTypeLimit: 3,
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
      const selectedItems = items.slice(0, limit);
      recentItems = { key: active.key, api: active.api, items: selectedItems };
      setItems(active, selectedItems);
    } catch {
      // An unavailable or restricted library should leave the normal page usable.
      if (session === active) {
        if (!active.dispose) {
          active.spotlight?.dispose();
          active.spotlight = undefined;
        }
        active.retry = setTimeout(() => {
          if (session === active) { clear(); sync(); }
        }, 12000);
      }
    }
  }

  function queue() {
    if (queuedUpdate) return;
    queuedUpdate = true;
    Promise.resolve().then(() => {
      queuedUpdate = false;
      if (!destroyed) sync();
    });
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
      destroyed = true;
      observer.disconnect();
      window.removeEventListener('hashchange', queue);
      clear();
      recentItems = undefined;
      firstArtwork = undefined;
      firstLogo = undefined;
      styles.remove();
      delete window.MistralSpotlight;
    }
  };
  queue();
})();
