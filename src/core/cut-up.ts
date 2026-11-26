import { arrangementDisplacement, compact, limitLines, renderArrangement, type Arrangement, type Joiner } from './arrangement';
import { foldIn, foldTwo } from './fold-in';
import { getFragments, type CutMode, type FragmentMode } from './fragments';
import { randomLineLengths } from './layout';
import { columnsCut, COLUMN_WIDTH } from './methods/columns';
import { eraseByChance } from './methods/erasure';
import { chunk, wordLines } from './methods/layout-text';
import { markovWalk, MAX_MARKOV_WORDS, type Token } from './methods/markov';
import { MAX_PERMUTE_WORDS, permutationLines } from './methods/permute';
import { quartersCut } from './methods/quarters';
import { createSeededRng, type Rng } from './random';
import { applyCase, applyLipogram, DEFAULT_SHAPE, type Shape } from './shape';
import { shuffleOrder } from './shuffle';
import { activeSources, sample, spreadMerge, type ActiveSource, type Source } from './sources';
import { splitLines, wordsFor, type Punctuation } from './tokenize';

/** Everything needed to reproduce a cut exactly, given the same source texts. */
export interface CutSettings {
  mode: CutMode;
  /** 0–100. */
  chaos: number;
  /** 24-bit seed for the random generator. */
  seed: number;
  punctuation: Punctuation;
  /** Constraints; missing means the defaults. */
  shape?: Shape;
}

export interface CutResult {
  arrangement: Arrangement;
  /** The arrangement as text. */
  text: string;
  /** Mean number of places each fragment moved from source order. */
  displacement: number;
}

/** Why a cut could not be made, so the interface can say something useful. */
export type CutProblem = 'empty' | 'one-fragment' | 'needs-two-words';

export class CutError extends Error {
  constructor(readonly problem: CutProblem) {
    super(problem);
  }
}

const joinerFor = (mode: CutMode, punctuation: Punctuation): Joiner =>
  mode === 'phrases' && punctuation === 'strip' ? 'slash' : 'space';

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

type Built = Omit<Arrangement, 'joiner'> & { joiner?: Joiner };

/** The shuffle family (words, phrases, lines, hat): fragments from every source, mixed by weight. */
function pooled(sources: readonly ActiveSource[], unit: FragmentMode, punctuation: Punctuation, rng: Rng) {
  return spreadMerge(
    sources.map((s) => ({ items: sample(getFragments(s.text, unit, punctuation), s.weight, rng), source: s.index })),
  );
}

function build(sources: readonly ActiveSource[], settings: CutSettings, shape: Shape, rng: Rng): Built | null {
  const { mode, chaos, punctuation } = settings;
  const lines = (n: number) => randomLineLengths(n, rng, shape.minLine, shape.maxLine);

  switch (mode) {
    case 'words':
    case 'phrases':
    case 'lines':
    case 'hat': {
      const unit: FragmentMode = mode === 'hat' ? 'words' : mode;
      const pool = pooled(sources, unit, punctuation, rng);
      const n = pool.fragments.length;
      if (n === 0) return null;
      // Tzara's hat is pure chance: every word equally likely to come out next.
      const order = shuffleOrder(n, mode === 'hat' ? 100 : chaos, rng);
      const lineLengths =
        mode === 'phrases' ? [n] : mode === 'lines' ? order.map(() => 1) : lines(n);
      return { ...pool, order, lineLengths };
    }

    case 'fold': {
      if (sources.length >= 2) {
        const page = wordLines(sources.slice(0, 2), punctuation, { reflowBelow: 2, reflowWidth: 10 });
        const aLines = page.lines.filter((l) => page.sources[l[0]] === sources[0].index);
        const bLines = page.lines.filter((l) => page.sources[l[0]] === sources[1].index);
        const { order, lineLengths } = foldTwo(aLines, bLines);
        return { fragments: page.fragments, sources: page.sources, order, lineLengths };
      }
      const fold = foldIn(sources[0].text, punctuation);
      return { fragments: fold.words, order: fold.order, lineLengths: fold.lineLengths };
    }

    case 'quarters': {
      const page = wordLines(sources, punctuation, { reflowBelow: 4, reflowWidth: 8 });
      if (page.fragments.length === 0) return null;
      const { order, lineLengths } = quartersCut(page.lines, rng);
      return { fragments: page.fragments, sources: page.sources, order, lineLengths };
    }

    case 'columns': {
      const page = wordLines(sources, punctuation);
      if (page.fragments.length === 0) return null;
      // One text is split into two columns; several texts become a column each.
      const bySource = sources.map((s) => page.lines.filter((l) => page.sources[l[0]] === s.index).flat());
      const columnWords =
        bySource.length >= 2 ? bySource : (() => {
          const all = bySource[0];
          const half = Math.ceil(all.length / 2);
          return [all.slice(0, half), all.slice(half)];
        })();
      const columns = columnWords.map((words) => chunk(words, COLUMN_WIDTH));
      const { order, lineLengths } = columnsCut(columns, chaos, rng);
      return { fragments: page.fragments, sources: page.sources, order, lineLengths };
    }

    case 'erasure': {
      // Long single lines are reflowed so the page reads like a page.
      const page = wordLines(sources, punctuation, { reflowBelow: 2, reflowWidth: 10 });
      const n = page.fragments.length;
      if (n === 0) return null;
      const lineLengths = page.lines.map((l) => l.length);
      return { fragments: page.fragments, sources: page.sources, order: identity(n), lineLengths, erased: eraseByChance(identity(n), chaos, rng) };
    }

    case 'permute': {
      const first = splitLines(sources[0].text)[0] ?? '';
      const words = wordsFor(first, punctuation).slice(0, MAX_PERMUTE_WORDS);
      if (words.length < 2) throw new CutError('needs-two-words');
      const rows = permutationLines(words, rng);
      const fragments = rows.flat();
      return { fragments, order: identity(fragments.length), lineLengths: rows.map((r) => r.length) };
    }

    case 'markov': {
      const sequences: Token[][] = sources.map((s) => wordsFor(s.text, punctuation).map((word) => ({ word, source: s.index })));
      const total = Math.min(MAX_MARKOV_WORDS, sequences.reduce((sum, seq) => sum + seq.length, 0));
      if (total === 0) return null;
      // Low chaos follows pairs of words, keeping longer stretches intact; high chaos follows single words.
      const walk = markovWalk(sequences, chaos < 50 ? 2 : 1, total, rng);
      return {
        fragments: walk.map((t) => t.word),
        sources: walk.map((t) => t.source),
        order: identity(walk.length),
        lineLengths: lines(walk.length),
      };
    }
  }
}

