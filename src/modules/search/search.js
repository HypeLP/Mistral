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
    const ambientId = group.type === 'Episode' && item.SeriesId ? item.SeriesId : item.Id;
    if (ambientId) link.dataset.id = ambientId;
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
    toolbar.append(field);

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
    let recentCache = null;
    let seerrAvailable = null;
    let seerrCanManage = false;
    let activeDialog = null;
    let trendingKind = 'all';
    const trendingCache = new Map();

    const reqCopy = language === 'de' ? {
      heading: 'Nicht in deiner Bibliothek – Anfragen',
      discoverHeading: 'Entdecken & Anfragen',
      tabTrending: 'Trending',
      tabMovies: 'Filme',
      tabTv: 'Serien',
      tabAnime: 'Anime',
      myRequests: 'Meine Requests',
      allRequests: 'Alle Requests',
      requestsTitle: 'Anfragen',
      filterAll: 'Alle',
      filterPending: 'Ausstehend',
      filterApproved: 'Freigegeben',
      filterAvailable: 'Verfügbar',
      reqPending: 'Ausstehend',
      reqApproved: 'Freigegeben',
      reqDeclined: 'Abgelehnt',
      approve: 'Annehmen',
      decline: 'Ablehnen',
      remove: 'Löschen',
      noRequests: 'Keine Anfragen vorhanden.',
      loadingRequests: 'Anfragen werden geladen …',
      by: name => `von ${name}`,
      request: 'Anfragen',
      sending: 'Wird gesendet …',
      requested: 'Angefragt ✓',
      processing: 'In Bearbeitung',
      partial: 'Teilweise da · Anfragen',
      failed: 'Anfrage fehlgeschlagen.',
      movie: 'Film',
      series: 'Serie',
      loadingOptions: 'Optionen werden geladen …',
      optionsFallback: 'Optionen konnten nicht geladen werden – es werden die Seerr-Standards verwendet.',
      defaultsHint: 'Es werden die Standard-Einstellungen von Seerr verwendet.',
      server: 'Server',
      quality: 'Qualität',
      rootFolder: 'Speicherort',
      seasons: 'Staffeln',
      selectAll: 'Alle auswählen',
      selectNone: 'Keine',
      seasonLabel: n => `Staffel ${n}`,
      episodes: n => n === 1 ? '1 Ep.' : `${n} Ep.`,
      statusAvailable: 'Vorhanden',
      statusRequested: 'Angefragt',
      statusProcessing: 'Läuft',
      cancel: 'Abbrechen',
      close: 'Schließen',
      free: 'frei',
      defaultTag: 'Standard'
    } : {
      heading: 'Not in your library – Request',
      discoverHeading: 'Discover & Request',
      tabTrending: 'Trending',
      tabMovies: 'Movies',
      tabTv: 'Series',
      tabAnime: 'Anime',
      myRequests: 'My requests',
      allRequests: 'All requests',
      requestsTitle: 'Requests',
      filterAll: 'All',
      filterPending: 'Pending',
      filterApproved: 'Approved',
      filterAvailable: 'Available',
      reqPending: 'Pending',
      reqApproved: 'Approved',
      reqDeclined: 'Declined',
      approve: 'Approve',
      decline: 'Decline',
      remove: 'Delete',
      noRequests: 'No requests yet.',
      loadingRequests: 'Loading requests…',
      by: name => `by ${name}`,
      request: 'Request',
      sending: 'Sending …',
      requested: 'Requested ✓',
      processing: 'Processing',
      partial: 'Partial · Request',
      failed: 'Request failed.',
      movie: 'Movie',
      series: 'Series',
      loadingOptions: 'Loading options…',
      optionsFallback: 'Could not load options — Seerr defaults will be used.',
      defaultsHint: 'Seerr default settings will be used.',
      server: 'Server',
      quality: 'Quality',
      rootFolder: 'Root folder',
      seasons: 'Seasons',
      selectAll: 'Select all',
      selectNone: 'None',
      seasonLabel: n => `Season ${n}`,
      episodes: n => n === 1 ? '1 ep.' : `${n} eps.`,
      statusAvailable: 'Available',
      statusRequested: 'Requested',
      statusProcessing: 'Processing',
      cancel: 'Cancel',
      close: 'Close',
      free: 'free',
      defaultTag: 'Default'
    };

    function formatBytes(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
      const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
      let val = bytes;
      let idx = 0;
      while (val >= 1024 && idx < units.length - 1) { val /= 1024; idx++; }
      const digits = val >= 100 || idx < 3 ? 0 : 1;
      return `${val.toLocaleString(language === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: digits })} ${units[idx]}`;
    }

    async function checkSeerr() {
      if (seerrAvailable !== null) return seerrAvailable;
      try {
        const res = await fetch(api.getUrl('Mistral/Seerr/Status'), {
          headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
        });
        if (!res.ok) { seerrAvailable = false; seerrCanManage = false; return false; }
        const data = await res.json();
        seerrAvailable = Boolean(data?.configured);
        seerrCanManage = Boolean(data?.canManage);
        if (seerrAvailable) myRequestsBtn.hidden = false;
        return seerrAvailable;
      } catch {
        seerrAvailable = false;
        seerrCanManage = false;
        return false;
      }
    }

    async function fetchTrending(kind) {
      if (trendingCache.has(kind)) return trendingCache.get(kind);
      if (!(await checkSeerr())) return [];
      try {
        const res = await fetch(api.getUrl('Mistral/Seerr/Trending', { type: kind, language }), {
          headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
        });
        if (!res.ok) return [];
        const list = await res.json();
        const safe = Array.isArray(list) ? list : [];
        trendingCache.set(kind, safe);
        return safe;
      } catch {
        return [];
      }
    }

    function openRequestsManager(triggerBtn) {
      closeRequestDialog();
      const dialog = element('dialog', 'req-dialog mistral-search__mgr-dialog');
      dialog.setAttribute('aria-label', reqCopy.requestsTitle);

      const head = element('div', 'req-dialog-head');
      const titleWrap = element('div', 'req-dialog-info');
      titleWrap.append(element('h3', 'req-dialog-title', reqCopy.requestsTitle));
      const closeBtn = element('button', 'req-dialog-close');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', reqCopy.close);
      closeBtn.addEventListener('click', closeRequestDialog);
      head.append(titleWrap, closeBtn);

      let scope = 'mine';
      let filter = 'all';

      const controls = element('div', 'mgr-controls');
      if (seerrCanManage) {
        const scopeBar = element('div', 'mgr-pills');
        for (const [val, label] of [['mine', reqCopy.myRequests], ['all', reqCopy.allRequests]]) {
          const b = element('button', 'mgr-pill', label);
          b.type = 'button';
          b.setAttribute('aria-pressed', String(val === scope));
          b.addEventListener('click', () => {
            if (scope === val) return;
            scope = val;
            for (const el of scopeBar.children) el.setAttribute('aria-pressed', String(el === b));
            load();
          });
          scopeBar.append(b);
        }
        controls.append(scopeBar);
      }

      const filterBar = element('div', 'mgr-pills');
      for (const [val, label] of [
        ['all', reqCopy.filterAll],
        ['pending', reqCopy.filterPending],
        ['approved', reqCopy.filterApproved],
        ['available', reqCopy.filterAvailable]
      ]) {
        const b = element('button', 'mgr-pill', label);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(val === filter));
        b.addEventListener('click', () => {
          if (filter === val) return;
          filter = val;
          for (const el of filterBar.children) el.setAttribute('aria-pressed', String(el === b));
          load();
        });
        filterBar.append(b);
      }
      controls.append(filterBar);

      const listBox = element('div', 'mgr-list');
      dialog.append(head, controls, listBox);

      dialog.addEventListener('click', ev => { if (ev.target === dialog) closeRequestDialog(); });
      dialog.addEventListener('close', () => {
        if (activeDialog === dialog) activeDialog = null;
        dialog.remove();
        triggerBtn?.focus?.();
      });

      function statusBadgeText(item) {
        if (item.mediaStatus === 5) return reqCopy.statusAvailable;
        if (item.mediaStatus === 3) return reqCopy.statusProcessing;
        if (item.status === 3) return reqCopy.reqDeclined;
        if (item.status === 2) return reqCopy.reqApproved;
        return reqCopy.reqPending;
      }

      function statusBadgeClass(item) {
        if (item.mediaStatus === 5) return 'mgr-badge mgr-badge--ok';
        if (item.status === 3) return 'mgr-badge mgr-badge--bad';
        if (item.status === 1) return 'mgr-badge mgr-badge--wait';
        return 'mgr-badge';
      }

      async function load() {
        listBox.replaceChildren(element('p', 'req-dialog-note', reqCopy.loadingRequests));
        try {
          const res = await fetch(api.getUrl('Mistral/Seerr/Requests', { scope, filter, language }), {
            headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
          });
          if (activeDialog !== dialog) return;
          if (!res.ok) {
            listBox.replaceChildren(element('p', 'req-dialog-error', reqCopy.failed));
            return;
          }
          const items = await res.json();
          if (!Array.isArray(items) || !items.length) {
            listBox.replaceChildren(element('p', 'req-dialog-note', reqCopy.noRequests));
            return;
          }
          listBox.replaceChildren();
          for (const item of items) {
            const row = element('div', 'mgr-row');
            const art = element('span', 'mgr-art');
            art.setAttribute('aria-hidden', 'true');
            art.append(icon(item.mediaType === 'tv' ? 'tv' : 'movie'));
            if (item.poster && /^https:\/\/image\.tmdb\.org\//i.test(item.poster)) {
              const img = element('img');
              img.alt = '';
              img.loading = 'lazy';
              img.referrerPolicy = 'no-referrer';
              img.src = item.poster;
              img.addEventListener('error', () => img.remove(), { once: true });
              art.append(img);
            }

            const info = element('div', 'mgr-info');
            const titleLine = element('div', 'mgr-title-line');
            titleLine.append(element('strong', 'mgr-title', item.title || ''));
            if (item.is4k) titleLine.append(element('span', 'mgr-tag', '4K'));
            info.append(titleLine);

            const parts = [
              item.year,
              item.mediaType === 'tv' ? reqCopy.series : reqCopy.movie,
              scope === 'all' && item.requestedBy ? reqCopy.by(item.requestedBy) : ''
            ].filter(Boolean);
            if (parts.length) info.append(element('span', 'mgr-meta', parts.join(' · ')));

            const actions = element('div', 'mgr-actions');
            const badge = document.createElement('span');
            badge.className = statusBadgeClass(item).split(' ').map(c => 'mistral-search__' + c).join(' ');
            badge.textContent = statusBadgeText(item);
            actions.append(badge);

            const requestId = Number.isInteger(item.id) && item.id > 0 ? encodeURIComponent(String(item.id)) : '';

            if (requestId && seerrCanManage && item.status === 1) {
              const okBtn = element('button', 'mgr-act mgr-act--ok', '✓');
              okBtn.type = 'button';
              okBtn.title = reqCopy.approve;
              okBtn.setAttribute('aria-label', reqCopy.approve);
              okBtn.addEventListener('click', async () => {
                okBtn.disabled = true;
                const r = await fetch(api.getUrl(`Mistral/Seerr/Requests/${requestId}/approve`), {
                  method: 'POST',
                  headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
                }).catch(() => null);
                if (r?.ok) { trendingCache.clear(); load(); } else { okBtn.disabled = false; }
              });

              const noBtn = element('button', 'mgr-act mgr-act--bad', '✕');
              noBtn.type = 'button';
              noBtn.title = reqCopy.decline;
              noBtn.setAttribute('aria-label', reqCopy.decline);
              noBtn.addEventListener('click', async () => {
                noBtn.disabled = true;
                const r = await fetch(api.getUrl(`Mistral/Seerr/Requests/${requestId}/decline`), {
                  method: 'POST',
                  headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
                }).catch(() => null);
                if (r?.ok) { trendingCache.clear(); load(); } else { noBtn.disabled = false; }
              });
              actions.append(okBtn, noBtn);
            }

            if (requestId && (seerrCanManage || item.status !== 2 || item.mediaStatus !== 5)) {
              const delBtn = element('button', 'mgr-act', '×');
              delBtn.type = 'button';
              delBtn.title = reqCopy.remove;
              delBtn.setAttribute('aria-label', reqCopy.remove);
              delBtn.addEventListener('click', async () => {
                delBtn.disabled = true;
                const r = await fetch(api.getUrl(`Mistral/Seerr/Requests/${requestId}`), {
                  method: 'DELETE',
                  headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
                }).catch(() => null);
                if (r?.ok) { trendingCache.clear(); load(); } else { delBtn.disabled = false; }
              });
              actions.append(delBtn);
            }

            row.append(art, info, actions);
            listBox.append(row);
          }
        } catch {
          if (activeDialog === dialog) listBox.replaceChildren(element('p', 'req-dialog-error', reqCopy.failed));
        }
      }

      activeDialog = dialog;
      document.body.append(dialog);
      dialog.showModal();
      load();
    }

    async function searchSeerr(term) {
      if (activeType === 'Episode') return [];
      if (!(await checkSeerr())) return [];
      try {
        const res = await fetch(api.getUrl('Mistral/Seerr/Search', { query: term, language }), {
          headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
        });
        if (!res.ok) return [];
        const list = await res.json();
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    }

    function closeRequestDialog() {
      if (!activeDialog) return;
      const dlg = activeDialog;
      activeDialog = null;
      if (dlg.open) dlg.close();
      dlg.remove();
    }

    async function openRequestDialog(entry, triggerBtn, onRequested) {
      closeRequestDialog();

      const dialog = element('dialog', 'req-dialog');
      dialog.setAttribute('aria-label', `${entry.title} – ${reqCopy.request}`);

      const header = element('div', 'req-dialog-head');
      const thumb = element('span', 'req-dialog-art');
      thumb.setAttribute('aria-hidden', 'true');
      thumb.append(icon(entry.mediaType === 'tv' ? 'tv' : 'movie'));
      if (entry.poster && /^https:\/\/image\.tmdb\.org\//i.test(entry.poster)) {
        const img = element('img');
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.src = entry.poster;
        img.addEventListener('error', () => img.remove(), { once: true });
        thumb.append(img);
      }

      const headInfo = element('div', 'req-dialog-info');
      headInfo.append(element('h3', 'req-dialog-title', entry.title));
      const meta = [entry.year, entry.mediaType === 'tv' ? reqCopy.series : reqCopy.movie].filter(Boolean).join(' · ');
      if (meta) headInfo.append(element('span', 'req-dialog-meta', meta));

      const closeBtn = element('button', 'req-dialog-close');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', reqCopy.close);
      closeBtn.addEventListener('click', closeRequestDialog);

      header.append(thumb, headInfo, closeBtn);

      const body = element('div', 'req-dialog-body');
      const loadingMsg = element('p', 'req-dialog-note', reqCopy.loadingOptions);
      body.append(loadingMsg);

      const errorMsg = element('p', 'req-dialog-error');
      errorMsg.hidden = true;

      const footer = element('div', 'req-dialog-foot');
      const cancelBtn = element('button', 'req-dialog-cancel', reqCopy.cancel);
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', closeRequestDialog);

      const submitBtn = element('button', 'req-dialog-submit', reqCopy.request);
      submitBtn.type = 'button';
      submitBtn.disabled = true;

      footer.append(cancelBtn, submitBtn);
      dialog.append(header, body, errorMsg, footer);

      dialog.addEventListener('click', ev => {
        if (ev.target === dialog) closeRequestDialog();
      });
      dialog.addEventListener('close', () => {
        if (activeDialog === dialog) activeDialog = null;
        dialog.remove();
        triggerBtn?.focus?.();
      });

      activeDialog = dialog;
      document.body.append(dialog);
      dialog.showModal();

      let selectedServerId = null;
      let selectedProfileId = null;
      let selectedRootFolder = null;
      let selectedSeasons = null; // null = send "all", Set = explicit
      let selectableSeasons = [];

      function updateSubmitEnabled() {
        if (submitBtn.dataset.busy === '1') {
          submitBtn.disabled = true;
          return;
        }
        if (selectableSeasons.length > 0 && selectedSeasons instanceof Set) {
          submitBtn.disabled = selectedSeasons.size === 0;
          return;
        }
        submitBtn.disabled = false;
      }

      function makeField(labelText, selectEl) {
        const wrap = element('label', 'req-field');
        wrap.append(element('span', 'req-field-label', labelText), selectEl);
        return wrap;
      }

      function populateOptions(data, failed) {
        body.replaceChildren();
        const servers = Array.isArray(data?.servers) ? data.servers : [];
        const seasons = Array.isArray(data?.seasons) ? data.seasons : [];
        const canCustomize = Boolean(data?.canCustomize);

        if (failed) {
          body.append(element('p', 'req-dialog-note', reqCopy.optionsFallback));
        }

        if (canCustomize && servers.length > 0) {
          const serverSelect = element('select', 'req-select');
          const profileSelect = element('select', 'req-select');
          const folderSelect = element('select', 'req-select');

          const profileField = makeField(reqCopy.quality, profileSelect);
          const folderField = makeField(reqCopy.rootFolder, folderSelect);

          function applyServer(srv) {
            selectedServerId = srv.id;

            profileSelect.replaceChildren();
            const profiles = Array.isArray(srv.profiles) ? srv.profiles : [];
            if (profiles.length > 0) {
              for (const p of profiles) {
                const opt = document.createElement('option');
                opt.value = String(p.id);
                opt.textContent = p.id === srv.defaultProfileId ? `${p.name} (${reqCopy.defaultTag})` : p.name;
                profileSelect.append(opt);
              }
              const defProf = profiles.some(p => p.id === srv.defaultProfileId)
                ? srv.defaultProfileId
                : profiles[0].id;
              profileSelect.value = String(defProf);
              selectedProfileId = defProf;
              profileField.hidden = false;
            } else {
              selectedProfileId = null;
              profileField.hidden = true;
            }

            folderSelect.replaceChildren();
            const folders = Array.isArray(srv.rootFolders) ? srv.rootFolders : [];
            if (folders.length > 0) {
              for (const f of folders) {
                const opt = document.createElement('option');
                opt.value = f.path;
                const freeStr = formatBytes(f.freeSpace);
                opt.textContent = freeStr ? `${f.path} (${freeStr} ${reqCopy.free})` : f.path;
                folderSelect.append(opt);
              }
              const defFolder = folders.some(f => f.path === srv.defaultRootFolder)
                ? srv.defaultRootFolder
                : folders[0].path;
              folderSelect.value = defFolder;
              selectedRootFolder = defFolder;
              folderField.hidden = false;
            } else {
              selectedRootFolder = null;
              folderField.hidden = true;
            }
          }

          for (const srv of servers) {
            const opt = document.createElement('option');
            opt.value = String(srv.id);
            const tags = [];
            if (srv.is4k) tags.push('4K');
            if (srv.isDefault) tags.push(reqCopy.defaultTag);
            opt.textContent = tags.length ? `${srv.name} · ${tags.join(', ')}` : srv.name;
            serverSelect.append(opt);
          }

          const initial = servers.find(s => s.isDefault && !s.is4k) || servers[0];
          serverSelect.value = String(initial.id);
          applyServer(initial);

          serverSelect.addEventListener('change', () => {
            const next = servers.find(s => String(s.id) === serverSelect.value);
            if (next) applyServer(next);
          });
          profileSelect.addEventListener('change', () => {
            const parsed = Number(profileSelect.value);
            selectedProfileId = Number.isFinite(parsed) ? parsed : null;
          });
          folderSelect.addEventListener('change', () => {
            selectedRootFolder = folderSelect.value || null;
          });

          if (servers.length > 1) {
            body.append(makeField(reqCopy.server, serverSelect));
          }
          body.append(profileField, folderField);
        } else if (!failed && (!canCustomize || servers.length === 0) && seasons.length === 0) {
          body.append(element('p', 'req-dialog-note', reqCopy.defaultsHint));
        }

        if (entry.mediaType === 'tv' && seasons.length > 0) {
          selectableSeasons = seasons.filter(s => s.status !== 2 && s.status !== 3 && s.status !== 5);
          selectedSeasons = new Set(selectableSeasons.map(s => s.seasonNumber));

          const section = element('div', 'req-seasons');
          const top = element('div', 'req-seasons-head');
          top.append(element('span', 'req-field-label', reqCopy.seasons));

          const pills = [];
          let toggleBtn = null;

          function syncToggleLabel() {
            if (!toggleBtn) return;
            const allSelected = selectableSeasons.length > 0 && selectedSeasons.size === selectableSeasons.length;
            toggleBtn.textContent = allSelected ? reqCopy.selectNone : reqCopy.selectAll;
            updateSubmitEnabled();
          }

          if (selectableSeasons.length > 1) {
            toggleBtn = element('button', 'req-seasons-toggle');
            toggleBtn.type = 'button';
            toggleBtn.addEventListener('click', () => {
              const allSelected = selectedSeasons.size === selectableSeasons.length;
              selectedSeasons.clear();
              if (!allSelected) {
                for (const s of selectableSeasons) selectedSeasons.add(s.seasonNumber);
              }
              for (const p of pills) {
                const on = selectedSeasons.has(p.seasonNumber);
                p.node.setAttribute('aria-pressed', on ? 'true' : 'false');
              }
              syncToggleLabel();
            });
            top.append(toggleBtn);
          }

          const grid = element('div', 'req-seasons-grid');
          for (const s of seasons) {
            const locked = s.status === 2 || s.status === 3 || s.status === 5;
            const pill = element('button', 'req-season-pill');
            pill.type = 'button';
            pill.disabled = locked;
            pill.setAttribute('aria-pressed', !locked && selectedSeasons.has(s.seasonNumber) ? 'true' : 'false');

            const main = element('span', 'req-season-num', `S${s.seasonNumber}`);
            const subText = s.status === 5
              ? reqCopy.statusAvailable
              : s.status === 3
                ? reqCopy.statusProcessing
                : s.status === 2
                  ? reqCopy.statusRequested
                  : (s.episodeCount > 0 ? reqCopy.episodes(s.episodeCount) : '');
            pill.append(main);
            if (subText) pill.append(element('span', 'req-season-sub', subText));
            pill.title = s.name || reqCopy.seasonLabel(s.seasonNumber);

            if (!locked) {
              pill.addEventListener('click', () => {
                if (selectedSeasons.has(s.seasonNumber)) selectedSeasons.delete(s.seasonNumber);
                else selectedSeasons.add(s.seasonNumber);
                pill.setAttribute('aria-pressed', selectedSeasons.has(s.seasonNumber) ? 'true' : 'false');
                syncToggleLabel();
              });
              pills.push({ seasonNumber: s.seasonNumber, node: pill });
            }
            grid.append(pill);
          }

          section.append(top, grid);
          body.append(section);
          syncToggleLabel();
        }

        updateSubmitEnabled();
      }

      submitBtn.addEventListener('click', async () => {
        if (submitBtn.disabled) return;
        errorMsg.hidden = true;
        submitBtn.dataset.busy = '1';
        submitBtn.disabled = true;
        submitBtn.textContent = reqCopy.sending;

        const payload = { mediaType: entry.mediaType, mediaId: entry.id };
        if (selectedServerId !== null) payload.serverId = selectedServerId;
        if (selectedProfileId !== null) payload.profileId = selectedProfileId;
        if (selectedRootFolder !== null) payload.rootFolder = selectedRootFolder;
        if (entry.mediaType === 'tv' && selectedSeasons instanceof Set && selectedSeasons.size > 0) {
          payload.seasons = Array.from(selectedSeasons).sort((a, b) => a - b);
        }

        try {
          const res = await fetch(api.getUrl('Mistral/Seerr/Request'), {
            method: 'POST',
            headers: {
              Authorization: `MediaBrowser Token="${api.accessToken()}"`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
          });
          if (res.ok || res.status === 409) {
            if (triggerBtn) {
              triggerBtn.textContent = reqCopy.requested;
              triggerBtn.disabled = true;
            }
            entry.status = 2;
            trendingCache.clear();
            onRequested?.();
            closeRequestDialog();
            return;
          }
          errorMsg.textContent = reqCopy.failed;
          errorMsg.hidden = false;
        } catch {
          errorMsg.textContent = reqCopy.failed;
          errorMsg.hidden = false;
        }
        submitBtn.dataset.busy = '0';
        submitBtn.textContent = reqCopy.request;
        updateSubmitEnabled();
      });

      try {
        const res = await fetch(api.getUrl('Mistral/Seerr/Options', {
          mediaType: entry.mediaType,
          mediaId: String(entry.id),
          language
        }), {
          headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
        });
        if (activeDialog !== dialog) return;
        if (!res.ok) {
          populateOptions(null, true);
        } else {
          populateOptions(await res.json(), false);
        }
      } catch {
        if (activeDialog === dialog) populateOptions(null, true);
      }
    }

    function requestCard(entry) {
      const card = element('div', 'req-card');
      const art = element('span', 'art');
      art.setAttribute('aria-hidden', 'true');
      art.append(icon(entry.mediaType === 'tv' ? 'tv' : 'movie'));
      if (entry.poster && /^https:\/\/image\.tmdb\.org\//i.test(entry.poster)) {
        const img = element('img');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.src = entry.poster;
        img.addEventListener('error', () => img.remove(), { once: true });
        art.append(img);
      }

      const label = element('span', 'label');
      label.append(element('strong', 'name', entry.title));
      const meta = [entry.year, entry.mediaType === 'tv' ? reqCopy.series : reqCopy.movie].filter(Boolean).join(' · ');
      if (meta) label.append(element('span', 'meta', meta));

      const btn = element('button', 'req-btn');
      btn.type = 'button';
      if (entry.status === 2) {
        btn.textContent = reqCopy.requested;
        btn.disabled = true;
      } else if (entry.status === 3) {
        btn.textContent = reqCopy.processing;
        btn.disabled = true;
      } else if (entry.status === 4) {
        btn.textContent = reqCopy.partial;
      } else {
        btn.textContent = reqCopy.request;
      }

      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        openRequestDialog(entry, btn);
      });

      card.append(art, label, btn);
      return card;
    }

    async function showRecent(ticket) {
      const container = document.createDocumentFragment();
      try {
        if (!recentCache) {
          const response = await api.getItems(userId, {
            IncludeItemTypes: 'Movie,Series',
            Recursive: true,
            SortBy: 'DateCreated',
            SortOrder: 'Descending',
            Limit: 12,
            EnableTotalRecordCount: false,
            ImageTypeLimit: 1
          });
          recentCache = response.Items || [];
        }
        if (ticket !== generation || input.value.trim().length > 0) return;
        const filtered = activeType && activeType !== 'Episode'
          ? recentCache.filter(item => item.Type === activeType)
          : recentCache;
        if (filtered.length) {
          const section = element('section', 'group');
          section.append(element('h2', 'group-title', language === 'de' ? 'Kürzlich hinzugefügt' : 'Recently added'));
          const list = element('ul', 'list');
          for (const item of filtered) {
            const li = document.createElement('li');
            const group = item.Type === 'Series' ? groups[1] : groups[0];
            li.append(resultLink(item, group, api));
            list.append(li);
          }
          section.append(list);
          container.append(section);
        }
      } catch {
        // Keep empty search screen clean if suggestions fail.
      }
      if (ticket !== generation || input.value.trim().length > 0) return;
      results.replaceChildren(container);

      if (activeType === 'Episode') return;
      if (!(await checkSeerr()) || ticket !== generation || input.value.trim().length > 0) return;

      const discover = element('section', 'group');
      const dHead = element('div', 'discover-head');
      dHead.append(element('h2', 'group-title', reqCopy.discoverHeading));
      const tabs = element('div', 'mgr-pills');
      const gridWrap = element('div', 'discover-grid');

      async function renderKind(kind) {
        trendingKind = kind;
        for (const el of tabs.children) el.setAttribute('aria-pressed', String(el.dataset.kind === kind));
        const items = await fetchTrending(kind);
        if (ticket !== generation || input.value.trim().length > 0 || trendingKind !== kind) return;
        const visible = items.filter(entry => {
          if (activeType === 'Movie' && entry.mediaType !== 'movie') return false;
          if (activeType === 'Series' && entry.mediaType !== 'tv') return false;
          return entry.status !== 5;
        }).slice(0, 12);
        if (!visible.length) {
          gridWrap.replaceChildren(element('p', 'req-dialog-note', t.empty));
          return;
        }
        const ul = element('ul', 'list');
        for (const entry of visible) {
          const li = document.createElement('li');
          li.append(requestCard(entry));
          ul.append(li);
        }
        gridWrap.replaceChildren(ul);
      }

      for (const [kind, label] of [
        ['all', reqCopy.tabTrending],
        ['movie', reqCopy.tabMovies],
        ['tv', reqCopy.tabTv],
        ['anime', reqCopy.tabAnime]
      ]) {
        const b = element('button', 'mgr-pill', label);
        b.type = 'button';
        b.dataset.kind = kind;
        b.setAttribute('aria-pressed', String(kind === trendingKind));
        b.addEventListener('click', () => renderKind(kind));
        tabs.append(b);
      }
      dHead.append(tabs);
      discover.append(dHead, gridWrap);
      results.append(discover);
      renderKind(trendingKind);
    }

    function queue() {
      clearTimeout(timer);
      const ticket = ++generation;
      const term = input.value.trim();
      results.replaceChildren();
      retry.hidden = true;
      if (term.length < 2) {
        showStatus(term.length ? t.initial : '');
        if (!term.length) showRecent(ticket);
        return;
      }
      showStatus(t.loading, false);
      const waiting = element('ul', 'list');
      waiting.setAttribute('aria-hidden', 'true');
      if (activeType === 'Episode') waiting.style.setProperty('--mistral-search-ratio', '16 / 9');
      for (let index = 0; index < 12; index++) {
        const tile = element('li');
        const art = element('div', 'skeleton-art');
        const line = element('div', 'skeleton-line');
        art.classList.add('mistral-skeleton');
        line.classList.add('mistral-skeleton');
        tile.append(art, line);
        waiting.append(tile);
      }
      results.append(waiting);
      timer = setTimeout(async () => {
        const selected = activeType ? groups.filter(group => group.type === activeType) : groups;
        const [sections, seerrItems] = await Promise.all([
          Promise.all(selected.map(async group => {
            try {
              const response = await api.getItems(userId, {
                SearchTerm: term,
                IncludeItemTypes: group.type,
                Recursive: true,
                Limit: activeType ? 24 : 6,
                Fields: 'ProviderIds',
                EnableTotalRecordCount: false,
                ImageTypeLimit: 1
              });
              return { group, items: response.Items || [] };
            } catch {
              return { group, items: [], failed: true };
            }
          })),
          searchSeerr(term)
        ]);

        if (ticket !== generation || !panel.isConnected) return;
        waiting.remove();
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
        if (seerrItems.length) {
          const localTmdb = new Set();
          const localTitles = new Set();
          for (const section of sections) {
            for (const item of section.items) {
              const tid = item.ProviderIds?.Tmdb ?? item.ProviderIds?.tmdb;
              if (tid) localTmdb.add(`${item.Type === 'Series' ? 'tv' : 'movie'}:${tid}`);
              if (item.Name) localTitles.add(`${item.Type === 'Series' ? 'tv' : 'movie'}:${item.Name.trim().toLowerCase()}`);
            }
          }
          const missing = seerrItems.filter(entry => {
            if (entry.status === 5) return false;
            if (activeType === 'Movie' && entry.mediaType !== 'movie') return false;
            if (activeType === 'Series' && entry.mediaType !== 'tv') return false;
            if (localTmdb.has(`${entry.mediaType}:${entry.id}`)) return false;
            if (localTitles.has(`${entry.mediaType}:${entry.title.trim().toLowerCase()}`)) return false;
            return true;
          }).slice(0, 12);
          if (missing.length) {
            const reqSection = element('section', 'group');
            reqSection.append(element('h2', 'group-title', reqCopy.heading));
            const reqList = element('ul', 'list');
            for (const entry of missing) {
              const row = document.createElement('li');
              row.append(requestCard(entry));
              reqList.append(row);
            }
            reqSection.append(reqList);
            results.append(reqSection);
            count += missing.length;
          }
        }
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
        for (const control of filters.querySelectorAll('.mistral-search__filter')) control.setAttribute('aria-pressed', String(control === filter));
        queue();
      });
      filters.append(filter);
    }
    const myRequestsBtn = button('switch', reqCopy.myRequests);
    myRequestsBtn.classList.add('mistral-search__my-requests');
    myRequestsBtn.hidden = true;
    myRequestsBtn.addEventListener('click', () => openRequestsManager(myRequestsBtn));
    filters.append(myRequestsBtn, nativeToggle);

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
    const nativeFields = page.querySelector('.searchFields');
    if (nativeFields) nativeFields.after(nativeReturn);
    else page.prepend(nativeReturn);
    page.append(panel);
    page.setAttribute('data-mistral-search', '');
    if (fromNativeInput && !matchMedia('(pointer: coarse)').matches) input.focus();
    checkSeerr();
    showRecent(generation);

    return () => {
      clearTimeout(timer);
      generation++;
      closeRequestDialog();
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

  const bus = window.MistralBus;
  if (bus) {
    bus.on('dom', () => {
      const route = location.hash.replace(/^#!?/, '').split('?')[0];
      if (!attached && !/^\/?search\/?$/.test(route)) return;
      if (attached?.page?.isConnected && /^\/?search\/?$/.test(route) && !attached.page.classList.contains('hide')) return;
      schedule();
    });
    bus.on('route', schedule);
  } else {
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', schedule);
  }
  schedule();
})();
