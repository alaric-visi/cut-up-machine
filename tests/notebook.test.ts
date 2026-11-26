import { describe, expect, it } from 'vitest';
import { clearAll, cut, useAsInput, type Outcome } from '../src/app/actions';
import {
  allTags,
  ancestry,
  deleteFromNotebook,
  isNotebookItem,
  makeItem,
  notebookToMarkdown,
  openFromNotebook,
  parseTags,
  readNotebook,
  saveToNotebook,
  setItemTags,
} from '../src/app/notebook';
import { createState, currentEntry, type AppState } from '../src/app/state';
import { makeEntry } from './helpers';

function apply(state: AppState, outcome: Outcome): AppState {
  if ('error' in outcome) throw new Error(outcome.error);
  return { ...state, ...outcome.patch };
}
const start = () => createState({ sources: [{ text: 'one two three four five six', weight: 100 }], notebook: [] });

/** Three generations: a cut, a cut of that, and a cut of that. */
function generations(): AppState {
  let s = start();
  for (let seed = 1; seed <= 3; seed++) {
    s = apply(s, cut(s, seed));
    if (seed < 3) s = apply(s, useAsInput(s));
  }
  return s;
}

describe('saving', () => {
  it('keeps the result with its lineage, newest first', () => {
    let s = generations();
    s = apply(s, saveToNotebook(s, 5));
    expect(s.notebook).toHaveLength(1);
    const [item] = s.notebook!;
    expect(item.entry.id).toBe(currentEntry(s)!.id);
    expect(item.savedAt).toBe(5);
    expect(item.ancestors).toHaveLength(2);
    expect(item.ancestors[0].description).toMatch(/seed 000002/);
    expect(item.ancestors[1].description).toMatch(/seed 000001/);
  });

  it('saving twice does nothing new, and shows the notebook', () => {
    let s = apply(start(), cut(start(), 1));
    s = apply(s, saveToNotebook(s));
    const again = saveToNotebook(s);
    expect(again).toEqual({ patch: { panel: 'notebook' }, announce: 'Already in the notebook.' });
  });

  it('says when storage is blocked', () => {
    const s = apply(createState({ sources: [{ text: 'a b c', weight: 100 }] }), cut(createState({ sources: [{ text: 'a b c', weight: 100 }] }), 1));
    expect(saveToNotebook(s)).toEqual({ error: expect.stringMatching(/blocking storage/) });
  });

  it('lineage survives the history being cleared, through an earlier saved item', () => {
    let s = start();
    s = apply(s, cut(s, 1));
    s = apply(s, useAsInput(s));
    s = apply(s, cut(s, 2));
    s = apply(s, saveToNotebook(s)); // knows about seed 1
    s = apply(s, useAsInput(s));
    s = apply(s, cut(s, 3));
    s = apply(s, { patch: { history: s.history.filter((e) => e.id === currentEntry(s)!.id || e.settings.seed === 2) } });
    s = apply(s, clearAll(s));
    const item = makeItem(currentEntry(s)!, s.history, s.notebook!);
    expect(item.ancestors.map((a) => a.description.match(/seed (\w+)/)![1])).toEqual(['000002', '000001']);
  });

  it('a draw still in the hat is saved as far as it has got', () => {
    const entry = { ...makeEntry('a b'), hat: { order: [0, 1, 2], lineLengths: [3], drawn: 2 } };
    expect(makeItem(entry, [], []).entry.hat).toBeUndefined();
  });

  it('stops at loops', () => {
    const a = makeEntry('a', { id: 'a', parentId: 'b' });
    const b = makeEntry('b', { id: 'b', parentId: 'a' });
    expect(ancestry(a, [a, b], [])).toHaveLength(1);
  });
});

describe('tags, deleting and opening', () => {
  it('parses tags: trimmed, lower case, no repeats', () => {
    expect(parseTags(' Burroughs, cut-up ,, burroughs,  Two   Words ')).toEqual(['burroughs', 'cut-up', 'two words']);
    expect(parseTags('x'.repeat(50))[0]).toHaveLength(32);
  });

  it('sets tags, lists them by use, deletes', () => {
    let s = apply(start(), cut(start(), 1));
    s = apply(s, saveToNotebook(s));
    s = apply(s, cut(s, 2));
    s = apply(s, saveToNotebook(s));
    const [newer, older] = s.notebook!;
    s = apply(s, setItemTags(s, newer.id, 'night, dream'));
    s = apply(s, setItemTags(s, older.id, 'dream'));
    expect(allTags(s.notebook!)).toEqual(['dream', 'night']);
    s = apply(s, deleteFromNotebook(s, older.id));
    expect(s.notebook!.map((i) => i.id)).toEqual([newer.id]);
  });

  it('opens a kept result, putting it back in the history if it has gone', () => {
    let s = apply(start(), cut(start(), 1));
    s = apply(s, saveToNotebook(s));
    const id = s.notebook![0].id;
    const entryId = s.notebook![0].entry.id;
    s = apply(s, cut(s, 2));
    s = apply(s, { patch: { history: s.history.filter((e) => e.id !== entryId) } });
    s = apply(s, openFromNotebook(s, id));
    expect(s.currentId).toBe(entryId);
    expect(s.history[0].id).toBe(entryId);
  });
});

describe('storage and export', () => {
  it('reads back only sound items', () => {
    const good = makeItem(makeEntry('a b c'), [], []);
    expect(isNotebookItem(good)).toBe(true);
    expect(readNotebook([good, { ...good, tags: 'x' }, null, { ...good, entry: {} }])).toEqual([good]);
    expect(readNotebook('nonsense')).toEqual([]);
  });

  it('exports the notebook as Markdown, with tags and lineage', () => {
    const parent = makeEntry('the parent text', { id: 'p' });
    const child = makeEntry('the child\ntext', { id: 'c', parentId: 'p' });
    const item = { ...makeItem(child, [parent], [], Date.UTC(2026, 10, 24, 12)), tags: ['dream'] };
    const md = notebookToMarkdown([item], Date.UTC(2026, 10, 24, 13));
    expect(md).toContain('# Notebook');
    expect(md).toContain('the child  \ntext');
    expect(md).toContain('Tags: dream');
    expect(md).toContain('> the parent text');
  });
});
