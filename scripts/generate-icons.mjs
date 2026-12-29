import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const outputDirectory = path.join(repositoryRoot, 'public', 'icons');

const crcTable = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  crcTable[index] = value >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (stride + 1);
    raw[rowOffset] = 0;
    rgba.copy(raw, rowOffset + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    signature,
    makeChunk('IHDR', header),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function mix(left, right, ratio) {
  return [
    Math.round(left[0] + (right[0] - left[0]) * ratio),
    Math.round(left[1] + (right[1] - left[1]) * ratio),
    Math.round(left[2] + (right[2] - left[2]) * ratio),
  ];
}

function blend(base, color, alpha) {
  return [
    Math.round(base[0] * (1 - alpha) + color[0] * alpha),
    Math.round(base[1] * (1 - alpha) + color[1] * alpha),
    Math.round(base[2] * (1 - alpha) + color[2] * alpha),
  ];
}

function roundedRectContains(x, y, left, top, width, height, radius) {
  const centerX = left + width / 2;
  const centerY = top + height / 2;
  const dx = Math.abs(x - centerX) - (width / 2 - radius);
  const dy = Math.abs(y - centerY) - (height / 2 - radius);
  return (
    Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2 <= radius ** 2 &&
    Math.abs(x - centerX) <= width / 2 &&
    Math.abs(y - centerY) <= height / 2
  );
}

function distanceToSegment(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = Math.max(
    0,
    Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSquared),
  );
  const projectedX = x1 + ratio * dx;
  const projectedY = y1 + ratio * dy;
  return Math.hypot(x - projectedX, y - projectedY);
}

function sampleIcon(x, y, maskable) {
  const outerRadius = maskable ? 0 : 0.21;
  if (!roundedRectContains(x, y, 0, 0, 1, 1, outerRadius)) {
    return [0, 0, 0, 0];
  }

  const gradientRatio = Math.max(0, Math.min(1, (x * 0.6 + y * 0.8) / 1.4));
  let color = mix([49, 132, 105], [23, 77, 60], gradientRatio);

  const glowDistance = Math.hypot(x - 0.82, y - 0.16);
  if (glowDistance < 0.42) {
    const glowAlpha = (1 - glowDistance / 0.42) * 0.26;
    color = blend(color, [242, 179, 79], glowAlpha);
  }

  const shadowBlend = roundedRectContains(x, y, 0.165, 0.315, 0.67, 0.45, 0.09);
  if (shadowBlend) {
    color = blend(color, [11, 46, 36], 0.28);
  }

  if (roundedRectContains(x, y, 0.19, 0.27, 0.3, 0.41, 0.045)) {
    color = mix([255, 252, 242], [246, 236, 211], (y - 0.27) / 0.41);
  }

  if (roundedRectContains(x, y, 0.51, 0.27, 0.3, 0.41, 0.045)) {
    color = mix([255, 251, 238], [243, 229, 198], (y - 0.27) / 0.41);
  }

  if (x >= 0.488 && x <= 0.512 && y >= 0.27 && y <= 0.68) {
    color = [28, 86, 68];
  }

  const leftLineOne = roundedRectContains(x, y, 0.245, 0.36, 0.18, 0.026, 0.013);
  const leftLineTwo = roundedRectContains(x, y, 0.245, 0.435, 0.14, 0.026, 0.013);
  const rightLineOne = roundedRectContains(x, y, 0.565, 0.36, 0.13, 0.026, 0.013);
  const rightLineTwo = roundedRectContains(x, y, 0.565, 0.435, 0.17, 0.026, 0.013);

  if (leftLineOne || leftLineTwo || rightLineOne || rightLineTwo) {
    color = [111, 143, 127];
  }

  const badgeDistance = Math.hypot(x - 0.665, y - 0.61);
  if (badgeDistance <= 0.13) {
    color = badgeDistance > 0.108 ? [255, 249, 234] : [235, 160, 56];
  }

  const checkStroke = 0.024;
  const onCheck =
    distanceToSegment(x, y, 0.615, 0.61, 0.65, 0.645) <= checkStroke ||
    distanceToSegment(x, y, 0.65, 0.645, 0.72, 0.565) <= checkStroke;

  if (onCheck) {
    color = [255, 255, 250];
  }

  return [...color, 255];
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const supersampling = 3;
  const samples = supersampling * supersampling;

  for (let pixelY = 0; pixelY < size; pixelY += 1) {
    for (let pixelX = 0; pixelX < size; pixelX += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;

      for (let sampleY = 0; sampleY < supersampling; sampleY += 1) {
        for (let sampleX = 0; sampleX < supersampling; sampleX += 1) {
          const x = (pixelX + (sampleX + 0.5) / supersampling) / size;
          const y = (pixelY + (sampleY + 0.5) / supersampling) / size;
          const [sampleRed, sampleGreen, sampleBlue, sampleAlpha] = sampleIcon(
            x,
            y,
            maskable,
          );
          red += sampleRed * sampleAlpha;
          green += sampleGreen * sampleAlpha;
          blue += sampleBlue * sampleAlpha;
          alpha += sampleAlpha;
        }
      }

      const offset = (pixelY * size + pixelX) * 4;
      if (alpha > 0) {
        rgba[offset] = Math.round(red / alpha);
        rgba[offset + 1] = Math.round(green / alpha);
        rgba[offset + 2] = Math.round(blue / alpha);
      }
      rgba[offset + 3] = Math.round(alpha / samples);
    }
  }

  return encodePng(size, size, rgba);
}

await mkdir(outputDirectory, { recursive: true });

const iconFiles = [
  ['icon-192.png', renderIcon(192)],
  ['icon-512.png', renderIcon(512)],
  ['icon-maskable-512.png', renderIcon(512, true)],
  ['apple-touch-icon.png', renderIcon(180, true)],
];

for (const [fileName, contents] of iconFiles) {
  await writeFile(path.join(outputDirectory, fileName), contents);
}

console.log(`Generated ${iconFiles.length} PWA icons in public/icons`);

