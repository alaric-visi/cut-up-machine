import { describe, expect, it } from 'vitest';
import {
  addSource,
  cut,
  drawFromHat,
  dropFragment,
  recutCurrent,
  removeSource,
  replaceSourceText,
  restore,
  setShape,
  setSourceText,
  setWeight,
  sourceKey,
  sourcesKey,
  toggleErase,
  useAsInput,
  type Outcome,
} from '../src/app/actions';
import { describeCut, entryText } from '../src/app/history';
import { createState, currentEntry, type AppState } from '../src/app/state';
import { DEFAULT_SHAPE } from '../src/core/shape';

const A = 'one two three four five six seven eight nine ten';
const B = 'ALPHA BETA GAMMA DELTA EPSILON ZETA ETA THETA IOTA KAPPA';

function apply(state: AppState, outcome: Outcome): AppState {
  if ('error' in outcome) throw new Error(outcome.error);
  return { ...state, ...outcome.patch };
}
const error = (outcome: Outcome) => ('error' in outcome ? outcome.error : null);
const fresh = (overrides: Partial<AppState> = {}) => createState({ sources: [{ text: A, weight: 100 }], ...overrides });
const current = (s: AppState) => currentEntry(s)!;

describe('sources', () => {
  it('adds texts up to four, opening each new one', () => {
    let s = fresh();
    for (let i = 1; i < 4; i++) {
      s = apply(s, addSource(s));
      expect(s.sources).toHaveLength(i + 1);
      expect(s.activeSource).toBe(i);
    }
    expect(error(addSource(s))).toMatch(/Up to 4/);
  });

  it('types into the open text only', () => {
    let s = apply(fresh(), addSource(fresh()));
    s = apply(s, setSourceText(s, B));
    expect(s.sources.map((x) => x.text)).toEqual([A, B]);
  });

  it('removing a text keeps the open one open, and a lone text goes back to full weight', () => {
    let s = apply(fresh(), addSource(fresh()));
    s = apply(s, setSourceText(s, B));
    s = apply(s, setWeight(s, 0, 30));
    s = apply(s, removeSource(s, 1));
    expect(s.sources).toEqual([{ text: A, weight: 100 }]);
    expect(s.activeSource).toBe(0);
    expect(removeSource(s, 0)).toEqual({ patch: {} });
  });

  it('cuts every text together and says which is which', () => {
    let s = apply(fresh(), addSource(fresh()));
    s = apply(s, setSourceText(s, B));
    s = apply(s, cut(s, 9));
    const entry = current(s);
    expect(entry.arrangement.order).toHaveLength(20);
    expect(new Set(entry.arrangement.sources)).toEqual(new Set([0, 1]));
    expect(describeCut(entry)).toMatch(/^Words · A\+B · chaos 70/);
  });

  it('weight 0 leaves a text out, and says so if nothing is left', () => {
    let s = apply(fresh(), addSource(fresh()));
    s = apply(s, setSourceText(s, B));
    s = apply(s, setWeight(s, 1, 0));
    s = apply(s, cut(s, 9));
    expect(entryText(current(s))).not.toMatch(/ALPHA/);
    s = apply(s, setWeight(s, 0, 0));
    expect(error(cut(s, 9))).toMatch(/0%/);
  });

  it('one full-weight text has the same fingerprint as before, so old cuts stay re-cuttable', () => {
    expect(sourcesKey([{ text: A, weight: 100 }])).toBe(sourceKey(A));
    expect(sourcesKey([{ text: A, weight: 50 }])).not.toBe(sourceKey(A));
    expect(sourcesKey([{ text: A, weight: 100 }, { text: '', weight: 100 }])).toBe(sourceKey(A));
  });
});

describe('lineage', () => {
  it('a result used as input becomes the parent of the next cuts, and of changes to them', () => {
    let s = apply(fresh(), cut(fresh(), 1));
    const parent = current(s).id;
    s = apply(s, useAsInput(s));
    expect(s.sources[0].text).toBe(entryText(currentEntry(s)!));
    expect(s.sourceParent).toBe(parent);
    s = apply(s, cut(s, 2));
    expect(current(s).parentId).toBe(parent);
    s = apply(s, dropFragment(s, 0));
    expect(current(s).parentId).toBe(parent);
  });

  it('new text from outside, or clearing the text, ends the lineage', () => {
    let s = apply(fresh(), cut(fresh(), 1));
    s = apply(s, useAsInput(s));
    expect(apply(s, replaceSourceText(s, B)).sourceParent).toBeNull();
    expect(apply(s, setSourceText(s, 'edited a little')).sourceParent).not.toBeNull();
    expect(apply(s, setSourceText(s, '  ')).sourceParent).toBeNull();
  });
});

