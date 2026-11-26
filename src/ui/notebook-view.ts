/**
 * The notebook panel and its storage (IndexedDB, through idb-keyval). Loaded after the page
 * has drawn, so it never delays the first cut.
 */
import { get, set } from 'idb-keyval';
import { pageLines } from '../app/export';
import { describeCut, formatTime } from '../app/history';
import {
  allTags,
  deleteFromNotebook,
  notebookToMarkdown,
  openFromNotebook,
  readNotebook,
  saveToNotebook,
  setItemTags,
  type NotebookItem,
} from '../app/notebook';
import type { Elements } from './dom';

export { deleteFromNotebook, notebookToMarkdown, openFromNotebook, saveToNotebook, setItemTags };

const KEY = 'cum:notebook';

/** The saved notebook, or null where the browser blocks storage. */
export async function loadNotebook(): Promise<NotebookItem[] | null> {
  try {
    return readNotebook(await get(KEY));
  } catch {
    return null;
  }
}

export async function storeNotebook(items: readonly NotebookItem[]): Promise<boolean> {
  try {
    await set(KEY, items);
    return true;
  } catch {
    return false;
  }
}

export interface NotebookHandlers {
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onTags: (id: string, input: string) => void;
}

type NotebookElements = Elements['notebook'];

let filter: string | null = null;
let last: { items: readonly NotebookItem[]; handlers: NotebookHandlers } | null = null;

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function item(entry: NotebookItem, h: NotebookHandlers): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'history-item note-item';
  li.dataset.id = entry.id;

  const text = document.createElement('div');
  text.className = 'note-text';
  text.textContent = pageLines(entry.entry.arrangement).join('\n');

  const meta = document.createElement('p');
  meta.className = 'note-meta';
  meta.textContent = `${describeCut(entry.entry)}. Saved ${formatTime(entry.savedAt)}.`;

  const tags = document.createElement('label');
  tags.className = 'note-tags';
  const tagLabel = document.createElement('span');
  tagLabel.textContent = 'Tags';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'num-input note-tag-input';
  input.value = entry.tags.join(', ');
  input.placeholder = 'separated by commas';
  input.dataset.id = entry.id;
  input.dataset.control = 'tags';
  input.addEventListener('change', () => h.onTags(entry.id, input.value));
  tags.append(tagLabel, input);

  const body = document.createElement('div');
  body.className = 'history-body';
  body.append(text, meta, tags);

  if (entry.ancestors.length > 0) {
    const lineage = document.createElement('details');
    lineage.className = 'note-lineage';
    const summary = document.createElement('summary');
    const n = entry.ancestors.length;
    summary.textContent = `Cut from ${n === 1 ? 'an earlier result' : `${n} earlier results`}`;
    const list = document.createElement('ol');
    for (const ancestor of entry.ancestors) {
      const step = document.createElement('li');
      const quote = document.createElement('div');
      quote.className = 'note-text note-text--ancestor';
      quote.textContent = ancestor.text;
      const how = document.createElement('p');
      how.className = 'note-meta';
      how.textContent = ancestor.description;
      step.append(quote, how);
      list.append(step);
    }
    lineage.append(summary, list);
    body.append(lineage);
  }

  const actions = document.createElement('div');
  actions.className = 'note-actions';
  const open = button('text-btn', 'Open', () => h.onOpen(entry.id));
  open.dataset.id = entry.id;
  open.dataset.control = 'open';
  // Deleting takes two clicks: the first asks, and leaving the button takes the question back.
  const del = button('text-btn note-delete', 'Delete', () => {
    if (del.dataset.confirm) h.onDelete(entry.id);
    else {
      del.dataset.confirm = 'true';
      del.textContent = 'Delete for good?';
    }
  });
  del.dataset.id = entry.id;
  del.dataset.control = 'delete';
  del.addEventListener('blur', () => {
    delete del.dataset.confirm;
    del.textContent = 'Delete';
  });
  actions.append(open, del);
  body.append(actions);

  li.append(body);
  return li;
}

export function renderNotebook(els: NotebookElements, items: readonly NotebookItem[], handlers: NotebookHandlers): void {
  last = { items, handlers };
  const tags = allTags(items);
  if (filter && !tags.includes(filter)) filter = null;

  const focused = document.activeElement as HTMLElement | null;
  const keep = els.panel.contains(focused) ? { id: focused!.dataset.id, control: focused!.dataset.control, tag: focused!.dataset.tag } : null;

  els.count.textContent = items.length > 0 ? `(${items.length})` : '';
  els.empty.hidden = items.length > 0;
  els.exportBtn.hidden = items.length === 0;

  els.tags.hidden = tags.length === 0;
  els.tags.replaceChildren(
    ...[null, ...tags].map((tag) => {
      const b = button('tag-btn', tag ?? 'All', () => {
        filter = tag;
        if (last) renderNotebook(els, last.items, last.handlers);
      });
      b.dataset.tag = tag ?? '';
      b.setAttribute('aria-pressed', String(filter === tag));
      return b;
    }),
  );

  const shown = filter ? items.filter((i) => i.tags.includes(filter!)) : items;
  els.list.replaceChildren(...shown.map((i) => item(i, handlers)));

  if (keep?.tag !== undefined) els.tags.querySelector<HTMLElement>(`[data-tag="${keep.tag}"]`)?.focus();
  else if (keep?.id) {
    els.list.querySelector<HTMLElement>(`[data-id="${keep.id}"][data-control="${keep.control}"]`)?.focus();
  }
}
