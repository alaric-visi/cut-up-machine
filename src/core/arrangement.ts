import type { CutMode } from './fragments';
import { needsSpace, splitLines, splitPhrases, splitWords } from './tokenize';

/** How fragments on the same line are joined: by spaces (or flush, for no-space scripts), or by " / ". */
export type Joiner = 'space' | 'slash';

/**
 * A cut, as data: which fragments, in what order, broken into which lines.
 * Keeping the structure (rather than only the text) is what lets fragments be
 * locked, dropped, moved and re-cut.
 */
export interface Arrangement {
  /** Every fragment of the source, in source order. Dropped fragments stay here; they are just absent from `order`. */
  fragments: string[];
  /** Indices into `fragments`, in reading order. */
  order: number[];
  /** How many fragments each line holds. Always sums to `order.length`. */
  lineLengths: number[];
  joiner: Joiner;
  /** Which source each fragment came from (parallel to `fragments`), when there is more than one. */
  sources?: number[];
  /** Fragments blacked out in an erasure: still in place, but not part of the text. */
  erased?: number[];
  /** A blank line after every n lines. */
  stanza?: number;
}

/** True when an object has the shape of an Arrangement and its parts agree with each other. */
export function isArrangement(value: unknown): value is Arrangement {
  if (typeof value !== 'object' || value === null) return false;
  const a = value as Record<string, unknown>;
  if (!Array.isArray(a.fragments) || !a.fragments.every((f) => typeof f === 'string')) return false;
  if (!Array.isArray(a.order) || !Array.isArray(a.lineLengths)) return false;
  if (a.joiner !== 'space' && a.joiner !== 'slash') return false;
  const n = a.fragments.length;
  const order = a.order as unknown[];
  if (!order.every((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n)) return false;
  if (new Set(order).size !== order.length) return false;
  const lengths = a.lineLengths as unknown[];
  if (!lengths.every((l) => Number.isInteger(l) && (l as number) > 0)) return false;
  if ((lengths as number[]).reduce((sum, l) => sum + l, 0) !== order.length) return false;
  const isIndexList = (v: unknown, below: number) =>
    Array.isArray(v) && v.every((i) => Number.isInteger(i) && i >= 0 && i < below);
  if (a.sources !== undefined && !(isIndexList(a.sources, 4) && (a.sources as unknown[]).length === n)) return false;
  if (a.erased !== undefined && !isIndexList(a.erased, n)) return false;
  if (a.stanza !== undefined && !(Number.isInteger(a.stanza) && (a.stanza as number) >= 0)) return false;
  return true;
}

/** The text that goes between two neighbouring fragments on a line. */
export function separator(previous: string, next: string, joiner: Joiner): string {
  if (joiner === 'slash') return ' / ';
  return needsSpace(previous, next) ? ' ' : '';
}

/** The fragment indices on each line, in reading order. */
export function linesOf(a: Arrangement): number[][] {
  const lines: number[][] = [];
  let i = 0;
  for (const length of a.lineLengths) {
    lines.push(a.order.slice(i, i + length));
    i += length;
  }
  return lines;
}

/**
 * The arrangement as plain text. Erased fragments are left out (lines left empty by an
 * erasure disappear), and a blank line separates stanzas.
 */
export function renderArrangement(a: Arrangement): string {
  const erased = new Set(a.erased ?? []);
  const lines = linesOf(a)
    .map((line) => line.filter((f) => !erased.has(f)))
    .filter((line) => line.length > 0)
    .map((line) =>
      line
        .map((f, k) => (k === 0 ? '' : separator(a.fragments[line[k - 1]], a.fragments[f], a.joiner)) + a.fragments[f])
        .join(''),
    );
  if (!a.stanza) return lines.join('\n');
  return lines.map((line, i) => (i > 0 && i % a.stanza! === 0 ? '\n' : '') + line).join('\n');
}

/** True when a blank stanza break comes before line `index` (counting all lines). */
export function stanzaBreakBefore(a: Arrangement, index: number): boolean {
  return !!a.stanza && index > 0 && index % a.stanza === 0;
}

/** Erases or restores one fragment. */
export function toggleErased(a: Arrangement, fragment: number): Arrangement {
  const erased = new Set(a.erased ?? []);
  if (erased.has(fragment)) erased.delete(fragment);
  else erased.add(fragment);
  return { ...a, erased: [...erased].sort((x, y) => x - y) };
}

/**
 * Adds one fragment at the end, for Tzara's hat. A line grows until it reaches its planned
 * length (`planned[line]`, or `fallback`), then a new line starts.
 */
export function appendFragment(a: Arrangement, fragment: number, planned: readonly number[], fallback = 6): Arrangement {
  const lineLengths = a.lineLengths.slice();
  const last = lineLengths.length - 1;
  if (last >= 0 && lineLengths[last] < (planned[last] ?? fallback)) lineLengths[last]++;
  else lineLengths.push(1);
  return { ...a, order: [...a.order, fragment], lineLengths };
}

/** The first `count` fragments of an arrangement, with its lines cut short to match. */
export function prefix(a: Arrangement, count: number): Arrangement {
  const n = Math.max(0, Math.min(count, a.order.length));
  const lineLengths: number[] = [];
  let left = n;
  for (const length of a.lineLengths) {
    if (left <= 0) break;
    lineLengths.push(Math.min(length, left));
    left -= length;
  }
  return { ...a, order: a.order.slice(0, n), lineLengths };
}

/** Keeps only the first `maxLines` lines (0 keeps all). The rest count as dropped. */
export function limitLines(a: Arrangement, maxLines: number): Arrangement {
  if (!maxLines || a.lineLengths.length <= maxLines) return a;
  const lineLengths = a.lineLengths.slice(0, maxLines);
  const keep = lineLengths.reduce((sum, l) => sum + l, 0);
  return { ...a, order: a.order.slice(0, keep), lineLengths };
}

/**
 * Leaves out fragments that aren't used (not in `order`), renumbering the rest. A fresh cut
 * is compacted so that only what a person later drops counts as dropped; the halves a
 * fold-in folds under, or the lines past a line limit, were never part of it.
 */
export function compact(a: Arrangement): Arrangement {
  if (a.order.length === a.fragments.length) return a;
  const kept = [...a.order].sort((x, y) => x - y);
  const index = new Map(kept.map((f, i) => [f, i]));
  const out: Arrangement = {
    ...a,
    fragments: kept.map((f) => a.fragments[f]),
    order: a.order.map((f) => index.get(f)!),
  };
  if (a.sources) out.sources = kept.map((f) => a.sources![f]);
  if (a.erased) out.erased = a.erased.filter((f) => index.has(f)).map((f) => index.get(f)!);
  return out;
}

/**
 * How far fragments travelled from source order, on average. Positions are compared with
 * each fragment's rank among the fragments still present, so dropping fragments doesn't
 * count as movement.
 */
export function arrangementDisplacement(order: readonly number[]): number {
  if (order.length === 0) return 0;
  const rank = new Map([...order].sort((a, b) => a - b).map((f, r) => [f, r]));
  let total = 0;
  order.forEach((f, position) => (total += Math.abs(position - rank.get(f)!)));
  return total / order.length;
}

/** Moves the fragment at position `from` so that it ends up at position `to`. Line lengths stay as they are. */
export function moveFragment(a: Arrangement, from: number, to: number): Arrangement {
  const last = a.order.length - 1;
  const src = Math.min(Math.max(from, 0), last);
  const dst = Math.min(Math.max(to, 0), last);
  if (src === dst) return a;
  const order = a.order.slice();
  const [moved] = order.splice(src, 1);
  order.splice(dst, 0, moved);
  return { ...a, order };
}

/** Removes the fragment at `position` from the arrangement. Its line gets one shorter (and disappears if empty). */
export function dropAt(a: Arrangement, position: number): Arrangement {
  if (position < 0 || position >= a.order.length) return a;
  const gone = a.order[position];
  const order = a.order.filter((_, i) => i !== position);
  const lineLengths: number[] = [];
  let start = 0;
  for (const length of a.lineLengths) {
    const end = start + length;
    const kept = position >= start && position < end ? length - 1 : length;
    if (kept > 0) lineLengths.push(kept);
    start = end;
  }
  const erased = a.erased?.filter((f) => f !== gone);
  return { ...a, order, lineLengths, ...(erased ? { erased } : {}) };
}

/**
 * Builds an arrangement from text someone has typed or edited, keeping their line breaks.
 * Each line is split the way `mode` would split it; nothing is shuffled.
 */
export function arrangementFromText(text: string, mode: CutMode): Arrangement {
  const perLine = splitLines(text)
    .map((line) => (mode === 'lines' ? [line] : mode === 'phrases' ? splitPhrases(line) : splitWords(line)))
    .filter((line) => line.length > 0);
  const fragments = perLine.flat();
  return {
    fragments,
    order: fragments.map((_, i) => i),
    lineLengths: perLine.map((line) => line.length),
    joiner: 'space',
  };
}
