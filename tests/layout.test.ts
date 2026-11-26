import { describe, expect, it } from 'vitest';
import { MAX_LINE_WORDS, MIN_LINE_WORDS, randomLineLengths } from '../src/core/layout';
import { createSeededRng } from '../src/core/random';

describe('randomLineLengths', () => {
  // Regression: the original advanced by the next line's length, dropping or repeating words.
  it('always adds up to exactly the number of words', () => {
    for (let seed = 0; seed < 200; seed++) {
      for (const n of [0, 1, 3, 4, 9, 41, 100]) {
        const lengths = randomLineLengths(n, createSeededRng(seed));
        expect(lengths.reduce((s, l) => s + l, 0)).toBe(n);
      }
    }
  });

  it('makes lines of 4–8 words (the last line may be shorter)', () => {
    for (let seed = 0; seed < 50; seed++) {
      const lengths = randomLineLengths(41, createSeededRng(seed));
      lengths.slice(0, -1).forEach((n) => {
        expect(n).toBeGreaterThanOrEqual(MIN_LINE_WORDS);
        expect(n).toBeLessThanOrEqual(MAX_LINE_WORDS);
      });
      expect(lengths.at(-1)).toBeGreaterThan(0);
    }
  });

  it('returns no lines for no words', () => {
    expect(randomLineLengths(0)).toEqual([]);
  });
});
