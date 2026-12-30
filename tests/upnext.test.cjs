const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');

const bundle = readFileSync('dist/modules/mistral-upnext.js', 'utf8');
const TICKS = 10_000_000;
const settle = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
const segment = (Type, start, end) => ({ Type, StartTicks: start * TICKS, EndTicks: end * TICKS });

function createPlayer(t, { segments = {}, failFirst = false, autoplay = true, settings = null } = {}) {
  const { window } = new JSDOM(`<!DOCTYPE html><html lang="en"><body>
    <div class="videoPlayerContainer"><video></video></div>
    <div id="videoOsdPage"><button class="btnNextTrack"></button>
      <div class="upNextContainer hide"><button class="btnHide"></button></div></div>
  </body></html>`, { runScripts: 'outside-only', url: 'http://localhost/web/#/video' });
  t.after(() => window.close());

  const video = window.document.querySelector('video');
  const media = { currentTime: 0, duration: 1400, paused: false };
  for (const key of Object.keys(media)) {
    Object.defineProperty(video, key, { get: () => media[key], set: value => { media[key] = value; } });
  }

  const requests = [];
  const items = Object.fromEntries(['e1', 'e2', 'e3'].map(Id => [Id, { Id, Type: 'Episode', SeriesId: 's', Name: Id.toUpperCase() }]));
  window.fetch = async url => {
    const id = url.split('/').pop();
    requests.push(id);
    if (failFirst && requests.length === 1) throw new Error('offline');
    const { delay = 0, list = [] } = segments[id] || {};
    await settle(delay);
    return { ok: true, status: 200, json: async () => ({ Items: list }) };
  };
  class Client {
    serverId() { return 'server'; }
    getCurrentUserId() { return 'user'; }
    accessToken() { return 'token'; }
    deviceId() { return 'device'; }
    getUrl(path) { return `http://localhost/${path}`; }
    async getItem(_user, id) { return items[id]; }
    async getCurrentUser() { return { Configuration: { EnableNextEpisodeAutoPlay: autoplay } }; }
    async getEpisodes(_series, { startItemId }) {
      const ids = Object.keys(items);
      return { Items: ids.slice(ids.indexOf(startItemId)).slice(0, 2).map(id => items[id]) };
    }
    // The server is behind and still names the first episode.
    async getSessions() { return [{ Id: 'session', UserId: 'user', NowPlayingItem: items.e1 }]; }
    async reportPlaybackStart() {}
    async reportPlaybackProgress() {}
    async reportPlaybackStopped() {}
  }
  window.ApiClient = new Client();
  if (settings) window.localStorage.setItem('mistral:settings:server:user', JSON.stringify(settings));
  window.eval(bundle);

  const queue = Object.keys(items).map(Id => ({ Id, PlaylistItemId: `p-${Id}` }));
  const info = (id, extra) => ({ ItemId: id, MediaSourceId: id, PlaylistItemId: `p-${id}`, NowPlayingQueue: queue, ...extra });
  return {
    window,
    media,
    requests,
    start: (id, extra) => window.ApiClient.reportPlaybackStart(info(id, extra)),
    stop: id => window.ApiClient.reportPlaybackStopped(info(id)),
    at(time) {
      media.currentTime = time;
      video.dispatchEvent(new window.Event('timeupdate'));
    },
    find: name => window.document.querySelector(`.mistral-upnext__${name}`),
  };
}

test('up next: skip button follows the reported episode, not a stale session or a late answer', async t => {
  const player = createPlayer(t, {
    segments: {
      e1: { delay: 60, list: [segment('Intro', 10, 70)] },
      e2: { list: [segment('Intro', 200, 260)] },
    },
  });
  player.start('e1');
  player.stop('e1');
  player.start('e2');
  await settle(120);

  player.at(30);
  assert.equal(player.find('skip'), null, 'e1 segments must not appear on e2');
  player.at(210);
  player.find('skip').click();
  assert.equal(player.media.currentTime, 260);
});

test('up next: a film is followed by the next one of its detected collection, not by a mixed one', async t => {
  const player = createPlayer(t);
  const { window } = player;
  const film = Id => ({ Id, Type: 'Movie', Name: Id });
  const segmentsFetch = window.fetch;
  window.fetch = async url => url.endsWith('/Mistral/Collections')
    ? { ok: true, json: async () => ({ collections: [{ tmdbId: 1, itemIds: ['f1', 'f2'], copyIds: [] }] }) }
    : segmentsFetch(url);
  window.ApiClient.getItem = async (_user, id) => film(id);
  window.ApiClient.getItems = async (_user, query) => {
    if (query.IncludeItemTypes === 'BoxSet') return { Items: [{ Id: 'mix' }] };
    return { Items: (query.Ids ? query.Ids.split(',') : ['f1', 'other']).map(film) };
  };
  player.start('f1', { NowPlayingQueue: [] });
  await settle(60);
  player.at(1390);
  assert.equal(player.find('title').textContent, 'f2');
});

