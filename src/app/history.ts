import { renderArrangement, type Arrangement } from '../core/arrangement';
import type { CutSettings } from '../core/cut-up';
import { CHAOS_MODES, SEEDED_MODES, type CutMode } from '../core/fragments';
import { formatSeed } from '../core/random';
import { SOURCE_LETTERS } from '../core/sources';

/** How many cuts are kept. Starred cuts are kept on top of this. */
export const HISTORY_LIMIT = 50;
export const PREVIEW_LENGTH = 120;

/** What made an entry: a fresh cut, a re-cut, or a change made by hand. */
export type EntryKind = 'cut' | 'recut' | 'moved' | 'dropped' | 'edited';

/**
 * Tzara's hat, still being drawn from: the whole draw is decided by the seed up front,
 * and `drawn` says how many words have come out so far.
 */
export interface HatBag {
  order: number[];
  lineLengths: number[];
  drawn: number;
}

/** One state of the result, with everything needed to show, explain, reproduce or continue it. */
export interface HistoryEntry {
  id: string;
  kind: EntryKind;
  arrangement: Arrangement;
  /** Fragment indices (into arrangement.fragments) that stay in place when re-cut. */
  locked: number[];
  /** The settings of the cut this entry came from. */
  settings: CutSettings;
  /** Fingerprint of the source text it was cut from (see actions.ts), so re-cut can tell if the text changed. */
  sourceKey: string;
  /** Mean number of places each fragment moved from source order. */
  displacement: number;
  starred: boolean;
  /** Milliseconds since the epoch. */
  createdAt: number;
  /** Set while words are still being drawn from Tzara's hat. */
  hat?: HatBag;
  /** The entry whose text this was cut from, when a result was used as input. */
  parentId?: string;
}

export const METHOD_NAMES: Record<CutMode, string> = {
  words: 'Words',
  phrases: 'Phrases',
  lines: 'Lines',
  hat: 'Hat',
  permute: 'Permute',
  fold: 'Fold-in',
  quarters: 'Quarters',
  columns: 'Columns',
  erasure: 'Erasure',
  markov: 'Markov',
};

const KIND_LABELS: Record<EntryKind, string> = {
  cut: 'Cut',
  recut: 'Re-cut',
  moved: 'Moved',
  dropped: 'Dropped',
  edited: 'Edited',
};

export const kindLabel = (kind: EntryKind) => KIND_LABELS[kind];

let counter = 0;
/** A short id, unique within this page and very unlikely to clash with saved ones. */
export function createId(): string {
  counter = (counter + 1) % 1296;
  return Date.now().toString(36) + counter.toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 6);
}

const texts = new WeakMap<Arrangement, string>();
/** The entry's text (cached: arrangements are never changed in place). */
export function entryText(entry: HistoryEntry): string {
  let text = texts.get(entry.arrangement);
  if (text === undefined) {
    text = renderArrangement(entry.arrangement);
    texts.set(entry.arrangement, text);
  }
  return text;
}

/**
 * Adds an entry to the front. Past the limit, the oldest unstarred entries go first;
 * starred entries are never pushed out.
 */
export function addToHistory(history: readonly HistoryEntry[], entry: HistoryEntry, limit = HISTORY_LIMIT): HistoryEntry[] {
  const next = [entry, ...history];
  for (let i = next.length - 1; next.length > limit && i > 0; i--) {
    if (!next[i].starred) next.splice(i, 1);
  }
  return next;
}

/** Swaps in a changed version of an entry (matched by id). */
export function replaceEntry(history: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return history.map((e) => (e.id === entry.id ? entry : e));
}

/** Clears history, keeping starred entries and the one on screen. */
export function clearHistory(history: readonly HistoryEntry[], keepId: string | null): HistoryEntry[] {
  return history.filter((e) => e.starred || e.id === keepId);
}

/**
 * The entry one step back (older) or forward (newer) from the current one, for undo and redo.
 * History is a timeline: undo walks back through it, redo walks forward.
 */
export function stepFrom(
  history: readonly HistoryEntry[],
  currentId: string | null,
  direction: 'back' | 'forward',
): HistoryEntry | null {
  const i = history.findIndex((e) => e.id === currentId);
  if (i === -1) return null;
  return history[direction === 'back' ? i + 1 : i - 1] ?? null;
}

/**
 * One line describing a result, e.g. "Words · chaos 70 · seed 4F2A9C · moved 3.4 · 2 locked".
 * Methods that don't use chaos or the seed leave them out.
 */
export function describeCut(entry: HistoryEntry): string {
  const { mode, chaos, seed, punctuation } = entry.settings;
  const parts = [METHOD_NAMES[mode]];
  const { arrangement } = entry;
  const mixed = arrangement.sources ? [...new Set(arrangement.sources)].sort((a, b) => a - b) : [];
  if (mixed.length > 1) parts.push(mixed.map((i) => SOURCE_LETTERS[i]).join('+'));
  if (CHAOS_MODES.includes(mode)) parts.push(`chaos ${chaos}`);
  if (SEEDED_MODES.includes(mode)) parts.push(`seed ${formatSeed(seed)}`);
  if (punctuation === 'strip') parts.push('no punctuation');
  const lipogram = entry.settings.shape?.lipogram;
  if (lipogram) parts.push(`no “${lipogram}”`);
  if (mode === 'erasure' && entry.kind !== 'edited') parts.push(`${arrangement.erased?.length ?? 0} erased`);
  else parts.push(`moved ${entry.displacement.toFixed(1)}`);
  if (entry.hat) parts.push(`${entry.hat.drawn} of ${entry.hat.order.length} drawn`);
  const dropped = arrangement.fragments.length - arrangement.order.length - (entry.hat ? entry.hat.order.length - entry.hat.drawn : 0);
  if (entry.locked.length > 0) parts.push(`${entry.locked.length} locked`);
  if (dropped > 0) parts.push(`${dropped} dropped`);
  return parts.join(' · ');
}

/** The short form shown in the history list. */
export function preview(text: string, max = PREVIEW_LENGTH): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** "20:41" for today, "24 Nov" for earlier days. */
export function formatTime(createdAt: number, now = Date.now()): string {
  const date = new Date(createdAt);
  const sameDay = new Date(now).toDateString() === date.toDateString();
  return new Intl.DateTimeFormat('en-GB', sameDay ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }).format(date);
}
