import { DEFAULT_SHAPE, type LetterCase, type Shape } from '../core/shape';
import type { Elements } from './dom';

type ShapeElements = Elements['shape'];

const STANZA_NAMES: Record<number, string> = {
  2: 'couplets',
  3: 'tercets',
  4: 'quatrains',
  5: 'quintains',
  6: 'sestets',
  8: 'octaves',
};

const CASE_NAMES: Record<LetterCase, string> = { asis: '', lower: 'lower case', upper: 'upper case', title: 'title case' };

/** The panel's closed reading: only what differs from the defaults, e.g. "3–5 words a line, quatrains, no “e”". */
export function describeShape(shape: Shape): string {
  const parts: string[] = [];
  if (shape.minLine !== DEFAULT_SHAPE.minLine || shape.maxLine !== DEFAULT_SHAPE.maxLine) {
    const range = shape.minLine === shape.maxLine ? String(shape.minLine) : `${shape.minLine}–${shape.maxLine}`;
    parts.push(`${range} ${shape.maxLine === 1 ? 'word' : 'words'} a line`);
  }
  if (shape.stanza) parts.push(STANZA_NAMES[shape.stanza] ?? `stanzas of ${shape.stanza}`);
  if (shape.maxLines) parts.push(`first ${shape.maxLines} ${shape.maxLines === 1 ? 'line' : 'lines'}`);
  if (CASE_NAMES[shape.letterCase]) parts.push(CASE_NAMES[shape.letterCase]);
  if (shape.lipogram) parts.push(`no “${shape.lipogram}”`);
  return parts.length > 0 ? parts.join(', ') : 'As cut';
}

/** Shows the shape in the panel. A field being typed in is left alone, so typing isn't overwritten. */
export function renderShape(els: ShapeElements, shape: Shape): void {
  const set = (input: HTMLInputElement | HTMLSelectElement, value: string) => {
    if (document.activeElement !== input && input.value !== value) input.value = value;
  };
  set(els.minLine, String(shape.minLine));
  set(els.maxLine, String(shape.maxLine));
  set(els.stanza, String(shape.stanza));
  set(els.maxLines, shape.maxLines ? String(shape.maxLines) : '');
  set(els.letterCase, shape.letterCase);
  set(els.lipogram, shape.lipogram);
  els.reading.textContent = describeShape(shape);
  els.reset.disabled = describeShape(shape) === 'As cut';
}

/** Wires the fields. Numbers are read when they are committed (Enter, blur or the arrows), not on every keystroke. */
export function initShape(
  els: ShapeElements,
  onChange: (change: Partial<Shape>) => void,
  onReset: () => void,
  refresh: () => void,
): void {
  const number = (input: HTMLInputElement) => (input.value.trim() === '' ? 0 : Number(input.value));
  els.minLine.addEventListener('change', () => onChange({ minLine: number(els.minLine) || DEFAULT_SHAPE.minLine }));
  els.maxLine.addEventListener('change', () => onChange({ maxLine: number(els.maxLine) || DEFAULT_SHAPE.maxLine }));
  els.maxLines.addEventListener('change', () => onChange({ maxLines: number(els.maxLines) }));
  els.stanza.addEventListener('change', () => onChange({ stanza: Number(els.stanza.value) }));
  els.letterCase.addEventListener('change', () => onChange({ letterCase: els.letterCase.value as LetterCase }));
  els.lipogram.addEventListener('input', () => onChange({ lipogram: els.lipogram.value }));
  // Re-show the committed values once a field is left (a clamped or swapped number, say).
  for (const input of [els.minLine, els.maxLine, els.maxLines, els.lipogram]) input.addEventListener('blur', refresh);
  els.reset.addEventListener('click', onReset);
}
