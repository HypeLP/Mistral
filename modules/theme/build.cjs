const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');

const { version } = require('./package.json');
const source = readFileSync(join(__dirname, 'theme.js'), 'utf8');
const stylesheet = readFileSync(join(__dirname, '..', '..', 'theme', 'mistral.css'), 'utf8');
const marker = `'__MISTRAL_THEME_STYLES__'`;
if (source.split(marker).length !== 2) throw new Error('Expected one stylesheet marker in theme.js');

const filename = 'mistral-theme.js';
const bundle = `/* Mistral Theme ${version} */\n${source.replace(marker, () => JSON.stringify(stylesheet))}`;
new Script(bundle, { filename });

const dist = join(__dirname, 'dist');
mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, filename), bundle);
console.log(`Built modules/theme/dist/${filename}`);
