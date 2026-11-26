import type { HistoryEntry } from '../app/history';
import { METHOD_NAMES } from '../app/history';
import { CHAOS_MODES, SEEDED_MODES, type CutMode } from '../core/fragments';
import { formatSeed } from '../core/random';

/** The display line names the method as a verb, with a full stop, as the reference does. */
export const DISPLAY_WORDS: Record<CutMode, string> = {
  words: 'Cut up.',
  phrases: 'Splice.',
  lines: 'Shuffle.',
  hat: 'Draw.',
  permute: 'Permute.',
  fold: 'Fold in.',
  quarters: 'Cut in four.',
  columns: 'Read across.',
  erasure: 'Erase.',
  markov: 'Chain.',
};

/** The small reading beside the display word: the one number that governs the method. */
function displayNote(mode: CutMode, chaos: number): string {
  if (CHAOS_MODES.includes(mode)) return `p = ${(chaos / 100).toFixed(2)}`;
  switch (mode) {
    case 'hat':
      return 'p = 1.00';
    case 'permute':
      return 'n!';
    case 'quarters':
      return '½ × ½';
    default:
      return 'fold at ½';
  }
}

export interface DisplayElements {
  word: HTMLElement;
  note: HTMLElement;
}

export function renderDisplay(els: DisplayElements, mode: CutMode, chaos: number): void {
  els.word.textContent = DISPLAY_WORDS[mode];
  els.note.textContent = displayNote(mode, chaos);
}

export interface SpecElements {
  method: HTMLElement;
  seed: HTMLElement;
  step: HTMLElement;
  of: HTMLElement;
  fragments: HTMLElement;
  moved: HTMLElement;
  /** The label of the Moved row, which reads Erased for an erasure. */
  movedLabel: HTMLElement;
  locked: HTMLElement;
  dropped: HTMLElement;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The spec table: a reading of the cut on screen. Step counts from the oldest entry in history. */
export function renderSpec(els: SpecElements, entry: HistoryEntry | null, history: readonly HistoryEntry[]): void {
  if (!entry) {
    for (const cell of [els.method, els.seed, els.fragments, els.moved, els.locked, els.dropped]) cell.textContent = '—';
    els.movedLabel.textContent = 'Moved';
    els.step.textContent = '00';
    els.of.textContent = '';
    return;
  }
  const index = history.findIndex((e) => e.id === entry.id);
  const { mode, seed } = entry.settings;
  els.method.textContent = METHOD_NAMES[mode];
  els.seed.textContent = SEEDED_MODES.includes(mode) ? formatSeed(seed) : '—';
  els.step.textContent = pad(history.length - index);
  els.of.textContent = `of ${pad(history.length)}`;
  const { arrangement, hat } = entry;
  const erasure = mode === 'erasure' && arrangement.erased !== undefined;
  els.fragments.textContent = hat ? `${hat.drawn}/${hat.order.length}` : String(arrangement.order.length);
  els.movedLabel.textContent = erasure ? 'Erased' : 'Moved';
  els.moved.textContent = erasure ? String(arrangement.erased!.length) : entry.displacement.toFixed(1);
  els.locked.textContent = String(entry.locked.length);
  els.dropped.textContent = String(droppedCount(entry));
}

/** Fragments taken out by hand (words still in the hat don't count). */
export function droppedCount(entry: HistoryEntry): number {
  const waiting = entry.hat ? entry.hat.order.length - entry.hat.drawn : 0;
  return entry.arrangement.fragments.length - entry.arrangement.order.length - waiting;
}
