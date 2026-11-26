import { describe, expect, it } from 'vitest';
import {
  arcPath,
  describeDiagram,
  diagramModel,
  MARGIN_X,
  MAX_ARCS,
  positionX,
  REACH_CIRCLES,
  reachFraction,
} from '../src/core/geometry';

const size = { width: 640, height: 320 };
const model = (order: number[] | null, chaos = 70, extra: { locked?: number[]; mode?: 'words' | 'fold' } = {}) =>
  diagramModel({ order, chaos, locked: extra.locked ?? [], mode: extra.mode ?? 'words' }, size);

describe('positionX', () => {
  it('spreads positions evenly from a to b, and centres a single one', () => {
    expect(positionX(0, 5, 40, 600)).toBe(40);
    expect(positionX(4, 5, 40, 600)).toBe(600);
    expect(positionX(2, 5, 40, 600)).toBe(320);
    expect(positionX(0, 1, 40, 600)).toBe(320);
  });
});

describe('arcPath', () => {
  it('draws from the old place to the new one, as a half-ellipse no taller than allowed', () => {
    expect(arcPath(100, 300, 160, 500)).toBe('M 100 160 A 100 100 0 0 1 300 160');
    expect(arcPath(300, 100, 160, 40)).toBe('M 300 160 A 100 40 0 0 1 100 160');
  });
});

describe('diagramModel', () => {
  it('draws one arc per moved fragment, above for later and below for earlier', () => {
    const m = model([1, 0, 2, 4, 3]); // 1↔0 and 4↔3 swapped, 2 stayed
    expect(m.arcs).toHaveLength(4);
    expect(m.later).toBe(2);
    expect(m.earlier).toBe(2);
    expect(m.stayed).toBe(1);
    const fromZero = m.arcs.find((a) => a.from === 0)!;
    expect(fromZero.to).toBe(1);
    expect(fromZero.later).toBe(true);
  });

  it('has no arcs when nothing moved', () => {
    const m = model([0, 1, 2, 3]);
    expect(m.arcs).toHaveLength(0);
    expect(m.stayed).toBe(4);
  });

  it('measures from rank, so dropped fragments do not look like movement', () => {
    expect(model([0, 2, 5, 9]).arcs).toHaveLength(0);
  });

  it('keeps arcs inside the drawing', () => {
    const order = Array.from({ length: 40 }, (_, i) => 39 - i);
    for (const arc of model(order).arcs) {
      const [, , , , ry] = arc.d.split(' ').filter((t) => t !== 'M' && t !== 'A').map(Number);
      expect(ry).toBeLessThanOrEqual(size.height / 2);
    }
  });

  it('thins out arcs for very long texts', () => {
    const n = 2000;
    const order = Array.from({ length: n }, (_, i) => (i + 1) % n);
    const m = model(order);
    expect(m.arcs.length).toBeLessThanOrEqual(MAX_ARCS);
    expect(m.arcs.length + m.omitted).toBe(n);
    expect(m.ticks).toEqual([]);
  });

  it('marks locked fragments where they sit', () => {
    const m = model([2, 0, 1], 70, { locked: [2] });
    expect(m.locks).toEqual([MARGIN_X]);
  });

  it('draws the reach circles tangent at a, growing with chaos', () => {
    const calm = model(null, 10);
    const wild = model(null, 100);
    expect(calm.reach).toHaveLength(REACH_CIRCLES);
    for (const c of wild.reach) expect(c.cx - c.r).toBeCloseTo(MARGIN_X);
    const largest = (m: typeof calm) => Math.max(...m.reach.map((c) => c.r));
    expect(largest(wild)).toBeGreaterThan(largest(calm));
    expect(largest(wild) * 2).toBeCloseTo(size.width - 2 * MARGIN_X);
  });

  it('fold-in shows a fold line instead of reach circles', () => {
    const m = model([0, 3, 1, 4, 2], 70, { mode: 'fold' });
    expect(m.fold).toBe(size.width / 2);
    expect(m.reach).toEqual([]);
    expect(m.reachLine).toBeNull();
  });
});

describe('reachFraction / describeDiagram', () => {
  it('grows with the square of chaos', () => {
    expect(reachFraction(0)).toBe(0);
    expect(reachFraction(50)).toBe(0.25);
    expect(reachFraction(100)).toBe(1);
  });

  it('describes the picture in words', () => {
    expect(describeDiagram(model([1, 0, 2]), 50, 'words')).toBe(
      '3 fragments: 1 moved later, 1 moved earlier, 1 stayed in place. At chaos 50, a fragment can travel about 25% of the text.',
    );
    expect(describeDiagram(model(null), 100, 'words')).toMatch(/^No cut yet\./);
  });
});
