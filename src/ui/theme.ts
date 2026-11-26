import type { Theme } from '../app/state';

const BACKGROUNDS = { light: '#f5f5f5', dark: '#121212' } as const;

/**
 * Applies a theme by setting `color-scheme` on the page: every colour token uses
 * light-dark(), so this one property switches them all. 'system' follows the device.
 * (index.html applies a saved choice before the page first draws.)
 */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  root.style.colorScheme = theme === 'system' ? '' : theme;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;

  // Keep the browser's toolbar colour in step.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const scheme = meta.media.includes('dark') ? 'dark' : 'light';
    meta.content = BACKGROUNDS[theme === 'system' ? scheme : theme];
  }
}
