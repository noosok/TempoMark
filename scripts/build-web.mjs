import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';

const output = resolve('docs');
await mkdir(output, { recursive: true });
await build({ entryPoints: ['src/browser.ts'], bundle: true, format: 'esm', platform: 'browser',
  target: ['es2022'], outfile: join(output, 'renderer.js'), legalComments: 'linked' });
await build({ entryPoints: ['src/worker.ts'], bundle: true, format: 'esm', platform: 'browser',
  target: ['es2022'], outfile: join(output, 'worker.js'), legalComments: 'linked' });
for (const file of ['style.css', 'click.wav', 'app-icon.png']) await cp(join('ui', file), join(output, file));
await cp('ui/pwa', join(output, 'icons'), { recursive: true });
await cp('ui/licenses', join(output, 'licenses'), { recursive: true });
await cp('LICENSE', join(output, 'LICENSE.txt'));
await writeFile(join(output, '.nojekyll'), '');
const { version: appVersion } = JSON.parse(await readFile('package.json', 'utf8'));
const webHead = `
  <meta name="application-version" content="${appVersion}">
  <meta name="description" content="Detect BPM changes, edit beat offsets, and export timing maps for osu! and Rhythia. Runs on Windows, Linux, and the web. Audio stays on your device.">
  <meta name="theme-color" content="#111111">
  <link rel="icon" href="app-icon.png" type="image/png">
  <link rel="apple-touch-icon" href="icons/icon-192.png">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="stylesheet" href="web.css">`;
let html = await readFile('ui/index.html', 'utf8');
html = html.replace('<title>TempoMark</title>', '<title>TempoMark — BPM Analyzer and Timing Editor</title>')
  .replace('</head>', webHead + '\n</head>')
  .replace('</header>', `<div class="web-tools"><span id="web-status" role="status">Audio stays on your device</span><button id="install-app" type="button" hidden>Install app</button></div></header>`);
await writeFile(join(output, 'index.html'), html);
await cp('ui/web.css', join(output, 'web.css'));
await writeFile(join(output, 'manifest.webmanifest'), JSON.stringify({
  id: './', name: 'TempoMark', short_name: 'TempoMark', description: 'Detect tempo changes, adjust beat offsets, and export timing maps on your device.',
  start_url: './', scope: './', display: 'standalone', background_color: '#111111', theme_color: '#111111',
  lang: 'en', icons: [192, 512].map(size => ({ src: `icons/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
}, null, 2));
const files = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js' && !entry.name.startsWith('.'))
  .map(entry => join(entry.parentPath, entry.name).slice(output.length + 1).replaceAll('\\', '/')).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(await readFile(join(output, file)));
const version = hash.digest('hex').slice(0, 16);
const worker = await readFile('ui/service-worker.js', 'utf8');
await writeFile(join(output, 'sw.js'), worker.replace('__CACHE_VERSION__', version).replace('__PRECACHE_FILES__', JSON.stringify(files)));
console.log(`Built docs/ (${files.length} offline assets, cache ${version})`);
