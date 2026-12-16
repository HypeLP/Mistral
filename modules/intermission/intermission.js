(() => {
  const styles = '__MISTRAL_INTERMISSION_STYLES__';
  const id = 'mistral-intermission-styles';
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = styles;
  document.head.append(style);

  const config = window.MistralIntermissionConfig || {};
  const wait = Number.isFinite(config.delay) && config.delay >= 0 ? config.delay : 12000;
  let timeout;
  let active;
  let screen;

  function remove() {
    clearTimeout(timeout);
    screen?.remove();
    screen = undefined;
    active = undefined;
  }

  function show(video) {
    if (!video.isConnected || !video.paused || video.ended || document.hidden) return;
    const player = document.querySelector('#videoOsdPage:not(.hide)');
    if (!player || player.querySelector('.upNextContainer:not(.hide):not(.upNextDialog-hidden)')) return;

    const german = /^de(?:-|$)/i.test(document.documentElement.lang || navigator.language);
    const paused = german ? 'Pausiert' : 'Paused';
    const title = document.querySelector('.videoOsd-appBar .MuiTypography-root')?.textContent.trim()
      || document.querySelector('.osdTitle')?.textContent.trim();
    const clock = new Intl.NumberFormat(german ? 'de' : 'en');
    const remaining = Math.ceil(Math.max(0, video.duration - video.currentTime));
    const time = remaining < 60 ? clock.format(remaining) + ' s' : clock.format(Math.ceil(remaining / 60)) + ' min';

    screen = document.createElement('div');
    screen.className = 'mistral-intermission';
    screen.classList.toggle('mistral-intermission--dim', config.dim !== false);
    const panel = document.createElement('div');
    panel.className = 'mistral-intermission__content';
    const label = document.createElement('p');
    label.textContent = paused + ' · ' + (german ? 'noch ' : '') + time + (german ? '' : ' left');
    const heading = document.createElement('h2');
    heading.textContent = title || (german ? 'Wiedergabe pausiert' : 'Playback paused');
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
    panel.append(label, heading, resume);
    screen.append(panel);
    player.prepend(screen);
  }

  function onPause(event) {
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
