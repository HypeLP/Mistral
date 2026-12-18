const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { Script } = require('node:vm');
const postcss = require('postcss');

const catalog = JSON.parse(readFileSync('server/plugins.json', 'utf8'));
const tokensCss = readFileSync('theme/tokens.css', 'utf8');
const definedTokens = new Set();
postcss.parse(tokensCss).walkDecls(/^--mistral-/, decl => definedTokens.add(decl.prop));

test('catalog plugins have unique valid GUIDs and built bundles', () => {
  const guids = new Set();
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  for (const plugin of catalog.plugins) {
    assert.match(plugin.guid, uuidPattern, `invalid guid for ${plugin.module}`);
    assert.ok(!guids.has(plugin.guid), `duplicate guid for ${plugin.module}`);
    guids.add(plugin.guid);

    const pkgPath = `modules/${plugin.module}/package.json`;
    assert.ok(existsSync(pkgPath), `missing ${pkgPath}`);
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    assert.match(pkg.version, /^\d+\.\d+\.\d+$/, `invalid version in ${pkgPath}`);

    const bundlePath = `modules/${plugin.module}/dist/mistral-${plugin.module}.js`;
    assert.ok(existsSync(bundlePath), `missing ${bundlePath}`);
    const bundle = readFileSync(bundlePath, 'utf8');
    assert.doesNotMatch(bundle, /__MISTRAL_[A-Z_]+_STYLES__/, `unreplaced style marker in ${bundlePath}`);
    assert.doesNotThrow(() => new Script(bundle, { filename: bundlePath }));
  }
});

for (const mod of ['specs', 'collections', 'navigation', 'upnext', 'search']) {
  test(`modules/${mod}/${mod}.css parses and uses only defined theme tokens`, () => {
    const css = readFileSync(`modules/${mod}/${mod}.css`, 'utf8');
    const localTokens = new Set(definedTokens);
    postcss.parse(css).walkDecls(decl => {
      assert.ok(decl.value.trim(), `empty decl ${decl.prop}`);
      if (decl.prop.startsWith('--mistral-')) localTokens.add(decl.prop);
    });
    for (const [, token] of css.matchAll(/var\((--mistral-[\w-]+)/g)) {
      assert.ok(localTokens.has(token), `undefined token ${token} in ${mod}.css`);
    }
  });
}

test('navigation taskbar places collections trigger and hides radar trigger', () => {
  const taskbar = readFileSync('theme/navigation-taskbar.css', 'utf8');
  assert.match(taskbar, /\.mistral-collections__trigger/);
  assert.match(taskbar, /\.mistral-radar__trigger\s*\{[^}]*display:\s*none\s*!important/);
});

test('module sources avoid unsafe DOM sinks and external CSS imports', () => {
  const unsafeJs = /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval)\s*\(|\b(?:innerHTML|outerHTML)\s*=|\bnew\s+Function\b/;
  const unsafeCss = /@import|url\(\s*['"]?https?:/i;
  for (const plugin of catalog.plugins) {
    const jsPath = `modules/${plugin.module}/${plugin.module}.js`;
    assert.doesNotMatch(readFileSync(jsPath, 'utf8'), unsafeJs, `unsafe sink in ${jsPath}`);
    const htmlPath = `modules/${plugin.module}/settings.html`;
    if (existsSync(htmlPath)) {
      assert.doesNotMatch(readFileSync(htmlPath, 'utf8'), unsafeJs, `unsafe sink in ${htmlPath}`);
    }
    const cssPath = `modules/${plugin.module}/${plugin.module}.css`;
    if (existsSync(cssPath)) {
      assert.doesNotMatch(readFileSync(cssPath, 'utf8'), unsafeCss, `external CSS in ${cssPath}`);
    }
  }
});
