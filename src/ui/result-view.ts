import type { ClickAction } from '../app/state';
import { linesOf, moveFragment, separator, stanzaBreakBefore, type Arrangement } from '../core/arrangement';
import type { HistoryEntry } from '../app/history';
import { SOURCE_LETTERS } from '../core/sources';

/**
 * How the fragments respond:
 * - arrange: lock, drop and move (most methods);
 * - erase: click blacks a word out or brings it back, Alt-click locks; words never move;
 * - read: nothing to do yet (Tzara's hat, while words are still being drawn).
 */
export type Interaction = 'arrange' | 'erase' | 'read';

const EMPTY_TEXT = 'Your cut-up will appear here.';
const DRAG_THRESHOLD_PX = 5;
const TOUCH_SLOP_PX = 8;
const LONG_PRESS_MS = 350;

export interface ResultViewOptions {
  box: HTMLElement;
  clickAction: () => ClickAction;
  onToggleLock: (fragment: number) => void;
  onToggleErase: (fragment: number) => void;
  onDrop: (position: number) => void;
  onMove: (from: number, to: number) => void;
  announce: (text: string) => void;
}

export interface ResultView {
  render(entry: HistoryEntry | null, options: { animate: boolean; interaction: Interaction }): void;
}

interface Drag {
  pointerId: number;
  pointerType: string;
  from: number;
  startX: number;
  startY: number;
  active: boolean;
  timer?: number;
  to: number | null;
  ghost?: HTMLElement;
  marker?: HTMLElement;
  frame?: number;
}

/**
 * The result as interactive fragments.
 *
 * Mouse and touch: click (tap) to lock or drop, depending on the Lock/Drop switch; Alt-click
 * does the other. Drag to move (on touch, press and hold first, so ordinary swipes still scroll).
 *
 * Keyboard: the result is one Tab stop. Arrow keys move between fragments, Enter (or L)
 * locks, Delete drops, Space picks a fragment up so the arrow keys move it, Space again puts
 * it down and Escape cancels. In an erasure, Enter or Space erases and L locks.
 */
