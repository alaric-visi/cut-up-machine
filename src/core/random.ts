/** A source of randomness returning a float in [0, 1), the same contract as Math.random. */
export type Rng = () => number;

export const defaultRng: Rng = Math.random;

/** Seeds are 24-bit integers, shown as six hex digits (e.g. 4F2A9C). */
export const SEED_MAX = 0x1000000;

/** Integer in [0, max). */
export function randomInt(max: number, rng: Rng = defaultRng): number {
  return Math.floor(rng() * max);
}

/** Integer in [min, max], both inclusive. */
export function randomBetween(min: number, max: number, rng: Rng = defaultRng): number {
  return min + randomInt(max - min + 1, rng);
}

/**
 * Seeded generator (mulberry32). The same seed always gives the same sequence,
 * which makes cuts reproducible: the basis for shareable links and for tests.
 */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh random seed. */
export function createSeed(rng: Rng = defaultRng): number {
  return randomInt(SEED_MAX, rng);
}

export function formatSeed(seed: number): string {
  return (seed >>> 0).toString(16).toUpperCase().padStart(6, '0');
}

/** Parses a seed typed or pasted by a person ("4f2a9c", "#4F2A9C"). Returns null if it isn't one. */
export function parseSeed(text: string): number | null {
  const match = /^#?([0-9a-f]{1,6})$/i.exec(text.trim());
  return match ? parseInt(match[1], 16) : null;
}
