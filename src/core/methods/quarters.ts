import { randomInt, type Rng } from '../random';
import { halves } from './layout-text';

/** Every way to arrange four quarters except leaving them where they were. */
const REARRANGEMENTS: number[][] = (() => {
  const out: number[][] = [];
  const permute = (rest: number[], acc: number[]) => {
    if (rest.length === 0) {
      if (acc.some((q, i) => q !== i)) out.push(acc);
      return;
    }
    rest.forEach((q, i) => permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, q]));
  };
  permute([0, 1, 2, 3], []);
  return out;
})();

/**
 * Burroughs' page cut: "cut down the middle and across the middle", giving four sections,
 * then put the sections back in a new order (chosen by the seed) and read the page again.
 *
 * Quarters are numbered 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right.
 * Returns the new reading order and its line lengths, plus the rearrangement used.
 */
export function quartersCut(lines: readonly number[][], rng: Rng): { order: number[]; lineLengths: number[]; layout: number[] } {
  const topCount = Math.ceil(lines.length / 2);
  const top = lines.slice(0, topCount).map(halves);
  const bottom = lines.slice(topCount).map(halves);
  const quarters = [top.map((h) => h[0]), top.map((h) => h[1]), bottom.map((h) => h[0]), bottom.map((h) => h[1])];

  const layout = REARRANGEMENTS[randomInt(REARRANGEMENTS.length, rng)];
  const placed = layout.map((q) => quarters[q]);

  const order: number[] = [];
  const lineLengths: number[] = [];
  for (const row of [0, 1]) {
    const left = placed[row * 2];
    const right = placed[row * 2 + 1];
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const line = [...(left[i] ?? []), ...(right[i] ?? [])];
      if (line.length === 0) continue;
      order.push(...line);
      lineLengths.push(line.length);
    }
  }
  return { order, lineLengths, layout };
}
