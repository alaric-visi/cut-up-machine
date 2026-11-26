import { describe, expect, it } from 'vitest';
import {
  deserialize,
  loadState,
  loadTheme,
  saveState,
  saveTheme,
  serialize,
  STORAGE_KEY,
  THEME_KEY,
  type PersistedState,
  type StorageLike,
} from '../src/app/persistence';
import { renderArrangement } from '../src/core/arrangement';
import { DEFAULT_SHAPE } from '../src/core/shape';
import { makeEntry } from './helpers';

const state: PersistedState = {
  sources: [
    { text: 'I am the word', weight: 100 },
    { text: 'rub out the word', weight: 40 },
  ],
  activeSource: 1,
  sourceParent: 'b',
  mode: 'phrases',
  chaos: 40,
  punctuation: 'strip',
  shape: { ...DEFAULT_SHAPE, stanza: 4, lipogram: 'e' },
  fixedSeed: 0xabc,
  clickAction: 'drop',
  history: [makeEntry('newest', { id: 'a' }), makeEntry('older', { id: 'b', starred: true })],
  currentId: 'b',
};

function memoryStorage(limit = Infinity): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > limit) throw new DOMException('full', 'QuotaExceededError');
      data.set(k, v);
    },
  };
}

describe('serialize / deserialize', () => {
  it('round-trips everything, including which entry is on screen', () => {
    expect(deserialize(serialize(state))).toEqual(state);
  });

  it('tags the data with a version', () => {
    expect(JSON.parse(serialize(state)).version).toBe(3);
  });

  it('returns nothing for missing, broken or unknown-version data', () => {
    expect(deserialize(null)).toEqual({});
    expect(deserialize('{not json')).toEqual({});
    expect(deserialize('[1,2]')).toEqual({});
    expect(deserialize(JSON.stringify({ ...JSON.parse(serialize(state)), version: 99 }))).toEqual({});
  });

  it('keeps good fields and drops bad ones individually', () => {
    const raw = JSON.stringify({
      version: 3,
      sources: [{ text: 'kept', weight: 100 }],
      activeSource: 7,
      mode: 'tzara',
      chaos: 400,
      fixedSeed: -3,
      clickAction: 'smash',
      shape: { minLine: 0 },
    });
    expect(deserialize(raw)).toEqual({ sources: [{ text: 'kept', weight: 100 }], activeSource: 0 });
  });

  it('refuses a malformed list of sources as a whole', () => {
    const tooMany = Array.from({ length: 5 }, () => ({ text: 'x', weight: 100 }));
    for (const sources of [[], tooMany, [{ text: 'x', weight: 300 }], [{ text: 3, weight: 100 }]]) {
      expect(deserialize(JSON.stringify({ version: 3, sources })).sources).toBeUndefined();
    }
  });

  it('keeps a hat still being drawn from, and refuses one that doesn’t add up', () => {
    const entry = makeEntry('a b c d', { id: 'h' });
    const hat = { order: [2, 0, 3, 1], lineLengths: [4], drawn: 2 };
    const ok = deserialize(JSON.stringify({ version: 3, history: [{ ...entry, hat }] }));
    expect(ok.history?.[0].hat).toEqual(hat);
    const bad = deserialize(JSON.stringify({ version: 3, history: [{ ...entry, hat: { ...hat, lineLengths: [3] } }] }));
    expect(bad.history).toEqual([]);
  });

  it('drops malformed entries, keeps valid ones, and falls back to the newest for the current one', () => {
    const good = makeEntry('good', { id: 'g' });
    const raw = JSON.stringify({
      version: 2,
      currentId: 'gone',
      history: [
        good,
        { ...makeEntry('bad order', { id: 'x' }), arrangement: { fragments: ['a'], order: [3], lineLengths: [1], joiner: 'space' } },
        { ...makeEntry('bad lock', { id: 'y' }), locked: [99] },
        { ...makeEntry('bad kind', { id: 'z' }), kind: 'shredded' },
      ],
    });
    const out = deserialize(raw);
    expect(out.history?.map((h) => h.id)).toEqual(['g']);
    expect(out.currentId).toBe('g');
  });
});

describe('migration from version 2 (phases 2 and 3)', () => {
  it('turns the one source text into source A, keeping the rest', () => {
    const v2 = JSON.stringify({ version: 2, source: 'kept', mode: 'lines', chaos: 30, history: [makeEntry('a b', { id: 'q' })], currentId: 'q' });
    const out = deserialize(v2);
    expect(out.sources).toEqual([{ text: 'kept', weight: 100 }]);
    expect(out.activeSource).toBe(0);
    expect(out.mode).toBe('lines');
    expect(out.currentId).toBe('q');
  });
});

describe('migration from version 1 (phase 1)', () => {
  it('rebuilds each cut from its text, keeping lines, settings and the newest as current', () => {
    const v1 = JSON.stringify({
      version: 1,
      source: 'kept',
      mode: 'lines',
      chaos: 30,
      punctuation: 'keep',
      history: [
        { text: 'line two\nline one', settings: { mode: 'lines', chaos: 30, seed: 5, punctuation: 'keep' }, displacement: 1, fromSelection: false, createdAt: 1 },
        { text: 'no settings' },
      ],
    });
    const out = deserialize(v1);
    expect(out.sources).toEqual([{ text: 'kept', weight: 100 }]);
    expect(out.history).toHaveLength(1);
    const [entry] = out.history!;
    expect(renderArrangement(entry.arrangement)).toBe('line two\nline one');
    expect(entry.settings.seed).toBe(5);
    expect(entry.kind).toBe('cut');
    expect(out.currentId).toBe(entry.id);
  });
});

describe('loadState / saveState', () => {
  it('saves under the key and loads it back', () => {
    const storage = memoryStorage();
    expect(saveState(storage, state)).toBe(true);
    expect(storage.data.has(STORAGE_KEY)).toBe(true);
    expect(loadState(storage).sources?.[0].text).toBe('I am the word');
  });

  it('when storage is full, leaves out old unstarred entries until it fits', () => {
    const many = Array.from({ length: 30 }, (_, i) => makeEntry(`entry number ${i} `.repeat(20), { id: `m${i}` }));
    const big: PersistedState = { ...state, history: [...many, makeEntry('starred', { id: 's', starred: true })], currentId: 'm0' };
    const full = serialize(big).length;
    const storage = memoryStorage(Math.floor(full * 0.6));
    expect(saveState(storage, big)).toBe(true);
    const saved = loadState(storage).history!;
    expect(saved.length).toBeLessThan(big.history.length);
    expect(saved.some((e) => e.id === 's')).toBe(true);
    expect(saved.some((e) => e.id === 'm0')).toBe(true);
  });

  it('never throws when storage is missing or broken', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadState(undefined)).toEqual({});
    expect(loadState(broken)).toEqual({});
    expect(saveState(undefined, state)).toBe(false);
    expect(saveState(broken, { ...state, history: [] })).toBe(false);
  });
});

describe('theme', () => {
  it('is stored on its own and defaults to system', () => {
    const storage = memoryStorage();
    expect(loadTheme(storage)).toBe('system');
    saveTheme(storage, 'dark');
    expect(storage.data.get(THEME_KEY)).toBe('dark');
    expect(loadTheme(storage)).toBe('dark');
    storage.data.set(THEME_KEY, 'purple');
    expect(loadTheme(storage)).toBe('system');
  });
});
