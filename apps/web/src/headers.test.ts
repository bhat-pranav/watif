import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Repo root, relative to apps/web/src.
const root = path.resolve(import.meta.dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

function vercelCsp(): string {
  const cfg = JSON.parse(read('vercel.json')) as {
    headers: { headers: { key: string; value: string }[] }[];
  };
  const h = cfg.headers[0]?.headers.find((x) => x.key === 'Content-Security-Policy');
  if (!h) throw new Error('vercel.json has no CSP');
  return h.value;
}

function cloudflareCsp(): string {
  const line = read('apps/web/public/_headers')
    .split('\n')
    .find((l) => l.trim().startsWith('Content-Security-Policy:'));
  if (!line) throw new Error('_headers has no CSP');
  return line.slice(line.indexOf(':') + 1).trim();
}

describe('Content-Security-Policy', () => {
  it('is identical on Vercel and Cloudflare Pages', () => {
    expect(cloudflareCsp()).toBe(vercelCsp());
  });

  it('locks every fetch directive to same-origin', () => {
    const csp = vercelCsp();
    for (const d of [
      "default-src 'self'",
      "script-src 'self'",
      "connect-src 'self'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp).toContain(d);
    }
  });

  it('allows no inline script and no remote origins', () => {
    const csp = vercelCsp();
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(csp).not.toMatch(/https?:|\*/);
  });
});