test('up next: a failed segment request is retried', async t => {
  const player = createPlayer(t, { failFirst: true, segments: { e1: { list: [segment('Intro', 10, 70)] } } });
  player.start('e1');
  await settle(1100);
  player.at(20);
  assert.ok(player.find('skip'));
  assert.equal(player.requests.length, 2);
});

test('up next: overlapping segments of two providers count as one intro', async t => {
  const player = createPlayer(t, { segments: { e1: { list: [segment('Intro', 10, 70), segment('Intro', 11, 72)] } } });
  player.start('e1');
  await settle();
  player.at(20);
  player.find('skip').click();
  assert.equal(player.media.currentTime, 72);
});

test('up next: the card appears with the credits, replaces the native dialog and uses the player queue', async t => {
  const player = createPlayer(t, { segments: { e1: { list: [segment('Outro', 1290, 1390)] } } });
  const { document } = player.window;
  let nextClicks = 0;
  let hideClicks = 0;
  document.querySelector('.btnNextTrack').addEventListener('click', () => { nextClicks++; });
  document.querySelector('.btnHide').addEventListener('click', () => { hideClicks++; });
  player.start('e1');
  await settle();

  player.at(1280);
  assert.equal(player.find('title'), null);
  document.querySelector('.upNextContainer').classList.remove('hide');
  player.at(1291);
  assert.equal(player.find('title').textContent, 'E2');
  assert.match(player.find('meta').textContent, /Starts in/);
  assert.equal(hideClicks, 1);

  player.find('play').click();
  assert.equal(nextClicks, 1);
});

test('up next: without credits data the card still appears, and dismissing it only lasts for one viewing', async t => {
  const player = createPlayer(t, { autoplay: false });
  player.start('e1');
  await settle();
  player.at(1360);
  assert.doesNotMatch(player.find('meta').textContent, /Starts in/, 'no countdown when autoplay is off');
  player.find('dismiss').click();
  player.at(1361);
  assert.equal(player.find('title'), null);

  player.stop('e1');
  player.start('e1');
  await settle();
  player.at(1360);
  assert.ok(player.find('title'));
});

test('up next: a playback that began before the module loaded is picked up from the session', async t => {
  const player = createPlayer(t, { segments: { e1: { list: [segment('Intro', 10, 70)] } } });
  player.at(20);
  await settle(3100);
  player.at(20);
  assert.ok(player.find('skip'));
});

test('up next: intro and recap follow their own setting', async t => {
  const segments = { e1: { list: [segment('Recap', 5, 40), segment('Intro', 50, 110)] } };
  const player = createPlayer(t, { segments, settings: { skipIntro: 'auto', skipRecap: 'off' } });
  player.start('e1');
  await settle();
  player.at(10);
  assert.equal(player.find('skip'), null);
  assert.equal(player.media.currentTime, 10);
  player.at(51);
  assert.equal(player.media.currentTime, 110);
  assert.ok(player.find('undo'));
});

test('up next: automatic next episode counts down in the credits and can be dismissed', async t => {
  const segments = { e1: { list: [segment('Outro', 1290, 1390)] } };
  for (const dismiss of [false, true]) {
    const player = createPlayer(t, { segments, autoplay: false, settings: { nextMode: 'auto' } });
    let nextClicks = 0;
    player.window.document.querySelector('.btnNextTrack').addEventListener('click', () => { nextClicks++; });
    player.start('e1');
    await settle();
    player.at(1291);
    assert.match(player.find('meta').textContent, /Starts in 5s/);
    if (dismiss) player.find('dismiss').click();
    player.at(1294);
    assert.equal(nextClicks, 0);
    player.at(1296.1);
    assert.equal(nextClicks, dismiss ? 0 : 1);
  }
});

test('up next: settings saved before 2.3 keep their meaning', async t => {
  const segments = { e1: { list: [segment('Recap', 5, 40), segment('Outro', 1290, 1390)] } };
  const player = createPlayer(t, { segments, settings: { autoSkipIntro: true, upNextEnabled: false } });
  player.start('e1');
  await settle();
  player.at(6);
  assert.equal(player.media.currentTime, 40);
  player.at(1300);
  assert.equal(player.find('title'), null);
});
