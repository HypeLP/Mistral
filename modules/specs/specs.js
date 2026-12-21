(() => {
  'use strict';

  window.MistralSpecs?.destroy();

  const styleId = 'mistral-specs-styles';
  document.getElementById(styleId)?.remove();
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = '__MISTRAL_SPECS_STYLES__';
  document.head.append(style);

  const locale = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language) ? 'de' : 'en';
  const t = locale === 'de' ? {
    region: 'Technische Daten und Bewertungen',
    community: 'Bewertung',
    critics: 'Kritiken',
    subtitles: 'UT',
    details: 'Details',
    hideDetails: 'Weniger',
    version: 'Fassung',
    file: 'Datei',
    video: 'Video',
    audio: 'Audio',
    subs: 'Untertitel',
    none: 'Keine',
    bitrateUnit: 'Mbit/s',
    openOn: 'Öffnen bei'
  } : {
    region: 'Media specs and ratings',
    community: 'Rating',
    critics: 'Critics',
    subtitles: 'SUB',
    details: 'Details',
    hideDetails: 'Less',
    version: 'Version',
    file: 'File',
    video: 'Video',
    audio: 'Audio',
    subs: 'Subtitles',
    none: 'None',
    bitrateUnit: 'Mbps',
    openOn: 'Open on'
  };

  const scoreFmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const decimalFmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 1 });

  const langMap = new Map([
    ['ger', 'DE'], ['deu', 'DE'], ['de', 'DE'],
    ['eng', 'EN'], ['en', 'EN'],
    ['jpn', 'JA'], ['ja', 'JA'],
    ['fre', 'FR'], ['fra', 'FR'], ['fr', 'FR'],
    ['spa', 'ES'], ['es', 'ES'],
    ['ita', 'IT'], ['it', 'IT'],
    ['por', 'PT'], ['pt', 'PT'],
    ['rus', 'RU'], ['ru', 'RU'],
    ['kor', 'KO'], ['ko', 'KO'],
    ['chi', 'ZH'], ['zho', 'ZH'], ['zh', 'ZH'],
    ['dut', 'NL'], ['nld', 'NL'], ['nl', 'NL'],
    ['pol', 'PL'], ['pl', 'PL'],
    ['tur', 'TR'], ['tr', 'TR'],
    ['swe', 'SV'], ['sv', 'SV'],
    ['nor', 'NO'], ['no', 'NO'],
    ['dan', 'DA'], ['da', 'DA'],
    ['fin', 'FI'], ['fi', 'FI'],
    ['cze', 'CS'], ['ces', 'CS'], ['cs', 'CS'],
    ['hun', 'HU'], ['hu', 'HU'],
    ['hin', 'HI'], ['hi', 'HI'],
    ['ara', 'AR'], ['ar', 'AR'],
    ['ukr', 'UK'], ['uk', 'UK']
  ]);

  let session;
  let scheduled;

  function el(tag, name, text = '') {
    const node = document.createElement(tag);
    node.className = name ? `mistral-specs__${name}` : 'mistral-specs';
    if (text) node.textContent = text;
    return node;
  }

  function svgEl(viewBox, nodes) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, attrs] of nodes) {
      const child = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) child.setAttribute(k, v);
      svg.append(child);
    }
    return svg;
  }

  function platformIcon(kind, value) {
    if (kind === 'star') {
      const wrap = el('span', 'icon');
      wrap.append(svgEl('0 0 24 24', [
        ['path', { d: 'm12 2.5 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z', fill: '#f5c518' }]
      ]));
      return wrap;
    }
    if (kind === 'tomato') {
      const fresh = value === undefined || value === null || value >= 60;
      const wrap = el('span', 'icon');
      if (fresh) {
        wrap.append(svgEl('0 0 24 24', [
          ['circle', { cx: '12', cy: '13.5', r: '7.5', fill: '#fa320a' }],
          ['path', { d: 'M12 6.2c-.8-1.8-2.6-2.8-4.4-2.5 1 1.6 2.5 2.6 4.4 2.5Zm0 0c.8-1.8 2.6-2.8 4.4-2.5-1 1.6-2.5 2.6-4.4 2.5Zm0-3.2v3.6', fill: '#4caf50', stroke: '#4caf50', 'stroke-width': '1.2', 'stroke-linecap': 'round' }]
        ]));
      } else {
        wrap.append(svgEl('0 0 24 24', [
          ['path', { d: 'M12 3.5 14 8l4.8-1.5-1.8 4.7 4 2.8-4.6 1.6.8 4.8-4.4-2.5-3.4 3.4-1.2-4.6-4.8-.6 3.5-3.4-2.4-4.2 4.8.7Z', fill: '#0ac855' }]
        ]));
      }
      return wrap;
    }
    if (kind === 'popcorn') {
      const wrap = el('span', 'icon');
      wrap.append(svgEl('0 0 24 24', [
        ['circle', { cx: '8.5', cy: '7.5', r: '3', fill: '#ffe082' }],
        ['circle', { cx: '12', cy: '6', r: '3.2', fill: '#fff3c4' }],
        ['circle', { cx: '15.5', cy: '7.5', r: '3', fill: '#ffe082' }],
        ['path', { d: 'M6 10h12l-1.5 10.5h-9Z', fill: '#fa320a' }],
        ['path', { d: 'M9.5 10h2v10.5h-1.6Zm3.5 0h2l-.5 10.5h-1.5Z', fill: '#fff' }]
      ]));
      return wrap;
    }
    if (kind === 'letterboxd') {
      const wrap = el('span', 'icon mistral-specs__icon--wide');
      const s = svgEl('0 0 36 14', [
        ['circle', { cx: '7', cy: '7', r: '5.5', fill: '#ff8000' }],
        ['circle', { cx: '18', cy: '7', r: '5.5', fill: '#00e054' }],
        ['circle', { cx: '29', cy: '7', r: '5.5', fill: '#40bcf4' }]
      ]);
      s.style.width = '28px';
      s.style.height = '12px';
      wrap.append(s);
      return wrap;
    }
    if (kind === 'metacritic') {
      const tier = value >= 61 ? 'high' : value >= 40 ? 'mid' : 'low';
      return el('span', `mark mistral-specs__mark--mc-${tier}`, 'M');
    }
    const marks = { imdb: 'IMDb', tmdb: 'TMDB', anilist: 'AL', mal: 'MAL' };
    return el('span', `mark mistral-specs__mark--${kind}`, marks[kind] || kind.toUpperCase());
  }

  function shortLang(code) {
    if (!code || /^und$/i.test(code)) return '';
    const key = String(code).trim().toLowerCase().split(/[-_]/)[0];
    if (langMap.has(key)) return langMap.get(key);
    return key.length >= 2 && key.length <= 3 ? key.toUpperCase() : '';
  }

  function detectResolution(video) {
    if (!video) return '';
    const w = Number(video.Width) || 0;
    const h = Number(video.Height) || 0;
    if (w >= 7000 || h >= 4000) return '8K';
    if (w >= 3600 || h >= 2000) return '4K';
    if (w >= 2400 || h >= 1400) return '2K';
    if (w >= 1800 || h >= 1000) return '1080p';
    if (w >= 1200 || h >= 700) return '720p';
    if (w > 0 || h > 0) return 'SD';
    return '';
  }

  function detectDynamicRange(video) {
    if (!video) return '';
    const rangeType = String(video.VideoRangeType || '').toLowerCase();
    const range = String(video.VideoRange || '').toLowerCase();
    const title = String(video.DisplayTitle || video.Title || '').toLowerCase();
    if (video.VideoDoViTitle || rangeType.includes('dovi') || rangeType.includes('dolby') || title.includes('dolby vision') || /\bdv\b/.test(title)) {
      if (rangeType.includes('hdr10plus')) return 'DV · HDR10+';
      return 'Dolby Vision';
    }
    if (rangeType.includes('hdr10plus') || title.includes('hdr10+')) return 'HDR10+';
    if (rangeType.includes('hdr10') || title.includes('hdr10')) return 'HDR10';
    if (rangeType.includes('hlg') || title.includes('hlg')) return 'HLG';
    if (range === 'hdr' || rangeType.includes('hdr')) return 'HDR';
    return '';
  }

  function detectVideoCodec(video) {
    if (!video) return '';
    const codec = String(video.Codec || '').toLowerCase();
    if (codec === 'hevc' || codec === 'h265') return 'HEVC';
    if (codec === 'h264' || codec === 'avc') return 'H.264';
    if (codec === 'av1') return 'AV1';
    if (codec === 'vp9') return 'VP9';
    if (codec === 'vc1') return 'VC-1';
    if (codec === 'mpeg2video') return 'MPEG-2';
    return codec ? codec.toUpperCase() : '';
  }

  function formatChannels(audio) {
    const layout = String(audio.ChannelLayout || '').trim();
    if (/^\d+\.\d+$/.test(layout)) return layout;
    if (layout === 'stereo') return '2.0';
    if (layout === 'mono') return '1.0';
    const ch = Number(audio.Channels) || 0;
    if (ch === 8) return '7.1';
    if (ch === 6) return '5.1';
    if (ch === 2) return '2.0';
    if (ch === 1) return '1.0';
    return ch > 0 ? `${ch}ch` : '';
  }

  function detectAudio(audio) {
    if (!audio) return '';
    const codec = String(audio.Codec || '').toLowerCase();
    const profile = String(audio.Profile || '').toLowerCase();
    const title = String(audio.DisplayTitle || audio.Title || '').toLowerCase();
    const channels = formatChannels(audio);
    let label = '';
    if (profile.includes('atmos') || title.includes('atmos')) {
      label = 'Dolby Atmos';
    } else if (profile.includes('dts:x') || profile.includes('dtsx') || title.includes('dts:x') || title.includes('dts-x')) {
      label = 'DTS:X';
    } else if (codec === 'truehd') {
      label = 'TrueHD';
    } else if (profile.includes('ma') || title.includes('dts-hd ma')) {
      label = 'DTS-HD MA';
    } else if (profile.includes('hra') || title.includes('dts-hd hra')) {
      label = 'DTS-HD HRA';
    } else if (codec === 'dts' || codec === 'dca') {
      label = 'DTS';
    } else if (codec === 'eac3') {
      label = 'DD+';
    } else if (codec === 'ac3') {
      label = 'DD';
    } else if (codec === 'aac') {
      label = 'AAC';
    } else if (codec === 'flac') {
      label = 'FLAC';
    } else if (codec === 'opus') {
      label = 'Opus';
    } else if (codec.startsWith('pcm')) {
      label = 'PCM';
    } else if (codec) {
      label = codec.toUpperCase();
    }
    return [label, channels].filter(Boolean).join(' ');
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    const gb = n / (1024 ** 3);
    if (gb >= 1) return `${decimalFmt.format(gb)} GB`;
    return `${Math.round(n / (1024 ** 2))} MB`;
  }

  function formatBitrate(bps) {
    const n = Number(bps) || 0;
    if (n <= 0) return '';
    return `${decimalFmt.format(n / 1_000_000)} ${t.bitrateUnit}`;
  }

  function cleanVersionName(source, itemName, index) {
    const raw = String(source.Name || '').trim();
    if (!raw) return `${t.version} ${index + 1}`;
    const prefix = String(itemName || '').trim();
    if (prefix && raw.toLowerCase().startsWith(prefix.toLowerCase()) && raw.length > prefix.length) {
      const stripped = raw.slice(prefix.length).replace(/^[\s\-–—:·(]+/, '').replace(/\)+$/, '').trim();
      if (stripped) return stripped;
    }
    return raw;
  }

  function getProviderIds(item) {
    const ids = item.ProviderIds || {};
    const imdbRaw = ids.Imdb ?? ids.imdb;
    const tmdbRaw = ids.Tmdb ?? ids.tmdb;
    const anilistRaw = ids.AniList ?? ids.Anilist ?? ids.anilist;
    const malRaw = ids.MyAnimeList ?? ids.Mal ?? ids.mal;
    return {
      imdb: /^tt\d{7,12}$/.test(String(imdbRaw || '')) ? String(imdbRaw) : '',
      tmdb: /^\d{1,12}$/.test(String(tmdbRaw || '')) ? String(tmdbRaw) : '',
      anilist: /^\d{1,12}$/.test(String(anilistRaw || '')) ? String(anilistRaw) : '',
      mal: /^\d{1,12}$/.test(String(malRaw || '')) ? String(malRaw) : ''
    };
  }

  function renderRatingsRow(row, item, remote) {
    row.replaceChildren();
    const ids = getProviderIds(item);
    const isMovie = item.Type === 'Movie';
    const isSeries = item.Type === 'Series';
    const rtSearchUrl = item.Name ? `https://www.rottentomatoes.com/search?search=${encodeURIComponent(item.Name)}` : '';

    const addChip = ({ iconKind, iconValue, text, suffix, href, title }) => {
      const node = el(href ? 'a' : 'span', 'chip');
      if (href) {
        node.href = href;
        node.target = '_blank';
        node.rel = 'noopener noreferrer';
      }
      if (title) {
        node.title = title;
        node.setAttribute('aria-label', title);
      }
      node.append(platformIcon(iconKind, iconValue));
      if (text) node.append(document.createTextNode(text));
      if (suffix) node.append(el('span', 'score-max', suffix));
      row.append(node);
    };

    let hasScore = false;
    const hasRemotePrimary = Boolean(remote && (remote.imdb || remote.tmdb || remote.letterboxd || remote.anilist || remote.mal));

    // IMDb
    const imdbUrl = ids.imdb ? `https://www.imdb.com/title/${ids.imdb}/` : '';
    if (remote?.imdb) {
      addChip({ iconKind: 'imdb', text: scoreFmt.format(remote.imdb), href: imdbUrl, title: `IMDb ${scoreFmt.format(remote.imdb)} / 10` });
      hasScore = true;
    }

    // Rotten Tomatoes (Tomatometer): live score or Jellyfin CriticRating
    const rtScore = typeof remote?.tomatoes === 'number'
      ? remote.tomatoes
      : (Number.isFinite(item.CriticRating) && item.CriticRating >= 0 && item.CriticRating <= 100 ? Math.round(item.CriticRating) : null);
    if (rtScore !== null) {
      addChip({ iconKind: 'tomato', iconValue: rtScore, text: `${rtScore} %`, href: rtSearchUrl, title: `Rotten Tomatoes ${rtScore} %` });
      hasScore = true;
    }

    // Rotten Tomatoes Audience (Popcornmeter)
    if (typeof remote?.popcorn === 'number') {
      addChip({ iconKind: 'popcorn', text: `${remote.popcorn} %`, href: rtSearchUrl, title: `Rotten Tomatoes Popcornmeter ${remote.popcorn} %` });
      hasScore = true;
    }

    // Metacritic
    if (typeof remote?.metacritic === 'number') {
      addChip({ iconKind: 'metacritic', iconValue: remote.metacritic, text: String(remote.metacritic), title: `Metacritic ${remote.metacritic} / 100` });
      hasScore = true;
    }

    // TMDB
    const tmdbUrl = ids.tmdb && (isMovie || isSeries) ? `https://www.themoviedb.org/${isMovie ? 'movie' : 'tv'}/${ids.tmdb}` : '';
    if (typeof remote?.tmdb === 'number') {
      addChip({ iconKind: 'tmdb', text: `${remote.tmdb} %`, href: tmdbUrl, title: `TMDB ${remote.tmdb} %` });
      hasScore = true;
    }

    // Letterboxd
    const lbUrl = ids.tmdb && isMovie ? `https://letterboxd.com/tmdb/${ids.tmdb}` : '';
    if (typeof remote?.letterboxd === 'number') {
      addChip({ iconKind: 'letterboxd', text: scoreFmt.format(remote.letterboxd), suffix: '/ 5', href: lbUrl, title: `Letterboxd ${scoreFmt.format(remote.letterboxd)} / 5` });
      hasScore = true;
    }

    // AniList
    const alUrl = ids.anilist ? `https://anilist.co/anime/${ids.anilist}` : '';
    if (typeof remote?.anilist === 'number') {
      addChip({ iconKind: 'anilist', text: `${remote.anilist} %`, href: alUrl, title: `AniList ${remote.anilist} %` });
      hasScore = true;
    }

    // MyAnimeList
    const malUrl = ids.mal ? `https://myanimelist.net/anime/${ids.mal}` : '';
    if (typeof remote?.mal === 'number') {
      addChip({ iconKind: 'mal', text: scoreFmt.format(remote.mal), href: malUrl, title: `MyAnimeList ${scoreFmt.format(remote.mal)} / 10` });
      hasScore = true;
    }

    // Fallback to Jellyfin CommunityRating when no individual community platform score is available
    if (!hasRemotePrimary && Number.isFinite(item.CommunityRating) && item.CommunityRating > 0 && item.CommunityRating <= 10) {
      const formatted = scoreFmt.format(item.CommunityRating);
      const chip = el('span', 'chip');
      chip.title = `${t.community} ${formatted} / 10`;
      chip.setAttribute('aria-label', chip.title);
      chip.append(platformIcon('star'), document.createTextNode(formatted), el('span', 'score-max', '/ 10'));
      row.prepend(chip);
      hasScore = true;
    }

    return { hasScore, hasContent: row.childElementCount > 0 };
  }

  async function fetchRemoteRatings(active, item, signal) {
    if (item.Type !== 'Movie' && item.Type !== 'Series') return null;
    const ids = getProviderIds(item);
    if (!ids.imdb && !ids.tmdb && !ids.anilist) return null;
    const params = { type: item.Type === 'Series' ? 'series' : 'movie' };
    if (ids.imdb) params.imdb = ids.imdb;
    if (ids.tmdb) params.tmdb = ids.tmdb;
    if (ids.anilist) params.anilist = ids.anilist;
    try {
      const response = await fetch(active.api.getUrl('Mistral/Specs/Ratings', params), {
        headers: { Authorization: `MediaBrowser Token="${active.api.accessToken()}"` },
        signal
      });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  function addDetailLine(container, label, value) {
    if (!value) return;
    const line = el('div', 'detail-line');
    line.append(el('span', 'detail-label', `${label}:`), document.createTextNode(value));
    container.append(line);
  }

  function pickAudioStream(streams, audioSelect) {
    const audios = streams.filter(s => s.Type === 'Audio');
    if (!audios.length) return null;
    if (audioSelect && audioSelect.value !== '') {
      const chosenIndex = Number(audioSelect.value);
      const exact = audios.find(s => s.Index === chosenIndex);
      if (exact) return exact;
    }
    return audios.find(s => s.IsDefault)
      || [...audios].sort((a, b) => (Number(b.Channels) || 0) - (Number(a.Channels) || 0))[0];
  }

  function renderSource(specsRow, detailsBox, source, audioSelect, expandedState) {
    specsRow.replaceChildren();
    detailsBox.replaceChildren();
    if (!source) {
      detailsBox.hidden = true;
      return;
    }

    const streams = Array.isArray(source.MediaStreams) ? source.MediaStreams : [];
    const video = streams.find(s => s.Type === 'Video' && !s.IsExternal);
    const audio = pickAudioStream(streams, audioSelect);
    const audioLangs = [...new Set(streams.filter(s => s.Type === 'Audio').map(s => shortLang(s.Language)).filter(Boolean))];
    const subStreams = streams.filter(s => s.Type === 'Subtitle');
    const subLangs = [...new Set(subStreams.map(s => shortLang(s.Language)).filter(Boolean))];

    const addBadge = (text, variant = '') => {
      if (!text) return;
      const badge = el('span', 'badge', text);
      if (variant) badge.classList.add(`mistral-specs__badge--${variant}`);
      specsRow.append(badge);
    };

    const res = detectResolution(video);
    addBadge(res, res === '4K' || res === '8K' ? 'accent' : '');
    const hdr = detectDynamicRange(video);
    addBadge(hdr, hdr.includes('Dolby') || hdr.includes('HDR10+') ? 'accent' : '');
    addBadge(detectAudio(audio));
    addBadge(detectVideoCodec(video), 'muted');

    if (audioLangs.length) {
      const shown = audioLangs.slice(0, 4).join(' / ');
      const suffix = audioLangs.length > 4 ? ` +${audioLangs.length - 4}` : '';
      addBadge(`${shown}${suffix}`, 'muted');
    }

    if (subStreams.length) {
      const label = subLangs.length
        ? `${t.subtitles} ${subLangs.slice(0, 3).join(' / ')}${subLangs.length > 3 ? ` +${subLangs.length - 3}` : ''}`
        : `${t.subtitles} ${subStreams.length}`;
      addBadge(label, 'muted');
    }

    const fileParts = [
      source.Container ? String(source.Container).toUpperCase() : '',
      formatBitrate(source.Bitrate || video?.BitRate),
      formatSize(source.Size),
      video?.AspectRatio ? String(video.AspectRatio) : '',
      video?.AverageFrameRate ? `${decimalFmt.format(video.AverageFrameRate)} fps` : ''
    ].filter(Boolean);

    addDetailLine(detailsBox, t.file, fileParts.join(' · '));
    if (video?.DisplayTitle || (video?.Width && video?.Height)) {
      const dims = video.Width && video.Height ? `${video.Width}×${video.Height}` : '';
      addDetailLine(detailsBox, t.video, [video.DisplayTitle, dims].filter(Boolean).join(' · '));
    }
    if (audio?.DisplayTitle) {
      addDetailLine(detailsBox, t.audio, audio.DisplayTitle);
    }
    if (subLangs.length) {
      addDetailLine(detailsBox, t.subs, subLangs.join(', '));
    } else if (subStreams.length) {
      addDetailLine(detailsBox, t.subs, String(subStreams.length));
    }

    if (detailsBox.childElementCount) {
      const toggle = el('button', 'toggle', expandedState.open ? t.hideDetails : t.details);
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(expandedState.open));
      toggle.setAttribute('aria-controls', detailsBox.id);
      detailsBox.hidden = !expandedState.open;
      toggle.addEventListener('click', () => {
        expandedState.open = !expandedState.open;
        detailsBox.hidden = !expandedState.open;
        toggle.textContent = expandedState.open ? t.hideDetails : t.details;
        toggle.setAttribute('aria-expanded', String(expandedState.open));
      });
      specsRow.append(toggle);
    } else {
      detailsBox.hidden = true;
    }
  }

  function render(active, item) {
    const root = el('div');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', t.region);

    const ratingsRow = el('div', 'row mistral-specs__ratings');
    let ratings = renderRatingsRow(ratingsRow, item, null);
    if (ratings.hasContent) root.append(ratingsRow);

    const sources = Array.isArray(item.MediaSources) ? item.MediaSources.filter(Boolean) : [];
    const specsRow = el('div', 'row');
    const detailsBox = el('div', 'details');
    detailsBox.id = `mistral-specs-details-${item.Id}`;
    detailsBox.hidden = true;
    const expandedState = { open: false };

    const sourceSelect = active.page.querySelector('#selectSource');
    const audioSelect = active.page.querySelector('#selectAudio');
    const versionsRow = el('div', 'versions');
    let activeSourceId = sourceSelect?.value || sources[0]?.Id;
    const versionButtons = [];

    function currentSource() {
      return sources.find(s => String(s.Id) === String(activeSourceId)) || sources[0];
    }

    function refreshSource() {
      activeSourceId = sourceSelect?.value || activeSourceId || sources[0]?.Id;
      for (const btn of versionButtons) {
        btn.setAttribute('aria-pressed', String(btn.dataset.sourceId === String(activeSourceId)));
      }
      renderSource(specsRow, detailsBox, currentSource(), audioSelect, expandedState);
    }

    if (sources.length > 1 && sourceSelect) {
      versionsRow.append(el('span', 'version-label', t.version));
      sources.forEach((source, index) => {
        const label = cleanVersionName(source, item.Name, index);
        const btn = el('button', 'version', label);
        btn.type = 'button';
        btn.title = source.Name || label;
        btn.dataset.sourceId = String(source.Id);
        btn.setAttribute('aria-pressed', String(String(source.Id) === String(activeSourceId)));
        btn.addEventListener('click', () => {
          if (String(sourceSelect.value) === String(source.Id)) return;
          sourceSelect.value = String(source.Id);
          sourceSelect.dispatchEvent(new Event('change', { bubbles: true }));
          activeSourceId = String(source.Id);
          refreshSource();
        });
        versionButtons.push(btn);
        versionsRow.append(btn);
      });
    }

    if (sources.length) {
      refreshSource();
      if (specsRow.childElementCount) root.append(specsRow, detailsBox);
      if (versionButtons.length) root.append(versionsRow);
    }

    if (!root.childElementCount) return () => {};

    const onSourceChange = () => refreshSource();
    sourceSelect?.addEventListener('change', onSourceChange);
    audioSelect?.addEventListener('change', onSourceChange);

    const anchor = active.host.querySelector('.itemMiscInfo.itemMiscInfo-primary')
      || active.host.querySelector('.itemMiscInfo');
    if (anchor) anchor.after(root);
    else active.host.append(root);

    active.page.toggleAttribute('data-mistral-specs-ratings', ratings.hasScore);

    const abort = new AbortController();
    fetchRemoteRatings(active, item, abort.signal).then(remote => {
      if (!remote || !matches(active) || !Object.keys(remote).length) return;
      ratings = renderRatingsRow(ratingsRow, item, remote);
      if (ratings.hasContent && !ratingsRow.parentElement) root.prepend(ratingsRow);
      active.page.toggleAttribute('data-mistral-specs-ratings', ratings.hasScore);
    });

    return () => {
      abort.abort();
      sourceSelect?.removeEventListener('change', onSourceChange);
      audioSelect?.removeEventListener('change', onSourceChange);
      active.page.removeAttribute('data-mistral-specs-ratings');
      root.remove();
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
    const host = page?.querySelector('.detailPagePrimaryContainer .infoWrapper');
    return host ? { page, host, api, user, id, key: `${api.serverId()}:${user}:${id}` } : null;
  }

  function matches(active) {
    const now = getContext();
    return session === active && now?.key === active.key && now.host === active.host;
  }

  function clear() {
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
      const item = await active.api.getItem(active.user, active.id);
      if (!matches(active) || !['Movie', 'Series', 'Season', 'Episode'].includes(item.Type)) return;
      active.dispose = render(active, item);
    } catch {
      // Keep native detail page usable when metadata cannot be fetched.
    }
  }

  function queue() {
    if (scheduled) return;
    scheduled = setTimeout(() => {
      scheduled = undefined;
      sync();
    }, 65);
  }

  function onRouteChange() {
    if (getContext()?.key !== session?.key) clear();
    queue();
  }

  const bus = window.MistralBus;
  let observer = null;
  let unsubDom = null;
  let unsubRoute = null;
  if (bus) {
    unsubDom = bus.on('dom', () => {
      if (!session && !/^#!?\/details\b/.test(location.hash)) return;
      if (session?.host?.isConnected && !session.page.classList.contains('hide') && location.hash.includes(session.id)) return;
      queue();
    });
    unsubRoute = bus.on('route', onRouteChange);
  } else {
    observer = new MutationObserver(records => {
      if (!session && !/^#!?\/details\b/.test(location.hash)) return;
      if (session?.host?.isConnected && !session.page.classList.contains('hide') && location.hash.includes(session.id)) return;
      if (records.some(record => !record.target.closest?.('.mistral-specs, .itemsContainer, .card'))) queue();
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden']
    });
    window.addEventListener('hashchange', onRouteChange);
  }

  window.MistralSpecs = {
    destroy() {
      observer?.disconnect();
      unsubDom?.();
      unsubRoute?.();
      window.removeEventListener('hashchange', onRouteChange);
      clearTimeout(scheduled);
      clear();
      style.remove();
      delete window.MistralSpecs;
    }
  };
  queue();
})();
