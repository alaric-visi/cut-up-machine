import { expect, test } from '@playwright/test';
import { cutButton, cutText, failOnPageErrors, NATO, output, seedOf, spec } from './helpers';

failOnPageErrors();

test.describe('method, counts and samples', () => {
  test('each method explains itself, and fold-in switches off chaos and seed', async ({ page }) => {
    await expect(page.locator('#methodNote')).toContainText('shuffles');
    await page.getByRole('radio', { name: 'Hat' }).click();
    await expect(page.locator('#methodNote')).toContainText('Tzara');
    await expect(page.getByLabel('Chaos')).toBeDisabled();
    await expect(page.getByLabel('Seed')).toBeEnabled();
    await page.getByRole('radio', { name: 'Fold-in' }).click();
    await expect(page.locator('#methodNote')).toContainText('fold-in');
    await expect(page.getByLabel('Chaos')).toBeDisabled();
    await expect(page.getByLabel('Seed')).toBeDisabled();
    await page.getByRole('radio', { name: 'Phrases' }).click();
    await expect(page.getByLabel('Chaos')).toBeEnabled();
  });

  test('counts words, phrases and lines as you type', async ({ page }) => {
    await page.getByLabel('Your text').fill('Rub out the word, cut the lines.\nListen!');
    await expect(page.locator('#sourceCounts')).toHaveText('8 words · 3 phrases · 2 lines');
  });

  test('samples appear when the text box is empty and load a text', async ({ page }) => {
    await expect(page.locator('#samples')).toBeVisible();
    await page.getByRole('button', { name: 'Sonnet 18' }).click();
    await expect(page.getByLabel('Your text')).toHaveValue(/^Shall I compare thee to a summer's day\?/);
    await expect(page.locator('#samples')).toBeHidden();
    await expect(cutButton(page)).toBeFocused();
    await cutButton(page).click();
    await expect(output(page)).not.toHaveClass(/empty/);
  });
});

test.describe('seeds', () => {
  test('a typed seed makes every cut the same, until it is cleared', async ({ page }) => {
    await page.getByLabel('Seed').fill('abc123');
    await cutText(page, NATO);
    const first = await output(page).innerText();
    await expect(spec(page, 'Seed')).toHaveText('ABC123');
    await page.getByRole('button', { name: 'Re-cut' }).click();
    await expect(output(page)).toHaveText(first);

    await page.getByLabel('Seed').fill('');
    let changed = false;
    for (let i = 0; i < 5 && !changed; i++) {
      await page.getByRole('button', { name: 'Re-cut' }).click();
      changed = (await output(page).innerText()) !== first;
    }
    expect(changed).toBe(true);
  });

  test('an invalid seed is explained and blocks the cut', async ({ page }) => {
    await page.getByLabel('Your text').fill(NATO);
    await page.getByLabel('Seed').fill('xyz!');
    await expect(page.locator('#seedMessage')).toContainText('six hex digits');
    await cutButton(page).click();
    await expect(output(page)).toHaveClass(/empty/);
    await expect(page.getByLabel('Seed')).toBeFocused();
  });

  test('Pin seed copies the result’s seed into the seed box', async ({ page }) => {
    await cutText(page, NATO);
    const seed = await seedOf(page);
    await page.getByRole('button', { name: 'Pin seed' }).click();
    await expect(page.getByLabel('Seed')).toHaveValue(seed);
  });

  test('Ctrl/⌘+Shift+Enter cuts again with the same seed', async ({ page }) => {
    await cutText(page, NATO);
    const seed = await seedOf(page);
    await page.getByLabel('Chaos').fill('20');
    await page.getByLabel('Your text').focus();
    await page.keyboard.press('ControlOrMeta+Shift+Enter');
    await expect(page.locator('.history-item')).toHaveCount(2);
    await expect(spec(page, 'Seed')).toHaveText(seed);
    await expect(page.locator('.history-item').first().locator('.hm-chaos')).toHaveText('chaos 20');
  });
});

test.describe('shortcuts and history', () => {
  test('Ctrl/⌘+Enter cuts from inside the text box', async ({ page }) => {
    await page.getByLabel('Your text').fill(NATO);
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(output(page)).not.toHaveClass(/empty/);
  });

  test('Ctrl/⌘+Z steps back through history and restores settings', async ({ page }) => {
    await cutText(page, NATO);
    const first = await output(page).innerText();
    await page.getByRole('radio', { name: 'Phrases' }).click();
    await cutText(page, 'one, two, three, four');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(output(page)).toHaveText(first);
    await expect(page.getByRole('radio', { name: 'Words' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  test('? opens the shortcuts, Escape closes them', async ({ page }) => {
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('? typed in the text box is just a question mark', async ({ page }) => {
    await page.getByLabel('Your text').fill('why');
    await page.getByLabel('Your text').press('?');
    await expect(page.getByLabel('Your text')).toHaveValue('why?');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('star keeps a cut when history is cleared; Show all expands a long one', async ({ page }) => {
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    await cutText(page, long);
    await page.getByRole('button', { name: 'Re-cut' }).click();
    await page.getByRole('button', { name: 'Re-cut' }).click();
    await expect(page.locator('.history-item')).toHaveCount(3);

    await page.locator('.history-item').nth(2).getByRole('button', { name: 'Star' }).click();
    await expect(page.locator('.history-item').nth(2).getByRole('button', { name: 'Star' })).toHaveAttribute('aria-pressed', 'true');

    const expand = page.locator('.history-item').nth(2).getByRole('button', { name: 'Show all' });
    await expand.click();
    await expect(page.locator('.history-item').nth(2).getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');

    await page.getByRole('button', { name: 'Clear history (starred cuts are kept)' }).click();
    await expect(page.locator('.history-item')).toHaveCount(2); // the starred one and the one on screen
    await expect(page.locator('#historyCount')).toHaveText('(2)');
  });

  test('clicking a history entry restores it, with its method', async ({ page }) => {
    await cutText(page, NATO);
    const first = await output(page).innerText();
    await page.getByRole('radio', { name: 'Lines' }).click();
    await cutText(page, 'a\nb\nc');
    await page.locator('.history-item').nth(1).locator('.history-restore').click();
    await expect(output(page)).toHaveText(first);
    await expect(page.getByRole('radio', { name: 'Words' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.history-item').nth(1)).toHaveAttribute('aria-current', 'true');
  });
});

test.describe('theme and layout', () => {
  test('the theme switch applies at once and is remembered', async ({ page }) => {
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  });

  test('on a phone, Cut Up stays on screen while scrolling', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await page.getByRole('button', { name: 'Moby-Dick' }).click();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(cutButton(page)).toBeInViewport();
    const box = await cutButton(page).boundingBox();
    const viewport = page.viewportSize()!;
    expect(box!.y + box!.height).toBeGreaterThan(viewport.height - 80);
  });
});
