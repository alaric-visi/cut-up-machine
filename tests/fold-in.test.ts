import { describe, expect, it } from 'vitest';
import { foldIn, interleave } from '../src/core/fold-in';

describe('interleave', () => {
  it('alternates and then appends the remainder', () => {
    expect(interleave<number | string>([1, 2, 3], ['a'])).toEqual([1, 'a', 2, 3]);
    expect(interleave([], ['x', 'y'])).toEqual(['x', 'y']);
  });
});

describe('foldIn', () => {
  it('single line: interleaves the first half of the words with the second half', () => {
    expect(foldIn('a b c d e').text).toBe('a d b e c');
  });

  it('several lines: merges line i of the top half with line i of the bottom half', () => {
    const text = ['one two', 'three four', 'five six', 'seven eight'].join('\n');
    expect(foldIn(text).text).toBe('one five two six\nthree seven four eight');
  });

  it('odd number of lines: the top half takes the extra line', () => {
    expect(foldIn(['a b', 'c d', 'e f'].join('\n')).text).toBe('a e b f\nc d');
  });

  it('ignores blank lines', () => {
    expect(foldIn('a b\n\n\nc d').text).toBe('a c b d');
  });

  it('keeps every word exactly once', () => {
    const text = 'I am the word\nthe word is a virus\nrub out the word\ncut word lines';
    const words = (s: string) => s.split(/\s+/).filter(Boolean).sort();
    expect(words(foldIn(text).text)).toEqual(words(text));
  });

  it('reports the order it produced, so it can be measured', () => {
    const fold = foldIn('a b c d e');
    expect(fold.words).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(fold.order).toEqual([0, 3, 1, 4, 2]);
    expect(fold.order.map((i) => fold.words[i]).join(' ')).toBe(fold.text);
  });

  it('can strip punctuation', () => {
    expect(foldIn('a, b. c! d?', 'strip').text).toBe('a c b d');
  });
});

describe('foldIn line lengths', () => {
  it('reports words per line', () => {
    expect(foldIn('a b c d e').lineLengths).toEqual([5]);
    expect(foldIn(['a b', 'c d', 'e f'].join('\n')).lineLengths).toEqual([4, 2]);
    expect(foldIn('').lineLengths).toEqual([]);
  });
});
