import { arrangementDisplacement, arrangementFromText, isArrangement } from '../core/arrangement';
import { isCutMode } from '../core/fragments';
import { SEED_MAX } from '../core/random';
import { isShape } from '../core/shape';
import { isSource, MAX_SOURCES } from '../core/sources';
import { createId, HISTORY_LIMIT, type EntryKind, type HistoryEntry } from './history';
import type { AppState, ClickAction, Theme } from './state';

export const STORAGE_KEY = 'cum:v1';
export const THEME_KEY = 'cum:theme';
const VERSION = 3;

/** The slice of state that survives a reload (the theme is stored on its own; see THEME_KEY). */
export type PersistedState = Pick<
  AppState,
  | 'sources'
  | 'activeSource'
  | 'sourceParent'
  | 'mode'
  | 'chaos'
  | 'punctuation'
  | 'shape'
  | 'fixedSeed'
  | 'clickAction'
  | 'history'
  | 'currentId'
>;

/** The parts of the Web Storage API used here, so tests can pass a plain object. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

type Data = Record<string, unknown>;

const isRecord = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPunctuation = (v: unknown): v is AppState['punctuation'] => v === 'keep' || v === 'strip';
const isChaos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
const isSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < SEED_MAX;
const isClickAction = (v: unknown): v is ClickAction => v === 'lock' || v === 'drop';
const KINDS: readonly EntryKind[] = ['cut', 'recut', 'moved', 'dropped', 'edited'];

function isSettings(v: unknown): v is HistoryEntry['settings'] {
  return (
    isRecord(v) &&
    isCutMode(v.mode) &&
    isChaos(v.chaos) &&
    isSeed(v.seed) &&
    isPunctuation(v.punctuation) &&
    (v.shape === undefined || isShape(v.shape))
  );
}

const isIndexList = (v: unknown, below: number): v is number[] =>
  Array.isArray(v) && v.every((i) => Number.isInteger(i) && i >= 0 && i < below);

/** A hat still being drawn from must hold a full draw that agrees with the entry. */
function isHat(v: unknown, n: number): boolean {
  if (!isRecord(v) || !isIndexList(v.order, n) || !Array.isArray(v.lineLengths)) return false;
  const total = (v.lineLengths as unknown[]).reduce<number>((sum, l) => sum + (Number.isInteger(l) && (l as number) > 0 ? (l as number) : NaN), 0);
  return total === v.order.length && Number.isInteger(v.drawn) && (v.drawn as number) >= 1 && (v.drawn as number) < v.order.length;
}

export function isHistoryEntry(v: unknown): v is HistoryEntry {
  if (!isRecord(v) || typeof v.id !== 'string' || !KINDS.includes(v.kind as EntryKind)) return false;
  if (!isArrangement(v.arrangement) || !isSettings(v.settings)) return false;
  const n = v.arrangement.fragments.length;
  return (
    isIndexList(v.locked, n) &&
    (v.hat === undefined || isHat(v.hat, n)) &&
    (v.parentId === undefined || typeof v.parentId === 'string') &&
    typeof v.sourceKey === 'string' &&
    typeof v.displacement === 'number' &&
    typeof v.starred === 'boolean' &&
    typeof v.createdAt === 'number'
  );
}

/** Version 1 (phase 1) kept each cut as text. Rebuild an arrangement from the text, keeping its lines. */
function migrateV1Entry(v: unknown): HistoryEntry | null {
  if (!isRecord(v) || typeof v.text !== 'string' || !isSettings(v.settings)) return null;
  const arrangement = arrangementFromText(v.text, v.settings.mode);
  if (arrangement.order.length === 0) return null;
  return {
    id: createId(),
    kind: 'cut',
    arrangement,
    locked: [],
    settings: v.settings,
    sourceKey: '',
    displacement: typeof v.displacement === 'number' ? v.displacement : arrangementDisplacement(arrangement.order),
    starred: false,
    createdAt: typeof v.createdAt === 'number' ? v.createdAt : Date.now(),
  };
}

/**
 * Brings stored data of any known version up to the current shape.
 * Add a case here when the format changes, rather than throwing old data away.
 */
