import {
  arrangementDisplacement,
  arrangementFromText,
  dropAt,
  moveFragment,
  prefix,
  toggleErased,
  type Arrangement,
} from '../core/arrangement';
import { CutError, cutUp, recut, recutErasure, type CutResult, type CutSettings } from '../core/cut-up';
import { SHUFFLE_MODES, type CutMode } from '../core/fragments';
import { createSeed, formatSeed } from '../core/random';
import type { SharedCut } from '../core/share';
import { DEFAULT_SHAPE, normalizeShape, shapesEqual, type Shape } from '../core/shape';
import { activeSources, MAX_SOURCES, SOURCE_LETTERS, type Source } from '../core/sources';
import {
  addToHistory,
  clearHistory,
  createId,
  entryText,
  METHOD_NAMES,
  replaceEntry,
  stepFrom,
  type EntryKind,
  type HatBag,
  type HistoryEntry,
} from './history';
import { activeText, currentEntry, hasText, type AppState } from './state';

/**
 * Every action is a pure function from state to an outcome: a patch to apply and a
 * sentence to announce, or an error to show. The UI applies outcomes; it holds no rules.
 */
export type Outcome = { patch: Partial<AppState>; announce?: string } | { error: string };

const NOUNS: Record<CutMode, string> = {
  words: 'word',
  phrases: 'phrase',
  lines: 'line',
  hat: 'word',
  permute: 'word',
  fold: 'word',
  quarters: 'word',
  columns: 'word',
  erasure: 'word',
  markov: 'word',
};

/** Methods whose Re-cut keeps the result's locked fragments: the shuffles, and erasure. */
export const RECUT_MODES: readonly CutMode[] = [...SHUFFLE_MODES, 'erasure'];

