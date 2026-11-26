import { expect, test, type Page } from '@playwright/test';

/**
 * Visual snapshots, tagged @visual and run on their own:
 *   npm run test:visual:update   record or refresh the reference images (once, and after deliberate design changes)
 *   npm run test:visual          compare against them
 *
 * Reference images are per platform (Playwright names them …-darwin.png, …-linux.png), so record them on
 * the machine that will compare them. Everything that could vary is pinned: the clock, the seed and the text.
 */

async function prepare(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-24T21:00:00'));
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
}

async function seededCut(page: Page) {
  await page.getByRole('button', { name: 'Sonnet 18' }).click();
  await page.getByRole('radio', { name: 'Lines' }).click();
  await page.getByLabel('Seed').fill('4F2A9C');
  await page.getByRole('button', { name: /Cut Up/ }).click();
  await expect(page.locator('#outputBox .frag').first()).toBeVisible();
  await expect(page.locator('#diagram .is-drawing')).toHaveCount(0);
  await page.locator('#outputBox .frag').nth(3).click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
}

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`${colorScheme} @visual`, () => {
    test.use({ colorScheme });

    test('empty page', async ({ page }) => {
      await prepare(page);
      await expect(page).toHaveScreenshot(`empty-${colorScheme}.png`, { animations: 'disabled', fullPage: true });
    });

    test('after a seeded cut, with one fragment locked', async ({ page }) => {
      await prepare(page);
      await seededCut(page);
      await expect(page).toHaveScreenshot(`cut-${colorScheme}.png`, { animations: 'disabled', fullPage: true });
    });
  });
}
