import { countSource } from '../core/tokenize';
import { SAMPLES, type Sample } from '../content/samples';

const MAX_HEIGHT_VH = 0.6;

/** Grows a text box to fit its content, up to 60% of the window, after which it scrolls. */
export function autoGrow(area: HTMLTextAreaElement): void {
  area.style.height = 'auto';
  const max = window.innerHeight * MAX_HEIGHT_VH;
  area.style.height = `${Math.min(area.scrollHeight + 2, Math.max(max, 140))}px`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "142 words · 9 phrases · 4 lines", or nothing for empty text. */
export function formatCounts(text: string): string {
  if (!text.trim()) return '';
  const { words, phrases, lines } = countSource(text);
  return [plural(words, 'word'), plural(phrases, 'phrase'), plural(lines, 'line')].join(' · ');
}

/** Shows or clears a message under a field, marking the field invalid while it shows. */
export function setFieldMessage(field: HTMLElement | null, message: HTMLElement, text: string): void {
  message.textContent = text;
  if (!field) return;
  if (text) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

/** Completes the empty-state sentence with a link-style button for each sample: "Try A, B, C or D." */
export function renderSamples(container: HTMLElement, onPick: (sample: Sample) => void): void {
  SAMPLES.forEach((sample, i) => {
    if (i > 0) container.append(i === SAMPLES.length - 1 ? ' or ' : ', ');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sample-link';
    button.textContent = sample.label;
    button.title = sample.credit;
    button.addEventListener('click', () => onPick(sample));
    container.append(button);
  });
  container.append('.');
}
