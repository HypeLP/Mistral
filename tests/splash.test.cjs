const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');

const bundle = readFileSync('dist/modules/mistral-splash.js', 'utf8').replaceAll('</script', '<\\/script');
const settle = ms => new Promise(resolve => setTimeout(resolve, ms));

function open(t, { own = false, saved } = {}) {
  const { window } = new JSDOM(`<!DOCTYPE html><html><head><script>
    Object.defineProperty(document, 'currentScript', { value: { src: 'http://localhost/web/mistral/splash.js?v=1${own ? '&own=1' : ''}' } });
    ${saved ? `localStorage.setItem('mistral:splash', ${JSON.stringify(JSON.stringify(saved))});` : ''}
    window.fetch = () => new Promise(resolve => { window.finishRequests = resolve; });
    ${bundle}</script></head><body><div id="reactRoot"><div class="splashLogo"></div></div></body></html>`,
  { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/web/' });
  t.after(() => window.close());
  return window.document;
}

test('the loading screen shows Mistral until the first page is visible', async t => {
  const document = open(t);
  const window = document.defaultView;
  await settle(20);
  assert.ok(document.querySelector('.mistral-splash__spinner--ring'));
  assert.equal(document.querySelector('.mistral-splash__text').textContent, 'Mistral');
  document.getElementById('reactRoot').replaceChildren();
  await settle(1100);
  assert.ok(document.querySelector('.mistral-splash'), 'stays while the app is still empty');
  const page = document.createElement('div');
  page.className = 'page';
  window.fetch('/Items');
  document.getElementById('reactRoot').append(page);
  await settle(700);
  assert.ok(!document.querySelector('.mistral-splash--leaving'), 'stays while the page still loads data');
  window.finishRequests();
  await settle(1700);
  assert.equal(document.querySelector('.mistral-splash'), null);
  assert.ok(!document.documentElement.hasAttribute('data-mistral-splash'));
});

test('an own splash screen and the Jellyfin style are left alone', async t => {
  for (const options of [{ own: true }, { saved: { splashStyle: 'jellyfin' } }]) {
    const document = open(t, options);
    await settle(20);
    assert.equal(document.querySelector('.mistral-splash'), null);
    assert.ok(!document.documentElement.hasAttribute('data-mistral-splash'));
  }
});

test('saved choices are applied and invalid ones fall back', async t => {
  const document = open(t, { saved: { splashGlow: 'gold', splashText: '', splashLogo: 'custom', splashLogoUrl: 'javascript:alert(1)' } });
  await settle(20);
  const splash = document.querySelector('.mistral-splash');
  assert.equal(splash.dataset.glow, 'gold');
  assert.equal(splash.querySelector('.mistral-splash__text'), null);
  assert.match(splash.querySelector('img').src, /^data:image\/png/);
});
