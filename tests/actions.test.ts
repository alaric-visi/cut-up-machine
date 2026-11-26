import { describe, expect, it } from 'vitest';
import {
  clearAll,
  cut,
  dropFragment,
  moveFragmentTo,
  nextSeed,
  recutCurrent,
  redo,
  repeatSeed,
  restore,
  saveEdit,
  sourceKey,
  toggleLock,
  toggleStar,
  undo,
  type Outcome,
} from '../src/app/actions';
import { entryText } from '../src/app/history';
import { createState, currentEntry, type AppState } from '../src/app/state';

const SOURCE = 'one two three four five six\nseven eight nine ten eleven twelve';

/** Applies an outcome, failing the test if it was an error. */
function apply(state: AppState, outcome: Outcome): AppState {
  if ('error' in outcome) throw new Error(outcome.error);
  return { ...state, ...outcome.patch };
}

const text = (t: string) => ({ sources: [{ text: t, weight: 100 }] });
const fresh = (overrides: Partial<AppState> = {}) => createState({ ...text(SOURCE), ...overrides });
const current = (s: AppState) => currentEntry(s)!;

describe('cut', () => {
  it('adds a new entry and shows it', () => {
    const s = apply(fresh(), cut(fresh(), 42));
    expect(s.history).toHaveLength(1);
    expect(current(s).kind).toBe('cut');
    expect(current(s).settings).toEqual({ mode: 'words', chaos: 70, punctuation: 'keep', seed: 42 });
    expect(current(s).sourceKey).toBe(sourceKey(SOURCE));
  });

  it('explains what is wrong instead of cutting nothing', () => {
    expect(cut(fresh({ ...text('  ') }), 1)).toEqual({ error: 'Add some text to cut first.' });
    expect(cut(fresh({ ...text('alone') }), 1)).toEqual({ error: 'Only one word here. Add more text to rearrange.' });
    expect(cut(fresh({ ...text('one line only'), mode: 'lines' }), 1)).toEqual({
      error: 'Only one line here. Add more text to rearrange.',
    });
  });

  it('uses the fixed seed when one is set', () => {
    expect(nextSeed(fresh({ fixedSeed: 77 }))).toBe(77);
    expect(nextSeed(fresh(), () => 0.5)).toBe(0x800000);
  });
});

describe('recutCurrent', () => {
  const first = apply(fresh(), cut(fresh(), 1));

  it('keeps locked fragments in place', () => {
    const lockedFragment = current(first).arrangement.order[3];
    const locked = apply(first, toggleLock(first, lockedFragment));
    for (let seed = 0; seed < 20; seed++) {
      const next = apply(locked, recutCurrent(locked, seed));
      expect(current(next).kind).toBe('recut');
      expect(current(next).arrangement.order[3]).toBe(lockedFragment);
      expect(current(next).locked).toEqual([lockedFragment]);
    }
  });

  it('keeps dropped fragments out', () => {
    const dropped = apply(first, dropFragment(first, 0));
    const gone = current(first).arrangement.order[0];
    const next = apply(dropped, recutCurrent(dropped, 9));
    expect(current(next).arrangement.order).not.toContain(gone);
  });

  it('makes a fresh cut when the text, method or punctuation has changed, or for fold-in', () => {
    const changes: Partial<AppState>[] = [
      { ...text(SOURCE + ' thirteen') },
      { mode: 'lines' },
      { punctuation: 'strip' },
      { mode: 'fold' },
    ];
    for (const change of changes) {
      const s = { ...first, ...change };
      const next = apply(s, recutCurrent(s, 3));
      expect(current(next).kind).toBe('cut');
    }
  });

  it('makes a fresh cut when there is nothing on screen', () => {
    const next = apply(fresh(), recutCurrent(fresh(), 3));
    expect(current(next).kind).toBe('cut');
  });
});

describe('repeatSeed', () => {
  it('cuts again with the seed of the result on screen, so only the settings differ', () => {
    const first = apply(fresh(), cut(fresh(), 1234));
    const calmer = { ...first, chaos: 20 };
    const next = apply(calmer, repeatSeed(calmer));
    expect(current(next).settings.seed).toBe(1234);
    expect(current(next).settings.chaos).toBe(20);
  });
});