/** A short fingerprint (FNV-1a) of the source text, so a re-cut can tell whether the text has changed. */
export function sourceKey(text: string): string {
  let hash = 0x811c9dc5;
  for (const ch of text.trim()) {
    hash ^= ch.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * The fingerprint of everything that goes into a cut: each source in play, with its weight.
 * One full-weight text gives the same key as earlier versions, so saved cuts stay re-cuttable.
 */
export function sourcesKey(sources: readonly Source[]): string {
  const active = activeSources(sources);
  if (active.length === 1 && active[0].index === 0 && active[0].weight === 100) return sourceKey(active[0].text);
  return sourceKey(active.map((s) => `${s.index}\u0001${s.weight}\u0001${s.text.trim()}`).join('\u0002'));
}

const quote = (text: string) => `“${text.length > 40 ? `${text.slice(0, 40)}…` : text}”`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function settingsFrom(state: AppState, seed: number): CutSettings {
  const settings: CutSettings = { mode: state.mode, chaos: state.chaos, punctuation: state.punctuation, seed };
  // Only stored when it differs from the default, so plain cuts stay as small as they were.
  if (!shapesEqual(state.shape, DEFAULT_SHAPE)) settings.shape = state.shape;
  return settings;
}

const shapeOf = (settings: CutSettings): Shape => settings.shape ?? DEFAULT_SHAPE;

/** The seed for the next cut: the fixed one if set, otherwise a new random one. */
export function nextSeed(state: AppState, random: () => number = Math.random): number {
  return state.fixedSeed ?? createSeed(random);
}

interface Origin {
  settings: CutSettings;
  locked: number[];
  sourceKey: string;
  parentId?: string;
  hat?: HatBag;
}

function addEntry(
  state: AppState,
  kind: EntryKind,
  result: Pick<CutResult, 'arrangement' | 'displacement'>,
  from: Origin,
): Partial<AppState> {
  const entry: HistoryEntry = {
    id: createId(),
    kind,
    arrangement: result.arrangement,
    locked: from.locked,
    settings: from.settings,
    sourceKey: from.sourceKey,
    displacement: result.displacement,
    starred: false,
    createdAt: Date.now(),
  };
  if (from.parentId) entry.parentId = from.parentId;
  if (from.hat) entry.hat = from.hat;
  return { history: addToHistory(state.history, entry), currentId: entry.id, editing: false };
}

/** The origin of a hand change to an entry: same settings and source, same lineage. */
const sameOrigin = (entry: HistoryEntry, locked = entry.locked): Origin => ({
  settings: entry.settings,
  locked,
  sourceKey: entry.sourceKey,
  parentId: entry.parentId,
});

const measured = (arrangement: Arrangement) => ({ arrangement, displacement: arrangementDisplacement(arrangement.order) });

function describeNew(result: CutResult, mode: CutMode): string {
  const { arrangement } = result;
  const n = arrangement.order.length;
  if (mode === 'erasure') {
    const left = n - (arrangement.erased?.length ?? 0);
    return `New erasure: ${left} of ${plural(n, 'word')} left standing.`;
  }
  if (mode === 'permute') return `${plural(arrangement.lineLengths.length, 'permutation')} of the line.`;
  if (mode === 'markov') return `A walk of ${plural(n, 'word')} through the text.`;
  return `New cut: ${n} fragments, moved ${result.displacement.toFixed(1)} places on average.`;
}

/** Why a cut came back empty, in words that say what to do about it. */
function emptyMessage(state: AppState): string {
  if (!hasText(state)) return 'Add some text to cut first.';
  if (activeSources(state.sources).length === 0) return 'Every text is mixed in at 0%. Turn one up to cut.';
  if (state.shape.lipogram) {
    return `Every word has a “${state.shape.lipogram}” in it, so the lipogram leaves nothing to cut. Choose another letter.`;
  }
  return 'Add some text to cut first.';
}

const PROBLEMS: Record<CutError['problem'], string> = {
  empty: 'Add some text to cut first.',
  'one-fragment': 'Only one fragment here. Add more text to rearrange.',
  'needs-two-words': 'Permute works on the first line of the text, and it needs at least two words.',
};

/** Cut Up: a fresh cut of the source text. */
export function cut(state: AppState, seed: number): Outcome {
  const settings = settingsFrom(state, seed);
  let result: CutResult | null;
  try {
    result = cutUp(state.sources, settings);
  } catch (error) {
    if (error instanceof CutError) return { error: PROBLEMS[error.problem] };
    throw error;
  }
  if (!result) return { error: emptyMessage(state) };
  if (result.arrangement.order.length < 2) {
    return { error: `Only one ${NOUNS[state.mode]} here. Add more text to rearrange.` };
  }
  const origin: Origin = { settings, locked: [], sourceKey: sourcesKey(state.sources) };
  if (state.sourceParent) origin.parentId = state.sourceParent;

  if (state.mode === 'hat') {
    // Every word goes into the hat; the seed has already decided the order they come out in.
    const { order, lineLengths } = result.arrangement;
    const first = prefix(result.arrangement, 1);
    origin.hat = { order, lineLengths, drawn: 1 };
    return {
      patch: addEntry(state, 'cut', measured(first), origin),
      announce: `${plural(order.length, 'word')} in the hat. The first out is ${quote(first.fragments[first.order[0]])}.`,
    };
  }
  return { patch: addEntry(state, 'cut', result, origin), announce: describeNew(result, state.mode) };
}

/** True when the result on screen was cut from exactly what the controls would cut now. */
function matchesControls(entry: HistoryEntry, state: AppState): boolean {
  return (
    entry.settings.mode === state.mode &&
    entry.settings.punctuation === state.punctuation &&
    shapesEqual(shapeOf(entry.settings), state.shape) &&
    entry.sourceKey === sourcesKey(state.sources)
  );
}

/**
 * Re-cut: cuts the result on screen again, keeping what is locked. For the shuffles, locked
 * fragments keep their place and dropped ones stay out; for an erasure, the words you chose
 * stay as you left them and chance redraws the rest. Falls back to a fresh cut for the other
 * methods, or when the text or settings no longer match the result on screen.
 */
export function recutCurrent(state: AppState, seed: number): Outcome {
  const entry = currentEntry(state);
  if (!entry || !RECUT_MODES.includes(state.mode) || !matchesControls(entry, state)) return cut(state, seed);

  const settings = settingsFrom(state, seed);
  const result = state.mode === 'erasure' ? recutErasure(entry.arrangement, settings, entry.locked) : recut(entry.arrangement, settings, entry.locked);
  const locked = entry.locked.length;
  const kept = state.mode === 'erasure' ? `${plural(locked, 'word')} you chose kept as they were.` : `${locked} locked ${locked === 1 ? 'fragment' : 'fragments'} kept in place.`;
  return {
    patch: addEntry(state, 'recut', result, { ...sameOrigin(entry), settings }),
    announce: describeNew(result, state.mode) + (locked > 0 ? ` ${kept}` : ''),
  };
}

/** Takes words out of Tzara's hat: one, or all that are left. Changes the entry in place. */
export function drawFromHat(state: AppState, count: number | 'rest'): Outcome {
  const entry = currentEntry(state);
  if (!entry?.hat) return { patch: {} };
  const { hat } = entry;
  const total = hat.order.length;
  const drawn = count === 'rest' ? total : Math.min(total, hat.drawn + count);
  const arrangement = prefix({ ...entry.arrangement, order: hat.order, lineLengths: hat.lineLengths }, drawn);
  const next: HistoryEntry = { ...entry, ...measured(arrangement) };
  if (drawn < total) next.hat = { ...hat, drawn };
  else delete next.hat;
  const word = quote(arrangement.fragments[arrangement.order[drawn - 1]]);
  const announce =
    drawn === total
      ? count === 'rest'
        ? `Drew the rest. All ${total} words are out of the hat.`
        : `Drew ${word}, the last word. The hat is empty.`
      : `Drew ${word}. ${total - drawn} left in the hat.`;
  return { patch: { history: replaceEntry(state.history, next) }, announce };
}

/** Cut the source again with the seed of the result on screen, to see what other settings do to the same chance. */
export function repeatSeed(state: AppState): Outcome {
  const entry = currentEntry(state);
  return cut(state, entry?.settings.seed ?? nextSeed(state));
}

export function toggleLock(state: AppState, fragment: number): Outcome {
  const entry = currentEntry(state);
  if (!entry || !entry.arrangement.order.includes(fragment)) return { patch: {} };
  const isLocked = entry.locked.includes(fragment);
  const locked = isLocked ? entry.locked.filter((f) => f !== fragment) : [...entry.locked, fragment];
  const text = quote(entry.arrangement.fragments[fragment]);
  return {
    patch: { history: replaceEntry(state.history, { ...entry, locked }) },
    announce: isLocked
      ? `Unlocked ${text}.`
      : RECUT_MODES.includes(entry.settings.mode)
        ? `Locked ${text}. It will stay ${entry.settings.mode === 'erasure' ? 'as it is' : 'in place'} when you re-cut.`
        : `Locked ${text}.`,
  };
}

export function dropFragment(state: AppState, position: number): Outcome {
  const entry = currentEntry(state);
  if (!entry) return { patch: {} };
  const fragment = entry.arrangement.order[position];
  if (fragment === undefined) return { patch: {} };
  if (entry.hat) return { error: 'Draw the rest of the hat first, then rearrange.' };
  if (entry.arrangement.order.length <= 1) return { error: 'That’s the last fragment, so it stays.' };

  const arrangement = dropAt(entry.arrangement, position);
  const locked = entry.locked.filter((f) => f !== fragment);
  return {
    patch: addEntry(state, 'dropped', measured(arrangement), sameOrigin(entry, locked)),
    announce: `Dropped ${quote(entry.arrangement.fragments[fragment])}. Undo brings it back.`,
  };
}

export function moveFragmentTo(state: AppState, from: number, to: number): Outcome {
  const entry = currentEntry(state);
  if (!entry) return { patch: {} };
  if (entry.hat) return { error: 'Draw the rest of the hat first, then rearrange.' };
  const arrangement = moveFragment(entry.arrangement, from, to);
  if (arrangement === entry.arrangement) return { patch: {} };
  const position = arrangement.order.indexOf(entry.arrangement.order[from]);
  return {
    patch: addEntry(state, 'moved', measured(arrangement), sameOrigin(entry)),
    announce: `Moved ${quote(entry.arrangement.fragments[entry.arrangement.order[from]])} to position ${position + 1} of ${arrangement.order.length}.`,
  };
}

/** Saves the result as edited by hand. Line breaks are kept; the text is split again by the current method. */
export function saveEdit(state: AppState, text: string): Outcome {
  const entry = currentEntry(state);
  const arrangement = arrangementFromText(text, state.mode);
  if (arrangement.order.length === 0) return { error: 'The result can’t be empty. Cancel to keep what was there.' };
  const result = { arrangement, displacement: 0 };
  const origin: Origin = entry
    ? sameOrigin(entry, [])
    : { settings: settingsFrom(state, 0), locked: [], sourceKey: sourcesKey(state.sources) };
  return {
    patch: addEntry(state, 'edited', result, origin),
    announce: 'Edit saved.',
  };
}

/** Shows an earlier entry, and brings back the settings it was made with. */
export function restore(state: AppState, id: string): Outcome {
  const entry = state.history.find((e) => e.id === id);
  if (!entry) return { patch: {} };
  const { mode, chaos, punctuation } = entry.settings;
  return { patch: { currentId: id, mode, chaos, punctuation, shape: shapeOf(entry.settings), editing: false } };
}

export function undo(state: AppState): Outcome {
  const target = stepFrom(state.history, state.currentId, 'back');
  if (!target) return { error: 'Nothing earlier to go back to.' };
  return { ...(restore(state, target.id) as { patch: Partial<AppState> }), announce: 'Undone.' };
}

export function redo(state: AppState): Outcome {
  const target = stepFrom(state.history, state.currentId, 'forward');
  if (!target) return { error: 'Nothing later to go forward to.' };
  return { ...(restore(state, target.id) as { patch: Partial<AppState> }), announce: 'Redone.' };
}

export function toggleStar(state: AppState, id: string): Outcome {
  const entry = state.history.find((e) => e.id === id);
  if (!entry) return { patch: {} };
  return {
    patch: { history: replaceEntry(state.history, { ...entry, starred: !entry.starred }) },
    announce: entry.starred ? 'Unstarred.' : 'Starred. Starred cuts are never cleared.',
  };
}

export function clearAll(state: AppState): Outcome {
  return { patch: { history: clearHistory(state.history, state.currentId) }, announce: 'History cleared.' };
}

// ── Erasure ─────────────────────────────────────────────────────────────────

/**
 * Blacks out a word, or brings it back. The word is locked as well, so a re-cut leaves your
 * choice alone. Changes the entry in place, like locking.
 */
export function toggleErase(state: AppState, fragment: number): Outcome {
  const entry = currentEntry(state);
  if (!entry || !entry.arrangement.order.includes(fragment)) return { patch: {} };
  const arrangement = toggleErased(entry.arrangement, fragment);
  const erased = arrangement.erased!.includes(fragment);
  if (erased && arrangement.erased!.length >= arrangement.order.length) return { error: 'That’s the last word standing, so it stays.' };
  const locked = entry.locked.includes(fragment) ? entry.locked : [...entry.locked, fragment];
  const text = quote(arrangement.fragments[fragment]);
  return {
    patch: { history: replaceEntry(state.history, { ...entry, arrangement, locked }) },
    announce: erased ? `Erased ${text}.` : `Brought back ${text}.`,
  };
}

// ── Sources ─────────────────────────────────────────────────────────────────

function withActiveText(state: AppState, text: string): Source[] {
  return state.sources.map((s, i) => (i === state.activeSource ? { ...s, text } : s));
}

/** Typing in the editor. The lineage stays, unless the text is cleared entirely. */
export function setSourceText(state: AppState, text: string): { patch: Partial<AppState> } {
  const sources = withActiveText(state, text);
  const cleared = sources.every((s) => s.text.trim().length === 0);
  return { patch: { sources, ...(cleared ? { sourceParent: null } : {}) } };
}

/** New text from outside (a sample, a file, a shared link): it has no lineage. */
export function replaceSourceText(state: AppState, text: string): Outcome {
  return { patch: { sources: withActiveText(state, text), sourceParent: null } };
}

/** Puts the result on screen into the open source, to cut it up again. */
export function useAsInput(state: AppState): Outcome {
  const entry = currentEntry(state);
  if (!entry) return { patch: {} };
  const letter = state.sources.length > 1 ? ` ${SOURCE_LETTERS[state.activeSource]}` : '';
  return {
    patch: { sources: withActiveText(state, entryText(entry)), sourceParent: entry.id },
    announce: `The result is now text${letter}. Cut it up again.`,
  };
}

export function addSource(state: AppState): Outcome {
  if (state.sources.length >= MAX_SOURCES) return { error: `Up to ${MAX_SOURCES} texts can be cut together.` };
  const index = state.sources.length;
  return {
    patch: { sources: [...state.sources, { text: '', weight: 100 }], activeSource: index },
    announce: `Added text ${SOURCE_LETTERS[index]}. Paste or type it, and the texts will be cut together.`,
  };
}

export function removeSource(state: AppState, index: number): Outcome {
  if (state.sources.length <= 1 || index < 0 || index >= state.sources.length) return { patch: {} };
  let sources = state.sources.filter((_, i) => i !== index);
  // On its own, a text is always cut whole.
  if (sources.length === 1) sources = [{ ...sources[0], weight: 100 }];
  const activeSource = Math.min(state.activeSource > index ? state.activeSource - 1 : state.activeSource, sources.length - 1);
  return {
    patch: { sources, activeSource },
    announce: `Removed text ${SOURCE_LETTERS[index]}.${sources.length > 1 ? ' The texts after it move up a letter.' : ''}`,
  };
}

export function selectSource(state: AppState, index: number): Outcome {
  if (index < 0 || index >= state.sources.length || index === state.activeSource) return { patch: {} };
  return { patch: { activeSource: index } };
}

export function setWeight(state: AppState, index: number, weight: number): Outcome {
  if (!state.sources[index]) return { patch: {} };
  const clamped = Math.min(100, Math.max(0, Math.round(weight)));
  return { patch: { sources: state.sources.map((s, i) => (i === index ? { ...s, weight: clamped } : s)) } };
}

// ── Shape ───────────────────────────────────────────────────────────────────

export function setShape(state: AppState, change: Partial<Shape>): Outcome {
  return { patch: { shape: normalizeShape({ ...state.shape, ...change }) } };
}

export function resetShape(): Outcome {
  return { patch: { shape: DEFAULT_SHAPE }, announce: 'Shape reset.' };
}

/** The text currently open in the editor (re-exported for the UI's convenience). */
export { activeText };

// ── Shared links ────────────────────────────────────────────────────────────

/**
 * Opens a shared cut. With its texts, they replace yours and the cut is made again, exactly;
 * without, the method and settings are set and the seed pinned, ready for your own text.
 */
export function openShared(state: AppState, shared: SharedCut): Outcome {
  const { mode, chaos, punctuation, seed } = shared.settings;
  const controls: Partial<AppState> = { mode, chaos, punctuation, shape: shared.settings.shape ?? DEFAULT_SHAPE };
  const name = `${METHOD_NAMES[mode]}, seed ${formatSeed(seed)}`;
  if (!shared.sources) {
    return {
      patch: { ...controls, fixedSeed: seed, editing: false },
      announce: `Opened a shared recipe: ${name}. The seed is pinned; cut your own text with it.`,
    };
  }
  const texts: Partial<AppState> = { sources: shared.sources, activeSource: 0, sourceParent: null };
  const next: AppState = { ...state, ...controls, ...texts };
  const outcome = cut(next, seed);
  if ('error' in outcome) return { patch: { ...controls, ...texts }, announce: outcome.error };
  return { patch: { ...controls, ...texts, ...outcome.patch }, announce: `Opened a shared cut: ${name}.` };
}
