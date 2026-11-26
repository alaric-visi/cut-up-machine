import { describe, expect, it } from 'vitest';
import {
  addToHistory,
  clearHistory,
  describeCut,
  entryText,
  formatTime,
  HISTORY_LIMIT,
  preview,
  PREVIEW_LENGTH,
  replaceEntry,
  stepFrom,
} from '../src/app/history';
import { dropAt } from '../src/core/arrangement';
import { makeEntry } from './helpers';

const entries = (n: number) => Array.from({ length: n }, (_, i) => makeEntry(`cut ${i}`, { id: `e${i}` }));

describe('addToHistory', () => {
  it('puts the newest entry first', () => {
    const [a, b] = entries(2);
    expect(addToHistory([a], b).map((e) => e.id)).toEqual(['e1', 'e0']);
  });

  it(`keeps ${HISTORY_LIMIT} entries, dropping the oldest`, () => {
    let h = entries(0);
    for (const e of entries(HISTORY_LIMIT + 5)) h = addToHistory(h, e);
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0].id).toBe(`e${HISTORY_LIMIT + 4}`);
    expect(h.at(-1)!.id).toBe('e5');
  });

  it('never pushes out starred entries', () => {
    let h = [makeEntry('keep me', { id: 'star', starred: true })];
    for (const e of entries(HISTORY_LIMIT + 10)) h = addToHistory(h, e, HISTORY_LIMIT);
    expect(h.some((e) => e.id === 'star')).toBe(true);
    expect(h).toHaveLength(HISTORY_LIMIT);
  });
});

describe('replaceEntry / clearHistory', () => {
  it('replaces by id', () => {
    const h = entries(3);
    const changed = { ...h[1], starred: true };
    expect(replaceEntry(h, changed)[1].starred).toBe(true);
    expect(replaceEntry(h, changed)[0]).toBe(h[0]);
  });

  it('clearing keeps starred entries and the one on screen', () => {
    const h = entries(4);
    h[2] = { ...h[2], starred: true };
    expect(clearHistory(h, 'e0').map((e) => e.id)).toEqual(['e0', 'e2']);
  });
});

describe('stepFrom (undo/redo)', () => {
  const h = entries(3); // e0 newest … e2 oldest
  it('steps back to older and forward to newer entries', () => {
    expect(stepFrom(h, 'e0', 'back')!.id).toBe('e1');
    expect(stepFrom(h, 'e1', 'forward')!.id).toBe('e0');
  });

  it('stops at the ends', () => {
    expect(stepFrom(h, 'e2', 'back')).toBeNull();
    expect(stepFrom(h, 'e0', 'forward')).toBeNull();
    expect(stepFrom(h, 'missing', 'back')).toBeNull();
  });
});

describe('entryText / preview', () => {
  it('renders the arrangement', () => {
    expect(entryText(makeEntry('rub out the word'))).toBe('rub out the word');
  });

  it(`shortens text over ${PREVIEW_LENGTH} characters`, () => {
    expect(preview('short')).toBe('short');
    const p = preview('y'.repeat(200));
    expect(p).toHaveLength(PREVIEW_LENGTH + 1);
    expect(p.endsWith('…')).toBe(true);
  });
});

describe('describeCut', () => {
  it('names the method, chaos, seed and how far fragments moved', () => {
    expect(describeCut(makeEntry())).toBe('Words · chaos 70 · seed 4F2A9C · moved 3.3');
  });

  it('leaves out chaos and seed for fold-in', () => {
    const fold = makeEntry('a b', { settings: { mode: 'fold', chaos: 70, seed: 1, punctuation: 'keep' } });
    expect(describeCut(fold)).toBe('Fold-in · moved 3.3');
  });

  it('counts locked and dropped fragments, and notes stripped punctuation', () => {
    const base = makeEntry('a b c d');
    const entry = {
      ...base,
      arrangement: dropAt(base.arrangement, 0),
      locked: [1, 2],
      settings: { ...base.settings, punctuation: 'strip' as const },
    };
    expect(describeCut(entry)).toBe('Words · chaos 70 · seed 4F2A9C · no punctuation · moved 3.3 · 2 locked · 1 dropped');
  });
});

describe('formatTime', () => {
  it('shows the time for today and the date for earlier days', () => {
    const now = new Date('2026-11-24T20:41:00').getTime();
    expect(formatTime(now - 60_000, now)).toBe('20:40');
    expect(formatTime(new Date('2026-11-20T09:00:00').getTime(), now)).toBe('20 Nov');
  });
});