describe('toggleLock', () => {
  it('locks and unlocks without adding history', () => {
    const s = apply(fresh(), cut(fresh(), 1));
    const f = current(s).arrangement.order[0];
    const locked = apply(s, toggleLock(s, f));
    expect(current(locked).locked).toEqual([f]);
    expect(locked.history).toHaveLength(1);
    expect(current(apply(locked, toggleLock(locked, f))).locked).toEqual([]);
  });
});

describe('dropFragment / moveFragmentTo', () => {
  const s = apply(fresh(), cut(fresh(), 1));

  it('drop adds an entry without that fragment, and unlocks it', () => {
    const f = current(s).arrangement.order[2];
    const locked = apply(s, toggleLock(s, f));
    const next = apply(locked, dropFragment(locked, 2));
    expect(current(next).kind).toBe('dropped');
    expect(current(next).arrangement.order).not.toContain(f);
    expect(current(next).locked).toEqual([]);
    expect(next.history).toHaveLength(2);
  });

  it('will not drop the last fragment', () => {
    let t = apply(fresh({ ...text('a b') }), cut(fresh({ ...text('a b') }), 1));
    t = apply(t, dropFragment(t, 0));
    expect(dropFragment(t, 0)).toEqual({ error: 'That’s the last fragment, so it stays.' });
  });

  it('move adds an entry with the fragment in its new place', () => {
    const f = current(s).arrangement.order[0];
    const next = apply(s, moveFragmentTo(s, 0, 5));
    expect(current(next).kind).toBe('moved');
    expect(current(next).arrangement.order[5]).toBe(f);
  });

  it('a move to the same place changes nothing', () => {
    expect(moveFragmentTo(s, 2, 2)).toEqual({ patch: {} });
  });
});

describe('saveEdit', () => {
  it('saves edited text as a new entry, keeping line breaks', () => {
    const s = apply(fresh(), cut(fresh(), 1));
    const next = apply({ ...s, editing: true }, saveEdit({ ...s, editing: true }, 'my own\nlines here'));
    expect(current(next).kind).toBe('edited');
    expect(entryText(current(next))).toBe('my own\nlines here');
    expect(next.editing).toBe(false);
  });

  it('refuses an empty edit', () => {
    expect('error' in saveEdit(fresh(), '   ')).toBe(true);
  });
});

describe('history navigation', () => {
  let s = fresh();
  s = apply(s, cut(s, 1));
  s = apply({ ...s, chaos: 20, mode: 'phrases' }, cut({ ...s, chaos: 20, mode: 'phrases', ...text('a, b, c') }, 2));
  const [newest, oldest] = s.history;

  it('restore shows an entry and brings back its settings', () => {
    const r = apply(s, restore(s, oldest.id));
    expect(r.currentId).toBe(oldest.id);
    expect(r.mode).toBe('words');
    expect(r.chaos).toBe(70);
  });

  it('undo steps back and redo steps forward', () => {
    const back = apply(s, undo(s));
    expect(back.currentId).toBe(oldest.id);
    expect(apply(back, redo(back)).currentId).toBe(newest.id);
  });

  it('undo and redo explain when there is nowhere to go', () => {
    expect('error' in redo(s)).toBe(true);
    expect('error' in undo(apply(s, undo(s)))).toBe(true);
  });

  it('starring toggles, and clearing keeps starred entries and the current one', () => {
    const starred = apply(s, toggleStar(s, oldest.id));
    expect(starred.history[1].starred).toBe(true);
    const cleared = apply({ ...starred, currentId: newest.id }, clearAll({ ...starred, currentId: newest.id }));
    expect(cleared.history.map((e) => e.id)).toEqual([newest.id, oldest.id]);
    const unstarred = apply(s, clearAll(s));
    expect(unstarred.history.map((e) => e.id)).toEqual([newest.id]);
  });
});

describe('sourceKey', () => {
  it('ignores surrounding whitespace and differs for different text', () => {
    expect(sourceKey('  abc ')).toBe(sourceKey('abc'));
    expect(sourceKey('abc')).not.toBe(sourceKey('abd'));
  });
});
