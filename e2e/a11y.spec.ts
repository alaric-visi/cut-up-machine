import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Runs axe against WCAG 2.2 A and AA rules plus best practice, and fails on any violation. */
async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(summary).toEqual([]);
}

async function cut(page: Page) {
  await page.getByLabel('Your text').fill('I am the word and the word is a virus.\nRub out the word, cut the lines.');
  await page.getByRole('button', { name: /Cut Up/ }).click();
  await expect(page.locator('#outputBox')).not.toHaveClass(/empty/);
  await expect(page.locator('#outputBox')).toHaveCSS('opacity', '1');
}

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test.beforeEach(async ({ page }) => {
      await page.goto('/');
    });

    test('the empty page', async ({ page }) => {
      await expectNoViolations(page);
    });

    test('after a cut, with locked and dropped fragments and two history entries', async ({ page }) => {
      await cut(page);
      await page.locator('#outputBox .frag').nth(1).click();
      await page.locator('#outputBox .frag').nth(3).click({ modifiers: ['Alt'] });
      await page.locator('.history-item').first().getByRole('button', { name: 'Star' }).click();
      await expectNoViolations(page);
    });

    test('a fragment picked up with the keyboard', async ({ page }) => {
      await cut(page);
      await page.locator('#outputBox .frag').first().focus();
      await page.keyboard.press('Space');
      await expectNoViolations(page);
    });

    test('editing the result', async ({ page }) => {
      await cut(page);
      await page.getByRole('button', { name: 'Edit' }).click();
      await expectNoViolations(page);
    });

    test('fold-in, with chaos and seed switched off', async ({ page }) => {
      await page.getByRole('radio', { name: 'Fold-in' }).click();
      await cut(page);
      await expectNoViolations(page);
    });

    test('two texts cut together, with the shape panel open', async ({ page }) => {
      await page.getByLabel('Your text').fill('I am the word and the word is a virus.');
      await page.getByRole('button', { name: 'Add a text to cut against' }).click();
      await page.getByLabel('Your text').fill('Rub out the word, cut the lines.');
      await page.getByLabel('Share of B').fill('60');
      await page.locator('#shapePanel summary').click();
      await page.getByLabel('Stanzas').selectOption('2');
      await page.getByRole('button', { name: /Cut Up/ }).click();
      await expect(page.locator('#outputBox')).toHaveCSS('opacity', '1');
      await page.locator('#outputBox .frag').first().click();
      await expectNoViolations(page);
    });

    test('an erasure, with a word chosen', async ({ page }) => {
      await page.getByRole('radio', { name: 'Erasure' }).click();
      await cut(page);
      await page.locator('#outputBox .frag').first().click();
      await expectNoViolations(page);
    });

    test("Tzara's hat, part drawn", async ({ page }) => {
      await page.getByRole('radio', { name: 'Hat' }).click();
      await cut(page);
      await page.getByRole('button', { name: 'Draw a word' }).click();
      await expectNoViolations(page);
    });

    test('share and export open, and a cut saved to the notebook with tags and lineage', async ({ page }) => {
      await cut(page);
      await page.getByRole('button', { name: 'Use as input' }).click();
      await page.getByRole('button', { name: /Cut Up/ }).click();
      await page.getByRole('button', { name: 'Save to notebook' }).click();
      await page.getByText('Share and export').click();
      await page.getByRole('tab', { name: /Notebook/ }).click();
      await page.getByLabel('Tags').fill('virus');
      await page.getByLabel('Tags').press('Enter');
      await page.locator('.note-lineage summary').click();
      await expectNoViolations(page);
    });

    test('a shared link waiting to open', async ({ page }) => {
      await cut(page);
      await page.goto('/#cut=jeyJ2IjoxLCJtIjoid29yZHMiLCJjIjo3MCwicyI6MSwidCI6W1siYSBiIGMgZCIsMTAwXV19');
      await expect(page.locator('#shareBanner')).toBeVisible();
      await expectNoViolations(page);
    });

    test('error messages', async ({ page }) => {
      await page.getByRole('button', { name: /Cut Up/ }).click();
      await page.getByLabel('Seed').fill('zzz');
      await expectNoViolations(page);
    });

    test('the shortcuts dialog', async ({ page }) => {
      await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoViolations(page);
    });
  });
}

test('the chosen theme overrides the system one, and passes too', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await cut(page);
  await expectNoViolations(page);
});
