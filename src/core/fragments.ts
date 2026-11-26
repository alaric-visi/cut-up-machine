import { splitLines, splitPhrases, wordsFor, type Punctuation } from './tokenize';

/** The cut-up methods the machine offers. */
export type CutMode =
  | 'words'
  | 'phrases'
  | 'lines'
  | 'hat'
  | 'permute'
  | 'fold'
  | 'quarters'
  | 'columns'
  | 'erasure'
  | 'markov';

/** The units text can be split into before shuffling. */
export type FragmentMode = 'words' | 'phrases' | 'lines';

export const CUT_MODES: readonly CutMode[] = [
  'words',
  'phrases',
  'lines',
  'hat',
  'permute',
  'fold',
  'quarters',
  'columns',
  'erasure',
  'markov',
];

/** Methods whose result is a shuffle that Re-cut can reshuffle, keeping locked fragments in place. */
export const SHUFFLE_MODES: readonly CutMode[] = ['words', 'phrases', 'lines'];

/** Methods that use the chaos dial (the others are set by the seed alone, or not random at all). */
export const CHAOS_MODES: readonly CutMode[] = ['words', 'phrases', 'lines', 'columns', 'erasure', 'markov'];

/** Methods that draw on the seed. */
export const SEEDED_MODES: readonly CutMode[] = CUT_MODES.filter((m) => m !== 'fold');

export function isCutMode(value: unknown): value is CutMode {
  return typeof value === 'string' && (CUT_MODES as readonly string[]).includes(value);
}

/** Splits `text` into the non-empty fragments a method works with. */
export function getFragments(text: string, mode: FragmentMode, punctuation: Punctuation = 'keep'): string[] {
  switch (mode) {
    case 'words':
      return wordsFor(text, punctuation);
    case 'phrases':
      return splitPhrases(text, punctuation);
    case 'lines':
      return splitLines(text, punctuation);
  }
}