export function createResultView(o: ResultViewOptions): ResultView {
  const { box } = o;
  let entry: HistoryEntry | null = null;
  let interaction: Interaction = 'arrange';
  let active = 0;
  let moving: { from: number; at: number } | null = null;
  let drag: Drag | null = null;
  let suppressClick = false;
  /** True while the fragments are being replaced: the focused one disappears, which isn't the user leaving. */
  let redrawing = false;

  const spans = () => [...box.querySelectorAll<HTMLElement>('.frag')];
  const count = () => entry?.arrangement.order.length ?? 0;
  const textAt = (a: Arrangement, position: number) => a.fragments[a.order[position]];

  function draw(arrangement: Arrangement, locked: ReadonlySet<number>, highlight: number | null = null): void {
    const out = document.createDocumentFragment();
    const erased = new Set(arrangement.erased ?? []);
    const interactive = interaction !== 'read';
    let position = 0;
    linesOf(arrangement).forEach((line, lineIndex) => {
      if (lineIndex > 0) out.append(stanzaBreakBefore(arrangement, lineIndex) ? '\n\n' : '\n');
      line.forEach((f, k) => {
        if (k > 0) out.append(separator(arrangement.fragments[line[k - 1]], arrangement.fragments[f], arrangement.joiner));
        const span = document.createElement('span');
        const text = arrangement.fragments[f];
        span.className = 'frag';
        span.dataset.pos = String(position);
        span.dataset.frag = String(f);
        if (interactive) {
          span.setAttribute('role', 'button');
          span.tabIndex = position === active ? 0 : -1;
        }
        span.style.setProperty('--i', String(position));
        span.textContent = text;
        const states: string[] = [];
        if (erased.has(f)) {
          span.classList.add('erased');
          states.push('erased');
        }
        if (locked.has(f)) {
          span.classList.add('locked');
          states.push('locked');
        }
        const source = arrangement.sources?.[f];
        if (source !== undefined) {
          span.classList.add(`src-${source}`);
          span.title = `From ${SOURCE_LETTERS[source]}`;
          states.push(`from ${SOURCE_LETTERS[source]}`);
        }
        if (states.length > 0) span.setAttribute('aria-label', `${text} (${states.join(', ')})`);
        if (position === highlight) span.classList.add('moving');
        out.append(span);
        position++;
      });
    });
    redrawing = true;
    // The arrival animation belongs to a new cut only; any other redraw (lock, move…) shows at once.
    box.classList.remove('appear');
    box.replaceChildren(out);
    redrawing = false;
  }

  function focusAt(position: number): void {
    const all = spans();
    if (all.length === 0) return;
    active = Math.min(Math.max(position, 0), all.length - 1);
    all.forEach((s, i) => (s.tabIndex = i === active ? 0 : -1));
    all[active].focus();
  }

  function redraw(): void {
    if (entry) draw(entry.arrangement, new Set(entry.locked));
  }

  // ── Keyboard ──────────────────────────────────────────────────────────────

  function previewMove(at: number): void {
    if (!entry || !moving) return;
    moving.at = Math.min(Math.max(at, 0), count() - 1);
    const preview = moveFragment(entry.arrangement, moving.from, moving.at);
    active = moving.at;
    draw(preview, new Set(entry.locked), moving.at);
    focusAt(moving.at);
    o.announce(`Position ${moving.at + 1} of ${count()}.`);
  }

  function cancelMove(refocus: boolean): void {
    if (!moving) return;
    active = moving.from;
    moving = null;
    redraw();
    if (refocus) focusAt(active);
  }

  box.addEventListener('keydown', (event) => {
    const span = (event.target as Element).closest<HTMLElement>('.frag');
    if (!span || !entry || event.metaKey || event.ctrlKey) return;
    const position = Number(span.dataset.pos);
    const last = count() - 1;

    if (moving) {
      const steps: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
      if (event.key in steps) previewMove(moving.at + steps[event.key]);
      else if (event.key === 'Home') previewMove(0);
      else if (event.key === 'End') previewMove(last);
      else if (event.key === ' ' || event.key === 'Enter') {
        const { from, at } = moving;
        moving = null;
        active = at;
        if (from === at) {
          redraw();
          focusAt(at);
          o.announce('Put down where it was.');
        } else o.onMove(from, at);
      } else if (event.key === 'Escape') {
        cancelMove(true);
        o.announce('Move cancelled.');
      } else return;
      event.preventDefault();
      return;
    }

    if (interaction === 'erase' && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      active = position;
      o.onToggleErase(Number(span.dataset.frag));
      return;
    }
    if (interaction === 'erase' && (event.key === ' ' || event.key === 'Delete' || event.key === 'Backspace')) return;

    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        focusAt(position - 1);
        break;
      case 'ArrowRight':
      case 'ArrowDown':
        focusAt(position + 1);
        break;
      case 'Home':
        focusAt(0);
        break;
      case 'End':
        focusAt(last);
        break;
      case 'Enter':
      case 'l':
      case 'L':
        active = position;
        o.onToggleLock(Number(span.dataset.frag));
        break;
      case 'Delete':
      case 'Backspace':
        active = position;
        o.onDrop(position);
        break;
      case ' ':
        moving = { from: position, at: position };
        draw(entry.arrangement, new Set(entry.locked), position);
        focusAt(position);
        o.announce(
          `Picked up “${textAt(entry.arrangement, position)}”, position ${position + 1} of ${count()}. ` +
            'Arrow keys move it, Space puts it down, Escape cancels.',
        );
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  box.addEventListener('focusout', (event) => {
    if (redrawing) return;
    if (moving && !box.contains(event.relatedTarget as Node | null)) cancelMove(false);
  });

  // ── Click ─────────────────────────────────────────────────────────────────

  box.addEventListener('click', (event) => {
    // A drag ends with a click (sometimes on the box itself); it isn't a lock or drop.
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const span = (event.target as Element).closest<HTMLElement>('.frag');
    if (!span || !entry) return;
    const position = Number(span.dataset.pos);
    if (interaction === 'read') return;
    active = position;
    if (interaction === 'erase') {
      if (event.altKey) o.onToggleLock(Number(span.dataset.frag));
      else o.onToggleErase(Number(span.dataset.frag));
      return;
    }
    const drop = (o.clickAction() === 'drop') !== event.altKey;
    if (drop) o.onDrop(position);
    else o.onToggleLock(Number(span.dataset.frag));
  });

  // ── Drag ──────────────────────────────────────────────────────────────────

  function nearest(x: number, y: number): { position: number; rect: DOMRect; after: boolean } | null {
    let best: { position: number; rect: DOMRect; score: number } | null = null;
    for (const span of spans()) {
      for (const rect of span.getClientRects()) {
        const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
        const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
        const score = dy * 1000 + dx; // the line under the pointer wins
        if (!best || score < best.score) best = { position: Number(span.dataset.pos), rect, score };
      }
    }
    if (!best) return null;
    return { position: best.position, rect: best.rect, after: x > (best.rect.left + best.rect.right) / 2 };
  }

  function startDrag(): void {
    if (!drag || drag.active || !entry) return;
    drag.active = true;
    window.clearTimeout(drag.timer);
    box.setPointerCapture?.(drag.pointerId);
    spans()[drag.from]?.classList.add('dragging');
    document.body.classList.add('is-dragging');

    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.textContent = textAt(entry.arrangement, drag.from);
    document.body.append(ghost);
    drag.ghost = ghost;

    const marker = document.createElement('div');
    marker.className = 'drop-marker';
    marker.setAttribute('aria-hidden', 'true');
    box.append(marker);
    drag.marker = marker;

    if (drag.pointerType === 'touch') navigator.vibrate?.(10);
  }

  function updateDrag(x: number, y: number): void {
    if (!drag?.active) return;
    drag.ghost!.style.transform = `translate(${x + 14}px, ${y + 14}px)`;
    if (drag.frame) return;
    drag.frame = requestAnimationFrame(() => {
      if (!drag) return;
      drag.frame = undefined;
      const hit = nearest(x, y);
      if (!hit) return;
      const insertion = hit.after ? hit.position + 1 : hit.position;
      drag.to = insertion > drag.from ? insertion - 1 : insertion;
      const boxRect = box.getBoundingClientRect();
      const edge = hit.after ? hit.rect.right : hit.rect.left;
      Object.assign(drag.marker!.style, {
        left: `${edge - boxRect.left + box.scrollLeft - 1}px`,
        top: `${hit.rect.top - boxRect.top + box.scrollTop}px`,
        height: `${hit.rect.height}px`,
      });
    });
  }

  function endDrag(commit: boolean): void {
    if (!drag) return;
    const { from, to, active: wasActive } = drag;
    window.clearTimeout(drag.timer);
    if (drag.frame) cancelAnimationFrame(drag.frame);
    drag.ghost?.remove();
    drag.marker?.remove();
    if (box.hasPointerCapture?.(drag.pointerId)) box.releasePointerCapture(drag.pointerId);
    document.body.classList.remove('is-dragging');
    drag = null;
    if (!wasActive) return;
    suppressClick = true;
    window.setTimeout(() => (suppressClick = false), 0);
    spans()[from]?.classList.remove('dragging');
    if (commit && to !== null && to !== from) {
      active = to;
      o.onMove(from, to);
    }
  }

  box.addEventListener('pointerdown', (event) => {
    const span = (event.target as Element).closest<HTMLElement>('.frag');
    if (!span || !entry || event.button !== 0 || moving || interaction !== 'arrange') return;
    drag = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      from: Number(span.dataset.pos),
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      to: null,
    };
    if (event.pointerType === 'touch') {
      drag.timer = window.setTimeout(() => {
        startDrag();
        if (drag) updateDrag(drag.startX, drag.startY);
      }, LONG_PRESS_MS);
    }
  });

  box.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (drag.pointerType === 'touch') {
        if (distance > TOUCH_SLOP_PX) endDrag(false); // the finger is scrolling, not dragging
        return;
      }
      if (distance < DRAG_THRESHOLD_PX) return;
      startDrag();
    }
    event.preventDefault();
    updateDrag(event.clientX, event.clientY);
  });

  box.addEventListener('pointerup', (event) => {
    if (drag && event.pointerId === drag.pointerId) endDrag(true);
  });
  box.addEventListener('pointercancel', () => endDrag(false));

  // While dragging on a touch screen, stop the page from scrolling or showing a callout.
  box.addEventListener('touchmove', (event) => drag?.active && event.preventDefault(), { passive: false });
  box.addEventListener('contextmenu', (event) => drag && event.preventDefault());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag?.active) {
      endDrag(false);
      o.announce('Move cancelled.');
    }
  });

  // ── Render ────────────────────────────────────────────────────────────────

  return {
    render(next, { animate, interaction: how }) {
      const hadFocus = box.contains(document.activeElement);
      if (drag) endDrag(false);
      moving = null;
      entry = next;
      interaction = how;
      box.dataset.interaction = how;
      box.classList.toggle('empty', next === null);
      if (!next) {
        box.removeAttribute('role');
        box.removeAttribute('aria-label');
        box.textContent = EMPTY_TEXT;
        return;
      }
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', how === 'erase' ? 'Result: click a word to erase it or bring it back' : 'Result fragments');
      active = Math.min(active, next.arrangement.order.length - 1);
      redraw();
      if (hadFocus) focusAt(active);
      if (animate) {
        void box.offsetWidth; // restart the animation
        box.classList.add('appear');
      }
    },
  };
}
