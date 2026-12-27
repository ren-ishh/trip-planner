import { createHash } from 'node:crypto';
import { createOfflineWorker } from './offline-shell.mjs';
import { copyFile, readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const dist = resolve('dist');
const entry = resolve(dist, 'index.html');
const logo = resolve('assets/images/wayfinder.png');
const icon = 'wayfinder-icon.png';
await copyFile(logo, resolve(dist, icon));
await copyFile(resolve('scripts/shared-trip.html'),resolve(dist,'shared-trip.html'));
await copyFile(resolve('scripts/shared-trip.js'),resolve(dist,'shared-trip.js'));
await copyFile(require.resolve('maplibre-gl/dist/maplibre-gl-csp-worker.js'), resolve(dist, 'maplibre-gl-csp-worker.js'));
// Lazily downloaded OCR assets; no ticket data is served or cached.
await mkdir(resolve(dist,'ocr'),{recursive:true});
const ocrFiles = [
  ['tesseract.js/dist/tesseract.min.js','tesseract.min.js'],
  ['tesseract.js/dist/tesseract.min.js.LICENSE.txt','tesseract.min.js.LICENSE.txt'],
  ['tesseract.js/dist/worker.min.js','worker.min.js'],
  ['tesseract.js/dist/worker.min.js.LICENSE.txt','worker.min.js.LICENSE.txt'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
  ['pdfjs-dist/build/pdf.mjs','pdf.mjs'],
  ['pdfjs-dist/build/pdf.worker.mjs','pdf.worker.mjs'],
  ['pdfjs-dist/LICENSE','pdfjs-LICENSE'],
  ['tesseract.js-core/LICENSE','tesseract-core-LICENSE'],
];
for(const [source,target] of ocrFiles)await copyFile(require.resolve(source),resolve(dist,'ocr',target));
await copyFile(resolve('scripts/ocr-loader.js'),resolve(dist,'ocr/loader.js'));
const manifest = {
  name: 'Wayfinder', short_name: 'Wayfinder', start_url: '/', scope: '/',
  display: 'standalone', background_color: '#FAF8F5', theme_color: '#161514',
  icons: [{ src: '/' + icon, sizes: '1024x1024', type: 'image/png', purpose: 'any' }],
};
await writeFile(resolve(dist, 'manifest.webmanifest'), JSON.stringify(manifest));
const html = await readFile(entry, 'utf8');
const viewport = await readFile(resolve('scripts/web-viewport.js'), 'utf8');
await writeFile(resolve(dist, 'web-viewport.js'), viewport);
await writeFile(entry, html.replace('</head>', '<style>html,body{margin:0;overflow:hidden;}#root{position:fixed;left:0;right:0;top:var(--wf-top,0px);height:var(--wf-height,100dvh);min-height:0;}#root input,#root textarea{font-size:max(16px,1em);-webkit-tap-highlight-color:transparent;}#root input:focus,#root textarea:focus{outline:2px solid #6E6A63!important;outline-offset:1px;box-shadow:none!important;}#root input[data-testid="wayfinder-search-input"]:focus{outline:none!important;box-shadow:none!important;}</style><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#161514"><link rel="apple-touch-icon" href="/wayfinder-icon.png"></head>').replace('</body>', '<script src="/web-viewport.js" defer></script><script src="/register-sw.js" defer></script></body>'));
const registration = "if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});\n";
await writeFile(resolve(dist, 'register-sw.js'), registration);

async function list(directory) {
  const files = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(files.map(async (file) => file.isDirectory()
    ? list(resolve(directory, file.name)) : [resolve(directory, file.name)]))).flat();
}
const publicPaths = (await list(dist))
  .map(file => '/' + relative(dist, file).replaceAll('\\', '/'))
  .filter(path => /^\/(assets\/|_expo\/static\/)/.test(path) ||
    ['/index.html','/favicon.ico','/manifest.webmanifest','/wayfinder-icon.png','/register-sw.js','/web-viewport.js','/maplibre-gl-csp-worker.js'].includes(path))
  .sort();
const version = createHash('sha256').update(html).update(JSON.stringify(publicPaths)).update(viewport).update(await readFile(resolve(dist,'ocr/loader.js'))).update(await readFile(resolve('..','..','package-lock.json'))).update(await readFile(resolve('scripts/offline-shell.mjs'))).update('wayfinder-shell-v4').digest('hex').slice(0, 16);
const sw = createOfflineWorker(version, publicPaths, ocrFiles.map(([,target])=>'/ocr/'+target).concat('/ocr/loader.js'));
await writeFile(resolve(dist, 'sw.js'), sw);
console.log('Prepared offline browser shell (' + publicPaths.length + ' static files).');
