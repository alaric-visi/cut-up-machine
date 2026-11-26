import { expect, test } from '@playwright/test';
import { cutText, failOnPageErrors, NATO, output } from './helpers';

failOnPageErrors();

// What the page copies, kept per page: the system clipboard is shared between tests running at once.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void ((window as unknown as { copied: string }).copied = text) },
    });
  });
  await page.reload();
});

/** What was last copied, waiting for it: copying a link loads code and compresses first. */
async function clipboard(page: import('@playwright/test').Page): Promise<string> {
  const read = () => page.evaluate(() => (window as unknown as { copied?: string }).copied);
  await expect.poll(read).toBeTruthy();
  const text = (await read())!;
  await page.evaluate(() => delete (window as unknown as { copied?: string }).copied);
  return text;
}

test.describe('share links', () => {
  test('a link with the text reproduces the cut in a fresh browser', async ({ page, browser, browserName }) => {
    test.skip(browserName !== 'chromium');
    await cutText(page, NATO);
    const original = await output(page).innerText();
    await page.getByText('Share and export').click();
    await page.getByRole('button', { name: 'Copy link' }).click();
    const url = await clipboard(page);
    expect(url).toMatch(/#cut=z/);

    const other = await browser.newPage();
    await other.goto(url);
    await expect(other.locator('#outputBox')).toHaveText(original);
    await expect(other.getByLabel('Your text')).toHaveValue(NATO);
    expect(new URL(other.url()).hash).toBe('');
    await other.close();
  });

  test('opening a link over your own text asks first', async ({ page }) => {
    await cutText(page, NATO);
    await page.getByText('Share and export').click();
    await page.getByRole('button', { name: 'Copy link' }).click();
    const url = await clipboard(page);
    await page.getByLabel('Your text').fill('my own words here');
    await page.goto(url);
    await expect(page.locator('#shareBanner')).toBeVisible();
    await expect(page.locator('#shareBannerText')).toContainText('replaces the text');
    await page.getByRole('button', { name: 'Open it' }).click();
    await expect(page.getByLabel('Your text')).toHaveValue(NATO);
    await expect(page.locator('#shareBanner')).toBeHidden();
  });

  test('a link without the text pins the seed for your own text', async ({ page, browser }) => {
    await cutText(page, NATO);
    await page.getByText('Share and export').click();
    await page.getByLabel('Include the text').uncheck();
    await page.getByRole('button', { name: 'Copy link' }).click();
    const url = await clipboard(page);
    const seed = await page.locator('#specSeed').innerText();
    const other = await browser.newPage();
    await other.goto(url);
    await expect(other.getByLabel('Seed')).toHaveValue(seed);
    await expect(other.getByLabel('Your text')).toHaveValue('');
    await other.close();
  });

  test('a damaged link opens nothing and says so', async ({ page }) => {
    await page.goto('/#cut=zbroken');
    await expect(page.locator('#shareBannerText')).toContainText('damaged');
  });
});

test.describe('export', () => {
  test('copies Markdown and downloads text', async ({ page }) => {
    await cutText(page, NATO);
    await page.getByText('Share and export').click();
    await page.getByRole('button', { name: 'Copy as Markdown' }).click();
    expect(await clipboard(page)).toMatch(/Made with The Cut Up Machine\.\*\n$/);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download .txt' }).click();
    expect((await download).suggestedFilename()).toMatch(/^cut-up-words-[0-9a-f]{6}\.txt$/);
  });

  test('draws a specimen card', async ({ page }) => {
    await cutText(page, NATO);
    await page.getByText('Share and export').click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Specimen card (PNG)' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.png$/);
  });

  test('prints an A5 sheet with the text', async ({ page }) => {
    await page.addInitScript(() => (window.print = () => undefined));
    await page.reload();
    await cutText(page, NATO);
    await page.getByText('Share and export').click();
    await page.getByRole('button', { name: 'Print (A5)' }).click();
    await expect(page.locator('#printSheet .print-text')).toHaveText(await output(page).innerText());
  });
});

test.describe('notebook', () => {
  test('saves a cut with tags, keeps it past a cleared history and a reload, and opens it again', async ({ page }) => {
    await cutText(page, NATO);
    const text = await output(page).innerText();
    await page.getByRole('button', { name: 'Save to notebook' }).click();
    await expect(page.locator('#saveLabel')).toHaveText('Saved');
    await page.getByRole('tab', { name: /Notebook/ }).click();
    await expect(page.locator('#notebookCount')).toHaveText('(1)');
    await page.getByLabel('Tags').fill('nato, test');
    await page.getByLabel('Tags').press('Enter');
    await expect(page.getByRole('button', { name: 'nato' })).toBeVisible();

    await page.getByRole('tab', { name: /History/ }).click();
    await page.getByRole('button', { name: /Clear history/ }).click();
    await page.reload();
    await page.getByRole('tab', { name: /Notebook/ }).click();
    await expect(page.locator('.note-text').first()).toHaveText(text);
    await page.getByLabel('Your text').fill('something else entirely now');
    await page.getByRole('button', { name: /Cut Up/ }).click();
    await page.getByRole('tab', { name: /Notebook/ }).click();
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(output(page)).toHaveText(text);
  });

  test('remembers what a cut was cut from', async ({ page }) => {
    await cutText(page, NATO);
    await page.getByRole('button', { name: 'Use as input' }).click();
    await page.getByRole('button', { name: /Cut Up/ }).click();
    await page.getByRole('button', { name: 'Save to notebook' }).click();
    await page.getByRole('tab', { name: /Notebook/ }).click();
    await expect(page.locator('.note-lineage summary')).toHaveText('Cut from an earlier result');
  });

  test('deleting takes two clicks', async ({ page }) => {
    await cutText(page, NATO);
    await page.getByRole('button', { name: 'Save to notebook' }).click();
    await page.getByRole('tab', { name: /Notebook/ }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('.note-item')).toHaveCount(1);
    await page.getByRole('button', { name: 'Delete for good?' }).click();
    await expect(page.locator('.note-item')).toHaveCount(0);
  });
});

test('read aloud reads line by line, showing the line, and can be stopped', async ({ page }) => {
  // A stand-in voice: each line "finishes" only when the test says so.
  await page.addInitScript(() => {
    const w = window as unknown as { spoken: string[]; finishLine: () => void };
    w.spoken = [];
    let current: { onend?: () => void } | null = null;
    w.finishLine = () => current?.onend?.();
    class Utterance {
      onstart?: () => void;
      onend?: () => void;
      constructor(public text: string) {}
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: () => (current = null),
        speak: (u: Utterance) => {
          w.spoken.push(u.text);
          current = u;
          setTimeout(() => u.onstart?.(), 0);
        },
      },
    });
  });
  await page.reload();
  await cutText(page, 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen');
  const lines = (await output(page).innerText()).split('\n');
  expect(lines.length).toBeGreaterThan(1);

  await page.getByRole('button', { name: 'Read aloud' }).click();
  await expect(page.getByRole('button', { name: 'Stop reading' })).toBeVisible();
  await expect(page.locator('.frag.speaking')).toHaveCount(lines[0].split(' ').length);
  await page.evaluate(() => (window as unknown as { finishLine: () => void }).finishLine());
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).toEqual(lines.slice(0, 2));

  await page.getByRole('button', { name: 'Stop reading' }).click();
  await expect(page.getByRole('button', { name: 'Read aloud' })).toBeVisible();
  await expect(page.locator('.frag.speaking')).toHaveCount(0);
});
