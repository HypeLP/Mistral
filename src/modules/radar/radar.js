(() => {
  const styles = '__MISTRAL_RADAR_STYLES__';
  const styleId = 'mistral-radar-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

  const countryCodes = 'AD AE AL AR AT AU BA BE BG BO BR CA CH CL CO CR CY CZ DE DK DO EC EE EG ES FI FR GB GE GR GT HK HR HU ID IE IL IN IS IT JP KR LT LU LV MA MC MD ME MK MT MX MY NL NO NZ PA PE PH PL PT PY RO RS SA SE SG SI SK TH TR TW UA US UY VE VN ZA'.split(' ');
  const providers = [[0, ''], [8, 'Netflix'], [9, 'Prime Video'], [337, 'Disney+'], [1899, 'HBO Max'],
    [350, 'Apple TV'], [531, 'Paramount+'], [283, 'Crunchyroll'], [15, 'Hulu'], [386, 'Peacock']];
  const de = {
    launch: 'Neu & demnächst', title: 'Release Radar', country: 'Land', provider: 'Anbieter', all: 'Alle Anbieter',
    cinema: 'Kino', streaming: 'Streaming', anime: 'Anime', close: 'Schließen', loading: 'Neustarts werden geladen …',
    failure: 'Der Release Radar ist gerade nicht erreichbar.',
    setup: 'Hinterlege einen TMDB API Read Access Token in den Plugin-Einstellungen von Mistral Release Radar.',
    retry: 'Erneut versuchen', local: 'In Jellyfin öffnen', season: 'Staffel', starts: 'Kinostart',
    available: 'Im Abo bei', releases: 'Veröffentlichungen am', about: 'Datenquellen',
    previous: 'Vorherige Woche', next: 'Nächste Woche', noDay: 'Für diesen Tag sind keine Termine eingetragen.',
    original: 'Originalsendetermin', episode: 'Folge', providerDate: 'Filmstart laut TMDB',
    partial: 'Eine Datenquelle ist gerade nicht erreichbar.', details: 'Details bei', candidates: 'Termine',
    request: 'Anfragen', searching: 'Suche …', notFound: 'Nicht gefunden'
  };
  const en = {
    launch: 'New & upcoming', title: 'Release Radar', country: 'Country', provider: 'Provider', all: 'All providers',
    cinema: 'Cinema', streaming: 'Streaming', anime: 'Anime', close: 'Close', loading: 'Loading releases…',
    failure: 'Release Radar is currently unavailable.',
    setup: 'Set a TMDB API Read Access Token in the Mistral Release Radar plugin settings.',
    retry: 'Try again', local: 'Open in Jellyfin', season: 'Season', starts: 'In cinemas',
    available: 'Included with', releases: 'Releases on', about: 'Data sources',
    previous: 'Previous week', next: 'Next week', noDay: 'There are no releases listed for this day.',
    original: 'Original air date', episode: 'Episode', providerDate: 'Film release per TMDB',
    partial: 'One data source is currently unavailable.', details: 'Details on', candidates: 'releases',
    request: 'Request', searching: 'Searching…', notFound: 'Not found'
  };

  function element(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = 'mistral-radar__' + name;
    if (text) node.textContent = text;
    return node;
  }

  function button(name, text) {
    const result = element('button', name, text);
    result.type = 'button';
    result.classList.add('show-focus');
    return result;
  }

  function select(text, options) {
    const label = element('label', 'field', text);
    const control = element('span', 'select-control');
    const input = element('select', 'select');
    for (const [value, name] of options) input.add(new Option(name, value));
    control.append(input);
    label.append(control);
    return { label, input };
  }

  function safeHttps(value, allowedHosts) {
    if (!value) return '';
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== 'https:') return '';
      if (allowedHosts && !allowedHosts.includes(parsed.hostname.toLowerCase())) return '';
      return parsed.href;
    } catch {
      return '';
    }
  }

  const allowedImageHosts = [
    'image.tmdb.org', 'www.themoviedb.org', 'static.tvmaze.com',
    's1.anilist.co', 's2.anilist.co', 's3.anilist.co', 's4.anilist.co', 'cdn.anilist.co', 'img.anili.st'
  ];

  function image(url, className) {
    const safeUrl = safeHttps(url, allowedImageHosts);
    if (!safeUrl) return null;
    const art = element('img', className);
    art.alt = '';
    art.decoding = 'async';
    art.referrerPolicy = 'no-referrer';
    art.src = safeUrl;
    art.addEventListener('error', () => art.remove(), { once: true });
    return art;
  }

  function addDays(date, amount) {
    const next = new Date(date);
    next.setDate(next.getDate() + amount);
    return next;
  }

  function dateKey(date) {
    const part = value => String(value).padStart(2, '0');
    return [date.getFullYear(), part(date.getMonth() + 1), part(date.getDate())].join('-');
  }

  function mount(api, user) {
    const locale = /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language) ? 'de' : 'en';
    const t = locale === 'de' ? de : en;
    const store = 'mistral-radar:' + api.serverId() + ':' + user;
    let preferences = {};
    try { preferences = JSON.parse(localStorage.getItem(store)) || {}; } catch {}
    const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(locale, { type: 'region' }) : null;
    const countryOptions = countryCodes.map(code => [code, names?.of(code) || code]);
    countryOptions.sort((a, b) => a[1].localeCompare(b[1], locale));
    const country = select(t.country, countryOptions);
    const provider = select(t.provider, providers.map(([id, name]) => [id, name || t.all]));
    const detected = navigator.language.match(/-([a-z]{2})$/i)?.[1]?.toUpperCase();
    country.input.value = countryCodes.includes(preferences.country) ? preferences.country
      : countryCodes.includes(detected) ? detected : locale === 'de' ? 'DE' : 'US';
    provider.input.value = providers.some(([id]) => id === preferences.provider) ? preferences.provider : '0';

    let category = 'cinema';
    let request;
    let selected;
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const monday = addDays(today, -((today.getDay() + 6) % 7));
    let offset = 0;
    let activeDate = dateKey(today);
    let entries = [];
    let ready = false;
    let seerrCanRequest = null;
    async function checkSeerr() {
      if (seerrCanRequest !== null) return seerrCanRequest;
      if (typeof window.MistralSeerr?.openRequest !== 'function') return false;
      try {
        const res = await fetch(api.getUrl('Mistral/Seerr/Status'), {
          headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
        });
        const data = res.ok ? await res.json() : null;
        seerrCanRequest = Boolean(data?.configured && data?.canRequest);
      } catch {
        seerrCanRequest = false;
      }
      return seerrCanRequest;
    }
    const shortDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    const fullDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const launcher = element('div', 'launch');
    const trigger = button('trigger');
    const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    glyph.setAttribute('viewBox', '0 0 24 24');
    glyph.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(glyph.namespaceURI, 'path');
    path.setAttribute('d', 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM7 3v4M17 3v4M3 10h18m-9 3v5m-2.5-2.5h5');
    glyph.append(path);
    trigger.append(glyph, element('span', 'trigger-label', t.launch));
    trigger.setAttribute('aria-label', t.title);
    trigger.title = t.title;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'mistral-radar-dialog');
    trigger.setAttribute('aria-expanded', 'false');
    launcher.append(trigger);

    const dialog = element('dialog');
    dialog.className = 'mistral-radar';
    dialog.id = 'mistral-radar-dialog';
    dialog.setAttribute('aria-labelledby', 'mistral-radar-title');
    const header = element('header', 'header');
    const heading = element('h2', 'title', t.title);
    heading.id = 'mistral-radar-title';
    const close = button('close');
    close.setAttribute('aria-label', t.close);
    header.append(heading, country.label, close);

    const controls = element('div', 'controls');
    const filters = element('div', 'filters');
    const tabs = Object.fromEntries(['cinema', 'streaming', 'anime'].map(key => {
      const tab = button('tab', t[key]);
      tab.addEventListener('click', () => {
        if (key === category) return;
        category = key;
        load();
      });
      return [key, tab];
    }));
    filters.append(...Object.values(tabs));
    controls.append(filters, provider.label);
    const calendar = element('section', 'calendar');
    const calendarHead = element('div', 'calendar-head');
    const previous = button('week-step');
    previous.setAttribute('aria-label', t.previous);
    const weekLabel = element('strong', 'week-label');
    weekLabel.setAttribute('aria-live', 'polite');
    const next = button('week-step');
    next.setAttribute('aria-label', t.next);
    calendarHead.append(previous, weekLabel, next);
    const days = element('div', 'days');
    calendar.append(calendarHead, days);
    previous.addEventListener('click', () => changeWeek(-1));
    next.addEventListener('click', () => changeWeek(1));
    const status = element('div', 'status');
    status.setAttribute('role', 'status');
    const hero = element('section', 'hero');
    const dayPanel = element('section', 'day-panel');
    const dayTitle = element('h3', 'day-title');
    dayTitle.id = 'mistral-radar-day-title';
    dayPanel.setAttribute('aria-labelledby', dayTitle.id);
    const dayStatus = element('p', 'day-status');
    const cards = element('div', 'cards');
    dayPanel.append(dayTitle, dayStatus, cards);
    const credits = element('details', 'credits');
    const source = element('a', 'source', 'TMDB');
    source.href = 'https://www.themoviedb.org/';
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    const logo = image('https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-6c2a789596e3ef788a9dc11ae8dda14a98ed630f957ce1142084e04e0821a921.svg', 'logo');
    if (logo) {
      logo.loading = 'lazy';
      source.prepend(logo);
    }
    const statement = element('p', null, 'This product uses the TMDB API but is not endorsed or certified by TMDB.');
    const attribution = element('a', null, 'JustWatch');
    attribution.href = 'https://www.justwatch.com/';
    attribution.target = '_blank';
    attribution.rel = 'noopener noreferrer';
    const animeSource = element('a', 'source', 'AniList');
    animeSource.href = 'https://anilist.co/';
    const tvSource = element('a', 'source', 'TVmaze · CC BY-SA');
    tvSource.href = 'https://www.tvmaze.com/api#licensing';
    for (const link of [animeSource, tvSource]) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    credits.append(element('summary', null, t.about), source, statement, attribution, animeSource, tvSource);
    const skeleton = element('div', 'skeletons');
    skeleton.setAttribute('aria-hidden', 'true');
    dialog.append(header, controls, calendar, status, skeleton, dayPanel, hero, credits);
    document.body.append(dialog);

    function meta(entry) {
      const date = shortDate.format(new Date(entry.date + 'T12:00:00'));
      if (entry.source === 'anilist' || entry.source === 'tvmaze') {
        return [
          entry.season ? t.season + ' ' + entry.season : '',
          entry.episode ? t.episode + ' ' + entry.episode : '',
          entry.original ? t.original : '',
          ...entry.providers
        ].filter(Boolean).join(' · ');
      }
      if (category === 'cinema') return t.starts + ' · ' + date;
      return t.providerDate + ' · ' + date + ' · ' + t.available + ' ' + entry.providers.join(', ');
    }

    function changeWeek(change) {
      offset += change;
      activeDate = offset === 0 ? dateKey(today) : dateKey(addDays(monday, offset * 7));
      load();
    }

    function renderWeek() {
      const start = addDays(monday, offset * 7);
      weekLabel.textContent = shortDate.format(start) + ' – ' + shortDate.format(addDays(start, 6));
      previous.disabled = offset <= -4;
      next.disabled = offset >= 4;
      const buttons = [];
      for (let index = 0; index < 7; index++) {
        const date = addDays(start, index);
        const key = dateKey(date);
        const count = entries.filter(entry => entry.date === key).length;
        const day = button('day');
        day.setAttribute('aria-label', fullDate.format(date) + (ready ? ', ' + count + ' ' + t.candidates : ''));
        day.setAttribute('aria-pressed', String(activeDate === key));
        if (key === dateKey(today)) day.setAttribute('aria-current', 'date');
        day.append(element('span', 'weekday', weekday.format(date)), element('strong', 'day-number', String(date.getDate())));
        day.append(element('span', 'day-count', count ? String(count) : ''));
        day.addEventListener('click', () => {
          activeDate = key;
          for (const item of buttons) item.setAttribute('aria-pressed', String(item === day));
          renderDay();
        });
        buttons.push(day);
      }
      const focusedIndex = [...days.children].indexOf(document.activeElement);
      days.replaceChildren(...buttons);
      if (focusedIndex >= 0) buttons[focusedIndex]?.focus();
    }

    function showSkeleton() {
      const tiles = element('div', 'cards');
      for (let index = 0; index < 6; index++) {
        const tile = element('div', 'skeleton');
        tile.classList.add('mistral-skeleton');
        tiles.append(tile);
      }
      skeleton.replaceChildren(tiles);
    }

    function renderDay() {
      selected = undefined;
      hero.hidden = true;
      hero.replaceChildren();
      cards.replaceChildren();
      dayPanel.hidden = !ready;
      if (!ready) return;
      const matching = entries.filter(entry => entry.date === activeDate);
      dayTitle.textContent = t.releases + ' ' + fullDate.format(new Date(activeDate + 'T12:00:00'));
      dayStatus.textContent = matching.length ? '' : t.noDay;
      for (const entry of matching) {
        const card = button('event');
        card.setAttribute('aria-pressed', 'false');
        const art = image(entry.poster, 'event-image');
        if (art) card.append(art);
        const info = element('span', 'event-info');
        info.append(element('strong', 'name', entry.name), element('span', 'card-meta', meta(entry)));
        card.append(info);
        card.addEventListener('click', () => {
          for (const item of cards.children) item.setAttribute('aria-pressed', String(item === card));
          hero.hidden = false;
          show(entry);
          hero.scrollIntoView({ block: 'nearest' });
        });
        cards.append(card);
      }
    }

    function show(entry) {
      selected = entry;
      hero.replaceChildren();
      const art = image(entry.backdrop || entry.poster, 'backdrop');
      if (art) hero.append(art);
      const content = element('div', 'hero-content');
      const sourceName = { tmdb: 'TMDB', tvmaze: 'TVmaze', anilist: 'AniList' }[entry.source] || 'TMDB';
      const detail = element('a', 'detail', t.details + ' ' + sourceName);
      const fallbackUrl = entry.source === 'tvmaze'
        ? 'https://www.tvmaze.com/shows/' + encodeURIComponent(entry.id)
        : 'https://www.themoviedb.org/' + encodeURIComponent(entry.type) + '/' + encodeURIComponent(entry.id);
      detail.href = safeHttps(entry.link, ['www.tvmaze.com', 'tvmaze.com', 'anilist.co', 'www.themoviedb.org']) || fallbackUrl;
      detail.target = '_blank';
      detail.rel = 'noopener noreferrer';
      content.append(element('p', 'meta', meta(entry)), element('h3', 'hero-title', entry.name));
      if (entry.overview) content.append(element('p', 'overview', entry.overview));
      const actions = element('div', 'hero-actions');
      actions.append(detail);
      content.append(actions);
      hero.append(content);

      let reqBtn = null;
      checkSeerr().then(canReq => {
        if (!canReq || selected !== entry || !dialog.hasAttribute('open') || detail.textContent === t.local) return;
        reqBtn = button('request', t.request);
        reqBtn.addEventListener('click', async () => {
          if (typeof window.MistralSeerr?.openRequest !== 'function') return;
          if (!entry.source || entry.source === 'tmdb') {
            window.MistralSeerr.openRequest({
              id: entry.id,
              mediaType: entry.type === 'tv' ? 'tv' : 'movie',
              title: entry.name,
              year: entry.date ? String(entry.date).slice(0, 4) : '',
              poster: entry.poster || ''
            }, reqBtn);
            return;
          }
          reqBtn.disabled = true;
          reqBtn.textContent = t.searching;
          try {
            const res = await fetch(api.getUrl('Mistral/Seerr/Search', { query: entry.name, language: locale }), {
              headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
            });
            const list = res.ok ? await res.json() : [];
            const wantType = entry.type === 'movie' ? 'movie' : 'tv';
            const match = (Array.isArray(list) ? list : []).find(i => i.mediaType === wantType && i.id)
              || (Array.isArray(list) ? list[0] : null);
            if (match && match.id) {
              reqBtn.disabled = false;
              reqBtn.textContent = t.request;
              window.MistralSeerr.openRequest(match, reqBtn);
            } else {
              reqBtn.textContent = t.notFound;
            }
          } catch {
            reqBtn.disabled = false;
            reqBtn.textContent = t.request;
          }
        });
        actions.append(reqBtn);
      });

      if (entry.source && entry.source !== 'tmdb') return;
      api.getItems(user, {
        AnyProviderIdEquals: 'tmdb.' + entry.id,
        IncludeItemTypes: entry.type === 'movie' ? 'Movie' : 'Series',
        Fields: 'ProviderIds', Recursive: true, Limit: 5
      }).then(result => {
        const item = result.Items?.find(candidate => String(candidate.ProviderIds?.Tmdb) === String(entry.id));
        if (selected !== entry || !dialog.hasAttribute('open') || !item) return;
        detail.textContent = t.local;
        detail.href = '#/details?' + new URLSearchParams({ id: item.Id, serverId: api.serverId() });
        detail.removeAttribute('target');
        detail.addEventListener('click', dismiss, { once: true });
        if (reqBtn) reqBtn.remove();
      }).catch(() => {});
    }

    async function load() {
      request?.abort();
      const current = new AbortController();
      request = current;
      const cinema = category === 'cinema';
      const anime = category === 'anime';
      provider.label.hidden = cinema || anime;
      country.label.hidden = anime;
      for (const [key, tab] of Object.entries(tabs)) tab.setAttribute('aria-pressed', String(category === key));
      status.textContent = t.loading;
      status.setAttribute('data-quiet', '');
      ready = false;
      entries = [];
      renderWeek();
      renderDay();
      showSkeleton();
      try {
        const response = await fetch(api.getUrl('Mistral/Radar', {
          country: country.input.value, category, language: locale, provider: cinema || anime ? '0' : provider.input.value,
          week: dateKey(addDays(monday, offset * 7))
        }), { headers: { Authorization: 'MediaBrowser Token="' + api.accessToken() + '"' }, signal: current.signal, cache: 'no-store' });
        if (current.signal.aborted) return;
        if (response.status === 503 && (await response.json()).code === 'tmdb_not_configured') {
          if (!current.signal.aborted) status.textContent = t.setup;
          return;
        }
        if (!response.ok) throw new Error('Release feed unavailable');
        const result = await response.json();
        if (current.signal.aborted) return;
        entries = Array.isArray(result) ? result : result.entries;
        status.textContent = result.partial ? t.partial : '';
        ready = true;
        renderWeek();
        renderDay();
      } catch {
        if (current.signal.aborted) return;
        const retry = button('tab', t.retry);
        retry.addEventListener('click', load);
        status.replaceChildren(element('p', null, t.failure), retry);
      } finally {
        if (request === current) {
          skeleton.replaceChildren();
          status.removeAttribute('data-quiet');
        }
      }
    }

    function persist() {
      try { localStorage.setItem(store, JSON.stringify({ country: country.input.value, provider: Number(provider.input.value) })); } catch {}
      load();
    }

    function reset() {
      request?.abort();
      selected = undefined;
      trigger.setAttribute('aria-expanded', 'false');
      if (trigger.isConnected) trigger.focus();
    }

    function dismiss() {
      if (!dialog.hasAttribute('open')) return;
      if (typeof dialog.close === 'function') dialog.close();
      else {
        dialog.removeAttribute('open');
        reset();
      }
    }

    country.input.addEventListener('change', persist);
    provider.input.addEventListener('change', persist);
    close.addEventListener('click', dismiss);
    dialog.addEventListener('close', reset);
    function onBack(event) {
      if (!dialog.hasAttribute('open')
        || (!['Escape', 'BrowserBack', 'GoBack'].includes(event.key) && event.keyCode !== 10009)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dismiss();
    }
    window.addEventListener('keydown', onBack, true);
    trigger.addEventListener('click', () => {
      if (dialog.hasAttribute('open')) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      trigger.setAttribute('aria-expanded', 'true');
      close.focus();
      dialog.scrollTop = 0;
      load();
    });

    window.addEventListener('hashchange', dismiss);

    return {
      updateLauncher(host, taskbar) {
        if (taskbar) {
          if (trigger.parentElement !== taskbar) taskbar.append(trigger);
          launcher.remove();
        } else {
          if (trigger.parentElement !== launcher) launcher.append(trigger);
          if (launcher.nextElementSibling !== host) host.before(launcher);
        }
      },
      destroy() {
        window.removeEventListener('keydown', onBack, true);
        window.removeEventListener('hashchange', dismiss);
        request?.abort();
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
  }

  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(sync);
  }
  const bus = window.MistralBus;
  if (bus) {
    bus.on('dom', schedule);
    bus.on('route', schedule);
  } else {
    new MutationObserver(records => {
      if (records.some(record => (record.type === 'childList' && !record.target.closest?.('.itemsContainer, .card')) || record.attributeName === 'data-mistral-taskbar' || record.target.id === 'homeTab')) schedule();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-mistral-taskbar'] });
    window.addEventListener('hashchange', schedule);
  }
  schedule();
})();
