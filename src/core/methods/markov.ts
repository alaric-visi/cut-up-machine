import { randomInt, type Rng } from '../random';

export const MAX_MARKOV_WORDS = 400;

export interface Token {
  word: string;
  source: number;
}

const SEP = '\u0001';
const ENDS_SENTENCE = /[.!?…]["'”’)\]]*$/u;
const keyOf = (tokens: readonly Token[]) => tokens.map((t) => t.word.toLowerCase()).join(SEP);

/**
 * A Markov walk through the text: each next word is drawn from the words that follow the
 * current one (or two) somewhere in the source. It never adds a word that isn't there.
 * `order` 2 keeps longer stretches of the original together; 1 wanders further.
 * Andrey Markov introduced these chains in 1913, counting letters in Pushkin's Eugene Onegin.
 */
export function markovWalk(sequences: readonly Token[][], order: 1 | 2, length: number, rng: Rng): Token[] {
  const table = new Map<string, Token[]>();
  const starts: Token[][] = [];
  for (const seq of sequences) {
    for (let i = 0; i + order <= seq.length; i++) {
      const state = seq.slice(i, i + order);
      if (i === 0 || ENDS_SENTENCE.test(seq[i - 1].word)) starts.push(state);
      if (i + order < seq.length) {
        const key = keyOf(state);
        const next = table.get(key) ?? [];
        next.push(seq[i + order]);
        table.set(key, next);
      }
    }
  }
  if (starts.length === 0) return [];

  const out: Token[] = [];
  let state = starts[randomInt(starts.length, rng)];
  out.push(...state);
  while (out.length < length) {
    const candidates = table.get(keyOf(state));
    if (!candidates || candidates.length === 0) {
      state = starts[randomInt(starts.length, rng)];
      out.push(...state);
      continue;
    }
    const next = candidates[randomInt(candidates.length, rng)];
    out.push(next);
    state = [...state.slice(1), next];
  }
  return out.slice(0, length);
}
