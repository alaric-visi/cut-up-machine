import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../src/core/random';
import { meanDisplacement, shuffle, shuffleOrder } from '../src/core/shuffle';

const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
const sorted = <T>(xs: readonly T[]) => [...xs].sort();
const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Average displacement over many seeds, so tests don't hinge on one lucky draw. */
function averageDisplacement(n: number, chaos: number, runs = 200): number {
  let total = 0;
  for (let seed = 0; seed < runs; seed++) total += meanDisplacement(shuffleOrder(n, chaos, createSeededRng(seed)));
  return total / runs;
}

describe('shuffleOrder', () => {
  it('leaves the order alone at chaos 0', () => {
    expect(shuffleOrder(26, 0, createSeededRng(1))).toEqual(identity(26));
  });

  it('is always a permutation: nothing lost, nothing repeated', () => {
    for (const chaos of [1, 10, 37, 50, 70, 99, 100]) {
      for (let seed = 0; seed < 20; seed++) {
        expect(sorted(shuffleOrder(40, chaos, createSeededRng(seed)))).toEqual(sorted(identity(40)));
      }
    }
  });

  it('clamps chaos outside 0–100', () => {
    expect(shuffleOrder(10, -5, createSeededRng(1))).toEqual(identity(10));
    expect(shuffleOrder(10, 500, createSeededRng(1))).toEqual(shuffleOrder(10, 100, createSeededRng(1)));
  });

  it('is reproducible with the same seed', () => {
    expect(shuffleOrder(50, 70, createSeededRng(123))).toEqual(shuffleOrder(50, 70, createSeededRng(123)));
  });

  it('keeps low chaos local: at 10 no item moves more than a few places', () => {
    for (let seed = 0; seed < 200; seed++) {
      const order = shuffleOrder(100, 10, createSeededRng(seed));
      order.forEach((original, position) => expect(Math.abs(position - original)).toBeLessThanOrEqual(4));
    }
  });

  it('moves things further as chaos rises', () => {
    const levels = [10, 30, 50, 70, 90, 100].map((c) => averageDisplacement(60, c));
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThan(levels[i - 1]);
  });

  it('is uniform at chaos 100: each item is equally likely to land anywhere', () => {
    const counts = [0, 0, 0, 0];
    const runs = 8000;
    for (let seed = 0; seed < runs; seed++) counts[shuffleOrder(4, 100, createSeededRng(seed)).indexOf(0)]++;
    counts.forEach((c) => expect(c / runs).toBeCloseTo(0.25, 1));
  });

  it('copes with empty and single-item input', () => {
    expect(shuffleOrder(0, 100)).toEqual([]);
    expect(shuffleOrder(1, 100)).toEqual([0]);
  });
});

describe('shuffle', () => {
  it('returns a rearranged copy and leaves the input alone', () => {
    const input = letters.slice();
    const out = shuffle(input, 100, createSeededRng(5));
    expect(input).toEqual(letters);
    expect(sorted(out)).toEqual(letters);
    expect(out).not.toEqual(letters);
  });
});

describe('meanDisplacement', () => {
  it('is 0 for an untouched order and measures average travel otherwise', () => {
    expect(meanDisplacement([])).toBe(0);
    expect(meanDisplacement([0, 1, 2, 3])).toBe(0);
    expect(meanDisplacement([3, 2, 1, 0])).toBe(2); // 3 + 1 + 1 + 3 = 8, over 4
  });
});
