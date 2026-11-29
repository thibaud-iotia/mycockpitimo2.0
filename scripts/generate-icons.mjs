// Renders the two drawings of public/icons to every format the app needs:
//   icon.svg    — full drawing (32 px and more)
//   favicon.svg — simplified drawing for the sizes where the needle would blur (24 px and less)
// Outputs: PNG for iOS and the web manifest; icon.ico for Windows (exe, installer, window); favicon.ico for old browsers.
// Usage: npm run icons
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const full = readFileSync(dir + 'icon.svg', 'utf8');
const small = readFileSync(dir + 'favicon.svg', 'utf8');

// iOS and maskable icons must be full-bleed (the OS applies its own rounding).
const bleed = full.replace('rx="112"', 'rx="0"');
// Maskable: the drawing must fit in the central circle (80 % of the width), whatever the mask of the OS.
const maskable = bleed.replace('<g id="mark"', '<g id="mark" transform="translate(41 41) scale(.84)"');
if (bleed === full || maskable === bleed) throw new Error('icon.svg: rx="112" or <g id="mark"> not found');

const browser = await chromium.launch();
const page = await browser.newPage();

const sized = (svg, size) => svg.replace('<svg ', `<svg width="${size}" height="${size}" `);

/** PNG file (screenshot: half the weight of canvas.toDataURL). */
async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized(svg, size).replace('<svg ', '<svg style="display:block" ')}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** Straight (non premultiplied) RGBA pixels. */
const pixelsOf = (svg, size) =>
  page.evaluate(
    async ([source, px]) => {
      const img = new Image();
      img.src = 'data:image/svg+xml,' + encodeURIComponent(source);
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = px;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, px, px);
      return Array.from(ctx.getImageData(0, 0, px, px).data);
    },
    [sized(svg, size), size],
  );

/** 32-bit bitmap as stored in an .ico: header, bottom-up BGRA rows, then the (unused, all zero) 1-bit mask. */
function bitmap(rgba, size) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8); // colour rows + mask rows
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const pixels = Buffer.alloc(size * size * 4);
  header.writeUInt32LE(pixels.length, 20);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = ((size - 1 - y) * size + x) * 4;
      pixels[to] = rgba[from + 2];
      pixels[to + 1] = rgba[from + 1];
      pixels[to + 2] = rgba[from];
      pixels[to + 3] = rgba[from + 3];
    }
  }
  return Buffer.concat([header, pixels, Buffer.alloc(Math.ceil(size / 32) * 4 * size)]);
}

/** .ico: bitmaps (read by every Windows tool, NSIS included), PNG for 256 px only, as Windows does. */
async function ico(sizes) {
  const images = [];
  for (const size of sizes) {
    const svg = size <= 24 ? small : full;
    images.push({ size, data: size >= 256 ? await png(svg, size) : bitmap(await pixelsOf(svg, size), size) });
  }
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    head[at] = head[at + 1] = size % 256; // 0 means 256
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const write = (name, data) => {
  writeFileSync(dir + name, data);
  console.log('wrote', name, data.length);
};

write('apple-touch-icon.png', await png(bleed, 180));
write('icon-192.png', await png(full, 192));
write('icon-512.png', await png(full, 512));
write('icon-maskable-512.png', await png(maskable, 512));
write('icon.ico', await ico([16, 20, 24, 32, 40, 48, 64, 96, 128, 256]));
write('favicon.ico', await ico([16, 32, 48]));
await browser.close();
