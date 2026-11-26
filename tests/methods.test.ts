import { describe, expect, it } from 'vitest';
import { isArrangement, renderArrangement } from '../src/core/arrangement';
import { CutError, cutUp, recutErasure, type CutSettings } from '../src/core/cut-up';
import { CUT_MODES } from '../src/core/fragments';
import { columnsCut } from '../src/core/methods/columns';
import { eraseByChance } from '../src/core/methods/erasure';
import { markovWalk } from '../src/core/methods/markov';
import { permutationLines } from '../src/core/methods/permute';
import { quartersCut } from '../src/core/methods/quarters';
import { createSeededRng } from '../src/core/random';

const POEM = [
  'Shall I compare thee to a summer’s day?',
  'Thou art more lovely and more temperate:',
  'Rough winds do shake the darling buds of May,',
  'And summer’s lease hath all too short a date;',
].join('\n');
const PROSE = 'Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.';

const settings = (overrides: Partial<CutSettings> = {}): CutSettings => ({
  mode: 'words',
  chaos: 70,
  seed: 7,
  punctuation: 'keep',
  ...overrides,
});
const words = (s: string) => s.split(/\s+/).filter(Boolean).sort();

describe('every method', () => {
  it('returns a consistent, reproducible arrangement for poetry and prose', () => {
    for (const mode of CUT_MODES) {
      for (const text of [POEM, PROSE]) {
        const a = cutUp(text, settings({ mode }))!;
        expect(isArrangement(a.arrangement), mode).toBe(true);
        expect(a.text.length, mode).toBeGreaterThan(0);
        expect(cutUp(text, settings({ mode }))).toEqual(a);
      }
    }
  });

  it('never invents words: everything in the result comes from the source', () => {
    const vocabulary = new Set(words(POEM));
    for (const mode of CUT_MODES) {
      for (const w of words(cutUp(POEM, settings({ mode }))!.text)) expect(vocabulary.has(w), `${mode}: ${w}`).toBe(true);
    }
  });
});

describe("Tzara's hat", () => {
  it('draws every word, in pure chance order whatever the chaos', () => {
    const a = cutUp(POEM, settings({ mode: 'hat', chaos: 0 }))!;
    expect(words(a.text)).toEqual(words(POEM));
    expect(a.displacement).toBeGreaterThan(0);
  });
});

describe('quarters', () => {
  it('rearranges the four quarters of the page, never leaving them all in place', () => {
    const lines = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10, 11],
      [12, 13, 14, 15],
    ];
    for (let seed = 0; seed < 30; seed++) {
      const { order, layout } = quartersCut(lines, createSeededRng(seed));
      expect([...order].sort((a, b) => a - b)).toEqual(lines.flat());
      expect(layout).not.toEqual([0, 1, 2, 3]);
    }
  });

  it('swapping the top halves of a page reads across the new layout', () => {
    // Find a seed whose layout is [1, 0, 2, 3] and check the reading.
    const lines = [
      [0, 1],
      [2, 3],
    ];
    for (let seed = 0; seed < 500; seed++) {
      const result = quartersCut(lines, createSeededRng(seed));
      if (result.layout.join() === '1,0,2,3') {
        expect(result.order).toEqual([1, 0, 2, 3]);
        return;
      }
    }
    throw new Error('no seed produced that layout');
  });

  it('reflows prose into lines so a one-paragraph text still has quarters', () => {
    const a = cutUp(PROSE, settings({ mode: 'quarters' }))!;
    expect(a.arrangement.lineLengths.length).toBeGreaterThan(3);
  });
});

describe('permute', () => {
  it('lists every ordering of a short phrase once, in systematic order', () => {
    const lines = permutationLines(['a', 'b', 'c'], createSeededRng(1)).map((l) => l.join(' '));
    expect(lines).toEqual(['a b c', 'a c b', 'b a c', 'b c a', 'c a b', 'c b a']);
  });

  it('shows repeated lines once (I AM THAT I AM)', () => {
    const lines = permutationLines(['I', 'AM', 'THAT', 'I', 'AM'], createSeededRng(1));
    expect(lines).toHaveLength(30); // 5! / (2! × 2!)
  });

  it('draws 120 orderings for six or seven words', () => {
    expect(permutationLines('one two three four five six seven'.split(' '), createSeededRng(2))).toHaveLength(120);
  });

  it('works on the first line, and needs at least two words', () => {
    const a = cutUp('rub out the word\nsecond line ignored', settings({ mode: 'permute' }))!;
    expect(a.text.split('\n')).toHaveLength(24);
    expect(a.text).not.toContain('second');
    expect(() => cutUp('alone\nhere', settings({ mode: 'permute' }))).toThrow(CutError);
  });
});

