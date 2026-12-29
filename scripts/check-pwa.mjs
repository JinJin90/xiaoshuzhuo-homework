import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const distDirectory = path.join(repositoryRoot, 'dist');

async function readDistFile(relativePath) {
  return readFile(path.join(distDirectory, relativePath));
}

const manifestText = (await readDistFile('manifest.webmanifest')).toString('utf8');
const manifest = JSON.parse(manifestText);

assert.equal(manifest.name, '小书桌 · 小学生作业打卡');
assert.equal(manifest.short_name, '小书桌');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, '/');
assert.equal(manifest.lang, 'zh-CN');

for (const size of ['192x192', '512x512']) {
  assert.ok(
    manifest.icons.some((icon) => icon.sizes === size),
    `manifest 缺少 ${size} 图标`,
  );
}

const maskableIcon = manifest.icons.find((icon) => icon.purpose === 'maskable');
assert.ok(maskableIcon, 'manifest 缺少 maskable 图标');

for (const icon of ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png']) {
  const iconBuffer = await readDistFile(icon);
  assert.equal(iconBuffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${icon} 不是有效 PNG`);
}

const indexHtml = (await readDistFile('index.html')).toString('utf8');
assert.match(indexHtml, /<link rel="manifest" href="\/manifest\.webmanifest">/);
assert.match(indexHtml, /<link rel="icon" href="\/favicon\.svg"/);

const serviceWorker = (await readDistFile('sw.js')).toString('utf8');
assert.ok(serviceWorker.length > 1_000, 'Service Worker 内容异常过短');
assert.match(serviceWorker, /index\.html/);
assert.match(serviceWorker, /manifest\.webmanifest/);
assert.match(serviceWorker, /icons\/icon-192\.png/);

for (const ocrAsset of [
  'tesseract/worker.min.js',
  'tesseract/tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract/tesseract-core-simd-lstm.wasm.js',
  'tesseract/tesseract-core-lstm.wasm.js',
  'tessdata/chi_sim.traineddata.gz',
  'tessdata/eng.traineddata.gz',
]) {
  await stat(path.join(distDirectory, ocrAsset));
  assert.ok(
    serviceWorker.includes(ocrAsset),
    `Service Worker 未预缓存离线 OCR 资源：${ocrAsset}`,
  );
}

const assetFiles = await readFile(path.join(distDirectory, 'index.html'), 'utf8');
const scriptMatch = assetFiles.match(/src="\/(assets\/index-[^"]+\.js)"/);
assert.ok(scriptMatch, '生产页面未引用打包后的应用脚本');
assert.ok(
  serviceWorker.includes(scriptMatch[1]),
  'Service Worker 未预缓存应用主脚本',
);

await stat(path.join(distDirectory, 'favicon.svg'));

console.log(
  'PWA artifact check passed: manifest, icons, service worker, offline OCR resources and precache entries are valid.',
);

