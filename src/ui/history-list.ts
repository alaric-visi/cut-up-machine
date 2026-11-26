import {
  describeCut,
  entryText,
  formatTime,
  kindLabel,
  METHOD_NAMES,
  preview,
  PREVIEW_LENGTH,
  type HistoryEntry,
} from '../app/history';
import { CHAOS_MODES, SEEDED_MODES } from '../core/fragments';
import { formatSeed } from '../core/random';

const STAR_PATH = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z';

export interface HistoryListOptions {
  list: HTMLElement;
  count: HTMLElement;
  onRestore: (id: string) => void;
  onStar: (id: string) => void;
}

export interface HistoryList {
  render(history: readonly HistoryEntry[], currentId: string | null): void;
}

function starIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon icon--star');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', STAR_PATH);
  svg.append(path);
  return svg;
}

/** The history list: newest first, with star, restore and show-all controls on each entry. */
export function createHistoryList(o: HistoryListOptions): HistoryList {
  const expanded = new Set<string>();
  let last: { history: readonly HistoryEntry[]; currentId: string | null } = { history: [], currentId: null };

  function item(entry: HistoryEntry, isCurrent: boolean): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'history-item';
    if (isCurrent) {
      li.classList.add('is-current');
      li.setAttribute('aria-current', 'true');
    }

    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'star-btn';
    star.dataset.id = entry.id;
    star.dataset.control = 'star';
    star.setAttribute('aria-pressed', String(entry.starred));
    star.setAttribute('aria-label', 'Star');
    star.title = entry.starred ? 'Starred: kept when you clear history' : 'Star to keep when you clear history';
    star.append(starIcon());
    star.addEventListener('click', () => o.onStar(entry.id));

    const body = document.createElement('div');
    body.className = 'history-body';

    const full = entryText(entry);
    const isExpanded = expanded.has(entry.id);
    const restore = document.createElement('button');
    restore.type = 'button';
    restore.className = 'history-restore';
    restore.classList.toggle('is-expanded', isExpanded);
    restore.dataset.id = entry.id;
    restore.dataset.control = 'restore';
    restore.textContent = isExpanded ? full : preview(full);
    restore.title = isCurrent ? 'On screen now' : 'Show this again, with its settings';
    restore.addEventListener('click', () => o.onRestore(entry.id));

    // Details as aligned columns (kind, method, chaos, seed, time), read out as one sentence.
    const meta = document.createElement('div');
    meta.className = 'history-meta';
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = `${kindLabel(entry.kind)}: ${describeCut(entry)}, at ${formatTime(entry.createdAt)}`;
    meta.append(spoken);
    const { mode } = entry.settings;
    const columns: [string, string][] = [
      ['hm-kind', kindLabel(entry.kind)],
      ['hm-method', METHOD_NAMES[mode]],
      ['hm-chaos', CHAOS_MODES.includes(mode) ? `chaos ${entry.settings.chaos}` : ''],
      ['hm-seed', SEEDED_MODES.includes(mode) ? formatSeed(entry.settings.seed) : ''],
      ['hm-time', formatTime(entry.createdAt)],
    ];
    for (const [cls, value] of columns) {
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = value;
      span.setAttribute('aria-hidden', 'true');
      meta.append(span);
    }

    body.append(restore, meta);

    if (full.length > PREVIEW_LENGTH) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'text-btn history-expand';
      more.dataset.id = entry.id;
      more.dataset.control = 'expand';
      more.setAttribute('aria-expanded', String(isExpanded));
      more.textContent = isExpanded ? 'Show less' : 'Show all';
      more.addEventListener('click', () => {
        if (expanded.has(entry.id)) expanded.delete(entry.id);
        else expanded.add(entry.id);
        render(last.history, last.currentId);
      });
      body.append(more);
    }

    li.append(star, body);
    return li;
  }

  function render(history: readonly HistoryEntry[], currentId: string | null): void {
    last = { history, currentId };
    // Re-rendering replaces the buttons, so put focus back on the same control afterwards.
    const focused = document.activeElement as HTMLElement | null;
    const keep = o.list.contains(focused) ? { id: focused!.dataset.id, control: focused!.dataset.control } : null;

    o.count.textContent = history.length > 0 ? `(${history.length})` : '';
    o.list.replaceChildren(...history.map((e) => item(e, e.id === currentId)));

    if (keep) {
      o.list.querySelector<HTMLElement>(`[data-id="${keep.id}"][data-control="${keep.control}"]`)?.focus();
    }
  }

  return { render };
}
