/** Typed handles to every element the app touches, looked up once at start-up. */
export interface Elements {
  themeButtons: HTMLButtonElement[];
  shortcutsBtn: HTMLButtonElement;
  shortcutsDialog: HTMLDialogElement;
  shortcutsBody: HTMLElement;

  input: HTMLTextAreaElement;
  sourceCounts: HTMLElement;
  sourceMessage: HTMLElement;
  samples: HTMLElement;
  sources: {
    tabs: HTMLElement;
    panel: HTMLElement;
    letter: HTMLElement;
    mix: HTMLElement;
    weightLabel: HTMLElement;
    weight: HTMLInputElement;
    weightValue: HTMLOutputElement;
    remove: HTMLButtonElement;
    add: HTMLButtonElement;
    open: HTMLButtonElement;
    file: HTMLInputElement;
  };
  shape: {
    panel: HTMLDetailsElement;
    reading: HTMLElement;
    minLine: HTMLInputElement;
    maxLine: HTMLInputElement;
    stanza: HTMLSelectElement;
    maxLines: HTMLInputElement;
    letterCase: HTMLSelectElement;
    lipogram: HTMLInputElement;
    reset: HTMLButtonElement;
  };

  modeButtons: HTMLButtonElement[];
  methodNote: HTMLElement;
  chaos: HTMLInputElement;
  chaosValue: HTMLOutputElement;
  stripPunct: HTMLInputElement;
  seedInput: HTMLInputElement;
  seedMessage: HTMLElement;
  cutBtn: HTMLButtonElement;

  resultTools: HTMLElement;
  clickAction: HTMLElement;
  clickActionButtons: HTMLButtonElement[];
  undoBtn: HTMLButtonElement;
  redoBtn: HTMLButtonElement;
  output: HTMLElement;
  editor: HTMLElement;
  editArea: HTMLTextAreaElement;
  saveEditBtn: HTMLButtonElement;
  cancelEditBtn: HTMLButtonElement;
  resultMessage: HTMLElement;
  resultHint: HTMLElement;
  sourceLegend: HTMLElement;
  hatBar: HTMLElement;
  drawBtn: HTMLButtonElement;
  drawRestBtn: HTMLButtonElement;
  hatCount: HTMLElement;
  outputActions: HTMLElement;
  copyBtn: HTMLButtonElement;
  copyLabel: HTMLElement;
  recutBtn: HTMLButtonElement;
  editBtn: HTMLButtonElement;
  useSeedBtn: HTMLButtonElement;
  useAsInputBtn: HTMLButtonElement;

  historySection: HTMLElement;
  historyList: HTMLElement;
  historyCount: HTMLElement;
  historyClearBtn: HTMLButtonElement;
  panelTabs: HTMLButtonElement[];
  historyPanel: HTMLElement;
  notebook: {
    panel: HTMLElement;
    list: HTMLElement;
    count: HTMLElement;
    empty: HTMLElement;
    tags: HTMLElement;
    exportBtn: HTMLButtonElement;
  };
  saveBtn: HTMLButtonElement;
  saveLabel: HTMLElement;
  speakBtn: HTMLButtonElement;
  speakLabel: HTMLElement;
  share: {
    panel: HTMLDetailsElement;
    copyLink: HTMLButtonElement;
    copyLinkLabel: HTMLElement;
    includeText: HTMLInputElement;
    copyMarkdown: HTMLButtonElement;
    copyMarkdownLabel: HTMLElement;
    downloadTxt: HTMLButtonElement;
    card: HTMLButtonElement;
    print: HTMLButtonElement;
    message: HTMLElement;
    printSheet: HTMLElement;
    banner: HTMLElement;
    bannerText: HTMLElement;
    open: HTMLButtonElement;
    dismiss: HTMLButtonElement;
  };

  announcer: HTMLElement;

  displayWord: HTMLElement;
  displayNote: HTMLElement;
  diagram: HTMLElement;
  cutKey: HTMLElement;
  spec: {
    method: HTMLElement;
    seed: HTMLElement;
    step: HTMLElement;
    of: HTMLElement;
    fragments: HTMLElement;
    moved: HTMLElement;
    movedLabel: HTMLElement;
    locked: HTMLElement;
    dropped: HTMLElement;
  };
}

function byId<T extends HTMLElement>(id: string, root: Document): T {
  const el = root.getElementById(id);
  if (!el) throw new Error(`Cut Up Machine: #${id} is missing from index.html`);
  return el as T;
}

const all = <T extends HTMLElement>(selector: string, root: Document) => [...root.querySelectorAll<T>(selector)];

