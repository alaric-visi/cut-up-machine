import type { Rng } from '../random';

export const COLUMN_WIDTH = 5;

/**
 * Sets texts side by side as narrow newspaper columns and reads straight across them.
 * Chaos slides each column after the first out of line by up to half its length (it wraps
 * round), like a page pasted up crooked.
 *
 * `columns` holds, for each column, its lines as fragment indices.
 */
export function columnsCut(columns: readonly number[][][], chaos: number, rng: Rng): { order: number[]; lineLengths: number[] } {
  const p = Math.min(100, Math.max(0, chaos)) / 100;
  const offsets = columns.map((col, k) => (k === 0 || col.length === 0 ? 0 : Math.floor(rng() * p * (col.length / 2 + 1))));
  const rows = Math.max(0, ...columns.map((c) => c.length));
  const order: number[] = [];
  const lineLengths: number[] = [];
  for (let i = 0; i < rows; i++) {
    const line = columns.flatMap((col, k) => (i < col.length ? col[(i + offsets[k]) % col.length] : []));
    if (line.length === 0) continue;
    order.push(...line);
    lineLengths.push(line.length);
  }
  return { order, lineLengths };
}
