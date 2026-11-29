import { test } from '@playwright/test';
import { buildCourse, createTerm, grade } from './helpers';

// Not part of CI assertions: regenerates docs/screenshot.png. Run: pnpm e2e --grep capture --project=iphone-13
test('capture README screenshot', async ({ page }, info) => {
  test.skip(!process.env.CAPTURE || info.project.name !== 'iphone-13', 'set CAPTURE=1');
  await createTerm(page);
  await buildCourse(page, 'SYDE 292', [
    ['Assignments', '20', 'assignment'],
    ['Midterm', '30', 'midterm'],
    ['Final', '50', 'final'],
  ]);
  await grade(page, 'Assignments', '80');
  await grade(page, 'Midterm', '70');
  await page.getByLabel('Target (%)').fill('75');
  await page.getByRole('status').filter({ hasText: /\S/ }).first().waitFor();
  await page.screenshot({ path: 'docs/screenshot.png', fullPage: true });
});
