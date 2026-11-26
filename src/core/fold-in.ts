import { joinWords, wordsFor, type Punctuation } from './tokenize';

/** Alternates items from `a` and `b`: a0 b0 a1 b1 …, then whatever is left of the longer one. */
export function interleave<T>(a: readonly T[], b: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

export interface FoldResult {
  text: string;
  /** Every word of the source, in source order. */
  words: string[];
  /** `order[newPosition] = index into words`, so fold-ins can be measured like any other cut. */
  order: number[];
  /** Words on each line of the result. */
  lineLengths: number[];
}

/**
 * Fold-in: folds the text in half and reads across the fold.
 *
 * - One line: the first half of the words is interleaved with the second half.
 * - Several lines: line i of the top half is merged word by word with line i of the bottom half.
 *
 * Deterministic: chaos does not apply. Burroughs' own fold-in uses two different pages;
 * see foldTwo, which cut-up.ts uses when there are two sources.
 */
export function foldIn(text: string, punctuation: Punctuation = 'keep'): FoldResult {
  const lines = text
    .split(/[\r\n]+/)
    .map((line) => wordsFor(line, punctuation))
    .filter((line) => line.length > 0);

  const words: string[] = [];
  const indexed = lines.map((line) => line.map((word) => words.push(word) - 1));

  if (indexed.length < 2) {
    const all = indexed.flat();
    const half = Math.ceil(all.length / 2);
    const order = interleave(all.slice(0, half), all.slice(half));
    const lineLengths = order.length > 0 ? [order.length] : [];
    return { text: joinWords(order.map((i) => words[i])), words, order, lineLengths };
  }

  const half = Math.ceil(indexed.length / 2);
  const top = indexed.slice(0, half);
  const bottom = indexed.slice(half);
  const order: number[] = [];
  const merged: string[] = [];
  const lineLengths: number[] = [];
  for (let i = 0; i < Math.max(top.length, bottom.length); i++) {
    const line = interleave(top[i] ?? [], bottom[i] ?? []);
    order.push(...line);
    lineLengths.push(line.length);
    merged.push(joinWords(line.map((w) => words[w])));
  }
  return { text: merged.join('\n'), words, order, lineLengths };
}

/**
 * Burroughs' fold-in with two pages: fold page A down the middle, lay it on page B, and read
 * across. Each line is the left half of A's line joined to the right half of B's matching line.
 * The other halves are folded under, so they are left out.
 *
 * `a` and `b` are lines of fragment indices.
 */
export function foldTwo(a: readonly number[][], b: readonly number[][]): { order: number[]; lineLengths: number[] } {
  const order: number[] = [];
  const lineLengths: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const left = a[i] ? a[i].slice(0, Math.ceil(a[i].length / 2)) : [];
    const right = b[i] ? b[i].slice(Math.ceil(b[i].length / 2)) : [];
    const line = [...left, ...right];
    if (line.length === 0) continue;
    order.push(...line);
    lineLengths.push(line.length);
  }
  return { order, lineLengths };
}
