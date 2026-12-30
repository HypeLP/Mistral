const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');

const bundle = readFileSync('dist/modules/mistral-transitions.js', 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top });

async function open(t, { reduced = false } = {}) {
  const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>
    <div class="page" id="moviesPage"><div class="padded-bottom-page"><div class="itemsContainer">
      <div class="card" data-id="abc" data-type="Movie"><div class="cardScalable">
        <a class="cardImageContainer" href="#/details?id=abc" style="background-image: url(&quot;poster.jpg&quot;)"></a>
      </div></div></div></div></div></body></html>`,
  { url: 'http://localhost/web/#/movies', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  t.after(() => window.close());
  window.matchMedia = () => ({ matches: reduced, addEventListener() {} });
  window.Element.prototype.getBoundingClientRect = function () {
    if (this.matches('.cardScalable')) return box(100, 400, 200, 300);
    if (this.matches('.mistral-placeholder__art')) return box(700, 90, 280, 420);
    return box(0, 0, 0, 0);
  };
  window.Element.prototype.animate = () => ({ cancel() {} });
  window.eval(bundle);
  const { document } = window;
  return {
    window, document,
    go: hash => { window.location.hash = hash; },
    click: () => document.querySelector('.card a').dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })),
    showDetail(title) {
      document.getElementById('moviesPage').classList.add('hide');
      const page = document.createElement('div');
      page.id = 'itemDetailPage';
      const names = document.createElement('div');
      names.className = 'nameContainer';
      const name = document.createElement('h1');
      name.className = 'itemName';
      name.textContent = title;
      names.append(name);
      page.append(names);
      document.body.append(page);
      return name;
    }
  };
}

test('transitions: a clicked poster flies and the placeholder leaves once the page has its content', async t => {
  const { document, click, go, showDetail } = await open(t);
  click();
  go('#/details?id=abc');
  await wait(60);
  assert.ok(document.querySelector('.mistral-placeholder--detail'), 'placeholder is shown');
  assert.ok(document.querySelector('.mistral-flight'), 'poster flies');
  assert.ok(document.documentElement.hasAttribute('data-mistral-placeholder'), 'the spinner is hidden');
  const name = showDetail('');
  await wait(60);
  assert.ok(document.querySelector('.mistral-placeholder:not([data-leaving])'), 'an empty page is not finished');
  name.textContent = 'Movie';
  await wait(320);
  assert.equal(document.querySelector('.mistral-placeholder'), null);
  assert.equal(document.documentElement.hasAttribute('data-mistral-placeholder'), false);
});

test('transitions: no flight without a click on that title or with reduced motion', async t => {
  const direct = await open(t);
  direct.go('#/details?id=other');
  await wait(60);
  assert.ok(direct.document.querySelector('.mistral-placeholder--detail'));
  assert.equal(direct.document.querySelector('.mistral-flight'), null);
  const reduced = await open(t, { reduced: true });
  reduced.click();
  reduced.go('#/details?id=abc');
  await wait(60);
  assert.ok(reduced.document.querySelector('.mistral-placeholder--detail'));
  assert.equal(reduced.document.querySelector('.mistral-flight'), null);
});

test('transitions: leaving before the page has loaded removes everything', async t => {
  const { document, click, go } = await open(t);
  click();
  go('#/details?id=abc');
  await wait(60);
  go('#/movies');
  await wait(320);
  assert.equal(document.querySelector('.mistral-placeholder, .mistral-flight'), null);
  assert.equal(document.documentElement.hasAttribute('data-mistral-placeholder'), false);
});
