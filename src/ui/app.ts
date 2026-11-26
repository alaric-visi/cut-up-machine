import {
  openShared,
  sourcesKey,
  addSource,
  clearAll,
  cut,
  drawFromHat,
  dropFragment,
  moveFragmentTo,
  nextSeed,
  RECUT_MODES,
  recutCurrent,
  redo,
  removeSource,
  repeatSeed,
  replaceSourceText,
  resetShape,
  restore,
  saveEdit,
  selectSource,
  setShape,
  setSourceText,
  setWeight,
  toggleErase,
  toggleLock,
  toggleStar,
  undo,
  useAsInput,
  type Outcome,
} from '../app/actions';
import { entryText, METHOD_NAMES, stepFrom, type HistoryEntry } from '../app/history';
import { browserStorage, loadState, loadTheme, saveState, saveTheme } from '../app/persistence';
import { activeText, createState, currentEntry, hasText, type AppState, type ClickAction, type Theme } from '../app/state';
import { createStore } from '../app/store';
import { METHOD_NOTES } from '../content/methods';
import { loadSampleText } from '../content/samples';
import { CHAOS_MODES, isCutMode, SEEDED_MODES, type CutMode } from '../core/fragments';
import { formatSeed } from '../core/random';
import type { SharedCut } from '../core/share';
import { SOURCE_LETTERS } from '../core/sources';
import { LARGE_TEXT_WORDS } from '../core/text-file';
import { countSource } from '../core/tokenize';
import { createAnnouncer } from './announcer';
import { initChaosSlider, readSeedInput, renderChaos, renderSeed } from './controls';
import { createDiagram } from './diagram';
import type { Elements } from './dom';
import { renderDisplay, renderSpec } from './hero';
import { createHistoryList } from './history-list';
import { animateScissors, copyText, flashCopied } from './output';
import { initRadioGroup, renderRadioGroup } from './radio-group';
import { createResultView, type Interaction } from './result-view';
import { initShape, renderShape } from './shape-view';
import { IS_MAC, MOD, initShortcuts, renderShortcutsHelp } from './shortcuts';
import { autoGrow, formatCounts, renderSamples, setFieldMessage } from './source';
import { initFileDrop, initSourceTabs, readTextFile, renderSources } from './sources-view';
import { applyTheme } from './theme';

type NotebookModule = typeof import('./notebook-view');
type ShareModule = typeof import('./share-export');

const SAVE_DELAY_MS = 300;
const COUNT_DELAY_MS = 150;
const SEED_HELP = 'A seed is up to six hex digits (0–9, A–F). Leave it empty for a new one each cut.';

const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

function hintFor(action: ClickAction, interaction: Interaction, mode: CutMode): string {
  const alt = IS_MAC ? 'Option-click' : 'Alt-click';
  if (interaction === 'read') return 'Draw words from the hat one at a time, or draw the rest. Then you can rearrange them.';
  if (interaction === 'erase') {
    return isTouch()
      ? 'Tap a word to erase it or bring it back. Re-cut keeps the words you chose and erases afresh around them.'
      : `Click a word to erase it or bring it back; ${alt} locks it. Re-cut keeps the words you chose. Keys: arrows, Enter.`;
  }
  const lockNote = RECUT_MODES.includes(mode) ? ' in place for the next re-cut' : '';
  if (isTouch()) {
    return action === 'lock'
      ? `Tap a fragment to lock it${lockNote}. Press and hold to drag it somewhere else.`
      : 'Tap a fragment to drop it. Press and hold to drag it somewhere else.';
  }
  return action === 'lock'
    ? `Click a fragment to lock it${lockNote}; ${alt} drops it. Drag to move. Keys: arrows, Enter, Delete, Space.`
    : `Click a fragment to drop it; ${alt} locks it. Drag to move. Keys: arrows, Enter, Delete, Space.`;
}

const RECUT_TITLES: Partial<Record<CutMode, string>> = {
  words: 'Shuffle again, keeping locked fragments and leaving out dropped ones',
  phrases: 'Shuffle again, keeping locked fragments and leaving out dropped ones',
  lines: 'Shuffle again, keeping locked fragments and leaving out dropped ones',
  erasure: 'Erase again, keeping the words you chose',
  hat: 'Put every word back in the hat and draw again',
};

