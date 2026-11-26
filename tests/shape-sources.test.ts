import { describe, expect, it } from 'vitest';
import { cutUp } from '../src/core/cut-up';
import { createSeededRng } from '../src/core/random';
import { applyCase, applyLipogram, DEFAULT_SHAPE, isShape, normalizeShape } from '../src/core/shape';
import { activeSources, sample, spreadMerge } from '../src/core/sources';

describe('shape', () => {
  it('a lipogram leaves out every word with the letter, accents included, keeping lines', () => {
    expect(applyLipogram('the cat sat\nnear the café', 'e')).toBe('cat sat\n');
    expect(applyLipogram('anything', '')).toBe('anything');
  });

  it('changes case, including title case after quotes and dashes', () => {
    expect(applyCase('rub OUT', 'lower')).toBe('rub out');
    expect(applyCase('rub out', 'upper')).toBe('RUB OUT');
    expect(applyCase('“rub out—the WORD', 'title')).toBe('“Rub Out—The Word');
    expect(applyCase('As Is', 'asis')).toBe('As Is');
  });

  it('normalises anything into a valid shape', () => {
    const s = normalizeShape({ minLine: 9, maxLine: 3, stanza: -2, maxLines: 1.7, lipogram: 'Xyz' });
    expect(s).toEqual({ minLine: 3, maxLine: 9, stanza: 0, maxLines: 2, letterCase: 'asis', lipogram: 'x' });
    expect(isShape(s)).toBe(true);
    expect(isShape(DEFAULT_SHAPE)).toBe(true);
    expect(isShape({ ...DEFAULT_SHAPE, lipogram: 'ab' })).toBe(false);
    expect(isShape({ ...DEFAULT_SHAPE, minLine: 0 })).toBe(false);
  });
});

describe('sources', () => {
  it('only sources with text and weight are in play', () => {
    const active = activeSources([
      { text: 'a', weight: 100 },
      { text: '  ', weight: 100 },
      { text: 'c', weight: 0 },
      { text: 'd', weight: 40 },
    ]);
    expect(active.map((s) => s.index)).toEqual([0, 3]);
  });

  it('sampling keeps everything at 100 without touching the random generator', () => {
    let calls = 0;
    const rng = () => (calls++, 0.5);
    expect(sample([1, 2, 3], 100, rng)).toEqual([1, 2, 3]);
    expect(calls).toBe(0);
    expect(sample([1, 2, 3, 4], 0, createSeededRng(1))).toEqual([]);
  });

  it('spreads sources evenly through the base order', () => {
    const pool = spreadMerge([
      { items: ['a1', 'a2'], source: 0 },
      { items: ['b1', 'b2', 'b3', 'b4'], source: 1 },
    ]);
    expect(pool.fragments).toEqual(['b1', 'a1', 'b2', 'b3', 'a2', 'b4']);
    expect(pool.sources).toEqual([1, 0, 1, 1, 0, 1]);
  });

  it('a mix carries every fragment’s source, and weight sets the share', () => {
    const a = 'a '.repeat(200).trim();
    const b = 'b '.repeat(200).trim();
    const result = cutUp(
      [
        { text: a, weight: 100 },
        { text: b, weight: 25 },
      ],
      { mode: 'words', chaos: 50, seed: 1, punctuation: 'keep' },
    )!;
    const { fragments, sources, order } = result.arrangement;
    expect(sources).toHaveLength(fragments.length);
    const fromB = order.filter((f) => sources![f] === 1).length;
    expect(fromB).toBeGreaterThan(25);
    expect(fromB).toBeLessThan(80);
    expect(order.filter((f) => sources![f] === 0)).toHaveLength(200);
  });

  it('a single source carries no provenance', () => {
    expect(cutUp('a b c d', { mode: 'words', chaos: 50, seed: 1, punctuation: 'keep' })!.arrangement.sources).toBeUndefined();
  });
});
