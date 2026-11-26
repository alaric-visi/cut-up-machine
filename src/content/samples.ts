/**
 * Public-domain texts to try the machine on. All were published long before 1929;
 * the texts follow Project Gutenberg editions. The texts live in sample-texts.ts and are
 * loaded only when someone picks one, to keep the first download small.
 */
export interface Sample {
  id: string;
  /** Short button label. */
  label: string;
  /** Full credit, announced when the sample loads. */
  credit: string;
}

export const SAMPLES: readonly Sample[] = [
  {
    id: 'sonnet-18',
    label: 'Sonnet 18',
    credit: 'William Shakespeare, Sonnet 18 (1609)',
  },
  {
    id: 'song-of-myself',
    label: 'Song of Myself',
    credit: 'Walt Whitman, Song of Myself, section 1 (1891–92 text)',
  },
  {
    id: 'moby-dick',
    label: 'Moby-Dick',
    credit: 'Herman Melville, Moby-Dick, chapter 1 (1851)',
  },
  {
    id: 'ecclesiastes',
    label: 'Ecclesiastes',
    credit: 'Ecclesiastes 1:2–9, King James Version (1611)',
  },
];

/** Fetches a sample's text. */
export async function loadSampleText(id: string): Promise<string> {
  const { SAMPLE_TEXTS } = await import('./sample-texts');
  return SAMPLE_TEXTS[id] ?? '';
}
