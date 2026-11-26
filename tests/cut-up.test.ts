import { describe, expect, it } from 'vitest';
import { dropAt, isArrangement, moveFragment } from '../src/core/arrangement';
import { cutUp, recut, type CutSettings } from '../src/core/cut-up';

const source = 'The word is now a virus. Rub out the word; cut the lines! Listen to my last words, anywhere.';
const bag = (s: string, split: RegExp) =>
  s
    .split(split)
    .map((x) => x.trim())
    .filter(Boolean)
    .sort();

const settings = (overrides: Partial<CutSettings> = {}): CutSettings => ({
  mode: 'words',
  chaos: 70,
  seed: 1,
  punctuation: 'keep',
  ...overrides,
});

describe('cutUp', () => {
  it('returns null when there is nothing to cut', () => {
    expect(cutUp('', settings())).toBeNull();
    expect(cutUp('   \n\t ', settings({ mode: 'lines' }))).toBeNull();
    expect(cutUp('... !!!', settings({ mode: 'phrases' }))).toBeNull();
    expect(cutUp('... !!!', settings({ mode: 'fold', punctuation: 'strip' }))).toBeNull();
  });

  it('always returns a consistent arrangement whose text matches', () => {
    for (const mode of ['words', 'phrases', 'lines', 'fold'] as const) {
      const result = cutUp(source + '\nA second line here.', settings({ mode }))!;
      expect(isArrangement(result.arrangement)).toBe(true);
      expect(result.text.length).toBeGreaterThan(0);
    }
  });

  it('words: keeps every word and breaks the result into lines', () => {
    const result = cutUp(source, settings())!;
    expect(bag(result.text, /\s+/)).toEqual(bag(source, /\s+/));
    expect(result.text).toContain('\n');
  });

  it('phrases: keeps each phrase whole, with its punctuation, on one line', () => {
    const result = cutUp(source, settings({ mode: 'phrases', chaos: 100 }))!;
    expect(result.arrangement.fragments).toContain('Rub out the word;');
    expect(result.arrangement.lineLengths).toEqual([result.arrangement.order.length]);
    for (const phrase of result.arrangement.fragments) expect(result.text).toContain(phrase);
  });

  it('phrases with punctuation stripped are joined with slashes', () => {
    const result = cutUp('one, two, three', settings({ mode: 'phrases', chaos: 0, punctuation: 'strip' }))!;
    expect(result.text).toBe('one / two / three');
  });

  it('lines: one fragment per line', () => {
    const result = cutUp('one\ntwo\nthree\nfour', settings({ mode: 'lines', chaos: 100, seed: 3 }))!;
    expect(result.text.split('\n').sort()).toEqual(['four', 'one', 'three', 'two']);
    expect(result.arrangement.lineLengths).toEqual([1, 1, 1, 1]);
  });

  it('chaos 0 keeps the original order', () => {
    const result = cutUp('a b c d e f g h i j', settings({ chaos: 0 }))!;
    expect(result.text.split(/\s+/)).toEqual('a b c d e f g h i j'.split(' '));
    expect(result.displacement).toBe(0);
  });

  it('fold-in ignores chaos and seed, and keeps its lines', () => {
    const a = cutUp('one two\nthree four\nfive six\nseven eight', settings({ mode: 'fold', chaos: 100, seed: 1 }))!;
    const b = cutUp('one two\nthree four\nfive six\nseven eight', settings({ mode: 'fold', chaos: 0, seed: 999 }))!;
    expect(a.text).toBe('one five two six\nthree seven four eight');
    expect(b).toEqual(a);
  });

  it('is reproducible: the same seed gives the same cut', () => {
    expect(cutUp(source, settings({ seed: 0xabcdef }))).toEqual(cutUp(source, settings({ seed: 0xabcdef })));
  });

  it('different seeds give different cuts', () => {
    expect(cutUp(source, settings({ seed: 1 }))!.text).not.toBe(cutUp(source, settings({ seed: 2 }))!.text);
  });

  it('reports how far fragments moved', () => {
    expect(cutUp(source, settings({ chaos: 100, seed: 4 }))!.displacement).toBeGreaterThan(0);
  });
});

describe('recut', () => {
  const first = cutUp(source, settings({ chaos: 100, seed: 10 }))!.arrangement;

  it('keeps locked fragments exactly where they were', () => {
    const locked = [first.order[0], first.order[5], first.order.at(-1)!];
    for (let seed = 0; seed < 50; seed++) {
      const next = recut(first, settings({ chaos: 100, seed }), locked).arrangement;
      expect(next.order[0]).toBe(first.order[0]);
      expect(next.order[5]).toBe(first.order[5]);
      expect(next.order.at(-1)).toBe(first.order.at(-1));
    }
  });

  it('keeps the line breaks in words mode when something is locked, so locked words stay put on screen', () => {
    const next = recut(first, settings({ seed: 77 }), [first.order[2]]).arrangement;
    expect(next.lineLengths).toEqual(first.lineLengths);
  });

  it('draws new line breaks when nothing is locked', () => {
    const differs = Array.from({ length: 20 }, (_, seed) => recut(first, settings({ seed }), []).arrangement.lineLengths).some(
      (l) => JSON.stringify(l) !== JSON.stringify(first.lineLengths),
    );
    expect(differs).toBe(true);
  });

  it('leaves dropped fragments out', () => {
    const dropped = dropAt(dropAt(first, 0), 0);
    const gone = first.order.slice(0, 2);
    const next = recut(dropped, settings({ seed: 5 })).arrangement;
    expect(next.order).toHaveLength(first.order.length - 2);
    for (const f of gone) expect(next.order).not.toContain(f);
    expect(isArrangement(next)).toBe(true);
  });

  it('reshuffles from source order, so chaos 0 restores the unlocked fragments to source order', () => {
    const moved = moveFragment(first, 0, 3);
    const next = recut(moved, settings({ chaos: 0 })).arrangement;
    expect(next.order).toEqual([...first.order].sort((a, b) => a - b));
  });

  it('with everything locked, nothing changes', () => {
    const next = recut(first, settings({ seed: 3 }), first.order).arrangement;
    expect(next.order).toEqual(first.order);
  });

  it('is reproducible', () => {
    const locked = [first.order[1]];
    expect(recut(first, settings({ seed: 9 }), locked)).toEqual(recut(first, settings({ seed: 9 }), locked));
  });

  it('ignores locks on fragments that are no longer present', () => {
    const dropped = dropAt(first, 0);
    expect(() => recut(dropped, settings({ seed: 1 }), [first.order[0]])).not.toThrow();
  });
});
