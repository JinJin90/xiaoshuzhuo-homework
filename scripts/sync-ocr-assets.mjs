import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

const assetCopies = [
  [
    'node_modules/tesseract.js/dist/worker.min.js',
    'public/tesseract/worker.min.js',
  ],
  [
    'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    'public/tesseract/tesseract-core-relaxedsimd-lstm.wasm.js',
  ],
  [
    'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    'public/tesseract/tesseract-core-simd-lstm.wasm.js',
  ],
  [
    'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
    'public/tesseract/tesseract-core-lstm.wasm.js',
  ],
  [
    'node_modules/@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz',
    'public/tessdata/chi_sim.traineddata.gz',
  ],
  [
    'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
    'public/tessdata/eng.traineddata.gz',
  ],
];

for (const [sourceRelative, targetRelative] of assetCopies) {
  const source = path.join(repositoryRoot, sourceRelative);
  const target = path.join(repositoryRoot, targetRelative);

  await stat(source);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(source, target);
}

console.log(`Synced ${assetCopies.length} local OCR assets for offline use.`);

