import type { Rng } from './random';

/**
 * Several source texts can be cut together, as Burroughs cut his own pages against
 * Rimbaud, a newspaper or a letter. Each source has a weight: how much of it goes into the mix.
 */
export interface Source {
  text: string;
  /** 0–100: the share of this source's fragments that go into the mix. */
  weight: number;
}

export const MAX_SOURCES = 4;
export const SOURCE_LETTERS = ['A', 'B', 'C', 'D'] as const;

/** A source that is actually in play, with its position among all sources. */
export interface ActiveSource extends Source {
  index: number;
}

export function activeSources(sources: readonly Source[]): ActiveSource[] {
  return sources.map((s, index) => ({ ...s, index })).filter((s) => s.text.trim().length > 0 && s.weight > 0);
}

export function isSource(v: unknown): v is Source {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return typeof s.text === 'string' && typeof s.weight === 'number' && Number.isFinite(s.weight) && s.weight >= 0 && s.weight <= 100;
}

/** Fragments from several sources, in one base order, each remembering where it came from. */
export interface Pool {
  fragments: string[];
  sources: number[];
}

/**
 * Keeps `weight`% of a list (each item independently, so the result is a fair sample).
 * At 100 it keeps everything without drawing on the random generator, so a single
 * full-weight source cuts exactly as it always has.
 */
export function sample<T>(items: readonly T[], weight: number, rng: Rng): T[] {
  if (weight >= 100) return items.slice();
  const p = Math.max(0, weight) / 100;
  return items.filter(() => rng() < p);
}

/**
 * Merges lists by their relative position, so fragments from different sources are spread
 * evenly through the base order (A's middle sits near B's middle). With chaos 0, a mix
 * therefore reads as an even splice of its sources.
 */
export function spreadMerge(lists: readonly { items: readonly string[]; source: number }[]): Pool {
  const all: { text: string; source: number; at: number }[] = [];
  for (const { items, source } of lists) {
    items.forEach((text, i) => all.push({ text, source, at: (i + 0.5) / items.length }));
  }
  all.sort((a, b) => a.at - b.at || a.source - b.source);
  return { fragments: all.map((f) => f.text), sources: all.map((f) => f.source) };
}
