// Fails when the app's JS (gzipped) exceeds the PRD budget. Run after `pnpm build`.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const log = globalThis.console;
const LIMIT = 250 * 1024;
const dir = path.join(import.meta.dirname, '../apps/web/dist/assets');
let total = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
  total += gzipSync(readFileSync(path.join(dir, f))).length;
}
const kb = (total / 1024).toFixed(1);
if (total > LIMIT) {
  log.error(`JS bundle is ${kb} KB gzipped; budget is 250 KB.`);
  process.exit(1);
}
log.log(`JS bundle ${kb} KB gzipped (budget 250 KB).`);
