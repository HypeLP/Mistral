(() => {
  'use strict';

  const styles = '__MISTRAL_INTERMISSION_STYLES__';
  const id = 'mistral-intermission-styles';
  document.getElementById(id)?.remove();
  const style = document.createElement('style');
  style.id = id;
  style.textContent = styles;
  document.head.append(style);

  const config = window.MistralIntermissionConfig || {};
  const wait = Number.isFinite(config.delay) && config.delay >= 0 ? config.delay : 6000;
  let timeout;
  let active;
  let screen;
  let seq = 0;

  function remove() {
    clearTimeout(timeout);
    seq++;
    screen?.remove();
    screen = undefined;
    active = undefined;
  }

  function extractSpecs(item) {
    const streams = item?.MediaStreams || item?.MediaSources?.[0]?.MediaStreams || [];
    const video = streams.find(s => s.Type === 'Video');
    const audio = streams.find(s => s.Type === 'Audio' && s.IsDefault) || streams.find(s => s.Type === 'Audio');
    const tags = [];
    if (video) {
      const w = video.Width || 0;
      if (w >= 7000) tags.push('8K');
      else if (w >= 3600) tags.push('4K');
      else if (w >= 1800) tags.push('1080p');
      else if (w >= 1200) tags.push('720p');

      const range = String(video.VideoRangeType || video.VideoRange || '').toUpperCase();
      if (range.includes('DOVI')) tags.push('Dolby Vision');
      else if (range.includes('HDR10PLUS')) tags.push('HDR10+');
      else if (range.includes('HDR')) tags.push('HDR10');
      else if (range.includes('HLG')) tags.push('HLG');

      const codec = String(video.Codec || '').toUpperCase();
      if (codec === 'HEVC' || codec === 'H265') tags.push('HEVC');
      else if (codec === 'AV1') tags.push('AV1');
    }
    if (audio) {
      const title = `${audio.DisplayTitle || ''} ${audio.Profile || ''} ${audio.Codec || ''}`.toUpperCase();
      if (title.includes('ATMOS')) tags.push('Atmos');
      else if (title.includes('DTS:X') || title.includes('DTSX')) tags.push('DTS:X');
      else if (title.includes('TRUEHD')) tags.push('TrueHD');
      else if (title.includes('DTS-HD MA')) tags.push('DTS-HD MA');
      else if (title.includes('EAC3')) tags.push('DD+');
      else if (audio.Channels >= 8) tags.push('7.1');
      else if (audio.Channels >= 6) tags.push('5.1');
    }
    return tags;
  }

  async function loadNowPlaying() {
    const api = window.ApiClient;
    if (!api || typeof api.getSessions !== 'function') return null;
    const userId = api.getCurrentUserId?.();
    try {
      const sessions = await api.getSessions({ deviceId: api.deviceId?.() });
      const sess = (sessions || []).find(s => s.NowPlayingItem && (!userId || s.UserId === userId))
        || (sessions || []).find(s => s.NowPlayingItem);
      const item = sess?.NowPlayingItem;
      if (!item) return null;
      let full = item;
      if (userId && (!Array.isArray(item.People) || !item.People.length)) {
        try {
          const targetId = item.Type === 'Episode' && item.SeriesId ? item.SeriesId : item.Id;
          const fetched = await api.getItem(userId, targetId);
          if (fetched) {
            full = { ...item, People: fetched.People || item.People, Overview: item.Overview || fetched.Overview };
          }
        } catch {}
      }
      return { api, item: full };
    } catch {
      return null;
    }
  }

  async function show(video) {
    if (!video.isConnected || !video.paused || video.ended || document.hidden) return;
    const player = document.querySelector('#videoOsdPage:not(.hide)');
    if (!player || player.querySelector('.upNextContainer:not(.hide):not(.upNextDialog-hidden)')) return;

    const mySeq = ++seq;
    const german = /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language);
    const locale = german ? 'de-DE' : 'en-US';
    const paused = german ? 'Pausiert' : 'Paused';
    const domTitle = document.querySelector('.videoOsd-appBar .MuiTypography-root')?.textContent.trim()
      || document.querySelector('.osdTitle')?.textContent.trim();

    const remaining = Math.ceil(Math.max(0, video.duration - video.currentTime));
    const remMins = Math.ceil(remaining / 60);
    const timeStr = remaining < 60
      ? `${remaining} s`
      : remMins >= 60
        ? `${Math.floor(remMins / 60)} ${german ? 'Std.' : 'h'} ${remMins % 60} ${german ? 'Min.' : 'min'}`
        : `${remMins} ${german ? 'Min.' : 'min'}`;
    const endsAt = new Date(Date.now() + remaining * 1000);
    const endClock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(endsAt);
    const endStr = german ? `Endet um ${endClock} Uhr` : `Ends at ${endClock}`;

    screen = document.createElement('div');
    screen.className = 'mistral-intermission';
    screen.classList.toggle('mistral-intermission--dim', config.dim !== false);

    const panel = document.createElement('div');
    panel.className = 'mistral-intermission__content';

    const label = document.createElement('p');
    label.className = 'mistral-intermission__meta';
    label.textContent = `${paused} · ${german ? 'noch ' : ''}${timeStr}${german ? '' : ' left'} · ${endStr}`;

    const eyebrow = document.createElement('p');
    eyebrow.className = 'mistral-intermission__eyebrow';
    eyebrow.hidden = true;

    const heading = document.createElement('h2');
    heading.className = 'mistral-intermission__title';
    heading.textContent = domTitle || (german ? 'Wiedergabe pausiert' : 'Playback paused');

    const specsRow = document.createElement('div');
    specsRow.className = 'mistral-intermission__specs';
    specsRow.hidden = true;

    const overview = document.createElement('p');
    overview.className = 'mistral-intermission__overview';
    overview.hidden = true;

    const resume = document.createElement('button');
    resume.type = 'button';
    resume.className = 'mistral-intermission__resume show-focus';
    resume.textContent = german ? 'Fortsetzen' : 'Resume';
    resume.addEventListener('pointerdown', event => event.stopPropagation());
    resume.addEventListener('click', event => {
      event.stopPropagation();
      video.play().catch(() => {
        player.querySelector('.videoOsdBottom-maincontrols .btnPause')?.click();
      });
    });

    const castBox = document.createElement('div');
    castBox.className = 'mistral-intermission__cast';
    castBox.hidden = true;

    panel.append(label, eyebrow, heading, specsRow, overview, resume, castBox);
    screen.append(panel);
    player.prepend(screen);

    const info = await loadNowPlaying();
    if (!info || mySeq !== seq || !screen?.isConnected) return;
    const { api, item } = info;

    if (item.Type === 'Episode' && item.SeriesName) {
      const epTag = item.ParentIndexNumber != null && item.IndexNumber != null
        ? `S${item.ParentIndexNumber} · E${item.IndexNumber}`
        : '';
      eyebrow.textContent = [item.SeriesName, epTag].filter(Boolean).join(' · ');
      eyebrow.hidden = false;
      if (item.Name) heading.textContent = item.Name;
    } else if (item.Name) {
      heading.textContent = item.Name;
    }

    const tags = extractSpecs(item);
    if (tags.length) {
      for (const tag of tags) {
        const chip = document.createElement('span');
        chip.className = 'mistral-intermission__chip';
        chip.textContent = tag;
        specsRow.append(chip);
      }
      specsRow.hidden = false;
    }

    if (item.Overview) {
      overview.textContent = item.Overview;
      overview.hidden = false;
    }

    const actors = (item.People || []).filter(p => p.Type === 'Actor' && p.Name).slice(0, 6);
    if (actors.length) {
      const castTitle = document.createElement('span');
      castTitle.className = 'mistral-intermission__cast-title';
      castTitle.textContent = german ? 'Besetzung' : 'Cast';
      const castList = document.createElement('div');
      castList.className = 'mistral-intermission__cast-list';
      for (const person of actors) {
        const card = document.createElement('div');
        card.className = 'mistral-intermission__person';
        if (person.Id && person.PrimaryImageTag) {
          const img = document.createElement('img');
          img.alt = '';
          img.loading = 'lazy';
          img.src = api.getImageUrl(person.Id, { type: 'Primary', tag: person.PrimaryImageTag, maxWidth: 96, quality: 80 });
          img.addEventListener('error', () => img.remove(), { once: true });
          card.append(img);
        }
        const pInfo = document.createElement('span');
        pInfo.className = 'mistral-intermission__person-info';
        const pName = document.createElement('strong');
        pName.textContent = person.Name;
        pInfo.append(pName);
        if (person.Role) {
          const pRole = document.createElement('span');
          pRole.textContent = person.Role;
          pInfo.append(pRole);
        }
        card.append(pInfo);
        castList.append(card);
      }
      castBox.append(castTitle, castList);
      castBox.hidden = false;
    }
  }

  function isIntermissionEnabled() {
    try {
      const api = window.ApiClient;
      const key = `mistral:settings:${api?.serverId?.() || 'default'}:${api?.getCurrentUserId?.() || 'anon'}`;
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      return raw && typeof raw.intermissionEnabled === 'boolean' ? raw.intermissionEnabled : true;
    } catch {
      return true;
    }
  }

  function onPause(event) {
    if (!isIntermissionEnabled()) { remove(); return; }
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || video.ended || !Number.isFinite(video.duration) || !video.currentTime) return;
    if (!video.closest('.videoPlayerContainer')) return;
    remove();
    active = video;
    timeout = setTimeout(() => show(video), wait);
  }

  document.addEventListener('pause', onPause, true);
  for (const type of ['play', 'ended', 'emptied', 'seeking']) {
    document.addEventListener(type, event => {
      if (event.target === active) remove();
    }, true);
  }
  document.addEventListener('seeked', event => {
    if (event.target instanceof HTMLVideoElement && event.target.paused) onPause(event);
  }, true);
  window.addEventListener('hashchange', remove);
})();
