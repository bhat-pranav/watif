// One-off: render public/favicon.svg to PNG icons. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.join(import.meta.dirname, '../apps/web/public');

const svg = await readFile(path.join(root, 'favicon.svg'));
const out = (f) => path.join(root, f);
for (const size of [192, 512]) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .png()
    .toFile(out(`icon-${size}.png`));
}
// Maskable: icon at 80% on a solid background so the safe zone is respected.
const bg = { r: 255, g: 255, b: 255, alpha: 1 };
const inner = await sharp(svg, { density: 384 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: bg } })
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile(out('icon-maskable-512.png'));
await sharp(svg, { density: 384 })
  .resize(180, 180)
  .flatten({ background: bg })
  .png()
  .toFile(out('apple-touch-icon.png'));
