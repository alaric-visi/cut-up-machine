import { randomInt, type Rng } from '../random';

/**
 * Erasure, after Tom Phillips' A Humument: every word stays in place, and chance blacks out
 * about `chaos`% of them. At least one word always survives.
 *
 * `keep` holds fragments whose state is decided already (locked by the user): true to keep
 * visible, false to keep erased. Those are not redrawn.
 */
export function eraseByChance(
  fragments: readonly number[],
  chaos: number,
  rng: Rng,
  keep: ReadonlyMap<number, boolean> = new Map(),
): number[] {
  const p = Math.min(100, Math.max(0, chaos)) / 100;
  const erased = fragments.filter((f) => (keep.has(f) ? !keep.get(f) : rng() < p));
  if (erased.length === fragments.length && fragments.length > 0) {
    const free = fragments.filter((f) => !keep.has(f));
    const survivor = (free.length > 0 ? free : fragments)[randomInt(free.length || fragments.length, rng)];
    return erased.filter((f) => f !== survivor);
  }
  return erased;
}
