import { expect, test } from '@playwright/test';
import { cutButton, cutText, failOnPageErrors, output, spec, words } from './helpers';

const SOURCE =
  'I am the word and the word is a virus. Rub out the word, cut the lines, listen to my last words anywhere.';

failOnPageErrors();

test('Cut Up shows a result that keeps every word', async ({ page }) => {
  await cutText(page, SOURCE);
  expect(words(await output(page).innerText())).toEqual(words(SOURCE));
  await expect(page.getByRole('button', { name: 'Copy' })).toBeVisible();
});

test('the spec table reads out each cut: method, seed, step, fragments and movement', async ({ page }) => {
  await expect(spec(page, 'Step')).toHaveText('00');
  await cutText(page, SOURCE);
  await expect(spec(page, 'Method')).toHaveText('Words');
  await expect(spec(page, 'Seed')).toHaveText(/^[0-9A-F]{6}$/);
  await expect(spec(page, 'Step')).toHaveText('01');
  await expect(spec(page, 'Fragments')).toHaveText(String(words(SOURCE).length));
  await expect(spec(page, 'Moved')).toHaveText(/^\d+\.\d$/);
});

test('an empty source explains itself instead of cutting', async ({ page }) => {
  await cutButton(page).click();
  await expect(output(page)).toHaveClass(/empty/);
  await expect(page.locator('#sourceMessage')).toHaveText('Add some text to cut first.');
  await expect(page.getByLabel('Your text')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Your text').fill('a');
  await expect(page.locator('#sourceMessage')).toBeHidden();
  await cutButton(page).click();
  await expect(page.locator('#sourceMessage')).toHaveText('Only one word here. Add more text to rearrange.');
});

test('fold-in interleaves the two halves', async ({ page }) => {
  await page.getByLabel('Your text').fill('a b c d e');
  await page.getByRole('radio', { name: 'Fold-in' }).click();
  await expect(page.getByRole('radio', { name: 'Fold-in' })).toHaveAttribute('aria-checked', 'true');
  await cutButton(page).click();
  await expect(output(page)).toHaveText('a d b e c');
  await expect(spec(page, 'Method')).toHaveText('Fold-in');
  await expect(spec(page, 'Seed')).toHaveText('—');
  await expect(page.locator('#displayWord')).toHaveText('Fold in.');
});

test('arrow keys move through the methods', async ({ page }) => {
  const wordsRadio = page.getByRole('radio', { name: 'Words' });
  await wordsRadio.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Phrases' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Phrases' })).toBeFocused();
  // The ten methods sit in two rows of five: Down moves a row.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Quarters' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('End');
  await expect(page.getByRole('radio', { name: 'Markov' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(wordsRadio).toHaveAttribute('aria-checked', 'true');
});

test('strip punctuation removes it from the result', async ({ page }) => {
  await page.getByRole('radio', { name: 'Phrases' }).click();
  await page.getByLabel('Strip punctuation').check();
  await cutText(page, 'Rub out the word, cut the lines. Listen! Why?');
  const text = await output(page).innerText();
  expect(text).not.toMatch(/[,.!?]/);
  expect(text.split(' / ').sort()).toEqual(['Listen', 'Rub out the word', 'Why', 'cut the lines']);
});

test('text, settings, history and the last cut survive a reload', async ({ page }) => {
  await page.getByRole('radio', { name: 'Lines' }).click();
  await page.getByLabel('Chaos').fill('35');
  await cutText(page, 'one\ntwo\nthree\nfour');
  const cut = await output(page).innerText();
  const seed = await spec(page, 'Seed').innerText();

  await page.waitForTimeout(400); // saves are debounced
  await page.reload();

  await expect(page.getByLabel('Your text')).toHaveValue('one\ntwo\nthree\nfour');
  await expect(page.getByRole('radio', { name: 'Lines' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#intensityVal')).toHaveText('35');
  await expect(output(page)).toHaveText(cut);
  await expect(spec(page, 'Seed')).toHaveText(seed);
  await expect(spec(page, 'Method')).toHaveText('Lines');
  await expect(page.locator('.history-item')).toHaveCount(1);
});

test('copy puts the result on the clipboard and says so', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only in Playwright');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await cutText(page, SOURCE);
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.locator('#copyLabel')).toHaveText('Copied ✓');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(await output(page).innerText());
});

test('a service worker takes control, so the app works offline', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await cutText(page, SOURCE);
  await context.setOffline(false);
});
