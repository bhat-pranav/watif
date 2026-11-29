import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { buildCourse, createTerm, grade } from './helpers';

async function scan(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    violations.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`),
  ).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: every screen passes WCAG 2.1 AA (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await scan(page, 'welcome');
    await page.goto('/privacy');
    await scan(page, 'privacy');

    await createTerm(page);
    await scan(page, 'empty dashboard');
    await buildCourse(page, 'BBB 200', [
      ['Midterm', '40', 'midterm'],
      ['Final', '60', 'final'],
    ]);
    await grade(page, 'Midterm', '60');
    await page.getByLabel('Target (%)').fill('75');
    await scan(page, 'course detail + target');

    await page.getByRole('link', { name: 'Term' }).click();
    await page.getByRole('button', { name: 'Set a term target' }).click();
    await page.getByLabel('Term target (%)').fill('75');
    await scan(page, 'dashboard + term target');

    await page.getByRole('link', { name: 'Add' }).click();
    await scan(page, 'add hub');
    await page.getByRole('link', { name: 'Settings' }).click();
    await scan(page, 'settings');
  });
}
