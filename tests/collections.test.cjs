const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');

const bundle = readFileSync('dist/modules/mistral-collections.js', 'utf8');
const settle = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms));

const film = (Id, Name, ProductionYear, tmdb, Played = false) => ({
  Id, Name, Type: 'Movie', ProductionYear, PremiereDate: `${ProductionYear}-05-01T00:00:00Z`,
  ProviderIds: { Tmdb: String(tmdb) }, RunTimeTicks: 60_000_000_000, UserData: { Played }
});
const films = [
  film('a1', 'Alpha', 2001, 11, true), film('a3', 'Alpha 3', 2005, 13),
  film('b1', 'Beta', 2010, 21), film('b2', 'Beta 2', 2012, 22),
  film('c1', 'Gamma', 2015, 31)
];
const part = (id, title, year, itemId = null, released = true) => ({ id, title, date: `${year}-05-01`, released, poster: null, itemId });
const PARTS = {
  1: [part(11, 'Alpha', 2001, 'a1'), part(12, 'Alpha 2', 2003), part(13, 'Alpha 3', 2005, 'a3'), part(14, 'Alpha 4', 2099, null, false)],
  2: [part(21, 'Beta', 2010, 'b1'), part(22, 'Beta 2', 2012, 'b2')],
  3: [part(31, 'Gamma', 2015, 'c1'), part(32, 'Gamma 2', 2018)]
};

async function open(t, { hash = '#/home', detection = true, partsWork = true } = {}) {
  const { window } = new JSDOM(`<!DOCTYPE html><html lang="de"><body>
    <div id="homeTab" class="is-active"><div class="homeSectionsContainer"></div></div>
    <div id="itemDetailPage"><div class="detailPagePrimaryContainer"><div class="infoWrapper"></div></div></div>
  </body></html>`, { runScripts: 'outside-only', url: `http://localhost/web/${hash}`, pretendToBeVisual: true });
  t.after(async () => {
    window.MistralCollections?.destroy();
    await settle(20);
    window.close();
  });
  window.fetch = async url => {
    const { pathname, searchParams } = new URL(url);
    const ok = body => ({ ok: true, status: 200, json: async () => body });
    if (pathname === '/Mistral/Collections' && detection) {
      return ok({ collections: [
        { tmdbId: 1, name: 'Alpha Filmreihe', itemIds: ['a1', 'a3'], copyIds: [], boxSetId: null },
        { tmdbId: 2, name: 'Beta Filmreihe', itemIds: ['b1', 'b2'], copyIds: [], boxSetId: 'box' },
        { tmdbId: 3, name: 'Gamma Filmreihe', itemIds: ['c1'], copyIds: [], boxSetId: null }
      ] });
    }
    if (pathname === '/Mistral/Collections/Parts' && partsWork) {
      return ok({ collections: searchParams.get('ids').split(',').map(id => ({ tmdbId: Number(id), parts: PARTS[id] })) });
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  window.ApiClient = {
    serverId: () => 'server',
    getCurrentUserId: () => 'user',
    accessToken: () => 'token',
    getImageUrl: () => '',
    getUrl: (path, params) => `http://localhost/${path}?${new URLSearchParams(params)}`,
    async getItems(_user, query) {
      if (query.IncludeItemTypes === 'BoxSet') return { Items: [{ Id: 'box', Type: 'BoxSet', Name: 'Beta', ChildCount: 2 }] };
      if (query.ParentId === 'box') return { Items: films.filter(item => item.Id.startsWith('b')) };
      return { Items: films.filter(item => query.Ids?.split(',').includes(item.Id)) };
    }
  };
  window.eval(bundle);
  await settle();
  const doc = window.document;
  const text = selector => [...doc.querySelectorAll(`.mistral-collections__${selector}`)].map(node => node.textContent);
  return { window, doc, text };
}

test('detected film collections join the ones from Jellyfin without duplicates', async t => {
  const { doc, text } = await open(t);
  doc.querySelector('.mistral-collections__trigger').click();
  await settle();
  assert.deepEqual(text('card-title'), ['Alpha Filmreihe', 'Beta']);
  assert.match(text('card-meta')[0], /^2 Titel · 1 fehlt · 1 von 2 gesehen/);
  assert.doesNotMatch(text('card-meta')[1], /fehlt/);
});

test('missing and upcoming parts appear at their place in the order', async t => {
  const { doc, text } = await open(t);
  doc.querySelector('.mistral-collections__trigger').click();
  await settle();
  doc.querySelector('.mistral-collections__card').click();
  await settle();
  assert.deepEqual(text('entry-title'), ['Alpha', 'Alpha 2', 'Alpha 3', 'Alpha 4']);
  assert.deepEqual(text('index'), ['01', '02', '03', '04']);
  assert.match(text('hero-stats')[0], /^2 von 3 Teilen vorhanden · 1 von 2 gesehen/);
  assert.equal(text('entry--missing').length, 2);
  assert.match(text('entry--missing')[0], /Fehlt$/);
  assert.match(text('entry--missing')[1], /Ab 1\. Mai 2099$/);
});

test('a lone film of a franchise shows what is missing on its page but no card', async t => {
  const { doc, text } = await open(t, { hash: '#/details?id=c1' });
  await settle();
  assert.match(text('franchise-chip')[0], /Teil von Gamma Filmreihe0\/1 · 1 fehlt/);
  doc.querySelector('.mistral-collections__franchise-chip').click();
  await settle();
  assert.deepEqual(text('entry-title'), ['Gamma', 'Gamma 2']);
});

test('collections still work without detection and without part lists', async t => {
  const without = await open(t, { detection: false });
  without.doc.querySelector('.mistral-collections__trigger').click();
  await settle();
  assert.deepEqual(without.text('card-title'), ['Beta']);

  const offline = await open(t, { partsWork: false });
  offline.doc.querySelector('.mistral-collections__trigger').click();
  await settle();
  offline.doc.querySelector('.mistral-collections__card').click();
  await settle();
  assert.deepEqual(offline.text('entry-title'), ['Alpha', 'Alpha 3']);
  assert.match(offline.text('hero-stats')[0], /^2 Titel/);
});
