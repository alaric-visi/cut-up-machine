import type { CutMode } from '../core/fragments';
import { DEFAULT_SHAPE, type Shape } from '../core/shape';
import type { Source } from '../core/sources';
import type { Punctuation } from '../core/tokenize';
import type { HistoryEntry } from './history';
import type { NotebookItem } from './notebook';

export type Theme = 'system' | 'light' | 'dark';

/** What a plain click (or tap) on a fragment does. Alt-click does the other. */
export type ClickAction = 'lock' | 'drop';

/** Everything the app knows. persistence.ts lists the parts that survive a reload. */
export interface AppState {
  /** One to four texts (A–D), cut together. Always at least one. */
  sources: Source[];
  /** The source whose text is open in the editor. */
  activeSource: number;
  /**
   * The entry whose text was sent back in with "Use as input", so the next cuts can
   * record where they came from. Cleared when the text is replaced wholesale.
   */
  sourceParent: string | null;
  mode: CutMode;
  /** 0–100. */
  chaos: number;
  punctuation: Punctuation;
  /** Constraints on the output: line length, stanzas, case, a lipogram. */
  shape: Shape;
  /** A seed to use for every cut, or null for a new random seed each time. */
  fixedSeed: number | null;
  clickAction: ClickAction;
  /** Cuts and changes, newest first. */
  history: HistoryEntry[];
  /** The entry shown in the result box. */
  currentId: string | null;
  /** True while the result is open for editing as text. Not saved. */
  editing: boolean;
  /** Saved separately, so it can be applied before the page draws. */
  theme: Theme;
  /** Kept results, stored in IndexedDB; null until loaded (or where storage is blocked). */
  notebook: NotebookItem[] | null;
  /** Which list shows under the result. Not saved. */
  panel: 'history' | 'notebook';
}

export const DEFAULT_STATE: AppState = {
  sources: [{ text: '', weight: 100 }],
  activeSource: 0,
  sourceParent: null,
  mode: 'words',
  chaos: 70,
  punctuation: 'keep',
  shape: DEFAULT_SHAPE,
  fixedSeed: null,
  clickAction: 'lock',
  history: [],
  currentId: null,
  editing: false,
  theme: 'system',
  notebook: null,
  panel: 'history',
};

export function createState(initial: Partial<AppState> = {}): AppState {
  return { ...DEFAULT_STATE, ...initial };
}

export function currentEntry(state: Pick<AppState, 'history' | 'currentId'>): HistoryEntry | null {
  return state.history.find((e) => e.id === state.currentId) ?? null;
}

/** The text open in the editor. */
export function activeText(state: Pick<AppState, 'sources' | 'activeSource'>): string {
  return state.sources[state.activeSource]?.text ?? '';
}

/** True when any source has something to cut. */
export function hasText(state: Pick<AppState, 'sources'>): boolean {
  return state.sources.some((s) => s.text.trim().length > 0);
}
