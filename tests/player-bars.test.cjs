const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const postcss = require('postcss');

const bundle = readFileSync('dist/modules/mistral-navigation.js', 'utf8');

function open(t, stored) {
  const dom = new JSDOM('<!doctype html><html><head><style id="mistral-theme-styles"></style></head><body></body></html>', {
    url: 'http://localhost/web/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute('open', ''); };
  window.HTMLCanvasElement.prototype.getContext = () => null;
  if (stored) window.localStorage.setItem('mistral:settings:default:anon', JSON.stringify(stored));
  window.eval(bundle);
  const root = window.document.documentElement;
  const choices = [...window.document.querySelectorAll('.mistral-settings__choice')]
    .filter(button => button.querySelector('[class*="swatch--player-"]'));
  return { window, root, choices };
}

test('the classic bar stays the default', t => {
  const { root, choices } = open(t);
  assert.equal(root.dataset.mistralPlayer, undefined);
  assert.equal(choices.length, 3);
});

test('choosing a bar applies and stores it, and classic removes it again', t => {
  const { window, root, choices } = open(t);
  const stored = () => JSON.parse(window.localStorage.getItem('mistral:settings:default:anon')).playerBar;
  for (const [index, name] of [[1, 'modern'], [2, 'slim']]) {
    choices[index].click();
    assert.equal(root.dataset.mistralPlayer, name);
    assert.equal(stored(), name);
    assert.equal(choices[index].getAttribute('aria-checked'), 'true');
  }
  choices[0].click();
  assert.equal(root.dataset.mistralPlayer, undefined);
  assert.equal(stored(), 'default');
});

test('a stored bar is applied on load and an unknown one is ignored', t => {
  assert.equal(open(t, { playerBar: 'slim' }).root.dataset.mistralPlayer, 'slim');
  assert.equal(open(t, { playerBar: 'nope' }).root.dataset.mistralPlayer, undefined);
});

test('every optional bar rule is scoped to the setting', () => {
  postcss.parse(readFileSync('src/theme/player-bars.css', 'utf8')).walkRules(rule => {
    for (const selector of rule.selectors) assert.match(selector, /\[data-mistral-player/);
  });
});
