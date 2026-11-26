import { linesOf, separator, stanzaBreakBefore, type Arrangement } from '../core/arrangement';
import { SEEDED_MODES } from '../core/fragments';
import { formatSeed } from '../core/random';
import { describeCut, entryText, METHOD_NAMES, type HistoryEntry } from './history';

/**
 * Exports of a result. Plain text is the poem as it reads; the Markdown, card and print
 * versions keep an erasure's blacked-out words as bars, so the page keeps its shape.
 */

export const COLOPHON = 'The Cut Up Machine';
const BAR = '█';

/** The result as lines of text, with erased words as bars and stanza breaks as empty lines. */
export function pageLines(a: Arrangement): string[] {
  const erased = new Set(a.erased ?? []);
  const word = (f: number) => (erased.has(f) ? BAR.repeat(Math.max(1, [...a.fragments[f]].length)) : a.fragments[f]);
  const out: string[] = [];
  linesOf(a).forEach((line, i) => {
    if (stanzaBreakBefore(a, i)) out.push('');
    out.push(line.map((f, k) => (k === 0 ? '' : separator(a.fragments[line[k - 1]], a.fragments[f], a.joiner)) + word(f)).join(''));
  });
  return out;
}

/** Markdown special characters at the start of a line, or anywhere for emphasis, are escaped. */
const escapeMarkdown = (line: string) => line.replace(/([\\`*_[\]#<>|~])/g, '\\$1').replace(/^(\d+)\./, '$1\\.').replace(/^([-+])/, '\\$1');

/** The page as Markdown: hard line breaks inside stanzas, blank lines between them. */
export function markdownBody(a: Arrangement): string {
  const lines = pageLines(a);
  return lines
    .map((line, i) => {
      if (line === '') return '';
      const next = lines[i + 1];
      return escapeMarkdown(line) + (next !== undefined && next !== '' ? '  ' : '');
    })
    .join('\n');
}

/** The result as Markdown, with the recipe in italics below. */
export function toMarkdown(entry: HistoryEntry): string {
  return `${markdownBody(entry.arrangement)}\n\n*${describeCut(entry)}. Made with ${COLOPHON}.*\n`;
}

export function toPlainText(entry: HistoryEntry): string {
  return `${entryText(entry)}\n`;
}

/** A file name that says what the file is: "cut-up-words-4f2a9c.txt". */
export function fileName(entry: HistoryEntry, extension: string, now = new Date(entry.createdAt)): string {
  const method = METHOD_NAMES[entry.settings.mode].toLowerCase().replace(/[^a-z]+/g, '-');
  const stamp = SEEDED_MODES.includes(entry.settings.mode)
    ? formatSeed(entry.settings.seed).toLowerCase()
    : now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  return `cut-up-${method}-${stamp}.${extension}`;
}
