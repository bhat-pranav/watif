import { expect, type Page } from '@playwright/test';

export type Row = [name: string, weight: string, kind: string];

export async function createTerm(page: Page) {
  await page.goto('/');
  await page.getByLabel('Season').selectOption('Winter');
  await page.getByLabel('Year').fill('2027');
  await page.getByRole('button', { name: 'Create term' }).click();
  await expect(page.getByRole('heading', { name: 'Winter 2027' })).toBeVisible();
}

export async function buildCourse(page: Page, code: string, rows: Row[]) {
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

export async function grade(page: Page, item: string, value: string) {
  const input = page.getByLabel(`Score for ${item}`, { exact: true });
  await input.fill(value);
  await input.blur();
}
