import { MAX_SOURCES, SOURCE_LETTERS, type Source } from '../core/sources';
import { checkFile, isMarkdownFile, MAX_FILE_BYTES, plainFromMarkdown } from '../core/text-file';
import type { Elements } from './dom';

type SourceElements = Elements['sources'];

const tabId = (index: number) => `sourceTab-${index}`;

/**
 * The texts being cut together: tabs A–D over one editor, the share of the open text that
 * goes into the mix, and buttons to add, remove or open a text. With one text, only the
 * editor and its buttons show; the machinery appears when a second text is added.
 */
export function renderSources(els: SourceElements, sources: readonly Source[], active: number): void {
  const multiple = sources.length > 1;
  const letter = SOURCE_LETTERS[active];
  const hadFocus = els.tabs.contains(document.activeElement);

  els.tabs.hidden = !multiple;
  if (multiple) {
    els.tabs.replaceChildren(
      ...sources.map((source, i) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'source-tab';
        tab.id = tabId(i);
        tab.dataset.index = String(i);
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', String(i === active));
        tab.setAttribute('aria-controls', els.panel.id);
        tab.tabIndex = i === active ? 0 : -1;
        const name = document.createElement('span');
        name.className = 'source-tab-letter';
        name.textContent = SOURCE_LETTERS[i];
        tab.append(name);
        if (source.weight < 100 || !source.text.trim()) {
          const meta = document.createElement('span');
          meta.className = 'source-tab-meta';
          meta.textContent = source.text.trim() ? `${source.weight}%` : 'empty';
          tab.append(meta);
        }
        return tab;
      }),
    );
    els.panel.setAttribute('role', 'tabpanel');
    els.panel.setAttribute('aria-labelledby', tabId(active));
    if (hadFocus) document.getElementById(tabId(active))?.focus();
  } else {
    els.panel.removeAttribute('role');
    els.panel.removeAttribute('aria-labelledby');
  }

  els.letter.textContent = multiple ? `, text ${letter}` : '';
  els.mix.hidden = !multiple;
  if (multiple) {
    const weight = sources[active]?.weight ?? 100;
    els.weightLabel.textContent = `Share of ${letter}`;
    if (Number(els.weight.value) !== weight) els.weight.value = String(weight);
    els.weightValue.textContent = `${weight}%`;
    els.remove.textContent = `Remove ${letter}`;
  }
  els.add.hidden = sources.length >= MAX_SOURCES;
  els.add.textContent = sources.length === 1 ? 'Add a text to cut against' : `Add text ${SOURCE_LETTERS[sources.length] ?? ''}`;
}

/** Arrow keys, Home and End move between the tabs (and open the text), as tabs do. */
export function initSourceTabs(tabs: HTMLElement, onSelect: (index: number) => void): void {
  tabs.addEventListener('click', (event) => {
    const tab = (event.target as Element).closest<HTMLElement>('[role="tab"]');
    if (tab) onSelect(Number(tab.dataset.index));
  });
  tabs.addEventListener('keydown', (event) => {
    const all = [...tabs.querySelectorAll<HTMLElement>('[role="tab"]')];
    const current = all.indexOf(event.target as HTMLElement);
    if (current === -1) return;
    const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    let next: number | null = null;
    if (event.key in steps) next = (current + steps[event.key] + all.length) % all.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = all.length - 1;
    if (next === null) return;
    event.preventDefault();
    all[next].focus();
    onSelect(next);
  });
}

export type FileResult = { text: string; name: string } | { error: string };

/** Reads a dropped or chosen file as text, with a message that says what to do if it can't be used. */
export async function readTextFile(file: File): Promise<FileResult> {
  const problem = checkFile(file);
  if (problem === 'not-text') return { error: `“${file.name}” isn’t a plain text file. Open a .txt or .md file, or paste the text.` };
  if (problem === 'too-large') {
    return { error: `“${file.name}” is over ${MAX_FILE_BYTES / 1024 / 1024} MB. Open a shorter text, or paste part of it.` };
  }
  try {
    const raw = await file.text();
    const text = isMarkdownFile(file) ? plainFromMarkdown(raw) : raw.replace(/\r\n?/g, '\n');
    if (!text.trim()) return { error: `“${file.name}” has no text in it.` };
    return { text, name: file.name };
  } catch {
    return { error: `Couldn’t read “${file.name}”. Try opening it again.` };
  }
}

/** Lets a text file be dropped onto the editor. */
export function initFileDrop(target: HTMLElement, onFile: (file: File) => void): void {
  const hasFiles = (event: DragEvent) => [...(event.dataTransfer?.types ?? [])].includes('Files');
  target.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'copy';
    target.classList.add('is-dropping');
  });
  target.addEventListener('dragleave', (event) => {
    if (!target.contains(event.relatedTarget as Node | null)) target.classList.remove('is-dropping');
  });
  target.addEventListener('drop', (event) => {
    target.classList.remove('is-dropping');
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    onFile(file);
  });
}
