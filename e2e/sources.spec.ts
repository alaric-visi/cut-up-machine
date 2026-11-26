import { expect, test } from '@playwright/test';
import { cutButton, cutText, failOnPageErrors, fragments, NATO, output, spec, words } from './helpers';

failOnPageErrors();

const B = 'one two three four five six seven eight nine ten';

test.describe('several texts', () => {
  test('a second text gets a tab, a share, and is cut in with the first', async ({ page }) => {
    await page.getByLabel('Your text').fill(NATO);
    await expect(page.getByRole('tablist')).toBeHidden();
    await page.getByRole('button', { name: 'Add a text to cut against' }).click();
    await expect(page.getByRole('tab', { name: /B/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Your text')).toBeFocused();
    await expect(page.getByLabel('Your text')).toHaveValue('');
    await page.getByLabel('Your text').fill(B);

    await cutButton(page).click();
    const all = await fragments(page).allInnerTexts();
    expect(words(all.join(' '))).toEqual(words(`${NATO} ${B}`));
    await expect(page.locator('#sourceLegend')).toHaveText('Sources: A B');
    await expect(fragments(page).filter({ hasText: /^three$/ })).toHaveAttribute('title', 'From B');

    // Back to A, which still holds its text.
    await page.getByRole('tab', { name: /A/ }).click();
    await expect(page.getByLabel('Your text')).toHaveValue(NATO);
  });

  test('the share sets how much of a text goes in, and 0 leaves it out', async ({ page }) => {
    await page.getByLabel('Your text').fill(NATO);
    await page.getByRole('button', { name: 'Add a text to cut against' }).click();
    await page.getByLabel('Your text').fill(B);
    await page.getByLabel('Share of B').fill('0');
    await expect(page.getByRole('tab', { name: /B/ })).toContainText('0%');
    await cutButton(page).click();
    await expect(output(page)).not.toContainText('three');
    await expect(page.locator('#sourceLegend')).toBeHidden();
  });

  test('arrow keys move between the tabs; removing a text keeps the others', async ({ page }) => {
    await page.getByLabel('Your text').fill('first');
    await page.getByRole('button', { name: 'Add a text to cut against' }).click();
    await page.getByLabel('Your text').fill('second');
    await page.getByRole('button', { name: 'Add text C' }).click();
    await page.getByLabel('Your text').fill('third');
    await page.getByRole('tab', { name: /C/ }).focus();
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: /A/ })).toBeFocused();
    await expect(page.getByLabel('Your text')).toHaveValue('first');
    await page.keyboard.press('ArrowRight');
    await page.getByRole('button', { name: 'Remove B' }).click();
    await expect(page.getByRole('tab')).toHaveCount(2);
    await page.getByRole('tab', { name: /B/ }).click();
    await expect(page.getByLabel('Your text')).toHaveValue('third');
  });

  test('texts survive a reload', async ({ page }) => {
    await page.getByLabel('Your text').fill(NATO);
    await page.getByRole('button', { name: 'Add a text to cut against' }).click();
    await page.getByLabel('Your text').fill(B);
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('tab')).toHaveCount(2);
    await expect(page.getByLabel('Your text')).toHaveValue(B);
  });
});

test.describe('opening files', () => {
  test('a Markdown file comes in as its words', async ({ page }) => {
    await page.locator('#fileInput').setInputFiles({
      name: 'notes.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# The *Soft* Machine\n\n- cut **the** word lines'),
    });
    await expect(page.getByLabel('Your text')).toHaveValue('The Soft Machine\n\ncut the word lines');
  });

  test('a file that isn’t text is refused with a reason', async ({ page }) => {
    await page.locator('#fileInput').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50]) });
    await expect(page.locator('#sourceMessage')).toContainText('isn’t a plain text file');
  });

  test('a text file can be dropped on the editor', async ({ page }) => {
    const transfer = await page.evaluateHandle(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['dropped words here'], 'drop.txt', { type: 'text/plain' }));
      return dt;
    });
    await page.locator('#sourcePanel').dispatchEvent('dragover', { dataTransfer: transfer });
    await page.locator('#sourcePanel').dispatchEvent('drop', { dataTransfer: transfer });
    await expect(page.getByLabel('Your text')).toHaveValue('dropped words here');
  });
});

