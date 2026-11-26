/**
 * Share links and exports. Loaded when first used, so the page doesn't carry it up front.
 */
import { sourcesKey } from '../app/actions';
import { COLOPHON, fileName, pageLines, toMarkdown, toPlainText } from '../app/export';
import { describeCut, type HistoryEntry } from '../app/history';
import { linesOf, separator, stanzaBreakBefore } from '../core/arrangement';
import { decodeShare, encodeShare, MAX_LINK_LENGTH, type SharedCut } from '../core/share';
import type { Source } from '../core/sources';
import { DISPLAY_WORDS } from './hero';

export { decodeShare, toMarkdown, toPlainText, fileName, pageLines };

const linkFor = (hash: string) => `${location.origin}${location.pathname}${location.search}${hash}`;

export interface Link {
  url: string;
  /** Set when the link carries less than was asked for, saying why. */
  note?: string;
}

/**
 * A link to the entry's recipe. The texts go with it only if asked, if they are still the
 * texts the entry was cut from, and if they fit in a link.
 */
export async function shareLink(entry: HistoryEntry, sources: readonly Source[], includeText: boolean): Promise<Link> {
  const recipe: SharedCut = { settings: entry.settings };
  if (!includeText) return { url: linkFor(await encodeShare(recipe)) };
  if (entry.sourceKey !== sourcesKey(sources)) {
    return {
      url: linkFor(await encodeShare(recipe)),
      note: 'The text has changed since this was cut, so the link carries the method, settings and seed only.',
    };
  }
  const url = linkFor(await encodeShare({ ...recipe, sources: [...sources] }));
  if (url.length <= MAX_LINK_LENGTH) return { url };
  return {
    url: linkFor(await encodeShare(recipe)),
    note: 'The text is too long for a link, so this one carries the method, settings and seed only.',
  };
}

export function download(name: string, content: Blob | string, type = 'text/plain;charset=utf-8'): void {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fills the print sheet (an A5 page: the method, the text, the recipe) and opens the print dialog. */
export function printEntry(sheet: HTMLElement, entry: HistoryEntry): void {
  const a = entry.arrangement;
  const erased = new Set(a.erased ?? []);
  const method = document.createElement('p');
  method.className = 'print-method';
  method.textContent = DISPLAY_WORDS[entry.settings.mode];

  const text = document.createElement('div');
  text.className = 'print-text';
  linesOf(a).forEach((line, i) => {
    if (i > 0) text.append(stanzaBreakBefore(a, i) ? '\n\n' : '\n');
    line.forEach((f, k) => {
      if (k > 0) text.append(separator(a.fragments[line[k - 1]], a.fragments[f], a.joiner));
      if (erased.has(f)) {
        const bar = document.createElement('span');
        bar.className = 'print-erased';
        bar.textContent = a.fragments[f];
        text.append(bar);
      } else {
        text.append(a.fragments[f]);
      }
    });
  });

  const colophon = document.createElement('p');
  colophon.className = 'print-colophon';
  colophon.textContent = `${describeCut(entry)}. ${COLOPHON}.`;

  sheet.replaceChildren(method, text, colophon);
  window.print();
}
