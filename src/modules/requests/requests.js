(() => {
  'use strict';

  const styleId = 'mistral-requests-styles';
  document.getElementById(styleId)?.remove();
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = '__MISTRAL_REQUESTS_STYLES__';
  document.head.append(style);

  const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
  const t = german ? {
    request: 'Anfragen',
    sending: 'Wird gesendet …',
    requested: 'Angefragt ✓',
    failed: 'Anfrage fehlgeschlagen.',
    loading: 'Optionen werden geladen …',
    fallback: 'Optionen konnten nicht geladen werden – Seerr-Standards werden genutzt.',
    defaults: 'Es werden die Standard-Einstellungen von Seerr verwendet.',
    server: 'Server',
    quality: 'Qualität',
    rootFolder: 'Speicherort',
    cancel: 'Abbrechen',
    close: 'Schließen',
    free: 'frei',
    def: 'Standard',
    movie: 'Film',
    series: 'Serie'
  } : {
    request: 'Request',
    sending: 'Sending …',
    requested: 'Requested ✓',
    failed: 'Request failed.',
    loading: 'Loading options…',
    fallback: 'Could not load options — Seerr defaults will be used.',
    defaults: 'Seerr default settings will be used.',
    server: 'Server',
    quality: 'Quality',
    rootFolder: 'Root folder',
    cancel: 'Cancel',
    close: 'Close',
    free: 'free',
    def: 'Default',
    movie: 'Movie',
    series: 'Series'
  };

  let active = null;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = 'mistral-req__' + cls;
    if (text) n.textContent = text;
    return n;
  }

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    let v = bytes;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toLocaleString(german ? 'de-DE' : 'en-US', { maximumFractionDigits: v >= 100 || i < 3 ? 0 : 1 })} ${units[i]}`;
  }

  function close() {
    if (!active) return;
    const d = active;
    active = null;
    if (d.open) d.close();
    d.remove();
  }

  async function openRequest(entry, triggerBtn, onRequested) {
    const api = window.ApiClient;
    if (!api || !entry || !entry.id) return;
    close();

    const mediaType = entry.mediaType === 'tv' ? 'tv' : 'movie';
    const lang = german ? 'de' : 'en';
    const dlg = el('dialog', 'dialog');
    dlg.setAttribute('aria-label', `${entry.title || ''} – ${t.request}`);

    const head = el('div', 'head');
    if (entry.poster && /^https:\/\/image\.tmdb\.org\//i.test(entry.poster)) {
      const img = el('img', 'art');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.src = entry.poster;
      img.addEventListener('error', () => img.remove(), { once: true });
      head.append(img);
    }
    const info = el('div', 'info');
    info.append(el('h3', 'title', entry.title || ''));
    const meta = [entry.year, mediaType === 'tv' ? t.series : t.movie].filter(Boolean).join(' · ');
    if (meta) info.append(el('span', 'meta', meta));
    const closeBtn = el('button', 'close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.close);
    closeBtn.addEventListener('click', close);
    head.append(info, closeBtn);

    const body = el('div', 'body');
    body.append(el('p', 'note', t.loading));
    const err = el('p', 'error');
    err.hidden = true;

    const foot = el('div', 'foot');
    const cancelBtn = el('button', 'cancel', t.cancel);
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', close);
    const submitBtn = el('button', 'submit', t.request);
    submitBtn.type = 'button';
    submitBtn.disabled = true;
    foot.append(cancelBtn, submitBtn);

    dlg.append(head, body, err, foot);
    dlg.addEventListener('click', ev => { if (ev.target === dlg) close(); });
    dlg.addEventListener('close', () => {
      if (active === dlg) active = null;
      dlg.remove();
      triggerBtn?.focus?.();
    });

    active = dlg;
    document.body.append(dlg);
    dlg.showModal();

    let serverId = null;
    let profileId = null;
    let rootFolder = null;

    function field(label, control) {
      const wrap = el('label', 'field');
      wrap.append(el('span', 'label', label), control);
      return wrap;
    }

    function populate(data, failed) {
      body.replaceChildren();
      const servers = Array.isArray(data?.servers) ? data.servers : [];
      if (failed) {
        body.append(el('p', 'note', t.fallback));
      } else if (data?.canCustomize && servers.length > 0) {
        const srvSel = el('select', 'select');
        const profSel = el('select', 'select');
        const dirSel = el('select', 'select');
        const profField = field(t.quality, profSel);
        const dirField = field(t.rootFolder, dirSel);

        function apply(srv) {
          serverId = srv.id;
          profSel.replaceChildren();
          const profs = Array.isArray(srv.profiles) ? srv.profiles : [];
          if (profs.length) {
            for (const p of profs) {
              const o = document.createElement('option');
              o.value = String(p.id);
              o.textContent = p.id === srv.defaultProfileId ? `${p.name} (${t.def})` : p.name;
              profSel.append(o);
            }
            const defP = profs.some(p => p.id === srv.defaultProfileId) ? srv.defaultProfileId : profs[0].id;
            profSel.value = String(defP);
            profileId = defP;
            profField.hidden = false;
          } else {
            profileId = null;
            profField.hidden = true;
          }

          dirSel.replaceChildren();
          const dirs = Array.isArray(srv.rootFolders) ? srv.rootFolders : [];
          if (dirs.length) {
            for (const f of dirs) {
              const o = document.createElement('option');
              o.value = f.path;
              const free = formatBytes(f.freeSpace);
              o.textContent = free ? `${f.path} (${free} ${t.free})` : f.path;
              dirSel.append(o);
            }
            const defD = dirs.some(f => f.path === srv.defaultRootFolder) ? srv.defaultRootFolder : dirs[0].path;
            dirSel.value = defD;
            rootFolder = defD;
            dirField.hidden = false;
          } else {
            rootFolder = null;
            dirField.hidden = true;
          }
        }

        for (const s of servers) {
          const o = document.createElement('option');
          o.value = String(s.id);
          const tags = [s.is4k ? '4K' : '', s.isDefault ? t.def : ''].filter(Boolean);
          o.textContent = tags.length ? `${s.name} · ${tags.join(', ')}` : s.name;
          srvSel.append(o);
        }
        const initial = servers.find(s => s.isDefault && !s.is4k) || servers[0];
        srvSel.value = String(initial.id);
        apply(initial);

        srvSel.addEventListener('change', () => {
          const next = servers.find(s => String(s.id) === srvSel.value);
          if (next) apply(next);
        });
        profSel.addEventListener('change', () => { profileId = Number(profSel.value) || null; });
        dirSel.addEventListener('change', () => { rootFolder = dirSel.value || null; });

        if (servers.length > 1) body.append(field(t.server, srvSel));
        body.append(profField, dirField);
      } else {
        body.append(el('p', 'note', t.defaults));
      }
      submitBtn.disabled = false;
    }

    submitBtn.addEventListener('click', async () => {
      err.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = t.sending;
      const payload = { mediaType, mediaId: entry.id };
      if (serverId !== null) payload.serverId = serverId;
      if (profileId !== null) payload.profileId = profileId;
      if (rootFolder !== null) payload.rootFolder = rootFolder;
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
            triggerBtn.textContent = t.requested;
            triggerBtn.disabled = true;
          }
          entry.status = 2;
          onRequested?.();
          close();
          return;
        }
      } catch {}
      err.textContent = t.failed;
      err.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = t.request;
    });

    try {
      const res = await fetch(api.getUrl('Mistral/Seerr/Options', { mediaType, mediaId: String(entry.id), language: lang }), {
        headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` }
      });
      if (active !== dlg) return;
      populate(res.ok ? await res.json() : null, !res.ok);
    } catch {
      if (active === dlg) populate(null, true);
    }
  }

  window.MistralSeerr = { openRequest };
})();