function interactionFor(entry: HistoryEntry | null): Interaction {
  if (entry?.hat) return 'read';
  if (entry?.settings.mode === 'erasure' && entry.arrangement.erased) return 'erase';
  return 'arrange';
}

/** "Sources: A B C", each letter marked the way its words are in the result. */
function renderLegend(container: HTMLElement, entry: HistoryEntry | null): void {
  const present = entry?.arrangement.sources ? [...new Set(entry.arrangement.sources)].sort((a, b) => a - b) : [];
  container.hidden = present.length < 2;
  if (container.hidden) return;
  container.replaceChildren(
    'Sources: ',
    ...present.flatMap((i, k) => {
      const mark = document.createElement('span');
      mark.className = `legend-mark src-${i}`;
      mark.textContent = SOURCE_LETTERS[i];
      return k === 0 ? [mark] : [' ', mark];
    }),
  );
}

/** Connects the engine and the app's actions to the page. State lives in one store; the page is drawn from it. */
export function createApp(els: Elements): void {
  const storage = browserStorage();
  const store = createStore(createState({ ...loadState(storage), theme: loadTheme(storage) }));
  const announce = createAnnouncer(els.announcer);
  /** The long-text notice is shown in the source message; this says whether that message is it. */
  let longNotice = false;

  // ── Running actions ─────────────────────────────────────────────────────────

  const clearMessages = () => {
    setFieldMessage(els.input, els.sourceMessage, '');
    els.sourceMessage.classList.remove('is-note');
    els.resultMessage.textContent = '';
    longNotice = false;
  };

  /** Applies an action's outcome. Errors appear by `field` (the message is a live region), or are announced. */
  function run(outcome: Outcome, where: { field: HTMLElement | null; message: HTMLElement } | null = null): boolean {
    if ('error' in outcome) {
      if (where) setFieldMessage(where.field, where.message, outcome.error);
      else announce(outcome.error);
      return false;
    }
    clearMessages();
    store.set(outcome.patch);
    if (outcome.announce) announce(outcome.announce);
    return true;
  }

  const atSource = { field: els.input as HTMLElement, message: els.sourceMessage };
  const atResult = { field: null, message: els.resultMessage };

  function doCut(kind: 'cut' | 'recut' | 'repeat'): void {
    if (readSeedInput(els.seedInput.value).kind === 'invalid' && SEEDED_MODES.includes(store.get().mode)) {
      setFieldMessage(els.seedInput, els.seedMessage, SEED_HELP);
      els.seedInput.focus();
      return;
    }
    if (els.input.value !== activeText(store.get())) store.set(setSourceText(store.get(), els.input.value).patch);
    const s = store.get();
    const outcome = kind === 'repeat' ? repeatSeed(s) : kind === 'recut' ? recutCurrent(s, nextSeed(s)) : cut(s, nextSeed(s));
    if (run(outcome, atSource)) animateScissors(els.cutBtn);
  }

  // ── Loaded on demand ────────────────────────────────────────────────────────

  let notebookView: NotebookModule | null = null;
  let notebookBlocked = false;
  let notebookLoad: Promise<NotebookModule> | null = null;
  /** Loads the notebook code and the saved notebook, once. */
  const loadNotebook = () =>
    (notebookLoad ??= import('./notebook-view').then(async (m) => {
      const items = await m.loadNotebook();
      notebookView = m;
      notebookBlocked = items === null;
      store.set({ notebook: items });
      renderPanels(store.get());
      els.saveBtn.hidden = notebookBlocked;
      return m;
    }));
  const notebookHandlers = {
    onOpen: (id: string) => {
      if (notebookView && run(notebookView.openFromNotebook(store.get(), id))) {
        els.output.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    },
    onDelete: (id: string) => {
      if (notebookView && run(notebookView.deleteFromNotebook(store.get(), id))) els.panelTabs[1].focus();
    },
    onTags: (id: string, input: string) => notebookView && run(notebookView.setItemTags(store.get(), id, input)),
  };

  let shareLoad: Promise<ShareModule> | null = null;
  const loadShare = () => (shareLoad ??= import('./share-export'));

  let stopSpeaking: (() => void) | null = null;
  const showSpeaking = (on: boolean) => (els.speakLabel.textContent = on ? 'Stop reading' : 'Read aloud');

  // ── Views ───────────────────────────────────────────────────────────────────

  const resultView = createResultView({
    box: els.output,
    clickAction: () => store.get().clickAction,
    onToggleLock: (fragment) => run(toggleLock(store.get(), fragment), atResult),
    onToggleErase: (fragment) => run(toggleErase(store.get(), fragment), atResult),
    onDrop: (position) => run(dropFragment(store.get(), position), atResult),
    onMove: (from, to) => run(moveFragmentTo(store.get(), from, to), atResult),
    announce,
  });

  const historyList = createHistoryList({
    list: els.historyList,
    count: els.historyCount,
    onRestore: (id) => {
      if (id === store.get().currentId) return;
      run(restore(store.get(), id));
      announce('Restored, with its settings.');
    },
    onStar: (id) => run(toggleStar(store.get(), id)),
  });

  const diagram = createDiagram(els.diagram);
  const display = { word: els.displayWord, note: els.displayNote };

  let countTimer: number | undefined;

  function renderCounts(text: string): void {
    els.sourceCounts.textContent = formatCounts(text);
    const words = text.trim() ? countSource(text).words : 0;
    const showNotice = words > LARGE_TEXT_WORDS;
    if (showNotice && (longNotice || !els.sourceMessage.textContent)) {
      setFieldMessage(
        null,
        els.sourceMessage,
        `A long text: ${words.toLocaleString('en-GB')} words. It cuts quickly, but the result may take a moment to draw. Shape can keep just the first lines.`,
      );
      longNotice = true;
    } else if (!showNotice && longNotice) {
      setFieldMessage(null, els.sourceMessage, '');
      longNotice = false;
    }
    els.sourceMessage.classList.toggle('is-note', longNotice);
  }

  function render(s: AppState, prev: AppState | null): void {
    if (s.theme !== prev?.theme) {
      renderRadioGroup(els.themeButtons, s.theme);
      applyTheme(s.theme);
      if (prev) saveTheme(storage, s.theme);
    }
    if (s.sources !== prev?.sources || s.activeSource !== prev?.activeSource) {
      renderSources(els.sources, s.sources, s.activeSource);
      const text = activeText(s);
      if (els.input.value !== text) {
        els.input.value = text;
        autoGrow(els.input);
      }
      els.samples.hidden = text.trim().length > 0;
      window.clearTimeout(countTimer);
      countTimer = window.setTimeout(() => renderCounts(text), prev ? COUNT_DELAY_MS : 0);
    }
    if (s.mode !== prev?.mode) {
      renderRadioGroup(els.modeButtons, s.mode, (b) => b.dataset.mode);
      els.methodNote.textContent = METHOD_NOTES[s.mode];
      els.chaos.disabled = !CHAOS_MODES.includes(s.mode);
      els.seedInput.disabled = !SEEDED_MODES.includes(s.mode);
      if (els.seedInput.disabled) setFieldMessage(els.seedInput, els.seedMessage, '');
      els.recutBtn.title = RECUT_TITLES[s.mode] ?? 'Cut again, with a new seed';
    }
    if (s.chaos !== prev?.chaos) renderChaos(els.chaos, els.chaosValue, s.chaos);
    if (s.mode !== prev?.mode || s.chaos !== prev?.chaos) renderDisplay(display, s.mode, s.chaos);
    if (s.punctuation !== prev?.punctuation) els.stripPunct.checked = s.punctuation === 'strip';
    if (s.shape !== prev?.shape) renderShape(els.shape, s.shape);
    if (s.fixedSeed !== prev?.fixedSeed) renderSeed(els.seedInput, s.fixedSeed);
    if (s.clickAction !== prev?.clickAction) renderRadioGroup(els.clickActionButtons, s.clickAction);

    const entry = currentEntry(s);
    const prevEntry = prev ? currentEntry(prev) : null;
    if (!prev || entry !== prevEntry || s.editing !== prev.editing) {
      const isNewCut =
        prev !== null &&
        entry !== null &&
        (entry.kind === 'cut' || entry.kind === 'recut') &&
        !prev.history.some((e) => e.id === entry.id);
      renderResultArea(s, entry, isNewCut, prev?.editing ?? false);
    }
    if (!prev || entry !== prevEntry || s.clickAction !== prev.clickAction || s.mode !== prev.mode) {
      els.resultHint.textContent = hintFor(s.clickAction, interactionFor(entry), entry?.settings.mode ?? s.mode);
    }
    if (!prev || entry !== prevEntry || s.chaos !== prev.chaos || s.mode !== prev.mode) {
      const animate = prev !== null && entry !== null && entry !== prevEntry && !prev.history.some((e) => e.id === entry.id);
      diagram.render(
        {
          order: entry?.arrangement.order ?? null,
          locked: entry?.locked ?? [],
          erased: entry?.arrangement.erased,
          // The reach follows the controls; the arcs show the cut on screen.
          mode: s.mode,
          chaos: s.chaos,
          seed: entry && SEEDED_MODES.includes(entry.settings.mode) ? entry.settings.seed : null,
          displacement: entry?.displacement ?? null,
        },
        { animate },
      );
    }
    if (!prev || s.history !== prev.history || s.currentId !== prev.currentId) {
      renderSpec(els.spec, entry, s.history);
      historyList.render(s.history, s.currentId);
      els.undoBtn.disabled = !stepFrom(s.history, s.currentId, 'back');
      els.redoBtn.disabled = !stepFrom(s.history, s.currentId, 'forward');
    }
    if (!prev || s.history !== prev.history || s.notebook !== prev.notebook) {
      els.historySection.hidden = s.history.length === 0 && !s.notebook?.length;
    }
    if (!prev || s.panel !== prev.panel || s.notebook !== prev.notebook) renderPanels(s);
    if (!prev || s.notebook !== prev.notebook || s.currentId !== prev.currentId) {
      const saved = !!entry && !!s.notebook?.some((item) => item.entry.id === entry.id);
      els.saveLabel.textContent = saved ? 'Saved' : 'Save to notebook';
      els.saveBtn.hidden = notebookBlocked;
    }
    if (prev && entry !== prevEntry) stopSpeaking?.();
  }

  /** History and Notebook: two tabs over the lists under the result. */
  function renderPanels(s: AppState): void {
    for (const tab of els.panelTabs) {
      const selected = tab.dataset.panel === s.panel;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    const notebook = s.panel === 'notebook';
    els.historyPanel.hidden = notebook;
    els.notebook.panel.hidden = !notebook;
    els.historyClearBtn.hidden = notebook;
    if (notebookView) {
      notebookView.renderNotebook(els.notebook, s.notebook ?? [], notebookHandlers);
    } else {
      els.notebook.exportBtn.hidden = true;
    }
  }

  function renderResultArea(s: AppState, entry: HistoryEntry | null, animate: boolean, wasEditing: boolean): void {
    const has = entry !== null;
    const interaction = interactionFor(entry);
    els.resultTools.hidden = !has;
    els.clickAction.hidden = interaction !== 'arrange';
    els.outputActions.hidden = !has || s.editing;
    els.share.panel.hidden = !has || s.editing;
    els.resultHint.hidden = !has || s.editing;
    els.editor.hidden = !s.editing;
    els.output.hidden = s.editing;

    if (s.editing && entry && !wasEditing) {
      els.editArea.value = entryText(entry);
      autoGrow(els.editArea);
      els.editArea.focus();
    } else if (!s.editing && wasEditing) {
      els.editBtn.focus();
    }

    resultView.render(entry, { animate, interaction });
    renderLegend(els.sourceLegend, s.editing ? null : entry);
    els.hatBar.hidden = !entry?.hat || s.editing;
    if (entry?.hat) {
      const left = entry.hat.order.length - entry.hat.drawn;
      els.hatCount.textContent = `${left} ${left === 1 ? 'word' : 'words'} left in the hat`;
    }
    els.useSeedBtn.hidden = !entry || !SEEDED_MODES.includes(entry.settings.mode);
  }

  // ── Saving ──────────────────────────────────────────────────────────────────

  let saveTimer: number | undefined;
  const saveNow = () => {
    window.clearTimeout(saveTimer);
    saveState(storage, store.get());
  };
  const saveSoon = () => {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, SAVE_DELAY_MS);
  };

  // ── Wiring ──────────────────────────────────────────────────────────────────

  renderSamples(els.samples, async (sample) => {
    const text = await loadSampleText(sample.id);
    run(replaceSourceText(store.get(), text));
    els.cutBtn.focus();
    announce(`Loaded ${sample.credit}. Press Cut Up to begin.`);
  });
  renderShortcutsHelp(els.shortcutsBody);
  els.cutBtn.title = `Cut Up (${MOD}+Enter)`;
  els.cutKey.textContent = `${MOD} ↵`;
  els.undoBtn.title = `Undo (${MOD}+Z)`;
  els.redoBtn.title = `Redo (${IS_MAC ? '⌘+Shift+Z' : 'Ctrl+Y'})`;

  render(store.get(), null);
  autoGrow(els.input);
  store.subscribe((s, prev) => {
    render(s, prev);
    saveSoon();
    if (s.notebook && prev.notebook && s.notebook !== prev.notebook && notebookView) {
      void notebookView.storeNotebook(s.notebook).then((ok) => {
        if (!ok) announce('Couldn’t save the notebook: this browser is blocking storage.');
      });
    }
  });
  window.addEventListener('pagehide', saveNow);

  // Source texts
  els.input.addEventListener('input', () => {
    store.set(setSourceText(store.get(), els.input.value).patch);
    if (!longNotice) {
      setFieldMessage(els.input, els.sourceMessage, '');
      els.sourceMessage.classList.remove('is-note');
    }
    autoGrow(els.input);
  });
  initSourceTabs(els.sources.tabs, (index) => run(selectSource(store.get(), index)));
  els.sources.add.addEventListener('click', () => {
    if (run(addSource(store.get()), atSource)) els.input.focus();
  });
  els.sources.remove.addEventListener('click', () => {
    if (run(removeSource(store.get(), store.get().activeSource))) els.input.focus();
  });
  els.sources.weight.addEventListener('input', () =>
    run(setWeight(store.get(), store.get().activeSource, Number(els.sources.weight.value))),
  );
  const openFile = async (file: File) => {
    const result = await readTextFile(file);
    if ('error' in result) {
      longNotice = false;
      els.sourceMessage.classList.remove('is-note');
      setFieldMessage(els.input, els.sourceMessage, result.error);
      return;
    }
    longNotice = false;
    run(replaceSourceText(store.get(), result.text));
    announce(`Opened ${result.name}.`);
  };
  els.sources.open.addEventListener('click', () => els.sources.file.click());
  els.sources.file.addEventListener('change', () => {
    const file = els.sources.file.files?.[0];
    els.sources.file.value = '';
    if (file) void openFile(file);
  });
  initFileDrop(els.sources.panel, (file) => void openFile(file));

  // Method and options
  initRadioGroup(
    els.modeButtons,
    (mode) => isCutMode(mode) && store.set({ mode }),
    (b) => b.dataset.mode,
    5,
  );
  initChaosSlider(els.chaos, (chaos) => store.set({ chaos }));
  els.stripPunct.addEventListener('change', () => store.set({ punctuation: els.stripPunct.checked ? 'strip' : 'keep' }));
  els.seedInput.addEventListener('input', () => {
    const seed = readSeedInput(els.seedInput.value);
    if (seed.kind === 'invalid') {
      setFieldMessage(els.seedInput, els.seedMessage, SEED_HELP);
      return;
    }
    setFieldMessage(els.seedInput, els.seedMessage, '');
    store.set({ fixedSeed: seed.kind === 'fixed' ? seed.seed : null });
  });
  els.seedInput.addEventListener('blur', () => {
    if (readSeedInput(els.seedInput.value).kind !== 'invalid') renderSeed(els.seedInput, store.get().fixedSeed);
  });
  initShape(
    els.shape,
    (change) => run(setShape(store.get(), change)),
    () => run(resetShape()),
    () => renderShape(els.shape, store.get().shape),
  );
  els.cutBtn.addEventListener('click', () => doCut('cut'));

  // Result
  initRadioGroup(els.clickActionButtons, (v) => (v === 'lock' || v === 'drop') && store.set({ clickAction: v }));
  els.undoBtn.addEventListener('click', () => run(undo(store.get())));
  els.redoBtn.addEventListener('click', () => run(redo(store.get())));
  els.recutBtn.addEventListener('click', () => doCut('recut'));
  els.copyBtn.addEventListener('click', async () => {
    const entry = currentEntry(store.get());
    if (!entry) return;
    if (await copyText(entryText(entry))) {
      flashCopied(els.copyLabel);
      announce('Copied to the clipboard.');
    } else {
      els.resultMessage.textContent = 'Couldn’t copy. Select the text and copy it yourself.';
    }
  });
  const afterHat = () => {
    // When the hat empties, its buttons go: carry focus on into the words.
    if (!currentEntry(store.get())?.hat) els.output.querySelector<HTMLElement>('.frag[tabindex="0"]')?.focus();
  };
  els.drawBtn.addEventListener('click', () => {
    run(drawFromHat(store.get(), 1), atResult);
    afterHat();
  });
  els.drawRestBtn.addEventListener('click', () => {
    run(drawFromHat(store.get(), 'rest'), atResult);
    afterHat();
  });
  els.editBtn.addEventListener('click', () => store.set({ editing: true }));
  els.saveEditBtn.addEventListener('click', () => run(saveEdit(store.get(), els.editArea.value), atResult));
  els.cancelEditBtn.addEventListener('click', () => store.set({ editing: false }));
  els.editArea.addEventListener('input', () => autoGrow(els.editArea));
  els.editArea.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      store.set({ editing: false });
    }
  });
  els.useSeedBtn.addEventListener('click', () => {
    const entry = currentEntry(store.get());
    if (!entry) return;
    setFieldMessage(els.seedInput, els.seedMessage, '');
    store.set({ fixedSeed: entry.settings.seed });
    renderSeed(els.seedInput, entry.settings.seed);
    announce(`Seed ${formatSeed(entry.settings.seed)} pinned. Every cut uses it until you clear the seed box.`);
  });
  els.useAsInputBtn.addEventListener('click', () => {
    if (!run(useAsInput(store.get()))) return;
    els.input.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // Notebook
  els.saveBtn.addEventListener('click', async () => {
    const m = await loadNotebook();
    run(m.saveToNotebook(store.get()), atResult);
  });
  els.notebook.exportBtn.addEventListener('click', async () => {
    const [m, share] = await Promise.all([loadNotebook(), loadShare()]);
    const items = store.get().notebook ?? [];
    share.download(`cut-up-notebook-${new Date().toISOString().slice(0, 10)}.md`, m.notebookToMarkdown(items), 'text/markdown;charset=utf-8');
    announce(`Exported ${items.length} ${items.length === 1 ? 'cut' : 'cuts'} as Markdown.`);
  });
  const loadSoon = () => void loadNotebook().catch(() => (notebookBlocked = true));
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(loadSoon, { timeout: 2000 });
  else setTimeout(loadSoon, 300);

  // Read aloud
  els.speakBtn.hidden = !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
  els.speakBtn.addEventListener('click', async () => {
    if (stopSpeaking) {
      stopSpeaking();
      return;
    }
    const entry = currentEntry(store.get());
    if (!entry) return;
    const { speak } = await import('./speech');
    showSpeaking(true);
    stopSpeaking = speak(entry, els.output, () => {
      stopSpeaking = null;
      showSpeaking(false);
    });
  });

  // Share and export
  const exportMessage = (text: string) => setFieldMessage(null, els.share.message, text);
  const withEntry = (action: (entry: HistoryEntry, m: ShareModule) => Promise<void> | void) => async () => {
    const entry = currentEntry(store.get());
    if (!entry) return;
    exportMessage('');
    try {
      await action(entry, await loadShare());
    } catch {
      exportMessage('That didn’t work. Try again, or copy the text instead.');
    }
  };
  els.share.copyLink.addEventListener(
    'click',
    withEntry(async (entry, m) => {
      const link = await m.shareLink(entry, store.get().sources, els.share.includeText.checked);
      if (!(await copyText(link.url))) {
        exportMessage('Couldn’t copy: the browser blocked the clipboard.');
        return;
      }
      flashCopied(els.share.copyLinkLabel);
      exportMessage(link.note ?? '');
      announce(link.note ?? 'Link copied. Anyone who opens it gets this cut.');
    }),
  );
  els.share.copyMarkdown.addEventListener(
    'click',
    withEntry(async (entry, m) => {
      if (!(await copyText(m.toMarkdown(entry)))) {
        exportMessage('Couldn’t copy: the browser blocked the clipboard.');
        return;
      }
      flashCopied(els.share.copyMarkdownLabel);
      announce('Copied as Markdown.');
    }),
  );
  els.share.downloadTxt.addEventListener(
    'click',
    withEntry((entry, m) => {
      m.download(m.fileName(entry, 'txt'), m.toPlainText(entry));
      announce('Downloaded as text.');
    }),
  );
  els.share.card.addEventListener(
    'click',
    withEntry(async (entry, m) => {
      els.share.card.disabled = true;
      exportMessage('Drawing the card…');
      try {
        const { specimenCard } = await import('./card');
        m.download(m.fileName(entry, 'png'), await specimenCard(entry));
        exportMessage('');
        announce('Specimen card downloaded.');
      } finally {
        els.share.card.disabled = false;
      }
    }),
  );
  els.share.print.addEventListener(
    'click',
    withEntry((entry, m) => m.printEntry(els.share.printSheet, entry)),
  );

  // Shared links: opened straight away, unless they would replace text you have here.
  let pendingShare: SharedCut | null = null;
  const showBanner = (text: string, canOpen: boolean) => {
    els.share.bannerText.textContent = text;
    els.share.open.hidden = !canOpen;
    els.share.dismiss.textContent = canOpen ? 'Not now' : 'Close';
    els.share.banner.hidden = false;
    announce(text);
  };
  const hideBanner = () => {
    pendingShare = null;
    els.share.banner.hidden = true;
  };
  async function openFromHash(): Promise<void> {
    // The same prefix as core/share.ts's SHARE_PREFIX; checked here so that module loads only for a link.
    if (!location.hash.startsWith('#cut=')) return;
    const m = await loadShare();
    const shared = await m.decodeShare(location.hash);
    window.history.replaceState(null, '', `${location.pathname}${location.search}`);
    if (!shared) {
      showBanner('This shared link is damaged or incomplete, so nothing was opened.', false);
      return;
    }
    const s = store.get();
    if (shared.sources && hasText(s) && sourcesKey(s.sources) !== sourcesKey(shared.sources)) {
      pendingShare = shared;
      const words = shared.sources.reduce((n, src) => n + countSource(src.text).words, 0);
      showBanner(
        `Someone shared a cut: ${METHOD_NAMES[shared.settings.mode]}, seed ${formatSeed(shared.settings.seed)}, with its text ` +
          `(${words.toLocaleString('en-GB')} words). Opening it replaces the text you have here.`,
        true,
      );
      return;
    }
    hideBanner();
    run(openShared(s, shared));
  }
  els.share.open.addEventListener('click', () => {
    if (pendingShare) run(openShared(store.get(), pendingShare));
    hideBanner();
    els.cutBtn.focus();
  });
  els.share.dismiss.addEventListener('click', hideBanner);
  window.addEventListener('hashchange', () => void openFromHash());
  void openFromHash();

  // History and notebook
  els.historyClearBtn.addEventListener('click', () => run(clearAll(store.get())));
  initSourceTabs(els.panelTabs[0].parentElement!, (index) => {
    store.set({ panel: index === 1 ? 'notebook' : 'history' });
    if (index === 1) void loadNotebook();
  });

  // Theme and shortcuts
  initRadioGroup(els.themeButtons, (v) => {
    if (v === 'system' || v === 'light' || v === 'dark') store.set({ theme: v as Theme });
  });
  const showHelp = () => {
    if (!els.shortcutsDialog.open) els.shortcutsDialog.showModal();
  };
  els.shortcutsBtn.addEventListener('click', showHelp);
  els.shortcutsDialog.addEventListener('click', (event) => {
    if (event.target === els.shortcutsDialog) els.shortcutsDialog.close(); // a click on the backdrop
  });
  initShortcuts({
    cut: () => doCut('cut'),
    repeatSeed: () => doCut('repeat'),
    undo: () => run(undo(store.get())),
    redo: () => run(redo(store.get())),
    showHelp,
    saveEdit: () => run(saveEdit(store.get(), els.editArea.value), atResult),
    isEditArea: (target) => target === els.editArea,
  });
}