function normalizeSources(input: string | readonly Source[]): Source[] {
  return typeof input === 'string' ? [{ text: input, weight: 100 }] : [...input];
}

/**
 * Runs one cut over one or more sources. Returns null when there is nothing to cut, and
 * throws a CutError when the method can't work with what it was given.
 *
 * Pure and reproducible: the same sources and settings always give the same result.
 * A single source at full weight with the default shape cuts exactly as earlier versions did.
 */
export function cutUp(input: string | readonly Source[], settings: CutSettings): CutResult | null {
  const shape = settings.shape ?? DEFAULT_SHAPE;
  const prepared = normalizeSources(input).map((s) => ({ ...s, text: applyLipogram(s.text, shape.lipogram).trim() }));
  const sources = activeSources(prepared);
  if (sources.length === 0) return null;

  const rng = createSeededRng(settings.seed);
  const built = build(sources, settings, shape, rng);
  if (!built || built.order.length === 0) return null;

  let arrangement: Arrangement = {
    fragments: built.fragments.map((f) => applyCase(f, shape.letterCase)),
    order: built.order,
    lineLengths: built.lineLengths,
    joiner: built.joiner ?? joinerFor(settings.mode, settings.punctuation),
  };
  if (built.erased) arrangement.erased = built.erased;
  if (sources.length > 1 && built.sources) arrangement.sources = built.sources;
  arrangement = compact(limitLines(arrangement, shape.maxLines));
  if (shape.stanza > 0) arrangement.stanza = shape.stanza;
  return finish(arrangement);
}

function finish(arrangement: Arrangement): CutResult {
  return { arrangement, text: renderArrangement(arrangement), displacement: arrangementDisplacement(arrangement.order) };
}

/**
 * Cuts an existing arrangement again (the shuffle family: words, phrases, lines).
 *
 * - **Locked** fragments (indices into `previous.fragments`) keep their exact position.
 * - **Dropped** fragments (those not in `previous.order`) stay out.
 * - Everything else is shuffled afresh from source order, with the given chaos and seed.
 *
 * In words mode the line breaks are kept when anything is locked, so locked words stay put on
 * screen as well as in sequence; with nothing locked, the lines are drawn again.
 */
export function recut(previous: Arrangement, settings: CutSettings, locked: Iterable<number> = []): CutResult {
  const { mode, chaos, seed } = settings;
  const shape = settings.shape ?? DEFAULT_SHAPE;
  const rng = createSeededRng(seed);
  const n = previous.order.length;

  const lockedAt = new Map<number, number>(); // position → fragment
  for (const f of locked) {
    const position = previous.order.indexOf(f);
    if (position !== -1) lockedAt.set(position, f);
  }

  const lockedSet = new Set(lockedAt.values());
  const free = [...previous.order].sort((a, b) => a - b).filter((f) => !lockedSet.has(f));
  const shuffled = shuffleOrder(free.length, chaos, rng).map((k) => free[k]);

  const order: number[] = [];
  let next = 0;
  for (let position = 0; position < n; position++) {
    order.push(lockedAt.get(position) ?? shuffled[next++]);
  }

  const keepLines = mode === 'words' && lockedAt.size > 0;
  const lineLengths = keepLines
    ? previous.lineLengths
    : mode === 'lines'
      ? order.map(() => 1)
      : mode === 'phrases'
        ? [n]
        : randomLineLengths(n, rng, shape.minLine, shape.maxLine);
  return finish({ ...previous, order, lineLengths });
}

/**
 * Re-cuts an erasure: words stay where they are, and chance blacks out a fresh selection.
 * Locked words keep whatever state they are in (kept or erased).
 */
export function recutErasure(previous: Arrangement, settings: CutSettings, locked: Iterable<number> = []): CutResult {
  const rng = createSeededRng(settings.seed);
  const erasedNow = new Set(previous.erased ?? []);
  const keep = new Map<number, boolean>();
  for (const f of locked) keep.set(f, !erasedNow.has(f));
  return finish({ ...previous, erased: eraseByChance(previous.order, settings.chaos, rng, keep) });
}
