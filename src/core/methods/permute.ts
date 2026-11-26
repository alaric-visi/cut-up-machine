import type { Rng } from '../random';
import { shuffleOrder } from '../shuffle';

export const MAX_PERMUTE_WORDS = 7;
export const MAX_PERMUTE_LINES = 120;

function allPermutations(n: number): number[][] {
  const out: number[][] = [];
  const walk = (rest: number[], acc: number[]) => {
    if (rest.length === 0) return void out.push(acc);
    rest.forEach((x, i) => walk([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, x]));
  };
  walk(
    Array.from({ length: n }, (_, i) => i),
    [],
  );
  return out;
}

const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

/**
 * Brion Gysin's permutation poems: a short phrase, said in every order, one order per line.
 * Up to five words, every ordering is listed (at most 120 lines); for six or seven words, 120
 * orderings are drawn by the seed. Lines are in systematic order, and repeated lines (from
 * repeated words, as in "I AM THAT I AM") appear once.
 */
export function permutationLines(words: readonly string[], rng: Rng): string[][] {
  const n = Math.min(words.length, MAX_PERMUTE_WORDS);
  let orders: number[][];
  if (n <= 5) {
    orders = allPermutations(n);
  } else {
    const seen = new Map<string, number[]>();
    for (let attempt = 0; seen.size < MAX_PERMUTE_LINES && attempt < MAX_PERMUTE_LINES * 20; attempt++) {
      const order = shuffleOrder(n, 100, rng);
      seen.set(order.join(','), order);
    }
    orders = [...seen.values()].sort(compare);
  }
  const lines = new Map<string, string[]>();
  for (const order of orders) {
    const line = order.map((i) => words[i]);
    const key = line.join(' ');
    if (!lines.has(key)) lines.set(key, line);
  }
  return [...lines.values()].slice(0, MAX_PERMUTE_LINES);
}
