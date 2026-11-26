import { describe, expect, it } from 'vitest';
import {
  arrangementDisplacement,
  arrangementFromText,
  dropAt,
  isArrangement,
  linesOf,
  moveFragment,
  renderArrangement,
  type Arrangement,
} from '../src/core/arrangement';

const words: Arrangement = {
  fragments: ['rub', 'out', 'the', 'word', 'cut', 'lines'],
  order: [3, 0, 5, 1, 4, 2],
  lineLengths: [4, 2],
  joiner: 'space',
};

describe('renderArrangement / linesOf', () => {
  it('lays fragments out in order, line by line', () => {
    expect(linesOf(words)).toEqual([
      [3, 0, 5, 1],
      [4, 2],
    ]);
    expect(renderArrangement(words)).toBe('word rub lines out\ncut the');
  });

  it('joins with slashes when the joiner is slash', () => {
    expect(renderArrangement({ fragments: ['a', 'b', 'c'], order: [2, 0, 1], lineLengths: [3], joiner: 'slash' })).toBe(
      'c / a / b',
    );
  });

  it('joins no-space-script fragments flush', () => {
    expect(renderArrangement({ fragments: ['猫', 'が', 'cat'], order: [0, 1, 2], lineLengths: [3], joiner: 'space' })).toBe(
      '猫が cat',
    );
  });
});

describe('isArrangement', () => {
  it('accepts a consistent arrangement', () => {
    expect(isArrangement(words)).toBe(true);
  });

  it('rejects inconsistent ones', () => {
    expect(isArrangement({ ...words, lineLengths: [4, 3] })).toBe(false); // wrong total
    expect(isArrangement({ ...words, order: [0, 0, 1, 2, 3, 4] })).toBe(false); // repeat
    expect(isArrangement({ ...words, order: [9, 0, 1, 2, 3, 4] })).toBe(false); // out of range
    expect(isArrangement({ ...words, lineLengths: [6, 0] })).toBe(false); // empty line
    expect(isArrangement({ ...words, joiner: 'comma' })).toBe(false);
    expect(isArrangement(null)).toBe(false);
  });
});

describe('arrangementDisplacement', () => {
  it('is 0 in source order, even with gaps from dropped fragments', () => {
    expect(arrangementDisplacement([0, 2, 5])).toBe(0);
  });

  it('measures average travel', () => {
    expect(arrangementDisplacement([5, 2, 0])).toBe(4 / 3); // ranks 2,1,0 at positions 0,1,2
  });
});

describe('moveFragment', () => {
  it('moves forwards and backwards, keeping line lengths', () => {
    expect(moveFragment(words, 0, 3).order).toEqual([0, 5, 1, 3, 4, 2]);
    expect(moveFragment(words, 5, 0).order).toEqual([2, 3, 0, 5, 1, 4]);
    expect(moveFragment(words, 0, 3).lineLengths).toEqual([4, 2]);
  });

  it('returns the same arrangement when nothing moves, and clamps out-of-range positions', () => {
    expect(moveFragment(words, 2, 2)).toBe(words);
    expect(moveFragment(words, 0, 99).order.at(-1)).toBe(3);
  });

  it('does not change the original', () => {
    moveFragment(words, 0, 5);
    expect(words.order).toEqual([3, 0, 5, 1, 4, 2]);
  });
});

describe('dropAt', () => {
  it('removes the fragment and shortens its line', () => {
    const dropped = dropAt(words, 1);
    expect(dropped.order).toEqual([3, 5, 1, 4, 2]);
    expect(dropped.lineLengths).toEqual([3, 2]);
    expect(dropped.fragments).toEqual(words.fragments);
    expect(renderArrangement(dropped)).toBe('word lines out\ncut the');
  });

  it('removes a line that becomes empty', () => {
    const one = { ...words, order: [0, 1, 2], lineLengths: [2, 1] };
    expect(dropAt(one, 2).lineLengths).toEqual([2]);
  });

  it('ignores positions that do not exist', () => {
    expect(dropAt(words, 10)).toBe(words);
    expect(dropAt(words, -1)).toBe(words);
  });
});

describe('arrangementFromText', () => {
  it('keeps the line breaks and splits each line by method', () => {
    const text = 'rub out, the word\n\ncut the lines';
    const asWords = arrangementFromText(text, 'words');
    expect(asWords.lineLengths).toEqual([4, 3]);
    expect(renderArrangement(asWords)).toBe('rub out, the word\ncut the lines');

    expect(arrangementFromText(text, 'phrases').fragments).toEqual(['rub out,', 'the word', 'cut the lines']);
    expect(arrangementFromText(text, 'lines').lineLengths).toEqual([1, 1]);
  });

  it('is in source order', () => {
    const a = arrangementFromText('a b c', 'words');
    expect(a.order).toEqual([0, 1, 2]);
    expect(isArrangement(a)).toBe(true);
  });
});
