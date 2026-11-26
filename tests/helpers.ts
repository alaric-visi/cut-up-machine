import { arrangementFromText } from '../src/core/arrangement';
import type { HistoryEntry } from '../src/app/history';

/** A history entry for tests, built from text, with sensible defaults. */
export function makeEntry(text = 'rub out the word', overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: overrides.id ?? `id-${text}`,
    kind: 'cut',
    arrangement: arrangementFromText(text, 'words'),
    locked: [],
    settings: { mode: 'words', chaos: 70, seed: 0x4f2a9c, punctuation: 'keep' },
    sourceKey: 'k',
    displacement: 3.25,
    starred: false,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}