export function migrate(data: Data): Data | null {
  switch (data.version) {
    case 1: {
      const history = Array.isArray(data.history)
        ? data.history.map(migrateV1Entry).filter((e): e is HistoryEntry => e !== null)
        : [];
      return migrate({ ...data, version: 2, history, currentId: history[0]?.id ?? null });
    }
    case 2: {
      // Version 2 had one source text; version 3 has up to four.
      const { source, ...rest } = data;
      return migrate({ ...rest, version: 3, sources: [{ text: typeof source === 'string' ? source : '', weight: 100 }] });
    }
    case VERSION:
      return data;
    default:
      return null;
  }
}

/**
 * Turns stored JSON back into state. Anything missing or malformed falls back to the
 * defaults field by field, so one bad value never loses the rest.
 */
export function deserialize(raw: string | null): Partial<AppState> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isRecord(parsed)) return {};
  const data = migrate(parsed);
  if (!data) return {};

  const out: Partial<AppState> = {};
  if (Array.isArray(data.sources) && data.sources.length >= 1 && data.sources.length <= MAX_SOURCES && data.sources.every(isSource)) {
    out.sources = data.sources.map((s) => ({ text: s.text, weight: s.weight }));
    const active = data.activeSource;
    out.activeSource = Number.isInteger(active) && (active as number) >= 0 && (active as number) < out.sources.length ? (active as number) : 0;
  }
  if (isCutMode(data.mode)) out.mode = data.mode;
  if (isChaos(data.chaos)) out.chaos = data.chaos;
  if (isPunctuation(data.punctuation)) out.punctuation = data.punctuation;
  if (isShape(data.shape)) out.shape = data.shape;
  if (data.fixedSeed === null || isSeed(data.fixedSeed)) out.fixedSeed = data.fixedSeed;
  if (isClickAction(data.clickAction)) out.clickAction = data.clickAction;
  if (Array.isArray(data.history)) {
    const history = data.history.filter(isHistoryEntry);
    const starred = history.filter((e) => e.starred);
    const recent = history.filter((e) => !e.starred).slice(0, HISTORY_LIMIT);
    out.history = history.filter((e) => starred.includes(e) || recent.includes(e));
    const current = out.history.find((e) => e.id === data.currentId) ?? out.history[0];
    out.currentId = current?.id ?? null;
  }
  if (typeof data.sourceParent === 'string') out.sourceParent = data.sourceParent;
  return out;
}

export function serialize(state: PersistedState): string {
  return JSON.stringify({
    version: VERSION,
    sources: state.sources,
    activeSource: state.activeSource,
    sourceParent: state.sourceParent,
    mode: state.mode,
    chaos: state.chaos,
    punctuation: state.punctuation,
    shape: state.shape,
    fixedSeed: state.fixedSeed,
    clickAction: state.clickAction,
    history: state.history,
    currentId: state.currentId,
  });
}

/** Reads saved state. Never throws: private browsing or a blocked storage API just means a fresh start. */
export function loadState(storage: StorageLike | undefined): Partial<AppState> {
  try {
    return deserialize(storage?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return {};
  }
}

/**
 * Writes state. If storage is full, the oldest unstarred history entries are left out
 * (half at a time) until it fits. Returns false if nothing could be saved.
 */
export function saveState(storage: StorageLike | undefined, state: PersistedState): boolean {
  if (!storage) return false;
  let history = state.history;
  for (;;) {
    try {
      storage.setItem(STORAGE_KEY, serialize({ ...state, history }));
      return true;
    } catch {
      const unstarred = history.filter((e) => !e.starred && e.id !== state.currentId);
      if (unstarred.length === 0) return false;
      const drop = new Set(unstarred.slice(Math.floor(unstarred.length / 2)));
      history = history.filter((e) => !drop.has(e));
    }
  }
}

export function loadTheme(storage: StorageLike | undefined): Theme {
  try {
    const value = storage?.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function saveTheme(storage: StorageLike | undefined, theme: Theme): void {
  try {
    storage?.setItem(THEME_KEY, theme);
  } catch {
    // Not worth bothering anyone about.
  }
}

/** `localStorage`, or undefined where touching it throws (some privacy modes and sandboxed frames). */
export function browserStorage(): StorageLike | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