describe('columns', () => {
  it('reads straight across, and chaos 0 keeps the columns level', () => {
    const cols = [
      [[0], [1], [2]],
      [[3], [4], [5]],
    ];
    expect(columnsCut(cols, 0, createSeededRng(1))).toEqual({ order: [0, 3, 1, 4, 2, 5], lineLengths: [2, 2, 2] });
  });

  it('chaos slides later columns out of line', () => {
    const cols = [
      Array.from({ length: 10 }, (_, i) => [i]),
      Array.from({ length: 10 }, (_, i) => [10 + i]),
    ];
    const shifted = Array.from({ length: 20 }, (_, seed) => columnsCut(cols, 100, createSeededRng(seed)).order[1]);
    expect(shifted.some((f) => f !== 10)).toBe(true);
  });

  it('sets several texts side by side, one column each, remembering which is which', () => {
    const a = cutUp(
      [
        { text: 'a1 a2 a3 a4 a5 a6', weight: 100 },
        { text: 'b1 b2 b3 b4 b5 b6', weight: 100 },
      ],
      settings({ mode: 'columns', chaos: 0 }),
    )!;
    expect(a.text.split('\n')[0]).toBe('a1 a2 a3 a4 a5 b1 b2 b3 b4 b5');
    expect(a.arrangement.sources).toBeDefined();
  });
});

describe('fold-in with two texts', () => {
  it('joins the left half of each line of A to the right half of the same line of B', () => {
    const a = cutUp(
      [
        { text: 'one two three four\nfive six seven eight', weight: 100 },
        { text: 'ONE TWO THREE FOUR\nFIVE SIX SEVEN EIGHT', weight: 100 },
      ],
      settings({ mode: 'fold' }),
    )!;
    expect(a.text).toBe('one two THREE FOUR\nfive six SEVEN EIGHT');
  });
});

describe('erasure', () => {
  it('keeps every word in place and blacks out about chaos% of them', () => {
    const a = cutUp(PROSE, settings({ mode: 'erasure', chaos: 70 }))!;
    const n = a.arrangement.fragments.length;
    expect(a.arrangement.order).toEqual(Array.from({ length: n }, (_, i) => i));
    const share = a.arrangement.erased!.length / n;
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.95);
    expect(words(a.text).length).toBe(n - a.arrangement.erased!.length);
  });

  it('always leaves at least one word', () => {
    expect(eraseByChance([0, 1, 2], 100, createSeededRng(1))).toHaveLength(2);
  });

  it('re-cut keeps locked words as they are and redraws the rest', () => {
    const first = cutUp(PROSE, settings({ mode: 'erasure', chaos: 50 }))!.arrangement;
    const kept = first.order.find((f) => !first.erased!.includes(f))!;
    const gone = first.erased![0];
    for (let seed = 0; seed < 20; seed++) {
      const next = recutErasure(first, settings({ mode: 'erasure', chaos: 50, seed }), [kept, gone]).arrangement;
      expect(next.erased).not.toContain(kept);
      expect(next.erased).toContain(gone);
    }
  });
});

describe('markov', () => {
  it('walks through the text from word to word, never inventing one', () => {
    const seq = 'the cat sat on the mat and the cat ran'.split(' ').map((word) => ({ word, source: 0 }));
    const walk = markovWalk([seq], 1, 30, createSeededRng(4));
    expect(walk).toHaveLength(30);
    // Every step follows a pair that exists in the source (or restarts at a sentence start).
    const pairs = new Set(seq.slice(1).map((t, i) => `${seq[i].word} ${t.word}`));
    const steps = walk.slice(1).map((t, i) => `${walk[i].word} ${t.word}`);
    expect(steps.filter((s) => pairs.has(s)).length).toBeGreaterThan(steps.length * 0.8);
  });

  it('low chaos follows pairs of words, so more of the original survives', () => {
    const same = (mode: number) => {
      const out = cutUp(PROSE, settings({ mode: 'markov', chaos: mode, seed: 3 }))!.text.split(/\s+/);
      const original = PROSE.split(/\s+/);
      const bigrams = new Set(original.slice(1).map((w, i) => original[i] + ' ' + w));
      return out.slice(1).filter((w, i) => bigrams.has(out[i] + ' ' + w)).length;
    };
    expect(same(10)).toBeGreaterThanOrEqual(same(90));
  });
});

describe('shaped output', () => {
  it('applies case, stanzas, line length and a lipogram', () => {
    const shape = { minLine: 3, maxLine: 3, stanza: 2, maxLines: 0, letterCase: 'upper' as const, lipogram: 'e' };
    const a = cutUp(POEM, settings({ shape }))!;
    expect(a.text).toBe(a.text.toUpperCase());
    expect(a.text).not.toMatch(/E/);
    const lines = a.text.split('\n');
    expect(lines[2]).toBe(''); // stanza break after two lines
    expect(renderArrangement(a.arrangement).split('\n').filter(Boolean).slice(0, -1).every((l) => l.split(' ').length === 3)).toBe(true);
  });

  it('keeps only the first lines when asked', () => {
    const shape = { minLine: 4, maxLine: 4, stanza: 0, maxLines: 2, letterCase: 'asis' as const, lipogram: '' };
    const a = cutUp(POEM, settings({ shape }))!;
    expect(a.text.split('\n')).toHaveLength(2);
    expect(a.arrangement.order.length).toBe(8);
  });
});
