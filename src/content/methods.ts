import type { CutMode } from '../core/fragments';

/** What each method does, and where it comes from. Shown under the method buttons. */
export const METHOD_NOTES: Record<CutMode, string> = {
  words:
    'Cuts between every word and shuffles them into lines. Chaos sets how far words travel; at 100 any word can land anywhere.',
  phrases:
    'Cuts at the punctuation and shuffles whole phrases, the scale Burroughs worked at in his cut-up novels of the early 1960s.',
  lines: 'Keeps every line whole and shuffles their order, like a deck of cards.',
  hat: 'Tzara’s recipe for a Dadaist poem (1920): cut out every word, put them in a hat, shake gently and copy them out in the order they leave the bag. Draw one word at a time, or the rest at once.',
  permute:
    'Every ordering of the first line, after Brion Gysin’s permutation poems (“I am that I am”, 1960). Up to five words gives every permutation; six or seven, a sample of 120.',
  fold: 'Folds a page down the middle and reads across the fold, after Burroughs’ fold-in. With two texts, the left half of A’s lines meets the right half of B’s. Chaos and seed don’t apply.',
  quarters:
    'Burroughs’ first instruction: cut the page down the middle and across the middle, rearrange the four sections and read across. Prose is set in lines first.',
  columns:
    'Sets texts side by side in narrow columns and reads straight across, the way Burroughs read newspaper columns. Chaos slides the columns out of line. One text is split into two.',
  erasure:
    'Blacks out words and leaves the rest where they stand, after Tom Phillips’ A Humument (from 1970). Chaos sets how much goes; click a word to erase it or bring it back.',
  markov:
    'A random walk from word to word, each step taken from what follows in the text, after Markov’s 1913 count of letters in Eugene Onegin. Low chaos follows pairs of words, so more of the source survives.',
};
