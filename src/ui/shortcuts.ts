export const IS_MAC = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
export const MOD = IS_MAC ? '⌘' : 'Ctrl';

export interface ShortcutHandlers {
  cut: () => void;
  repeatSeed: () => void;
  undo: () => void;
  redo: () => void;
  showHelp: () => void;
  /** Ctrl/⌘+Enter inside the edit box saves the edit instead of cutting. */
  saveEdit: () => void;
  isEditArea: (target: EventTarget | null) => boolean;
}

/** Keys in fields where people type: there, Ctrl/⌘+Z and "?" belong to the field. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button', 'submit'].includes(target.type);
}

/** Page-wide keyboard shortcuts. Single-key shortcuts never fire while someone is typing. */
export function initShortcuts(h: ShortcutHandlers): void {
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;
    const mod = event.metaKey || event.ctrlKey;

    if (mod && event.key === 'Enter') {
      event.preventDefault();
      if (h.isEditArea(event.target)) h.saveEdit();
      else if (event.shiftKey) h.repeatSeed();
      else h.cut();
      return;
    }
    if (isTyping(event.target)) return;

    if (mod && !event.altKey && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) h.redo();
      else h.undo();
    } else if (event.ctrlKey && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      h.redo();
    } else if (event.key === '?' && !mod) {
      event.preventDefault();
      h.showHelp();
    }
  });
}

/** Each shortcut lists its alternatives; each alternative is a combination of keys. */
type Shortcut = [keys: string[][], what: string];

const SECTIONS: [string, Shortcut[]][] = [
  [
    'Anywhere',
    [
      [[[MOD, 'Enter']], 'Cut up your text'],
      [[[MOD, 'Shift', 'Enter']], 'Cut again with the same seed'],
      [[[MOD, 'Z']], 'Undo (step back through history)'],
      [IS_MAC ? [['⌘', 'Shift', 'Z']] : [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']], 'Redo'],
      [[['?']], 'Show these shortcuts'],
    ],
  ],
  [
    'In the result',
    [
      [[['←'], ['→']], 'Move between fragments'],
      [[['Enter'], ['L']], 'Lock or unlock a fragment'],
      [[['Delete']], 'Drop a fragment'],
      [[['Space']], 'Pick up a fragment; the arrow keys move it, Space puts it down'],
      [[['Esc']], 'Cancel a move'],
    ],
  ],
  [
    'In an erasure',
    [
      [[['Enter'], ['Space']], 'Erase a word, or bring it back'],
      [[['L']], 'Lock a word, so re-cut leaves it as it is'],
    ],
  ],
  [
    'While editing the result',
    [
      [[[MOD, 'Enter']], 'Save the edit'],
      [[['Esc']], 'Cancel'],
    ],
  ],
];

/** Fills the shortcuts dialog. */
export function renderShortcutsHelp(container: HTMLElement): void {
  container.replaceChildren(
    ...SECTIONS.map(([title, rows]) => {
      const section = document.createElement('section');
      const h = document.createElement('h3');
      h.textContent = title;
      const dl = document.createElement('dl');
      for (const [alternatives, what] of rows) {
        const dt = document.createElement('dt');
        alternatives.forEach((combo, i) => {
          if (i > 0) dt.append(' or ');
          combo.forEach((key, k) => {
            if (k > 0) dt.append('+');
            const kbd = document.createElement('kbd');
            kbd.textContent = key;
            dt.append(kbd);
          });
        });
        const dd = document.createElement('dd');
        dd.textContent = what;
        dl.append(dt, dd);
      }
      section.append(h, dl);
      return section;
    }),
  );
}
