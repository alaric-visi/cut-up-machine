import type { Punctuation } from '../tokenize';
import { splitLines, wordsFor } from '../tokenize';

/** A source's words, line by line, as indices into one shared fragment list. */
export interface WordLines {
  fragments: string[];
  sources: number[];
  lines: number[][];
}

/**
 * Splits each source into lines of words and numbers every word, source after source.
 * Text with too few lines (prose pasted as one paragraph) is reflowed into lines of
 * `reflowWidth` words, so that methods working on a page have a page to work on.
 */
export function wordLines(
  sources: readonly { text: string; index: number }[],
  punctuation: Punctuation,
  options: { reflowBelow?: number; reflowWidth?: number } = {},
): WordLines {
  const { reflowBelow = 0, reflowWidth = 8 } = options;
  const fragments: string[] = [];
  const origin: number[] = [];
  const lines: number[][] = [];
  for (const source of sources) {
    let perLine = splitLines(source.text).map((line) => wordsFor(line, punctuation)).filter((l) => l.length > 0);
    if (perLine.length < reflowBelow) perLine = chunk(perLine.flat(), reflowWidth);
    for (const line of perLine) {
      lines.push(line.map((word) => (origin.push(source.index), fragments.push(word) - 1)));
    }
  }
  return { fragments, sources: origin, lines };
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Splits a line in two at its middle word (the left half takes the extra one). */
export function halves<T>(line: readonly T[]): [T[], T[]] {
  const middle = Math.ceil(line.length / 2);
  return [line.slice(0, middle), line.slice(middle)];
}
