(() => {
  const styles = '__MISTRAL_SEARCH_STYLES__';
  const styleId = 'mistral-search-styles';
  if (document.getElementById(styleId)) return;

  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

  const groups = [
    { type: 'Movie', de: 'Filme', en: 'Movies', icon: 'movie' },
    { type: 'Series', de: 'Serien', en: 'Series', icon: 'tv' },
    { type: 'Episode', de: 'Episoden', en: 'Episodes', icon: 'play_circle' }
  ];
  const copy = {
    de: {
      title: 'Suche', all: 'Alle', placeholder: 'Filme, Serien und Episoden suchen',
      initial: 'Gib mindestens zwei Zeichen ein.', loading: 'Bibliothek wird durchsucht …',
      empty: 'Keine passenden Titel gefunden.', failure: 'Die Suche ist gerade nicht verfügbar.',
      partial: 'Einige Ergebnisse konnten nicht geladen werden.', retry: 'Erneut versuchen',
      native: 'Jellyfin-Suche öffnen', enhanced: 'Mistral-Suche öffnen',
      results: count => count === 1 ? '1 Ergebnis' : count + ' Ergebnisse'
    },
    en: {
      title: 'Search', all: 'All', placeholder: 'Search movies, series and episodes',
      initial: 'Enter at least two characters.', loading: 'Searching your library…',
      empty: 'No matching titles found.', failure: 'Search is temporarily unavailable.',
      partial: 'Some results could not be loaded.', retry: 'Try again',
      native: 'Open Jellyfin search', enhanced: 'Open Mistral search',
      results: count => count === 1 ? '1 result' : count + ' results'
    }
  };

  function element(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = 'mistral-search__' + name;
    if (text) node.textContent = text;
    return node;
  }

  function button(name, text) {
    const node = element('button', name, text);
    node.type = 'button';
    node.classList.add('show-focus');
    return node;
  }

  function icon(name) {
    const node = element('span', 'icon', name);
    node.classList.add('material-icons');
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function resultLink(item, group, api) {
    const link = element('a', 'result');
    link.classList.add('show-focus');
    link.href = '#/details?' + new URLSearchParams({
      id: item.Id,
      serverId: item.ServerId || api.serverId()
    });

    const art = element('span', 'art');
    art.setAttribute('aria-hidden', 'true');
    art.append(icon(group.icon));
    const primary = item.ImageTags?.Primary;
    const backdrop = item.BackdropImageTags?.[0];
    if (primary || backdrop) {
      const image = element('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.addEventListener('error', () => image.remove(), { once: true });
      image.src = api.getImageUrl(item.Id, {
        type: primary ? 'Primary' : 'Backdrop',
        tag: primary || backdrop,
        maxWidth: group.type === 'Episode' ? 480 : 380,
        quality: 82
      });
      art.append(image);
    }

    const label = element('span', 'label');
    label.append(element('strong', 'name', item.Name));
    const meta = group.type === 'Episode'
      ? [item.SeriesName, item.ParentIndexNumber != null && item.IndexNumber != null
        ? 'S' + item.ParentIndexNumber + ' · E' + item.IndexNumber : ''].filter(Boolean).join(' · ')
      : item.ProductionYear;
    if (meta) label.append(element('span', 'meta', String(meta)));
    link.append(art, label);
    return link;
  }

  function mount(page, api, userId) {
    const language = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language) ? 'de' : 'en';
    const t = copy[language];
    const panel = element('section');
    panel.className = 'mistral-search';
    panel.setAttribute('aria-labelledby', 'mistral-search-title');
    const heading = element('h1', 'visually-hidden', t.title);
    heading.id = 'mistral-search-title';
    const nativeToggle = button('switch', t.native);

    const field = element('label', 'field');
    const input = element('input', 'input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = t.placeholder;
    input.setAttribute('aria-label', t.placeholder);
    field.append(icon('search'), input);
    const toolbar = element('div', 'toolbar');
    toolbar.append(field, nativeToggle);

    const filters = element('div', 'filters');
    filters.classList.add('focuscontainer-x');
    const status = element('p', 'status');
    status.setAttribute('role', 'status');
    const retry = button('filter', t.retry);
    retry.hidden = true;
    const results = element('div', 'results');
    panel.append(heading, toolbar, filters, status, retry, results);

    function showStatus(message, visible = true) {
      status.classList.toggle('mistral-search__visually-hidden', !visible);
      status.textContent = message;
    }

    let activeType = '';
    let timer;
    let generation = 0;
    function queue() {
      clearTimeout(timer);
      const ticket = ++generation;
      const term = input.value.trim();
      results.replaceChildren();
      retry.hidden = true;
      if (term.length < 2) {
        showStatus(term.length ? t.initial : '');
        return;
      }
      showStatus(t.loading);
      timer = setTimeout(async () => {
        const selected = activeType ? groups.filter(group => group.type === activeType) : groups;
        const sections = await Promise.all(selected.map(async group => {
          try {
            const response = await api.getItems(userId, {
              SearchTerm: term,
              IncludeItemTypes: group.type,
              Recursive: true,
              Limit: activeType ? 24 : 6,
              EnableTotalRecordCount: false,
              ImageTypeLimit: 1
            });
            return { group, items: response.Items || [] };
          } catch {
            return { group, items: [], failed: true };
          }
        }));

        if (ticket !== generation || !panel.isConnected) return;
        let count = 0;
        for (const { group, items } of sections) {
          if (!items.length) continue;
          count += items.length;
          const section = element('section', 'group');
          section.dataset.type = group.type;
          section.append(element('h2', 'group-title', group[language]));
          const list = element('ul', 'list');
          for (const item of items) {
            const row = element('li');
            row.append(resultLink(item, group, api));
            list.append(row);
          }
          section.append(list);
          results.append(section);
        }

        const failed = sections.some(section => section.failed);
        retry.hidden = !failed;
        showStatus(failed ? (count ? t.partial : t.failure) : (count ? t.results(count) : t.empty), failed || !count);
      }, 240);
    }

    for (const { type, label } of [{ type: '', label: t.all }, ...groups.map(group => ({
      type: group.type, label: group[language]
    }))]) {
      const filter = button('filter', label);
      filter.setAttribute('aria-pressed', String(type === activeType));
      filter.addEventListener('click', () => {
        if (type === activeType) return;
        activeType = type;
        for (const control of filters.children) control.setAttribute('aria-pressed', String(control === filter));
        queue();
      });
      filters.append(filter);
    }

    const nativeReturn = button('native-return', t.enhanced);
    nativeReturn.hidden = true;
    nativeToggle.addEventListener('click', () => {
      panel.hidden = true;
      nativeReturn.hidden = false;
      page.removeAttribute('data-mistral-search');
      const nativeInput = page.querySelector('.searchFields input');
      (nativeInput || nativeReturn).focus();
    });
    nativeReturn.addEventListener('click', () => {
      nativeReturn.hidden = true;
      panel.hidden = false;
      page.setAttribute('data-mistral-search', '');
      input.focus();
    });
    input.addEventListener('input', queue);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        const firstResult = results.querySelector('a');
        if (firstResult) {
          event.preventDefault();
          firstResult.focus();
        }
      }
    });
    retry.addEventListener('click', () => {
      input.focus();
      queue();
    });

    const fromNativeInput = page.contains(document.activeElement);
    page.append(panel, nativeReturn);
    page.setAttribute('data-mistral-search', '');
    if (fromNativeInput && !matchMedia('(pointer: coarse)').matches) input.focus();

    return () => {
      clearTimeout(timer);
      generation++;
      page.removeAttribute('data-mistral-search');
      panel.remove();
      nativeReturn.remove();
    };
  }

  let attached;
  let frame;
  function sync() {
    const route = location.hash.replace(/^#!?/, '').split('?')[0];
    const page = /^\/?search\/?$/.test(route) ? document.querySelector('#searchPage:not(.hide)') : null;
    const api = window.ApiClient;
    const userId = api?.getCurrentUserId?.();
    if (attached && (attached.page !== page || attached.userId !== userId)) {
      const previous = attached;
      attached = undefined;
      previous.destroy();
    }
    if (page && userId && !attached && page.querySelector('.searchFields input')) {
      attached = { page, userId, destroy: mount(page, api, userId) };
    }
  }
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      sync();
    });
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', schedule);
  schedule();
})();
