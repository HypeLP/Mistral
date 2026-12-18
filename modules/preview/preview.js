(() => {
  const styles = '__MISTRAL_PREVIEW_STYLES__';
  const styleId = 'mistral-preview-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
  const copy = german ? {
    preview: 'Vorschau', details: 'Details', pause: 'Trailer pausieren', resume: 'Trailer abspielen',
    youtube: 'YouTube-Trailer laden', openYoutube: 'Auf YouTube ansehen',
    missing: 'Kein Trailer hinterlegt', unavailable: 'Trailer gerade nicht abspielbar',
    film: 'Film', series: 'Serie', minute: 'Min.'
  } : {
    preview: 'Preview', details: 'Details', pause: 'Pause trailer', resume: 'Play trailer',
    youtube: 'Load YouTube trailer', openYoutube: 'Watch on YouTube',
    missing: 'No trailer listed', unavailable: 'Trailer unavailable',
    film: 'Movie', series: 'Series', minute: 'min'
  };

  let current;
  let dismissedCard;
  let delay;
  let dismissal;

  function element(tag, name, text) {
    const node = document.createElement(tag);
    node.className = name ? 'mistral-preview__' + name : 'mistral-preview';
    if (text) node.textContent = text;
    return node;
  }

  function cardAt(target) {
    if (!(target instanceof Element) || target.closest(
      '.dialog, .MuiModal-root, dialog[open], #videoOsdPage'
    )) return null;
    const card = target.closest('.card[data-id]:is([data-type="Movie"], [data-type="Series"])');
    return card?.querySelector('.cardScalable') ? card : null;
  }

  function within(state, target) {
    return target instanceof Node && (state.card.contains(target) || state.panel?.contains(target));
  }

  function stopVideo(video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  function close() {
    clearTimeout(delay);
    keepOpen();
    if (!current) return;
    const state = current;
    current = undefined;
    state.stopTrailer?.();
    state.panel?.remove();
    state.observer?.disconnect();
  }

  function keepOpen() {
    clearTimeout(dismissal);
    dismissal = undefined;
  }

  function leave() {
    if (!current.panel) {
      close();
      return;
    }
    if (!dismissal) dismissal = setTimeout(close, 120);
  }

  function position(state) {
    const { card, panel } = state;
    if (current !== state || !panel) return;
    if (!card.isConnected) {
      close();
      return;
    }

    const anchor = (card.querySelector('.cardScalable') || card).getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const edge = 12;
    const left = Math.min(innerWidth - box.width - edge,
      Math.max(edge, anchor.left + (anchor.width - box.width) / 2));
    const top = Math.min(innerHeight - box.height - edge,
      Math.max(edge, anchor.top - 8));
    panel.style.left = Math.max(edge, left) + 'px';
    panel.style.top = Math.max(edge, top) + 'px';
    panel.style.visibility = 'visible';
  }

  function setImage(art, item, api) {
    const backdrop = item.BackdropImageTags?.[0];
    const poster = item.ImageTags?.Primary;
    if (!backdrop && !poster) return;
    const picture = element('img', 'image');
    picture.alt = '';
    picture.decoding = 'async';
    function show(useBackdrop) {
      picture.classList.toggle('mistral-preview__image--poster', !useBackdrop);
      picture.src = api.getImageUrl(item.Id, {
        type: useBackdrop ? 'Backdrop' : 'Primary',
        index: 0,
        tag: useBackdrop ? backdrop : poster,
        maxWidth: Math.min(960, Math.ceil(360 * (devicePixelRatio || 1))),
        quality: 90
      });
    }
    picture.addEventListener('error', () => {
      if (poster && !picture.classList.contains('mistral-preview__image--poster')) show(false);
      else picture.remove();
    });
    show(Boolean(backdrop));
    art.prepend(picture);
  }

  function youtubeId(item) {
    for (const trailer of item.RemoteTrailers ?? []) {
      try {
        const url = new URL(trailer.Url);
        let id;
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          if (url.hostname === 'youtu.be') id = url.pathname.split('/')[1];
          if (['www.youtube.com', 'youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
            id = url.searchParams.get('v') || /^\/(?:embed|shorts)\/([^/]+)/.exec(url.pathname)?.[1];
          }
        } else if (url.protocol === 'plugin:' && url.hostname === 'plugin.video.youtube') {
          id = url.searchParams.get('videoid');
        }
        if (/^[A-Za-z0-9_-]{11}$/.test(id ?? '')) return id;
      } catch {
        // Ignore invalid or unsupported metadata URLs.
      }
    }
  }

  function showRemote(state, item, art, actions, preference, localFailed) {
    if (current !== state) return;
    const id = youtubeId(item);
    if (!id) {
      actions.append(element('span', 'status', localFailed ? copy.unavailable : copy.missing));
      return;
    }

    const play = element('button', 'trailer-toggle', copy.youtube);
    play.type = 'button';
    actions.append(play);
    function open() {
      if (current !== state || state.frame) return;
      const frame = element('iframe', 'embed');
      frame.title = 'YouTube · ' + item.Name;
      frame.sandbox = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox';
      frame.allow = 'autoplay; encrypted-media; fullscreen';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&playsinline=1';
      state.frame = frame;
      art.append(frame);
      const link = element('a', 'external', copy.openYoutube);
      link.href = 'https://www.youtube.com/watch?v=' + id;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      play.replaceWith(link);
    }
    play.addEventListener('click', () => {
      try { sessionStorage.setItem(preference, '1'); } catch {}
      open();
    });
    try { if (sessionStorage.getItem(preference) === '1') open(); } catch {}
  }

  function addTrailer(state, api, trailer, art, actions, fallback) {
    const token = api.accessToken?.();
    if (current !== state) return;
    if (!token || !trailer) {
      fallback(false);
      return;
    }

    function attempt(convert) {
      const video = element('video', 'video');
      video.muted = video.defaultMuted = true;
      video.playsInline = true;
      video.disablePictureInPicture = true;
      video.preload = 'none';
      const deviceId = convert ? api.deviceId?.() : undefined;
      const playSessionId = convert ? 'mistral-preview-' + Date.now().toString(36) + Math.random().toString(36).slice(2) : undefined;
      const toggle = element('button', 'trailer-toggle', copy.pause);
      toggle.type = 'button';
      toggle.hidden = true;
      let timeout;

      function cleanup() {
        clearTimeout(timeout);
        state.stopTrailer = undefined;
        stopVideo(video);
        video.remove();
        toggle.remove();
        if (deviceId && playSessionId) {
          fetch(api.getUrl('Videos/ActiveEncodings', { deviceId, playSessionId }), {
            method: 'DELETE', headers: { Authorization: 'MediaBrowser Token="' + token + '"' }
          }).catch(() => {});
        }
      }

      function failed() {
        if (current !== state || state.stopTrailer !== cleanup) return;
        cleanup();
        if (!convert) attempt(true);
        else fallback(true);
      }

      function play() {
        timeout = setTimeout(failed, convert ? 10000 : 4500);
        video.play().catch(error => {
          if (current !== state || state.stopTrailer !== cleanup) return;
          if (error.name !== 'NotAllowedError') {
            failed();
            return;
          }
          clearTimeout(timeout);
          toggle.textContent = copy.resume;
          toggle.hidden = false;
        });
      }
      toggle.addEventListener('click', () => {
        if (video.paused) play();
        else video.pause();
      });
      video.addEventListener('playing', () => {
        clearTimeout(timeout);
        video.classList.add('mistral-preview__video--playing');
        toggle.textContent = copy.pause;
        toggle.hidden = false;
      });
      video.addEventListener('pause', () => { toggle.textContent = copy.resume; });
      video.addEventListener('ended', () => {
        video.classList.remove('mistral-preview__video--playing');
        toggle.textContent = copy.resume;
      });
      video.addEventListener('error', failed, { once: true });

      state.stopTrailer = cleanup;
      art.append(video);
      actions.append(toggle);
      const path = 'Videos/' + encodeURIComponent(trailer.Id) + '/stream';
      video.src = convert
        ? api.getUrl(path + '.mp4', {
          api_key: token, static: false, videoCodec: 'h264', audioCodec: 'aac',
          maxWidth: 960, maxHeight: 540, videoBitRate: 1500000, deviceId, playSessionId
        })
        : api.getUrl(path, { static: true, api_key: token });
      play();
    }

    attempt(false);
  }
  async function show(state) {
    const api = window.ApiClient;
    const user = api?.getCurrentUserId?.();
    const id = state.card.dataset.id;
    if (!user || !id || current !== state || !state.card.isConnected || document.hidden) return;
    const detailsRequest = api.getItem(user, id).catch(() => null);
    const trailerRequest = api.getLocalTrailers?.(user, id).catch(() => []);
    const item = await detailsRequest;
    if (current !== state || !item || !state.card.isConnected || !['Movie', 'Series'].includes(item.Type)) return;

    const panel = element('section');
    panel.setAttribute('aria-label', copy.preview + ' · ' + item.Name);
    panel.style.visibility = 'hidden';
    const art = element('div', 'art');
    setImage(art, item, api);
    const body = element('div', 'body');
    const minutes = item.Type === 'Movie' ? Math.round(item.RunTimeTicks / 600000000) : 0;
    const duration = minutes > 0 ? minutes + ' ' + copy.minute : '';
    const facts = [item.ProductionYear, item.Type === 'Movie' ? copy.film : copy.series, duration, item.Genres?.[0]].filter(Boolean);
    const details = element('a', 'details', copy.details);
    details.href = '#/details?' + new URLSearchParams({ id, serverId: api.serverId() });
    body.append(element('h2', 'title', item.Name), element('p', 'meta', facts.join(' · ')));
    if (item.Overview) body.append(element('p', 'overview', item.Overview));
    const actions = element('div', 'actions');
    actions.append(details);
    body.append(actions);

    panel.append(art, body);
    state.panel = panel;
    document.body.append(panel);
    position(state);
    if (typeof ResizeObserver === 'function') {
      state.observer = new ResizeObserver(() => position(state));
      state.observer.observe(panel);
    }

    const trailers = await trailerRequest;
    const trailer = trailers?.find(entry => entry.Id && !entry.IsPlaceHolder && entry.LocationType !== 'Virtual');
    const preference = 'mistral-preview-youtube:' + api.serverId() + ':' + user;
    addTrailer(state, api, trailer, art, actions,
      localFailed => showRemote(state, item, art, actions, preference, localFailed));
  }

  document.addEventListener('pointerover', event => {
    if (!pointer.matches || event.pointerType !== 'mouse' || document.documentElement.classList.contains('layout-tv')) return;
    if (dismissedCard) {
      if (dismissedCard.contains(event.target)) return;
      dismissedCard = undefined;
    }
    if (current && within(current, event.target)) {
      keepOpen();
      return;
    }
    const card = cardAt(event.target);
    if (!card) {
      if (current) leave();
      return;
    }
    close();
    const state = current = { card };
    delay = setTimeout(() => show(state), 3000);
  });

  document.addEventListener('pointerout', event => {
    if (!current || !within(current, event.target) || within(current, event.relatedTarget)) return;
    if (!event.relatedTarget && current.frame === document.elementFromPoint(event.clientX, event.clientY)) return;
    leave();
  });

  document.addEventListener('pointermove', event => {
    if (!current || event.pointerType !== 'mouse') return;
    if (within(current, event.target)) keepOpen();
    else leave();
  });

  document.addEventListener('pointerdown', event => {
    if (current && !current.panel?.contains(event.target)) close();
  }, true);
  document.addEventListener('scroll', event => {
    if (current && !current.panel?.contains(event.target)) close();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !current) return;
    if (current.panel) {
      event.preventDefault();
      event.stopPropagation();
    }
    dismissedCard = current.card;
    close();
  }, true);
  window.addEventListener('hashchange', close);
  window.addEventListener('blur', () => {
    setTimeout(() => {
      if (!current?.frame || document.activeElement !== current.frame) close();
    }, 0);
  });
  window.addEventListener('resize', () => { if (current?.panel) position(current); });
})();
