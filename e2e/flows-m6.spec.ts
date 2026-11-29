import { expect, test, type Page } from '@playwright/test';

type Row = [name: string, weight: string, kind: string];

async function createTerm(page: Page) {
  await page.goto('/');
  await page.getByLabel('Season').selectOption('Winter');
  await page.getByLabel('Year').fill('2027');
  await page.getByRole('button', { name: 'Create term' }).click();
  await expect(page.getByRole('heading', { name: 'Winter 2027' })).toBeVisible();
}

async function buildCourse(page: Page, code: string, rows: Row[]) {
  await page
    .getByRole('link', { name: /^(Add a course|Add)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Build manually' }).click();
  await page.getByLabel('Course code').fill(code);
  for (const [i, [name, weight, kind]] of rows.entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Add component' }).click();
    await page.getByLabel(`Component ${i + 1} name`).fill(name);
    await page.getByLabel(`Component ${i + 1} weight`).fill(weight);
    await page.getByLabel(`Component ${i + 1} kind`).selectOption(kind);
  }
  await page.getByRole('button', { name: 'Save course' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(code) })).toBeVisible();
}

async function grade(page: Page, item: string, value: string) {
  const input = page.getByLabel(`Score for ${item}`, { exact: true });
  await input.fill(value);
  await input.blur();
}

/** Golden G7: course A complete at 80; course B has Midterm 40% = 60 and a pending Final 60%. */
async function seedG7(page: Page) {
  await createTerm(page);
  await buildCourse(page, 'AAA 100', [['Final', '100', 'final']]);
  await grade(page, 'Final', '80');
  await buildCourse(page, 'BBB 200', [
    ['Midterm', '40', 'midterm'],
    ['Final', '60', 'final'],
  ]);
  await grade(page, 'Midterm', '60');
  await expect(page.locator('main > header').getByText('60.0%').first()).toBeVisible();
}

test('flow 4: term goal, both modes, lock a course and re-solve', async ({ page }) => {
  await seedG7(page);
  await page.getByRole('link', { name: 'Term' }).click();

  await page.getByRole('button', { name: 'Set a term target' }).click();
  await page.getByLabel('Term target (%)').fill('75');
  const status = page.getByRole('status').filter({ hasText: /\S/ });
  await expect(status).toHaveText('Need 76.7% on everything left this term.');

  await page.getByLabel('Same grade in every course').check();
  await expect(status).toHaveText('Each open course needs 70.0%.');

  // An unreachable goal: lock the course we have given up on and solve again.
  await page.getByLabel('Term target (%)').fill('95');
  await expect(status).toContainText('Out of reach');
  await page.getByLabel('Same score on every item').check();
  await page.getByRole('button', { name: 'Lock BBB 200' }).click();
  await expect(status).toHaveText('Term complete: 70.0%.');
  await page.getByRole('button', { name: 'Unlock BBB 200' }).click();
  await expect(status).toContainText('Out of reach');

  // The target survives a reload.
  await page.getByLabel('Term target (%)').blur();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Target 95%' })).toBeVisible();
});

test('flow 5: share a structure, classmate previews and adds it', async ({ page, browser }) => {
  await seedG7(page);
  await page.getByRole('button', { name: 'Create share link' }).click();
  const link = await page.getByLabel('Share link').inputValue();
  expect(link).toContain('/s#');

  const classmate = await browser.newContext();
  try {
    const other = await classmate.newPage();
    await other.goto(link);
    await expect(other.getByRole('heading', { name: 'BBB 200' })).toBeVisible();
    const parts = other.getByLabel('Components');
    await expect(parts.getByText('Midterm')).toBeVisible();
    await expect(parts.getByText('60%')).toBeVisible();
    // The link carries structure only: the 60 we entered must not appear anywhere on the page.
    await expect(other.getByText(/graded|score/i)).toHaveCount(0);

    await other.getByRole('button', { name: 'Create term and add course' }).click();
    await expect(other.getByRole('heading', { name: /BBB 200/ })).toBeVisible();
    await expect(other.getByLabel('Score for Midterm', { exact: true })).toHaveValue('');
  } finally {
    await classmate.close();
  }
});

test('flow 6: export, then restore on a new device', async ({ page, browser }) => {
  await seedG7(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^watif-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await file.path();
  await expect(page.getByText('Last backup: today.')).toBeVisible();

  const device = await browser.newContext();
  try {
    const fresh = await device.newPage();
    await fresh.goto('/');
    await fresh.getByLabel('Restore from backup').setInputFiles(path);
    await expect(fresh.getByRole('heading', { name: 'Winter 2027' })).toBeVisible();
    await fresh.getByRole('link', { name: /BBB 200/ }).click();
    await expect(fresh.getByLabel('Score for Midterm', { exact: true })).toHaveValue('60%');
  } finally {
    await device.close();
  }
});

test('a corrupt backup is rejected on the welcome screen', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Restore from backup').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ nope'),
  });
  await expect(page.getByRole('alert')).toContainText('not valid JSON');
  await expect(page.getByRole('button', { name: 'Create term' })).toBeVisible();
});

test('delete all data needs the typed word and leaves nothing behind', async ({ page }) => {
  await seedG7(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  const del = page.getByRole('button', { name: 'Delete all data' });
  await expect(del).toBeDisabled();
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await del.click();
  await expect(page.getByRole('button', { name: 'Create term' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Create term' })).toBeVisible();
});

test('settings: GPA view toggle and decimals take effect', async ({ page }) => {
  await seedG7(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Show a 4.0 GPA on the term dashboard').check();
  await page.getByLabel('Decimals').selectOption('2');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved.')).toBeVisible();
  await page.getByRole('link', { name: 'Term' }).click();
  await expect(page.getByText(/unofficial, approximate/)).toBeVisible();
  await expect(page.getByText('2.70')).toBeVisible();
});

test('dark system theme keeps text readable and the primary button visible', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await seedG7(page);
  await page.getByRole('link', { name: 'Term' }).click();
  await page.getByRole('button', { name: 'Set a term target' }).click();
  await page.screenshot({ path: 'test-results/dark-dashboard.png', fullPage: true });

  /** Brightness 0..1 of a computed color. A 1x1 canvas turns oklab()/oklch() into plain RGB. */
  const lum = (selector: string, prop: 'color' | 'backgroundColor') =>
    page
      .locator(selector)
      .first()
      .evaluate((el, p) => {
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('no canvas');
        ctx.fillStyle = getComputedStyle(el)[p];
        ctx.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      }, prop);

  expect(await lum('body', 'backgroundColor')).toBeLessThan(0.2);
  expect(await lum('body', 'color')).toBeGreaterThan(0.8);
  // Secondary text must stay well lighter than the background.
  expect(await lum('p.text-neutral-600', 'color')).toBeGreaterThan(0.5);

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.screenshot({ path: 'test-results/dark-settings.png', fullPage: true });
  const button = 'button:has-text("Save settings")';
  const gap = Math.abs(
    (await lum(button, 'backgroundColor')) - (await lum('body', 'backgroundColor')),
  );
  expect(gap).toBeGreaterThan(0.5);
});