export function queryElements(root: Document = document): Elements {
  const $ = <T extends HTMLElement>(id: string) => byId<T>(id, root);
  return {
    themeButtons: all('#themeGroup [role="radio"]', root),
    shortcutsBtn: $('shortcutsBtn'),
    shortcutsDialog: $('shortcutsDialog'),
    shortcutsBody: $('shortcutsBody'),

    input: $('inputText'),
    sourceCounts: $('sourceCounts'),
    sourceMessage: $('sourceMessage'),
    samples: $('samples'),
    sources: {
      tabs: $('sourceTabs'),
      panel: $('sourcePanel'),
      letter: $('sourceLetter'),
      mix: $('sourceMix'),
      weightLabel: $('weightLabel'),
      weight: $('weightInput'),
      weightValue: $('weightValue'),
      remove: $('removeSourceBtn'),
      add: $('addSourceBtn'),
      open: $('openFileBtn'),
      file: $('fileInput'),
    },
    shape: {
      panel: $('shapePanel'),
      reading: $('shapeReading'),
      minLine: $('minLineInput'),
      maxLine: $('maxLineInput'),
      stanza: $('stanzaSelect'),
      maxLines: $('maxLinesInput'),
      letterCase: $('caseSelect'),
      lipogram: $('lipogramInput'),
      reset: $('resetShapeBtn'),
    },

    modeButtons: all('.mode-btn', root),
    methodNote: $('methodNote'),
    chaos: $('intensity'),
    chaosValue: $('intensityVal'),
    stripPunct: $('stripPunct'),
    seedInput: $('seedInput'),
    seedMessage: $('seedMessage'),
    cutBtn: $('cutBtn'),

    resultTools: $('resultTools'),
    clickAction: $('clickAction'),
    clickActionButtons: all('#clickActionGroup [role="radio"]', root),
    undoBtn: $('undoBtn'),
    redoBtn: $('redoBtn'),
    output: $('outputBox'),
    editor: $('editor'),
    editArea: $('editArea'),
    saveEditBtn: $('saveEditBtn'),
    cancelEditBtn: $('cancelEditBtn'),
    resultMessage: $('resultMessage'),
    resultHint: $('resultHint'),
    sourceLegend: $('sourceLegend'),
    hatBar: $('hatBar'),
    drawBtn: $('drawBtn'),
    drawRestBtn: $('drawRestBtn'),
    hatCount: $('hatCount'),
    outputActions: $('outputActions'),
    copyBtn: $('copyBtn'),
    copyLabel: $('copyLabel'),
    recutBtn: $('recutBtn'),
    editBtn: $('editBtn'),
    useSeedBtn: $('useSeedBtn'),
    useAsInputBtn: $('useAsInputBtn'),

    historySection: $('historySection'),
    historyList: $('historyList'),
    historyCount: $('historyCount'),
    historyClearBtn: $('historyClearBtn'),
    panelTabs: all('#panelTabs [role="tab"]', root),
    historyPanel: $('historyPanel'),
    notebook: {
      panel: $('notebookPanel'),
      list: $('notebookList'),
      count: $('notebookCount'),
      empty: $('notebookEmpty'),
      tags: $('tagFilter'),
      exportBtn: $('notebookExportBtn'),
    },
    saveBtn: $('saveBtn'),
    saveLabel: $('saveLabel'),
    speakBtn: $('speakBtn'),
    speakLabel: $('speakLabel'),
    share: {
      panel: $('exportPanel'),
      copyLink: $('copyLinkBtn'),
      copyLinkLabel: $('copyLinkLabel'),
      includeText: $('linkTextToggle'),
      copyMarkdown: $('copyMarkdownBtn'),
      copyMarkdownLabel: $('copyMarkdownLabel'),
      downloadTxt: $('downloadTxtBtn'),
      card: $('cardBtn'),
      print: $('printBtn'),
      message: $('exportMessage'),
      printSheet: $('printSheet'),
      banner: $('shareBanner'),
      bannerText: $('shareBannerText'),
      open: $('shareOpenBtn'),
      dismiss: $('shareDismissBtn'),
    },

    announcer: $('announcer'),

    displayWord: $('displayWord'),
    displayNote: $('displayNote'),
    diagram: $('diagram'),
    cutKey: $('cutKey'),
    spec: {
      method: $('specMethod'),
      seed: $('specSeed'),
      step: $('specStep'),
      of: $('specOf'),
      fragments: $('specFragments'),
      moved: $('specMoved'),
      movedLabel: $('specMovedLabel'),
      locked: $('specLocked'),
      dropped: $('specDropped'),
    },
  };
}