describe("Tzara's hat", () => {
  const start = apply(fresh({ mode: 'hat' }), cut(fresh({ mode: 'hat' }), 5));

  it('starts with one word out of the hat', () => {
    const entry = current(start);
    expect(entry.arrangement.order).toHaveLength(1);
    expect(entry.hat).toMatchObject({ drawn: 1 });
    expect(entry.hat!.order).toHaveLength(10);
  });

  it('draws one at a time in the order the seed chose, then the rest', () => {
    const full = current(start).hat!.order;
    let s = apply(start, drawFromHat(start, 1));
    expect(current(s).arrangement.order).toEqual(full.slice(0, 2));
    expect(s.history).toHaveLength(1); // drawing changes the entry, it doesn't add one
    s = apply(s, drawFromHat(s, 'rest'));
    expect(current(s).arrangement.order).toEqual(full);
    expect(current(s).hat).toBeUndefined();
  });

  it('won’t rearrange until the hat is empty', () => {
    expect(error(dropFragment(start, 0))).toMatch(/Draw the rest/);
  });

  it('the hat is the same draw every time for the same seed', () => {
    const again = apply(fresh({ mode: 'hat' }), cut(fresh({ mode: 'hat' }), 5));
    expect(current(again).hat!.order).toEqual(current(start).hat!.order);
  });
});

describe('erasure', () => {
  const start = apply(fresh({ mode: 'erasure', chaos: 50 }), cut(fresh({ mode: 'erasure', chaos: 50 }), 3));

  it('a click erases a word or brings it back, and locks it', () => {
    const entry = current(start);
    const kept = entry.arrangement.order.find((f) => !entry.arrangement.erased!.includes(f))!;
    let s = apply(start, toggleErase(start, kept));
    expect(current(s).arrangement.erased).toContain(kept);
    expect(current(s).locked).toContain(kept);
    s = apply(s, toggleErase(s, kept));
    expect(current(s).arrangement.erased).not.toContain(kept);
  });

  it('re-cut keeps the words you chose', () => {
    const entry = current(start);
    const kept = entry.arrangement.order.find((f) => !entry.arrangement.erased!.includes(f))!;
    let s = apply(start, toggleErase(start, kept));
    for (let seed = 0; seed < 10; seed++) {
      const next = apply(s, recutCurrent(s, seed));
      expect(current(next).kind).toBe('recut');
      expect(current(next).arrangement.erased).toContain(kept);
    }
  });

  it('never erases the last word', () => {
    let s = start;
    const order = current(s).arrangement.order;
    for (const f of order) {
      if (!current(s).arrangement.erased!.includes(f)) {
        const outcome = toggleErase(s, f);
        if ('error' in outcome) {
          expect(outcome.error).toMatch(/last word/);
          return;
        }
        s = apply(s, outcome);
      }
    }
    throw new Error('erased every word');
  });
});

describe('shape', () => {
  it('is applied to cuts, recorded with them, and restored with them', () => {
    let s = apply(fresh(), setShape(fresh(), { letterCase: 'upper', stanza: 2, minLine: 2, maxLine: 2 }));
    s = apply(s, cut(s, 4));
    expect(entryText(current(s))).toBe(entryText(current(s)).toUpperCase());
    expect(current(s).settings.shape).toMatchObject({ letterCase: 'upper', stanza: 2 });
    const id = current(s).id;
    s = apply(s, setShape(s, { letterCase: 'asis' }));
    s = apply(s, restore(s, id));
    expect(s.shape.letterCase).toBe('upper');
  });

  it('a default shape is not stored, so plain cuts look as they always did', () => {
    const s = apply(fresh(), cut(fresh(), 4));
    expect(current(s).settings.shape).toBeUndefined();
    expect(apply(s, restore(s, current(s).id)).shape).toEqual(DEFAULT_SHAPE);
  });

  it('a changed shape means Re-cut starts afresh', () => {
    let s = apply(fresh(), cut(fresh(), 4));
    s = apply(s, setShape(s, { stanza: 3 }));
    expect(current(apply(s, recutCurrent(s, 5))).kind).toBe('cut');
  });

  it('explains a lipogram that leaves nothing', () => {
    const s = createState({ sources: [{ text: 'the tree, the green', weight: 100 }], shape: { ...DEFAULT_SHAPE, lipogram: 'e' } });
    expect(error(cut(s, 1))).toMatch(/Every word has a “e”/);
  });

  it('explains what Permute needs', () => {
    const s = createState({ sources: [{ text: 'alone\nsecond line', weight: 100 }], mode: 'permute' });
    expect(error(cut(s, 1))).toMatch(/first line/);
  });
});
