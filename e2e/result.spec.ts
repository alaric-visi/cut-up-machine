import { expect, test } from '@playwright/test';
import { cutText, failOnPageErrors, fragments, NATO, order, output, spec, words } from './helpers';

failOnPageErrors();

test.describe('lock and drop', () => {
  test('a clicked fragment is locked and stays in place through re-cuts', async ({ page }) => {
    await cutText(page, NATO);
    const third = fragments(page).nth(2);
    const lockedText = await third.innerText();
    await third.click();
    await expect(fragments(page).nth(2)).toHaveClass(/locked/);
    await expect(spec(page, 'Locked')).toHaveText('1');

    for (let i = 0; i < 4; i++) {
      await page.getByRole('button', { name: 'Re-cut' }).click();
      await expect(fragments(page).nth(2)).toHaveText(lockedText);
      await expect(fragments(page).nth(2)).toHaveClass(/locked/);
    }
    await expect(page.locator('.history-item').first()).toContainText('Re-cut');
  });

  test('Alt-click drops a fragment, re-cuts leave it out, and undo brings it back', async ({ page }) => {
    await cutText(page, NATO);
    const first = await fragments(page).first().innerText();
    await fragments(page).first().click({ modifiers: ['Alt'] });
    await expect(fragments(page)).toHaveCount(11);
    await expect(spec(page, 'Dropped')).toHaveText('1');
    await expect(spec(page, 'Fragments')).toHaveText('11');
    expect(await order(page)).not.toContain(first);

    await page.getByRole('button', { name: 'Re-cut' }).click();
    expect(await order(page)).not.toContain(first);

    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(fragments(page)).toHaveCount(12);
    expect(await order(page)).toContain(first);

    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(fragments(page)).toHaveCount(11);
  });

  test('with "Click to: Drop" chosen, a plain click drops', async ({ page }) => {
    await cutText(page, NATO);
    await page.getByRole('radio', { name: 'Drop' }).click();
    await expect(page.locator('#resultHint')).toContainText(/drop it/);
    await fragments(page).nth(4).click();
    await expect(fragments(page)).toHaveCount(11);
  });

  test('changing the text makes Re-cut start afresh', async ({ page }) => {
    await cutText(page, NATO);
    await fragments(page).first().click({ modifiers: ['Alt'] });
    await page.getByLabel('Your text').fill(NATO + ' mike november');
    await page.getByRole('button', { name: 'Re-cut' }).click();
    await expect(fragments(page)).toHaveCount(14);
    await expect(page.locator('.history-item .hm-kind').first()).toHaveText('Cut');
  });
});

test.describe('moving fragments', () => {
  test('drag a fragment to a new place', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse drag; touch uses press-and-hold');
    await page.getByRole('radio', { name: 'Lines' }).click();
    await page.getByLabel('Chaos').fill('0');
    await cutText(page, 'one\ntwo\nthree\nfour');
    expect(await order(page)).toEqual(['one', 'two', 'three', 'four']);

    const from = await fragments(page).nth(0).boundingBox();
    const to = await fragments(page).nth(2).boundingBox();
    await page.mouse.move(from!.x + 5, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(from!.x + 20, from!.y + from!.height / 2, { steps: 4 });
    await expect(page.locator('.drag-ghost')).toHaveText('one');
    await page.mouse.move(to!.x + to!.width - 2, to!.y + to!.height / 2, { steps: 8 });
    await page.mouse.up();

    await expect.poll(() => order(page)).toEqual(['two', 'three', 'one', 'four']);
    await expect(page.locator('.history-item').first()).toContainText('Moved');
    await expect(page.locator('.drag-ghost')).toHaveCount(0);
    // The drag must not also lock the fragment.
    await expect(page.locator('.frag.locked')).toHaveCount(0);
  });

  test('keyboard: arrows move focus, Space picks up and puts down, Enter locks, Delete drops', async ({ page }) => {
    await page.getByRole('radio', { name: 'Lines' }).click();
    await page.getByLabel('Chaos').fill('0');
    await cutText(page, 'one\ntwo\nthree\nfour');

    await fragments(page).first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(fragments(page).nth(1)).toBeFocused();

    await page.keyboard.press('Space');
    await expect(fragments(page).nth(1)).toHaveClass(/moving/);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect.poll(() => order(page)).toEqual(['one', 'three', 'four', 'two']);
    await expect(fragments(page).nth(3)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(fragments(page).nth(3)).toHaveClass(/locked/);

    await page.keyboard.press('Home');
    await page.keyboard.press('Delete');
    await expect.poll(() => order(page)).toEqual(['three', 'four', 'two']);
    await expect(fragments(page).first()).toBeFocused();
  });

  test('Escape cancels a keyboard move', async ({ page }) => {
    await page.getByRole('radio', { name: 'Lines' }).click();
    await page.getByLabel('Chaos').fill('0');
    await cutText(page, 'one\ntwo\nthree');
    await fragments(page).first().focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect.poll(() => order(page)).toEqual(['one', 'two', 'three']);
    await expect(page.locator('.history-item')).toHaveCount(1);
  });
});

test.describe('editing', () => {
  test('edit the result as text, save it, and undo the edit', async ({ page }) => {
    await cutText(page, NATO);
    const before = await output(page).innerText();
    await page.getByRole('button', { name: 'Edit' }).click();
    const area = page.getByLabel('Edit the result');
    await expect(area).toBeFocused();
    await area.fill('my own words\nin my own lines');
    await page.getByRole('button', { name: 'Save edit' }).click();
    await expect(output(page)).toHaveText('my own words\nin my own lines');
    await expect(page.locator('.history-item').first()).toContainText('Edited');

    await page.keyboard.press('ControlOrMeta+z');
    await expect(output(page)).toHaveText(before);
  });

  test('Escape cancels an edit', async ({ page }) => {
    await cutText(page, NATO);
    const before = await output(page).innerText();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Edit the result').fill('nope');
    await page.keyboard.press('Escape');
    await expect(output(page)).toHaveText(before);
    await expect(page.getByRole('button', { name: 'Edit' })).toBeFocused();
  });
});

test('every word survives any mix of locks, drops and re-cuts', async ({ page }) => {
  await cutText(page, NATO);
  await fragments(page).nth(1).click();
  await fragments(page).nth(5).click({ modifiers: ['Alt'] });
  await page.getByRole('button', { name: 'Re-cut' }).click();
  const remaining = await order(page);
  expect(remaining).toHaveLength(11);
  expect(new Set(remaining).size).toBe(11);
  for (const w of remaining) expect(words(NATO)).toContain(w);
});
