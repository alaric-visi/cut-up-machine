import { describe, expect, it } from 'vitest';
import { cut, openShared, type Outcome } from '../src/app/actions';
import { fileName, pageLines, toMarkdown, toPlainText } from '../src/app/export';
import { entryText } from '../src/app/history';
import { createState, currentEntry, type AppState } from '../src/app/state';
import { DEFAULT_SHAPE } from '../src/core/shape';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  decodeShare,
  encodeShare,
  fromWire,
  SHARE_PREFIX,
  type SharedCut,
} from '../src/core/share';
import { makeEntry } from './helpers';

const shared: SharedCut = {
  settings: { mode: 'erasure', chaos: 55, seed: 0xabcdef, punctuation: 'strip', shape: { ...DEFAULT_SHAPE, stanza: 3 } },
  sources: [
    { text: 'Shall I compare thee to a summer’s day? ✂ 日本語', weight: 100 },
    { text: 'rub out the word', weight: 40 },
  ],
};

describe('share links', () => {
  it('round-trip a recipe with its texts, compressed', async () => {
    const hash = await encodeShare(shared);
    expect(hash.startsWith(`${SHARE_PREFIX}z`)).toBe(true);
    expect(await decodeShare(hash)).toEqual(shared);
  });

  it('round-trip a recipe without texts', async () => {
    const recipe = { settings: { mode: 'words', chaos: 70, seed: 1, punctuation: 'keep' } } as const;
    expect(await decodeShare(await encodeShare(recipe))).toEqual(recipe);
  });

  it('compression keeps long texts short enough to share', async () => {
    const long = 'the word is a virus and the virus is a word '.repeat(150);
    const hash = await encodeShare({ settings: shared.settings, sources: [{ text: long, weight: 100 }] });
    expect(hash.length).toBeLessThan(long.length / 5);
  });

  it('read plain JSON links too', async () => {
    const json = new TextEncoder().encode(JSON.stringify({ v: 1, m: 'lines', c: 10, s: 5 }));
    expect(await decodeShare(`${SHARE_PREFIX}j${bytesToBase64Url(json)}`)).toEqual({
      settings: { mode: 'lines', chaos: 10, seed: 5, punctuation: 'keep' },
    });
  });

  it('refuse anything damaged or out of range', async () => {
    expect(await decodeShare('#other')).toBeNull();
    expect(await decodeShare(`${SHARE_PREFIX}znot-deflate`)).toBeNull();
    expect(await decodeShare(`${SHARE_PREFIX}j%%%`)).toBeNull();
    expect(fromWire({ v: 1, m: 'shred', c: 1, s: 1 })).toBeNull();
    expect(fromWire({ v: 1, m: 'words', c: 101, s: 1 })).toBeNull();
    expect(fromWire({ v: 1, m: 'words', c: 1, s: 2 ** 24 })).toBeNull();
    expect(fromWire({ v: 1, m: 'words', c: 1, s: 1, t: [] })).toBeNull();
    expect(fromWire({ v: 1, m: 'words', c: 1, s: 1, t: [['a', 500]] })).toBeNull();
    expect(fromWire({ v: 2, m: 'words', c: 1, s: 1 })).toBeNull();
  });

  it('base64url survives every byte', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(base64UrlToBytes(bytesToBase64Url(bytes))).toEqual(bytes);
  });
});

describe('opening a shared cut', () => {
  const apply = (state: AppState, outcome: Outcome) => {
    if ('error' in outcome) throw new Error(outcome.error);
    return { ...state, ...outcome.patch };
  };

  it('with texts, reproduces the cut exactly', () => {
    const sender = apply(createState({ sources: shared.sources, mode: 'erasure', chaos: 55, punctuation: 'strip', shape: shared.settings.shape! }), cut(createState({ sources: shared.sources, mode: 'erasure', chaos: 55, punctuation: 'strip', shape: shared.settings.shape! }), shared.settings.seed));
    const receiver = apply(createState(), openShared(createState(), shared));
    expect(entryText(currentEntry(receiver)!)).toBe(entryText(currentEntry(sender)!));
    expect(receiver.sources).toEqual(shared.sources);
    expect(receiver.fixedSeed).toBeNull();
  });

  it('without texts, sets the method and pins the seed for your own text', () => {
    const s = createState({ sources: [{ text: 'mine', weight: 100 }] });
    const out = apply(s, openShared(s, { settings: shared.settings }));
    expect(out.sources[0].text).toBe('mine');
    expect(out.mode).toBe('erasure');
    expect(out.fixedSeed).toBe(0xabcdef);
    expect(out.history).toEqual([]);
  });
});

describe('export', () => {
  const erasure = {
    ...makeEntry('rub out the word\ncut the lines'),
    settings: { mode: 'erasure', chaos: 50, seed: 0x4f2a9c, punctuation: 'keep' },
  } as ReturnType<typeof makeEntry>;
  erasure.arrangement = { ...erasure.arrangement, erased: [1, 5], stanza: 1 };

  it('keeps erased words as bars and stanzas as blank lines on the page', () => {
    expect(pageLines(erasure.arrangement)).toEqual(['rub ███ the word', '', 'cut ███ lines']);
  });

  it('plain text is the poem as it reads', () => {
    expect(toPlainText(erasure)).toBe('rub the word\n\ncut lines\n');
  });

  it('Markdown escapes the text, breaks lines, and says how it was made', () => {
    const entry = makeEntry('# not a heading\n*not emphasis*\n1. not a list');
    expect(toMarkdown(entry).split('\n').slice(0, 3)).toEqual(['\\# not a heading  ', '\\*not emphasis\\*  ', '1\\. not a list']);
    expect(toMarkdown(entry)).toMatch(/\*Words · chaos 70 · seed .+ Made with The Cut Up Machine\.\*\n$/);
  });

  it('names files after the method and seed', () => {
    expect(fileName(erasure, 'txt')).toBe('cut-up-erasure-4f2a9c.txt');
    const fold = { ...erasure, settings: { ...erasure.settings, mode: 'fold' as const } };
    expect(fileName(fold, 'png', new Date('2026-11-24T20:41:00Z'))).toBe('cut-up-fold-in-20261124-2041.png');
  });
});
