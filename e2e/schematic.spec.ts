import { expect, test } from '@playwright/test';
import { cutButton, cutText, failOnPageErrors, fragments, NATO } from './helpers';

failOnPageErrors();

const diagram = (page: import('@playwright/test').Page) => page.locator('#diagram svg');
const largestReach = (page: import('@playwright/test').Page) =>
  page.locator('#diagram .dg-reach circle').evaluateAll((cs) => Math.max(...cs.map((c) => Number(c.getAttribute('r')))));

test('the display names the method and its chaos', async ({ page }) => {
  await expect(page.locator('#displayWord')).toHaveText('Cut up.');
  await expect(page.locator('#displayNote')).toHaveText('p = 0.70');
  await page.getByRole('radio', { name: 'Phrases' }).click();
  await expect(page.locator('#displayWord')).toHaveText('Splice.');
  await page.getByRole('radio', { name: 'Lines' }).click();
  await expect(page.locator('#displayWord')).toHaveText('Shuffle.');
  await page.getByLabel('Chaos').fill('25');
  await expect(page.locator('#displayNote')).toHaveText('p = 0.25');
});

test('the reach circles follow the chaos dial before any cut', async ({ page }) => {
  await expect(diagram(page)).toBeVisible();
  await page.getByLabel('Chaos').fill('20');
  const calm = await largestReach(page);
  await page.getByLabel('Chaos').fill('100');
  const wild = await largestReach(page);
  expect(wild).toBeGreaterThan(calm * 4);
  await expect(page.locator('#diagram desc')).toContainText('No cut yet');
});

test('a cut is drawn as arcs, one per fragment that moved, and described in words', async ({ page }) => {
  await page.getByLabel('Seed').fill('4F2A9C');
  await cutText(page, NATO);
  const desc = (await page.locator('#diagram desc').textContent()) ?? '';
  const [, later, earlier] = desc.match(/(\d+) moved later, (\d+) moved earlier/)!.map(Number);
  await expect(page.locator('#diagram .dg-arc')).toHaveCount(later + earlier);
  await expect(page.locator('#diagram svg')).toContainText('seed 4F2A9C');
});

test('locked fragments are marked on the axis', async ({ page }) => {
  await cutText(page, NATO);
  await fragments(page).nth(2).click();
  await fragments(page).nth(6).click();
  await expect(page.locator('#diagram .dg-lock')).toHaveCount(2);
});

test('fold-in draws the fold instead of the reach circles', async ({ page }) => {
  await page.getByRole('radio', { name: 'Fold-in' }).click();
  await cutText(page, 'a b c d e f');
  await expect(page.locator('#diagram .dg-fold')).toHaveCount(1);
  await expect(page.locator('#diagram .dg-reach circle')).toHaveCount(0);
});

test('the diagram redraws to fit when the window changes size', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop resize');
  await cutText(page, NATO);
  const before = await diagram(page).getAttribute('width');
  await page.setViewportSize({ width: 1400, height: 900 });
  await expect.poll(() => diagram(page).getAttribute('width')).not.toBe(before);
});

test('on a laptop-sized screen the Cut bar is in the first view, even with a long text', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Moby-Dick' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(cutButton(page)).toBeInViewport({ ratio: 1 });
});

test('on a phone the title stays on one line', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  const box = await page.locator('.wordmark').boundingBox();
  expect(box!.height).toBeLessThan(30);
});
