const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const postcss = require('postcss');
const { version } = require('../package.json');

const css = readFileSync('theme/mistral.css', 'utf8');

test('the stylesheet parses and has no empty declarations', () => {
  postcss.parse(css).walkDecls(declaration => assert.ok(declaration.value.trim()));
});

test('the installable theme uses no external CSS, assets, or client scripts', () => {
  const files = readdirSync('theme', { withFileTypes: true, recursive: true }).filter(entry => entry.isFile());
  assert.ok(files.every(entry => entry.name.endsWith('.css')));
  assert.doesNotMatch(css, /@import|url\(\s*['"]?https?:/i);
});

test('the bundle contains Mistral sources with defined theme tokens', () => {
  assert.ok(css.startsWith(`/* Jellyfin Mistral Theme ${version}`));
  const tokens = new Set();
  postcss.parse(css).walkDecls(/^--mistral-/, declaration => tokens.add(declaration.prop));
  for (const [, token] of css.matchAll(/var\((--mistral-[\w-]+)/g)) assert.ok(tokens.has(token), token);
});
