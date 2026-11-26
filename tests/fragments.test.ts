import { describe, expect, it } from 'vitest';
import { getFragments, isCutMode } from '../src/core/fragments';

describe('getFragments', () => {
  it('words: splits on any whitespace and drops empties', () => {
    expect(getFragments('  the  quick\tbrown\n\nfox ', 'words')).toEqual(['the', 'quick', 'brown', 'fox']);
  });

  it('phrases: keeps closing punctuation by default', () => {
    expect(getFragments('one, two; three', 'phrases')).toEqual(['one,', 'two;', 'three']);
  });

  it('lines: splits on newlines, skipping blank lines', () => {
    expect(getFragments('first line\n\n  second line  \nthird', 'lines')).toEqual([
      'first line',
      'second line',
      'third',
    ]);
  });

  it('passes the punctuation setting through', () => {
    expect(getFragments('one, two.', 'words', 'strip')).toEqual(['one', 'two']);
    expect(getFragments('one, two.', 'phrases', 'strip')).toEqual(['one', 'two']);
    expect(getFragments('one, two.', 'lines', 'strip')).toEqual(['one two']);
  });
});

describe('isCutMode', () => {
  it('accepts the four methods and rejects anything else', () => {
    for (const m of ['words', 'phrases', 'lines', 'fold']) expect(isCutMode(m)).toBe(true);
    for (const m of ['Words', 'tzara', '', undefined, 3]) expect(isCutMode(m)).toBe(false);
  });
});
