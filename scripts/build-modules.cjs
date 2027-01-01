const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');
const { version } = require('../package.json');

const root = join(__dirname, '..');
const themeDir = join(root, 'src', 'theme');
const modulesDir = join(root, 'src', 'modules');
const outDir = join(root, 'dist', 'modules');

const modules = [
  { id: 'theme', name: 'Theme' },
  { id: 'splash', name: 'Loading Screen' },
  { id: 'navigation', name: 'Navigation' },
  { id: 'spotlight', name: 'Spotlight' },
  { id: 'seasons', name: 'Seasons' },
  { id: 'extras', name: 'Extras' },
  { id: 'search', name: 'Search' },
  { id: 'intermission', name: 'Intermission' },
  { id: 'radar', name: 'Release Radar' },
  { id: 'preview', name: 'Preview' },
  { id: 'specs', name: 'Specs & Ratings' },
  { id: 'collections', name: 'Collections' },
  { id: 'upnext', name: 'Up Next' },
  { id: 'transitions', name: 'Transitions' },
  { id: 'requests', name: 'Requests' },
];

const tokens = readFileSync(join(themeDir, 'tokens.css'), 'utf8');
const fullTheme = readFileSync(join(root, 'dist', 'mistral.css'), 'utf8');
const taskbarStyles = readFileSync(join(themeDir, 'navigation-taskbar.css'), 'utf8');
const skeletonStyles = readFileSync(join(themeDir, 'skeleton.css'), 'utf8');
const withSkeleton = new Set(['transitions', 'seasons', 'search', 'spotlight', 'radar']);
const detailStyles = readFileSync(join(themeDir, 'detail-cinema.css'), 'utf8');

mkdirSync(outDir, { recursive: true });

for (const mod of modules) {
  const dir = join(modulesDir, mod.id);
  const source = readFileSync(join(dir, `${mod.id}.js`), 'utf8');
  const marker = `'__MISTRAL_${mod.id.toUpperCase()}_STYLES__'`;
  if (source.split(marker).length !== 2) {
    throw new Error(`Expected one stylesheet marker ${marker} in src/modules/${mod.id}/${mod.id}.js`);
  }

  let stylesheet;
  if (mod.id === 'theme') {
    stylesheet = fullTheme;
  } else {
    const cssPath = join(dir, `${mod.id}.css`);
    const modCss = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';
    const extraTaskbar = mod.id === 'navigation' ? taskbarStyles : '';
    const extraDetail = mod.id === 'seasons' ? detailStyles : '';
    const extraSkeleton = withSkeleton.has(mod.id) ? skeletonStyles : '';
    stylesheet = [tokens, extraSkeleton, extraDetail, modCss, extraTaskbar].filter(Boolean).join('\n');
  }

  const filename = `mistral-${mod.id}.js`;
  const withStyles = source.replace(marker, () => JSON.stringify(stylesheet));
  const logoPath = join(dir, 'logo-white.png');
  const withAssets = existsSync(logoPath)
    ? withStyles.replace("'__MISTRAL_LOGO_URI__'", () => JSON.stringify(`data:image/png;base64,${readFileSync(logoPath).toString('base64')}`))
    : withStyles;
  const bundle = `/* Mistral ${mod.name} ${version} */\n${withAssets}`;
  new Script(bundle, { filename });
  writeFileSync(join(outDir, filename), bundle);
  console.log(`Built dist/modules/${filename}`);
}
