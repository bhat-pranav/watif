import { expect, test } from '@playwright/test';
import { buildCourse, createTerm, grade } from './helpers';

const STATIC = /\.(js|css|svg|png|webmanifest|html|ico)$/;

test('a full session makes only same-origin static GETs and no CSP violations', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? 'http://localhost:4173').origin;
  const seen: { method: string; url: string; body: string | null }[] = [];
  const violations: string[] = [];
  page.on('request', (r) => seen.push({ method: r.method(), url: r.url(), body: r.postData() }));
  page.on('console', (m) => {
    if (/content security policy/i.test(m.text())) violations.push(m.text());
  });

  await createTerm(page);
  await buildCourse(page, 'AAA 100', [['Final', '100', 'final']]);
  await grade(page, 'Final', '80');
  await buildCourse(page, 'BBB 200', [
    ['Midterm', '40', 'midterm'],
    ['Final', '60', 'final'],
  ]);
  await grade(page, 'Midterm', '61.5');
  await page.getByRole('button', { name: 'Create share link' }).click();
  await expect(page.getByLabel('Share link')).toBeVisible();
  await page.getByRole('link', { name: 'Term' }).click();
  await page.getByRole('button', { name: 'Set a term target' }).click();
  await page.getByLabel('Term target (%)').fill('75');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Export JSON' }).click();
  await page.getByRole('link', { name: 'Privacy policy' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  await page.goBack();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await expect(page.getByRole('button', { name: 'Create term' })).toBeVisible();

  expect(seen.length).toBeGreaterThan(0);
  for (const r of seen) {
    if (r.url.startsWith('blob:') || r.url.startsWith('data:')) continue;
    const u = new URL(r.url);
    expect(u.origin, r.url).toBe(origin);
    expect(r.method, r.url).toBe('GET');
    expect(r.body, r.url).toBeNull();
    expect(u.search, r.url).toBe('');
    expect(u.hash, r.url).toBe('');
    // Navigations to app routes serve index.html; everything else must be a static asset.
    if (r.url !== `${origin}/` && !u.pathname.startsWith('/t/') && u.pathname !== '/s') {
      expect(u.pathname, r.url).toMatch(STATIC);
    }
  }
  expect(violations).toEqual([]);
});

test('works offline after first load and the data survives', async ({ page, context }) => {
  await createTerm(page);
  await buildCourse(page, 'AAA 100', [['Final', '100', 'final']]);
  await grade(page, 'Final', '80');
  // Wait for the service worker to take control of the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /AAA 100/ })).toBeVisible();
  await expect(page.getByLabel('Score for Final', { exact: true })).toHaveValue('80%');
  await context.setOffline(false);
});

test('delete all data removes service workers and caches', async ({ page }) => {
  await createTerm(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await expect(page.getByRole('button', { name: 'Create term' })).toBeVisible();
  const left = await page.evaluate(async () => ({
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    caches: (await caches.keys()).length,
  }));
  expect(left).toEqual({ workers: 0, caches: 0 });
});

test('the web manifest is installable', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href ?? '/manifest.webmanifest');
  const m = (await res.json()) as {
    display: string;
    icons: { sizes: string; purpose?: string }[];
  };
  expect(m.display).toBe('standalone');
  expect(m.icons.some((i) => i.sizes === '192x192')).toBe(true);
  expect(m.icons.some((i) => i.sizes === '512x512')).toBe(true);
  expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
});
