import { defaultRng, randomInt, type Rng } from './random';

/**
 * A rearrangement of n items: `order[newPosition] = originalIndex`.
 *
 * Chaos (0–100) works as a dial, using a displacement model:
 * - each item moves with probability p = chaos / 100;
 * - a moving item is nudged by up to `reach` places, where reach grows with p², so low
 *   chaos gives local drift (neighbours trade places) and high chaos lets words travel
 *   across the whole text;
 * - at 100 it is a uniform Fisher–Yates shuffle.
 *
 * Replaces the original random pair swaps, which teleported words across the text even
 * at low chaos, so 10 did not feel like "slightly disturbed".
 */
export function shuffleOrder(n: number, chaos: number, rng: Rng = defaultRng): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const c = Math.min(100, Math.max(0, chaos));
  if (n < 2 || c === 0) return order;

  if (c === 100) {
    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(i + 1, rng);
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  const p = c / 100;
  const reach = 1 + (n - 1) * p * p;
  const keys = order.map((i) => (rng() < p ? i + (rng() * 2 - 1) * reach : i));
  return order.sort((a, b) => keys[a] - keys[b] || a - b);
}

/** Applies `shuffleOrder` to a copy of `items`. */
export function shuffle<T>(items: readonly T[], chaos: number, rng: Rng = defaultRng): T[] {
  return shuffleOrder(items.length, chaos, rng).map((i) => items[i]);
}

/** How far fragments travelled: the mean of |new position − original position|. 0 for an untouched order. */
export function meanDisplacement(order: readonly number[]): number {
  if (order.length === 0) return 0;
  let total = 0;
  order.forEach((original, position) => (total += Math.abs(position - original)));
  return total / order.length;
}
