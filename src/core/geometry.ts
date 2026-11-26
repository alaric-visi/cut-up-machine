import { SHUFFLE_MODES, type CutMode } from './fragments';

/**
 * Geometry for the cut diagram, as plain numbers: no DOM, so it can be tested.
 *
 * Every fragment sits on a horizontal axis, from **a** (start of the text) to **b** (end).
 * A fragment that moved is drawn as an arc from its old place to its new one: above the axis
 * if it moved later in the text, below if it moved earlier. The bigger the arc, the further it
 * travelled.
 *
 * Behind the arcs, a family of circles tangent at **a** shows the chaos dial's reach: how far
 * a fragment *may* travel at this setting (see shuffle.ts, where reach grows with p²).
 */

export interface DiagramInput {
  /** The arrangement's order (fragment indices in reading order), or null before the first cut. */
  order: readonly number[] | null;
  locked: readonly number[];
  mode: CutMode;
  /** 0–100. */
  chaos: number;
  /** Fragments blacked out by an erasure. */
  erased?: readonly number[];
}

export interface DiagramSize {
  width: number;
  height: number;
}

export interface Arc {
  /** Old and new positions (old = rank in source order). */
  from: number;
  to: number;
  /** SVG path from the old place to the new one. */
  d: string;
  later: boolean;
}

export interface Circle {
  cx: number;
  cy: number;
  r: number;
}

export interface DiagramModel extends DiagramSize {
  axisY: number;
  /** x of a (start) and b (end). */
  x0: number;
  x1: number;
  count: number;
  arcs: Arc[];
  /** Arcs left out to keep very long texts drawable. */
  omitted: number;
  ticks: number[];
  /** x of locked fragments. */
  locks: number[];
  reach: Circle[];
  /** A radius of the largest reach circle, drawn and labelled like a dimension line. */
  reachLine: { x1: number; y1: number; x2: number; y2: number } | null;
  /** x of the fold line (fold-in), or of the cut down the middle (quarters). */
  fold: number | null;
  /** x of erased fragments (erasure only). */
  erasedAt: number[];
  later: number;
  earlier: number;
  stayed: number;
}

export const MARGIN_X = 40;
export const MARGIN_Y = 18;
export const REACH_CIRCLES = 9;
export const MAX_ARCS = 600;
export const MAX_TICKS = 160;

/** Where position i of n sits on the axis. */
export function positionX(i: number, n: number, x0: number, x1: number): number {
  return n <= 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (n - 1);
}

/** An elliptical arc between two points on the axis: above when moving right, below when moving left. */
export function arcPath(xFrom: number, xTo: number, y: number, maxRise: number): string {
  const rx = Math.abs(xTo - xFrom) / 2;
  const ry = Math.min(rx, maxRise);
  // With sweep-flag 1 the arc runs clockwise on screen: over the top going right, underneath going left.
  return `M ${round(xFrom)} ${round(y)} A ${round(rx)} ${round(ry)} 0 0 1 ${round(xTo)} ${round(y)}`;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * The chaos the reach circles stand for, or null when the method doesn't shuffle by
 * displacement: the shuffles use the dial, and Tzara's hat is always pure chance.
 */
export function reachChaos(mode: CutMode, chaos: number): number | null {
  if (SHUFFLE_MODES.includes(mode)) return chaos;
  return mode === 'hat' ? 100 : null;
}

/** The fraction of the text a fragment can travel at this chaos (the displacement model's reach, p²). */
export function reachFraction(chaos: number): number {
  const p = Math.min(100, Math.max(0, chaos)) / 100;
  return p * p;
}

export function diagramModel(input: DiagramInput, size: DiagramSize): DiagramModel {
  const width = Math.max(size.width, 120);
  const height = Math.max(size.height, 80);
  const axisY = height / 2;
  const x0 = MARGIN_X;
  const x1 = width - MARGIN_X;
  const length = x1 - x0;
  const maxRise = axisY - MARGIN_Y;

  const order = input.order ?? [];
  const n = order.length;
  const x = (i: number) => positionX(i, n, x0, x1);

  // Old position = rank among the fragments present, so dropped fragments don't count as movement.
  const rank = new Map([...order].sort((p, q) => p - q).map((f, r) => [f, r]));
  const moves: Arc[] = [];
  let later = 0;
  let earlier = 0;
  order.forEach((f, to) => {
    const from = rank.get(f)!;
    if (from === to) return;
    if (to > from) later++;
    else earlier++;
    moves.push({ from, to, later: to > from, d: arcPath(x(from), x(to), axisY, maxRise) });
  });
  const step = Math.ceil(moves.length / MAX_ARCS);
  const arcs = step > 1 ? moves.filter((_, i) => i % step === 0) : moves;

  const reachAt = reachChaos(input.mode, input.chaos);
  const reach: Circle[] = [];
  let reachLine: DiagramModel['reachLine'] = null;
  if (reachAt !== null) {
    const maxDiameter = Math.max(24, reachFraction(reachAt) * length);
    for (let k = 1; k <= REACH_CIRCLES; k++) {
      const r = (maxDiameter * Math.pow(k / REACH_CIRCLES, 1.6)) / 2;
      reach.push({ cx: x0 + r, cy: axisY, r });
    }
    const outer = reach[reach.length - 1];
    const angle = (-28 * Math.PI) / 180;
    reachLine = {
      x1: outer.cx,
      y1: axisY,
      x2: outer.cx + outer.r * Math.cos(angle),
      y2: axisY + outer.r * Math.sin(angle),
    };
  }

  const lockedSet = new Set(input.locked);
  const erasedSet = new Set(input.erased ?? []);
  return {
    width,
    height,
    axisY,
    x0,
    x1,
    count: n,
    arcs,
    omitted: moves.length - arcs.length,
    ticks: n > 0 && n <= MAX_TICKS ? order.map((_, i) => x(i)) : [],
    locks: order.flatMap((f, i) => (lockedSet.has(f) ? [x(i)] : [])),
    reach,
    reachLine,
    fold: input.mode === 'fold' || input.mode === 'quarters' ? x0 + length / 2 : null,
    erasedAt: order.flatMap((f, i) => (erasedSet.has(f) ? [x(i)] : [])),
    later,
    earlier,
    stayed: n - later - earlier,
  };
}

/** What the method does to positions, for the diagram's description. */
function methodSentence(mode: CutMode, chaos: number): string {
  const reachAt = reachChaos(mode, chaos);
  if (reachAt !== null) {
    return mode === 'hat'
      ? 'Out of the hat, any word can land anywhere.'
      : `At chaos ${chaos}, a fragment can travel about ${Math.round(reachFraction(reachAt) * 100)}% of the text.`;
  }
  switch (mode) {
    case 'fold':
      return 'Fold-in folds the text down the middle.';
    case 'quarters':
      return 'The page is cut down the middle and across the middle.';
    case 'columns':
      return 'The columns are read straight across.';
    case 'erasure':
      return 'Every word stays in place; some are blacked out.';
    case 'permute':
      return 'Each line is one ordering of the same words.';
    default:
      return 'The walk goes from word to word, in order.';
  }
}

/** One sentence for screen readers, describing what the diagram shows. */
export function describeDiagram(model: DiagramModel, chaos: number, mode: CutMode): string {
  const how = methodSentence(mode, chaos);
  if (model.count === 0) return `No cut yet. ${how}`;
  if (mode === 'erasure') return `${model.count} words, ${model.erasedAt.length} erased. ${how}`;
  return (
    `${model.count} fragments: ${model.later} moved later, ${model.earlier} moved earlier, ` +
    `${model.stayed} stayed in place. ${how}`
  );
}
