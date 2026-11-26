/**
 * Shaping: constraints applied to every cut, Oulipo-fashion. All pure string and number work.
 */

export type LetterCase = 'asis' | 'lower' | 'upper' | 'title';

export interface Shape {
  /** Words per line for word-based methods. */
  minLine: number;
  maxLine: number;
  /** A blank line after every n lines; 0 for none. */
  stanza: number;
  /** Keep only the first n lines; 0 for all. */
  maxLines: number;
  letterCase: LetterCase;
  /** Leave out every word containing this letter (a lipogram); '' for none. */
  lipogram: string;
}

export const DEFAULT_SHAPE: Shape = { minLine: 4, maxLine: 8, stanza: 0, maxLines: 0, letterCase: 'asis', lipogram: '' };

export const LINE_LIMITS = { min: 1, max: 16 } as const;
const CASES: readonly LetterCase[] = ['asis', 'lower', 'upper', 'title'];

const isInt = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function isShape(v: unknown): v is Shape {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    isInt(s.minLine, LINE_LIMITS.min, LINE_LIMITS.max) &&
    isInt(s.maxLine, LINE_LIMITS.min, LINE_LIMITS.max) &&
    (s.minLine as number) <= (s.maxLine as number) &&
    isInt(s.stanza, 0, 99) &&
    isInt(s.maxLines, 0, 9999) &&
    CASES.includes(s.letterCase as LetterCase) &&
    typeof s.lipogram === 'string' &&
    s.lipogram.length <= 1
  );
}

/** Makes a shape valid: clamps numbers, orders min/max, keeps one letter at most. */
export function normalizeShape(partial: Partial<Shape>): Shape {
  const s = { ...DEFAULT_SHAPE, ...partial };
  const clamp = (n: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
  const minLine = clamp(s.minLine, LINE_LIMITS.min, LINE_LIMITS.max, DEFAULT_SHAPE.minLine);
  const maxLine = clamp(s.maxLine, LINE_LIMITS.min, LINE_LIMITS.max, DEFAULT_SHAPE.maxLine);
  return {
    minLine: Math.min(minLine, maxLine),
    maxLine: Math.max(minLine, maxLine),
    stanza: clamp(s.stanza, 0, 99, 0),
    maxLines: clamp(s.maxLines, 0, 9999, 0),
    letterCase: CASES.includes(s.letterCase) ? s.letterCase : 'asis',
    lipogram: (s.lipogram.match(/\p{L}/u)?.[0] ?? '').toLowerCase(),
  };
}

const baseLetter = (ch: string) => ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Leaves out every word containing `letter` (accents ignored: "e" also catches "é"). Line breaks stay. */
export function applyLipogram(text: string, letter: string): string {
  if (!letter) return text;
  const target = baseLetter(letter);
  return text
    .split('\n')
    .map((line) =>
      line
        .split(/\s+/)
        .filter((word) => word && !Array.from(word).some((ch) => baseLetter(ch) === target))
        .join(' '),
    )
    .join('\n');
}

export function applyCase(fragment: string, letterCase: LetterCase): string {
  switch (letterCase) {
    case 'lower':
      return fragment.toLocaleLowerCase();
    case 'upper':
      return fragment.toLocaleUpperCase();
    case 'title':
      return fragment.toLocaleLowerCase().replace(/(^|[\s"“‘(\-—])(\p{L})/gu, (_, before: string, ch: string) => before + ch.toLocaleUpperCase());
    default:
      return fragment;
  }
}

export function shapesEqual(a: Shape, b: Shape): boolean {
  return (
    a.minLine === b.minLine &&
    a.maxLine === b.maxLine &&
    a.stanza === b.stanza &&
    a.maxLines === b.maxLines &&
    a.letterCase === b.letterCase &&
    a.lipogram === b.lipogram
  );
}