test.describe('shape', () => {
  test('case, stanzas and a lipogram shape the cut, and the panel says so when closed', async ({ page }) => {
    await page.getByLabel('Your text').fill(NATO);
    await page.locator('#shapePanel summary').click();
    await page.getByLabel('Case').selectOption('upper');
    await page.getByLabel('Stanzas').selectOption('2');
    await page.getByLabel('Fewest words a line').fill('2');
    await page.getByLabel('Fewest words a line').press('Tab');
    await page.getByLabel('Most words a line').fill('2');
    await page.getByLabel('Most words a line').press('Tab');
    await page.getByLabel('Leave out words with').fill('a');
    await expect(page.locator('#shapeReading')).toHaveText('2 words a line, couplets, upper case, no “a”');

    await cutButton(page).click();
    const text = await output(page).innerText();
    expect(text).toBe(text.toUpperCase());
    expect(text).not.toMatch(/A/);
    expect(text.split('\n')[2]).toBe('');

    await page.getByRole('button', { name: 'Reset shape' }).click();
    await expect(page.locator('#shapeReading')).toHaveText('As cut');
  });
});

test.describe('new methods', () => {
  test("Tzara's hat: one word at a time, then the rest", async ({ page }) => {
    await page.getByRole('radio', { name: 'Hat' }).click();
    await cutText(page, NATO);
    await expect(fragments(page)).toHaveCount(1);
    await expect(page.locator('#hatCount')).toHaveText('11 words left in the hat');
    await page.getByRole('button', { name: 'Draw a word' }).click();
    await expect(fragments(page)).toHaveCount(2);
    await expect(spec(page, 'Fragments')).toHaveText('2/12');
    await page.getByRole('button', { name: 'Draw the rest' }).click();
    await expect(fragments(page)).toHaveCount(12);
    await expect(page.locator('#hatBar')).toBeHidden();
    await expect(fragments(page).first()).toBeFocused();
  });

  test('erasure: words stay where they stand; a click blacks one out or brings it back', async ({ page }) => {
    await page.getByRole('radio', { name: 'Erasure' }).click();
    await cutText(page, NATO);
    await expect(fragments(page)).toHaveCount(12);
    await expect(page.locator('#clickAction')).toBeHidden();
    const first = fragments(page).first();
    const wasErased = (await first.getAttribute('class'))!.includes('erased');
    await first.click();
    await expect(first).toHaveClass(wasErased ? /^(?!.*erased)/ : /erased/);
    await expect(first).toHaveClass(/locked/);
    // Keyboard: Enter toggles it back.
    await first.press('Enter');
    await expect(first).toHaveClass(wasErased ? /erased/ : /^(?!.*erased)/);
    await expect(page.locator('#specMovedLabel')).toHaveText('Erased');
  });

  test('permute lists the orderings of the first line', async ({ page }) => {
    await page.getByRole('radio', { name: 'Permute' }).click();
    await cutText(page, 'rub out word\nignored');
    await expect(output(page)).toHaveText('rub out word\nrub word out\nout rub word\nout word rub\nword rub out\nword out rub');
  });

  test('permute says what it needs', async ({ page }) => {
    await page.getByRole('radio', { name: 'Permute' }).click();
    await page.getByLabel('Your text').fill('alone');
    await cutButton(page).click();
    await expect(page.locator('#sourceMessage')).toContainText('at least two words');
  });

  for (const method of ['Quarters', 'Columns', 'Markov']) {
    test(`${method} cuts without inventing words`, async ({ page }) => {
      await page.getByRole('radio', { name: method }).click();
      await cutText(page, `${NATO}\n${B}\n${NATO}\n${B}`);
      const vocabulary = new Set(words(`${NATO} ${B}`));
      for (const w of words(await output(page).innerText())) expect(vocabulary.has(w)).toBe(true);
      await expect(spec(page, 'Method')).toHaveText(method);
    });
  }
});
