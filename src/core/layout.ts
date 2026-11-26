import { defaultRng, randomBetween, type Rng } from './random';

export const MIN_LINE_WORDS = 4;
export const MAX_LINE_WORDS = 8;

/**
 * Random line lengths (4–8 by default) that add up to exactly `count`.
 * The last line takes whatever is left, so it may be shorter.
 *
 * (The original advanced by the *next* line's length rather than the current one,
 * so words were dropped or repeated on almost every cut.)
 */
export function randomLineLengths(
  count: number,
  rng: Rng = defaultRng,
  min = MIN_LINE_WORDS,
  max = MAX_LINE_WORDS,
): number[] {
  const lengths: number[] = [];
  let remaining = count;
  while (remaining > 0) {
    const length = Math.min(randomBetween(min, max, rng), remaining);
    lengths.push(length);
    remaining -= length;
  }
  return lengths;
}
