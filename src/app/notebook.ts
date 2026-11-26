import { restore, type Outcome } from './actions';
import { addToHistory, createId, describeCut, entryText, formatTime, type HistoryEntry } from './history';
import { isHistoryEntry } from './persistence';
import { currentEntry, type AppState } from './state';
import { markdownBody } from './export';

/**
 * The notebook: results kept on purpose, with tags, apart from the history (which is a
 * working timeline and forgets). Each item remembers what it was cut from, as far back as
 * the history goes when it is saved, so its lineage survives the history being cleared.
 */
export interface Ancestor {
  text: string;
  description: string;
}

export interface NotebookItem {
  id: string;
  savedAt: number;
  tags: string[];
  entry: HistoryEntry;
  /** What it was cut from: the parent first, then the parent's parent, and so on. */
  ancestors: Ancestor[];
}

export const MAX_ANCESTORS = 8;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 32;

/** Follows the "cut from" links back through the history and the notebook. */
export function ancestry(entry: HistoryEntry, history: readonly HistoryEntry[], notebook: readonly NotebookItem[]): Ancestor[] {
  const byId = new Map<string, HistoryEntry>();
  for (const item of notebook) byId.set(item.entry.id, item.entry);
  for (const e of history) byId.set(e.id, e);
  const out: Ancestor[] = [];
  const seen = new Set([entry.id]);
  let childId = entry.id;
  let parentId = entry.parentId;
  while (parentId && !seen.has(parentId) && out.length < MAX_ANCESTORS) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) {
      // Gone from the history; if the child was saved, its item remembers the way back.
      const saved = notebook.find((item) => item.entry.id === childId);
      if (saved) out.push(...saved.ancestors.slice(0, MAX_ANCESTORS - out.length));
      break;
    }
    out.push({ text: entryText(parent), description: describeCut(parent) });
    childId = parent.id;
    parentId = parent.parentId;
  }
  return out;
}

/** "Cut-up, Burroughs , cut-up" → ["cut-up", "burroughs"]: trimmed, lower case, no repeats. */
export function parseTags(input: string): string[] {
  const tags: string[] = [];
  for (const raw of input.split(',')) {
    const tag = raw.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, MAX_TAG_LENGTH);
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return tags.slice(0, MAX_TAGS);
}

export function allTags(items: readonly NotebookItem[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

export const isSaved = (items: readonly NotebookItem[] | null, entryId: string) =>
  !!items?.some((item) => item.entry.id === entryId);

/** A copy of the entry fit for keeping: words still in Tzara's hat stay in the hat. */
export function makeItem(
  entry: HistoryEntry,
  history: readonly HistoryEntry[],
  notebook: readonly NotebookItem[],
  now = Date.now(),
): NotebookItem {
  const { hat: _hat, ...kept } = entry;
  return { id: createId(), savedAt: now, tags: [], entry: { ...kept, starred: false }, ancestors: ancestry(entry, history, notebook) };
}

export function isNotebookItem(v: unknown): v is NotebookItem {
  if (typeof v !== 'object' || v === null) return false;
  const item = v as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.savedAt === 'number' &&
    Array.isArray(item.tags) &&
    item.tags.every((t) => typeof t === 'string') &&
    isHistoryEntry(item.entry) &&
    Array.isArray(item.ancestors) &&
    item.ancestors.every(
      (a) => typeof a === 'object' && a !== null && typeof a.text === 'string' && typeof a.description === 'string',
    )
  );
}

/** Reads stored notebook data, keeping every item that is still sound. */
export function readNotebook(value: unknown): NotebookItem[] {
  return Array.isArray(value) ? value.filter(isNotebookItem) : [];
}

/** The whole notebook as one Markdown file, newest first. */
export function notebookToMarkdown(items: readonly NotebookItem[], now = Date.now()): string {
  const quote = (text: string) =>
    text
      .split('\n')
      .map((line) => (line ? `> ${line}` : '>'))
      .join('\n');
  const parts = [`# Notebook\n\nFrom The Cut Up Machine, ${new Date(now).toISOString().slice(0, 10)}.`];
  for (const item of items) {
    const lines = [`## ${formatTime(item.savedAt, now)}: ${describeCut(item.entry)}`, '', markdownBody(item.entry.arrangement)];
    if (item.tags.length > 0) lines.push('', `Tags: ${item.tags.join(', ')}`);
    item.ancestors.forEach((a, i) => {
      lines.push('', `${i === 0 ? 'Cut from' : 'Which was cut from'} (${a.description}):`, '', quote(a.text));
    });
    parts.push(lines.join('\n'));
  }
  return `${parts.join('\n\n')}\n`;
}

// ── Actions ───────────────────────────────────────────────────────────────────

export function saveToNotebook(state: AppState, now = Date.now()): Outcome {
  const entry = currentEntry(state);
  if (!entry) return { patch: {} };
  if (state.notebook === null) return { error: 'The notebook isn’t available: this browser is blocking storage.' };
  if (isSaved(state.notebook, entry.id)) return { patch: { panel: 'notebook' }, announce: 'Already in the notebook.' };
  const item = makeItem(entry, state.history, state.notebook, now);
  const lineage = item.ancestors.length > 0 ? `, with what it was cut from` : '';
  return { patch: { notebook: [item, ...state.notebook] }, announce: `Saved to the notebook${lineage}.` };
}

export function deleteFromNotebook(state: AppState, id: string): Outcome {
  if (!state.notebook?.some((item) => item.id === id)) return { patch: {} };
  return { patch: { notebook: state.notebook.filter((item) => item.id !== id) }, announce: 'Deleted from the notebook.' };
}

export function setItemTags(state: AppState, id: string, input: string): Outcome {
  if (!state.notebook) return { patch: {} };
  const tags = parseTags(input);
  return { patch: { notebook: state.notebook.map((item) => (item.id === id ? { ...item, tags } : item)) } };
}

/** Puts a kept result back on screen (and back in the history, if it has left it), with its settings. */
export function openFromNotebook(state: AppState, id: string): Outcome {
  const item = state.notebook?.find((i) => i.id === id);
  if (!item) return { patch: {} };
  const inHistory = state.history.some((e) => e.id === item.entry.id);
  const history = inHistory ? state.history : addToHistory(state.history, item.entry);
  const outcome = restore({ ...state, history }, item.entry.id);
  if ('error' in outcome) return outcome;
  return { patch: { ...outcome.patch, history }, announce: 'Opened from the notebook, with its settings.' };
}
