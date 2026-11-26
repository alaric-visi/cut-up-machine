/** Whether punctuation stays attached to fragments or is removed. */
export type Punctuation = 'keep' | 'strip';

/** Scripts written without spaces between words. Text in these is split with Intl.Segmenter. */
const NO_SPACE_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Characters that sit flush against no-space-script words: the scripts above plus CJK punctuation. */
const FLUSH = new RegExp(`${NO_SPACE_SCRIPT.source}|[\\u3000-\\u303f\\uff00-\\uffef]`, 'u');

const OPENING_PUNCTUATION = /^[\p{Ps}\p{Pi}]+$/u;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const PUNCTUATION = /\p{P}/u;
/** Kept by stripPunctuation when they sit between letters: don't, rock’n’roll, well-known. */
const INNER_PUNCTUATION = new Set(["'", '’', '-', '‐']);

let segmenter: Intl.Segmenter | undefined;

/** Splits a run of no-space-script text into words, attaching punctuation to its neighbour. */
function segmentWords(chunk: string): string[] {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
  const words: string[] = [];
  let prefix = '';
  for (const { segment, isWordLike } of segmenter.segment(chunk)) {
    if (isWordLike) {
      words.push(prefix + segment);
      prefix = '';
    } else if (words.length === 0 || OPENING_PUNCTUATION.test(segment)) {
      prefix += segment;
    } else {
      words[words.length - 1] += segment;
    }
  }
  if (prefix) {
    if (words.length > 0) words[words.length - 1] += prefix;
    else words.push(prefix);
  }
  return words;
}

/**
 * Words, with punctuation attached ("virus." stays one word).
 * Text in scripts without spaces (Japanese, Chinese, Thai…) is split into real words.
 */
export function splitWords(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((chunk) => chunk.length > 0)
    .flatMap((chunk) => (NO_SPACE_SCRIPT.test(chunk) ? segmentWords(chunk) : [chunk]));
}

/** Whether two adjacent words need a space between them (not between words of no-space scripts). */
export function needsSpace(previous: string, next: string): boolean {
  if (!previous || !next) return false;
  const last = Array.from(previous).at(-1)!;
  const first = String.fromCodePoint(next.codePointAt(0)!);
  return !(FLUSH.test(last) && FLUSH.test(first));
}

/** Joins words with spaces, except between words of scripts that don't use them. */
export function joinWords(words: readonly string[]): string {
  let out = '';
  let previous = '';
  for (const word of words) {
    if (!word) continue;
    if (needsSpace(previous, word)) out += ' ';
    out += word;
    previous = word;
  }
  return out;
}

/** Punctuation that separates words, so stripping it leaves a space ("stop—go" → "stop go"). */
const SEPARATING_PUNCTUATION = /[—–…]/gu;

/** Removes punctuation, keeping apostrophes and hyphens inside words. Dashes and ellipses become spaces. */
export function stripPunctuation(text: string): string {
  const chars = Array.from(text.replace(SEPARATING_PUNCTUATION, ' '));
  return chars
    .filter((ch, i) => {
      if (!PUNCTUATION.test(ch)) return true;
      return (
        INNER_PUNCTUATION.has(ch) &&
        LETTER_OR_DIGIT.test(chars[i - 1] ?? '') &&
        LETTER_OR_DIGIT.test(chars[i + 1] ?? '')
      );
    })
    .join('');
}

const collapse = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Phrase boundaries: , . ; : ! ? … and em dashes (runs of them count as one, and closing
 * quotes or brackets stay with the phrase), plus a spaced en dash ( – ).
 * A full stop or comma between digits (3.5, 1,000) is not a boundary.
 */
const PHRASE_BOUNDARY = /((?:(?<!\d)[.,]|[.,](?!\d)|[;:!?…]|—)+["'”’»)\]]*|\s+–\s+)/u;

/**
 * Phrases. With `keep`, each phrase ends with the punctuation that closed it ("listen,");
 * with `strip`, phrases carry no punctuation at all.
 */
export function splitPhrases(text: string, punctuation: Punctuation = 'keep'): string[] {
  const parts = text.split(PHRASE_BOUNDARY);
  const phrases: string[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const body = collapse(parts[i]);
    if (!body) continue;
    if (punctuation === 'strip') {
      const stripped = collapse(stripPunctuation(body));
      if (stripped) phrases.push(stripped);
      continue;
    }
    const delimiter = (parts[i + 1] ?? '').trim();
    const spaced = delimiter.startsWith('—') || delimiter.startsWith('–');
    phrases.push(delimiter ? `${body}${spaced ? ' ' : ''}${delimiter}` : body);
  }
  return phrases;
}

/** Non-blank lines, trimmed. With `strip`, punctuation is removed from each. */
export function splitLines(text: string, punctuation: Punctuation = 'keep'): string[] {
  return text
    .split(/[\r\n]+/)
    .map((line) => (punctuation === 'strip' ? collapse(stripPunctuation(line)) : line.trim()))
    .filter((line) => line.length > 0);
}

export interface SourceCounts {
  words: number;
  phrases: number;
  lines: number;
}

/** How many words, phrases and lines a text holds: shown under the text box. */
export function countSource(text: string): SourceCounts {
  return { words: splitWords(text).length, phrases: splitPhrases(text).length, lines: splitLines(text).length };
}

/** Words for cutting, honouring the punctuation setting. */
export function wordsFor(text: string, punctuation: Punctuation = 'keep'): string[] {
  const words = splitWords(text);
  if (punctuation === 'keep') return words;
  // Stripping can split a word in two ("stop—go"), so split again on whitespace.
  return words.flatMap((w) => stripPunctuation(w).split(/\s+/)).filter((w) => w.length > 0);
}
