import { expect, test } from '@playwright/test';
import { waitForSavedTarget } from './helpers';

test('flows 1 (manual), 2 and 3: build a course, enter grades, solve for the final', async ({
  page,
}) => {
  // Flow 1: create the term, then build the course by hand.
  await page.goto('/');
  await page.getByLabel('Season').selectOption('Winter');
  await page.getByLabel('Year').fill('2027');
  await page.getByRole('button', { name: 'Create term' }).click();
  await expect(page.getByRole('heading', { name: 'Winter 2027' })).toBeVisible();

  await page.getByRole('link', { name: 'Add a course' }).click();
  await page.getByRole('link', { name: 'Build manually' }).click();
  await page.getByLabel('Course code').fill('SYDE 292');
  const rows: [string, string, string][] = [
    ['A1', '20', 'assignment'],
    ['Midterm', '30', 'midterm'],
    ['Final', '50', 'final'],
  ];
  for (const [i, [name, weight, kind]] of rows.entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Add component' }).click();
    await page.getByLabel(`Component ${i + 1} name`).fill(name);
    await page.getByLabel(`Component ${i + 1} weight`).fill(weight);
    await page.getByLabel(`Component ${i + 1} kind`).selectOption(kind);
  }
  await expect(page.getByRole('status')).toHaveText('Weights total 100%.');
  await page.getByRole('button', { name: 'Save course' }).click();
  await expect(page.getByRole('heading', { name: /SYDE 292/ })).toBeVisible();

  // Flow 2: grade entry. Inputs are visible without opening anything.
  await page.getByLabel('Score for A1', { exact: true }).fill('80');
  await page.getByLabel('Score for A1', { exact: true }).blur();
  await page.getByLabel('Score for Midterm', { exact: true }).fill('70/100');
  await page.getByLabel('Score for Midterm', { exact: true }).blur();
  const header = page.locator('main > header');
  await expect(header.getByText('74.0%')).toHaveCount(2);
  await expect(header.getByText('37.0%')).toBeVisible();

  // Flow 3: what do I need on the final?
  await page.getByLabel('Target (%)').fill('75');
  await page.getByLabel('Final only').check();
  await expect(page.getByRole('status').filter({ hasText: 'Need' })).toHaveText(
    'Need 76.0% on the Final.',
  );

  // Persistence across a reload.
  await waitForSavedTarget(page, 'courses', 75);
  await page.reload();
  await expect(page.getByLabel('Score for A1', { exact: true })).toHaveValue('80%');
  await expect(page.getByLabel('Target (%)')).toHaveValue('75');
});

test('grade entry is two taps from the dashboard', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Year').fill('2027');
  await page.getByRole('button', { name: 'Create term' }).click();
  await page.getByRole('link', { name: 'Add a course' }).click();
  await page.getByRole('link', { name: 'Build manually' }).click();
  await page.getByLabel('Course code').fill('ECE 105');
  await page.getByLabel('Component 1 name').fill('Final');
  await page.getByLabel('Component 1 weight').fill('100');
  await page.getByRole('button', { name: 'Save course' }).click();
  await page.getByRole('link', { name: 'Term' }).click();
  await page.getByRole('link', { name: /ECE 105/ }).click(); // tap 1
  await expect(page.getByLabel('Score for Final', { exact: true })).toBeVisible(); // tap 2 is typing into it
});
