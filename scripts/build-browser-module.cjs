const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');

module.exports = function buildBrowserModule(directory, id, name) {
  const { version } = require(join(directory, 'package.json'));
  const source = readFileSync(join(directory, `${id}.js`), 'utf8');
  const tokens = readFileSync(join(__dirname, '..', 'theme', 'tokens.css'), 'utf8');
  const moduleStyles = readFileSync(join(directory, `${id}.css`), 'utf8');
  const taskbarStyles = id === 'navigation' ? readFileSync(join(__dirname, '..', 'theme', 'navigation-taskbar.css'), 'utf8') : '';
  const detailStyles = id === 'seasons' ? readFileSync(join(__dirname, '..', 'theme', 'detail-cinema.css'), 'utf8') : '';
  const stylesheet = [tokens, detailStyles, moduleStyles, taskbarStyles].filter(Boolean).join('\n');
  const marker = `'__MISTRAL_${id.toUpperCase()}_STYLES__'`;
  if (source.split(marker).length !== 2) throw new Error(`Expected one stylesheet marker in ${id}.js`);

  const filename = `mistral-${id}.js`;
  const bundle = `/* Mistral ${name} ${version} */\n${source.replace(marker, () => JSON.stringify(stylesheet))}`;
  new Script(bundle, { filename });

  const dist = join(directory, 'dist');
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, filename), bundle);
  console.log(`Built modules/${id}/dist/${filename}`);
};
