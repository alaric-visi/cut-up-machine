import { describe, expect, it } from 'vitest';
import {
  countSource,
  joinWords,
  needsSpace,
  splitLines,
  splitPhrases,
  splitWords,
  stripPunctuation,
  wordsFor,
} from '../src/core/tokenize';

describe('splitWords', () => {
  it('splits on whitespace and keeps punctuation attached', () => {
    expect(splitWords('  the word,  is\ta\n\nvirus. ')).toEqual(['the', 'word,', 'is', 'a', 'virus.']);
  });

  it('keeps hyphenated words and contractions whole', () => {
    expect(splitWords("don't over-think it")).toEqual(["don't", 'over-think', 'it']);
  });

  it('splits Japanese into words and attaches punctuation', () => {
    const words = splitWords('私は猫が好きです。');
    expect(words.length).toBeGreaterThan(2);
    expect(words.join('')).toBe('私は猫が好きです。');
    expect(words.at(-1)!.endsWith('。')).toBe(true);
  });

  it('splits Chinese into more than one word', () => {
    const words = splitWords('我们今天去公园散步');
    expect(words.length).toBeGreaterThan(1);
    expect(words.join('')).toBe('我们今天去公园散步');
  });

  it('attaches opening brackets to the following word', () => {
    const words = splitWords('彼は「こんにちは」と言った');
    expect(words.some((w) => w.startsWith('「'))).toBe(true);
    expect(words.join('')).toBe('彼は「こんにちは」と言った');
  });
});

describe('joinWords', () => {
  it('uses spaces between space-separated words', () => {
    expect(joinWords(['rub', 'out', 'the', 'word'])).toBe('rub out the word');
  });

  it('joins no-space-script words flush, but spaces them from Latin words', () => {
    expect(joinWords(['猫', 'が', '好き'])).toBe('猫が好き');
    expect(joinWords(['猫', 'cat', '好き。'])).toBe('猫 cat 好き。');
  });

  it('skips empty strings', () => {
    expect(joinWords(['a', '', 'b'])).toBe('a b');
  });
});

describe('stripPunctuation', () => {
  it('removes punctuation but keeps apostrophes and hyphens inside words', () => {
    expect(stripPunctuation('“Don’t stop,” she said well-known!')).toBe('Don’t stop she said well-known');
  });

  it('turns dashes and ellipses into spaces so words are not glued together', () => {
    expect(stripPunctuation('stop—go wait…what')).toBe('stop go wait what');
  });

  it('removes apostrophes and hyphens that are not inside a word', () => {
    expect(stripPunctuation("'quoted' - dash")).toBe('quoted  dash');
  });
});

describe('splitPhrases', () => {
  const text = 'Rub out the word. Cut the lines — listen, then! Why?';

  it('keep: each phrase ends with the punctuation that closed it', () => {
    expect(splitPhrases(text)).toEqual(['Rub out the word.', 'Cut the lines —', 'listen,', 'then!', 'Why?']);
  });

  it('strip: phrases carry no punctuation', () => {
    expect(splitPhrases(text, 'strip')).toEqual(['Rub out the word', 'Cut the lines', 'listen', 'then', 'Why']);
  });

  it('treats ellipses, colons and runs of punctuation as one boundary', () => {
    expect(splitPhrases('Wait… what?! Here: now')).toEqual(['Wait…', 'what?!', 'Here:', 'now']);
  });

  it('does not split numbers like 3.5 or 1,000', () => {
    expect(splitPhrases('It cost 3.5 million, or 1,000 words.')).toEqual(['It cost 3.5 million,', 'or 1,000 words.']);
  });

  it('keeps closing quotes with their phrase', () => {
    expect(splitPhrases('He said “go.” Then he left.')).toEqual(['He said “go.”', 'Then he left.']);
  });

  it('splits on a spaced en dash but not on a range', () => {
    expect(splitPhrases('London – Paris in 1990–2000')).toEqual(['London –', 'Paris in 1990–2000']);
  });

  it('collapses line breaks inside a phrase', () => {
    expect(splitPhrases('across\nthe line, done')).toEqual(['across the line,', 'done']);
  });

  it('returns nothing for punctuation-only text', () => {
    expect(splitPhrases('... !!! ,,,')).toEqual([]);
  });
});

describe('splitLines', () => {
  it('returns trimmed non-blank lines, including Windows line endings', () => {
    expect(splitLines('first line\r\n\r\n  second line  \nthird')).toEqual(['first line', 'second line', 'third']);
  });

  it('strip: removes punctuation from each line and drops lines left empty', () => {
    expect(splitLines('Hello, world!\n...\nBye.', 'strip')).toEqual(['Hello world', 'Bye']);
  });
});

describe('wordsFor', () => {
  it('strip: removes punctuation from words and drops words left empty', () => {
    expect(wordsFor('virus. — word, end', 'strip')).toEqual(['virus', 'word', 'end']);
  });

  it('strip: splits words joined by a dash', () => {
    expect(wordsFor('Don’t—stop', 'strip')).toEqual(['Don’t', 'stop']);
    expect(wordsFor('Don’t—stop', 'keep')).toEqual(['Don’t—stop']);
  });
});

describe('countSource', () => {
  it('counts words, phrases and lines', () => {
    expect(countSource('Rub out the word, cut the lines.\nListen!')).toEqual({ words: 8, phrases: 3, lines: 2 });
    expect(countSource('')).toEqual({ words: 0, phrases: 0, lines: 0 });
  });
});

describe('needsSpace', () => {
  it('is false between no-space-script words and true otherwise', () => {
    expect(needsSpace('猫', 'が')).toBe(false);
    expect(needsSpace('cat', 'dog')).toBe(true);
    expect(needsSpace('', 'dog')).toBe(false);
  });
});
