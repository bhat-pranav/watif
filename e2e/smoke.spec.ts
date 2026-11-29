import { expect, test } from '@playwright/test';

test('welcome screen renders with the privacy line', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'WatIf' })).toBeVisible();
  await expect(page.getByText('Your grades stay on this device.')).toBeVisible();
});
