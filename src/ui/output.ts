const SNIP_MS = 400;
const COPIED_MS = 1500;

/**
 * Plays the scissor "snip" on the Cut Up button.
 *
 * (The original looked up a #scissorIcon element that did not exist, which threw before
 * the result was shown, so Cut Up never displayed anything.)
 */
export function animateScissors(button: HTMLElement): void {
  button.classList.remove('cutting');
  void button.offsetWidth; // restart the animation on rapid clicks
  button.classList.add('cutting');
  window.setTimeout(() => button.classList.remove('cutting'), SNIP_MS);
}

/** Shows "Copied ✓" on a copy button for a moment, then puts its label back. */
export function flashCopied(label: HTMLElement): void {
  const original = label.dataset.label ?? label.textContent ?? 'Copy';
  label.dataset.label = original;
  label.textContent = 'Copied ✓';
  window.setTimeout(() => (label.textContent = original), COPIED_MS);
}

/**
 * Copies text to the clipboard. Uses the async Clipboard API where it is available and
 * allowed, and falls back to a hidden text area and execCommand('copy') where it is not
 * (older browsers, non-secure contexts, some embedded frames).
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the fallback.
  }
  return copyWithTextArea(text);
}

function copyWithTextArea(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  previousFocus?.focus();
  return copied;
}
