import { expect, test, type Page } from '@playwright/test';

/** Fails any test in which the page throws (the original crashed on every cut). */
export function failOnPageErrors(): void {
  let errors: string[] = [];
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });
}

export const NATO = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima';

export const cutButton = (page: Page) => page.getByRole('button', { name: /Cut Up/ });
export const output = (page: Page) => page.locator('#outputBox');
export const fragments = (page: Page) => page.locator('#outputBox .frag');
/** A reading from the spec table: method, seed, step, fragments, moved, locked or dropped. */
export const spec = (page: Page, name: 'Method' | 'Seed' | 'Step' | 'Fragments' | 'Moved' | 'Locked' | 'Dropped') =>
  page.locator(`#spec${name}`);
export const seedOf = async (page: Page) => (await spec(page, 'Seed').innerText()).trim();
export const words = (s: string) => s.split(/\s+/).filter(Boolean).sort();

export async function cutText(page: Page, text: string): Promise<void> {
  await page.getByLabel('Your text').fill(text);
  await cutButton(page).click();
  await expect(output(page)).not.toHaveClass(/empty/);
}

/** The fragments' text in reading order. */
export const order = (page: Page) => fragments(page).allInnerTexts();
