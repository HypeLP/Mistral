const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { Script } = require('node:vm');
const postcss = require('postcss');

const MODULES = [
  'theme', 'splash', 'navigation', 'spotlight', 'seasons', 'extras', 'search',
  'intermission', 'radar', 'preview', 'specs', 'collections', 'upnext', 'transitions', 'requests',
];

const tokensCss = readFileSync('src/theme/tokens.css', 'utf8');
const definedTokens = new Set();
postcss.parse(tokensCss).walkDecls(/^--mistral-/, decl => definedTokens.add(decl.prop));

test('all 15 web modules build into valid JS bundles without unreplaced markers', () => {
  for (const mod of MODULES) {
    const bundlePath = `dist/modules/mistral-${mod}.js`;
    assert.ok(existsSync(bundlePath), `missing ${bundlePath}`);
    const bundle = readFileSync(bundlePath, 'utf8');
    assert.doesNotMatch(bundle, /'__MISTRAL_[A-Z_]+__'/, `unreplaced marker in ${bundlePath}`);
    assert.doesNotThrow(() => new Script(bundle, { filename: bundlePath }));
  }
});

for (const mod of ['splash', 'specs', 'collections', 'navigation', 'upnext', 'search', 'transitions']) {
  test(`src/modules/${mod}/${mod}.css parses and uses only defined theme tokens`, () => {
    const css = readFileSync(`src/modules/${mod}/${mod}.css`, 'utf8');
    const localTokens = new Set(definedTokens);
    // Set on <body> by the taskbar styles, always read with a fallback.
    if (mod === 'transitions') localTokens.add('--mistral-taskbar-space');
    postcss.parse(css).walkDecls(decl => {
      assert.ok(decl.value.trim(), `empty decl ${decl.prop}`);
      if (decl.prop.startsWith('--mistral-')) localTokens.add(decl.prop);
    });
    for (const [, token] of css.matchAll(/var\((--mistral-[\w-]+)/g)) {
      assert.ok(localTokens.has(token), `undefined token ${token} in ${mod}.css`);
    }
  });
}

test('module sources and plugin config page avoid unsafe DOM sinks and external CSS imports', () => {
  const unsafeJs = /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.writeln?|createContextualFragment|eval)\s*\(|\b(?:innerHTML|outerHTML)\s*=|\[\s*['"](?:innerHTML|outerHTML)['"]\s*\]|\bnew\s+(?:Function|DOMParser)\b/;
  const unsafeCss = /@import|url\(\s*['"]?https?:/i;
  for (const mod of MODULES) {
    const jsPath = `src/modules/${mod}/${mod}.js`;
    assert.doesNotMatch(readFileSync(jsPath, 'utf8'), unsafeJs, `unsafe sink in ${jsPath}`);
    const cssPath = `src/modules/${mod}/${mod}.css`;
    if (existsSync(cssPath)) {
      assert.doesNotMatch(readFileSync(cssPath, 'utf8'), unsafeCss, `external CSS in ${cssPath}`);
    }
  }
  for (const configPath of [
    'src/plugins/Mistral/Settings/configPage.html',
    'src/plugins/Mistral.Radar/Settings/configPage.html',
    'src/plugins/Mistral.Requests/Settings/configPage.html',
  ]) {
    const configHtml = readFileSync(configPath, 'utf8');
    assert.doesNotMatch(configHtml, unsafeJs, `unsafe sink in ${configPath}`);
  }
});

test('the Release Radar dialog does not blur the page playing behind it', () => {
  postcss.parse(readFileSync('src/modules/radar/radar.css', 'utf8')).walkDecls(/backdrop-filter$/, decl => {
    assert.equal(decl.parent.selector, '.mistral-radar__trigger', `costly ${decl.prop} on ${decl.parent.selector}`);
  });
});
