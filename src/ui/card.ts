/**
 * The specimen card: the cut as a 4:5 image in the Schematic style, for posting or printing.
 * The method in large type, the cut diagram, the text in typewriter, and the readings.
 * Loaded when first used.
 */
import { COLOPHON } from '../app/export';
import { describeCut, METHOD_NAMES, type HistoryEntry } from '../app/history';
import { linesOf, separator, stanzaBreakBefore } from '../core/arrangement';
import { SEEDED_MODES } from '../core/fragments';
import { diagramModel } from '../core/geometry';
import { formatSeed } from '../core/random';
import { DISPLAY_WORDS } from './hero';

const W = 1200;
const H = 1500;
const M = 64; // outer margin
const TOP = 520; // where the text panel starts

const FONTS = {
  display: '"Archivo Variable", "Archivo", system-ui, sans-serif',
  mono: '"DM Mono", ui-monospace, monospace',
  type: '"Special Elite", "Courier New", monospace',
};

interface Palette {
  ground: string;
  paper: string;
  text: string;
  soft: string;
  muted: string;
  line: string;
  hairline: string;
  accent: string;
}

/** Resolves the theme's colours (light-dark() pairs) by letting the page compute them. */
function palette(): Palette {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  document.body.append(probe);
  const read = (name: string) => {
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe).color;
  };
  const colours = {
    ground: read('--color-ground'),
    paper: read('--color-paper'),
    text: read('--color-text'),
    soft: read('--color-text-soft'),
    muted: read('--color-text-muted'),
    line: read('--color-line-strong'),
    hairline: read('--color-hairline'),
    accent: read('--color-accent'),
  };
  probe.remove();
  return colours;
}

interface Token {
  text: string;
  erased: boolean;
  /** Text that goes before it on the same line. */
  gap: string;
}

/** The text as lines of tokens, with stanza breaks as empty lines. */
function tokenLines(entry: HistoryEntry): Token[][] {
  const a = entry.arrangement;
  const erased = new Set(a.erased ?? []);
  const out: Token[][] = [];
  linesOf(a).forEach((line, i) => {
    if (stanzaBreakBefore(a, i)) out.push([]);
    out.push(
      line.map((f, k) => ({
        text: a.fragments[f],
        erased: erased.has(f),
        gap: k === 0 ? '' : separator(a.fragments[line[k - 1]], a.fragments[f], a.joiner),
      })),
    );
  });
  return out;
}

/** Wraps lines of tokens to a width, measuring with the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, lines: Token[][], width: number): Token[][] {
  const out: Token[][] = [];
  for (const line of lines) {
    let current: Token[] = [];
    let x = 0;
    for (const token of line) {
      const gap = current.length > 0 ? ctx.measureText(token.gap).width : 0;
      const w = ctx.measureText(token.text).width;
      if (current.length > 0 && x + gap + w > width) {
        out.push(current);
        current = [{ ...token, gap: '' }];
        x = w;
      } else {
        current.push(current.length > 0 ? token : { ...token, gap: '' });
        x += gap + w;
      }
    }
    out.push(current);
  }
  return out;
}

async function loadFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`220 120px ${FONTS.display}`),
      document.fonts.load(`32px ${FONTS.type}`),
      document.fonts.load(`20px ${FONTS.mono}`),
      document.fonts.load(`italic 20px ${FONTS.mono}`),
    ]);
  } catch {
    // The fallbacks will do.
  }
}

function drawDiagram(ctx: CanvasRenderingContext2D, entry: HistoryEntry, p: Palette, x: number, y: number, w: number, h: number) {
  const model = diagramModel(
    { order: entry.arrangement.order, locked: entry.locked, erased: entry.arrangement.erased, mode: entry.settings.mode, chaos: entry.settings.chaos },
    { width: w, height: h },
  );
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 1;
  ctx.strokeStyle = p.hairline;
  for (const c of model.reach) {
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (model.fold !== null) {
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = p.line;
    ctx.beginPath();
    ctx.moveTo(model.fold, 12);
    ctx.lineTo(model.fold, h - 12);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = p.line;
  ctx.beginPath();
  ctx.moveTo(model.x0, model.axisY);
  ctx.lineTo(model.x1, model.axisY);
  ctx.stroke();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 1.4;
  for (const arc of model.arcs) ctx.stroke(new Path2D(arc.d));
  ctx.fillStyle = p.text;
  const bar = Math.max(1.5, Math.min(6, (model.x1 - model.x0) / Math.max(1, model.count) - 1));
  for (const ex of model.erasedAt) ctx.fillRect(ex - bar / 2, model.axisY - 7, bar, 14);
  for (const lx of model.locks) ctx.fillRect(lx - 3, model.axisY - 3, 6, 6);
  ctx.font = `italic 18px ${FONTS.mono}`;
  ctx.fillStyle = p.muted;
  ctx.fillText('a', model.x0 + 6, model.axisY + 24);
  ctx.textAlign = 'right';
  ctx.fillText('b', model.x1 - 6, model.axisY + 24);
  ctx.restore();
}

/** Draws the card and returns it as a PNG. */
export async function specimenCard(entry: HistoryEntry): Promise<Blob> {
  await loadFonts();
  const p = palette();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  if ('fontStretch' in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = 'semi-expanded';

  // Ground and frame: a drawing sheet with hairline divisions, like the page.
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = p.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(M + 0.5, M + 0.5, W - 2 * M - 1, H - 2 * M - 1);
  ctx.beginPath();
  ctx.moveTo(M, TOP + 0.5);
  ctx.lineTo(W - M, TOP + 0.5);
  ctx.moveTo(W / 2 + 0.5, M);
  ctx.lineTo(W / 2 + 0.5, TOP);
  ctx.moveTo(M, H - M - 96 + 0.5);
  ctx.lineTo(W - M, H - M - 96 + 0.5);
  ctx.stroke();

  // The method, as on the page.
  ctx.fillStyle = p.text;
  ctx.font = `220 112px ${FONTS.display}`;
  ctx.textBaseline = 'alphabetic';
  const word = DISPLAY_WORDS[entry.settings.mode];
  let size = 112;
  while (ctx.measureText(word).width > W / 2 - M - 48 && size > 48) {
    size -= 4;
    ctx.font = `220 ${size}px ${FONTS.display}`;
  }
  ctx.fillText(word, M + 32, M + 32 + size);

  ctx.font = `20px ${FONTS.mono}`;
  ctx.fillStyle = p.soft;
  const readings: [string, string][] = [
    ['Method', METHOD_NAMES[entry.settings.mode]],
    ['Seed', SEEDED_MODES.includes(entry.settings.mode) ? formatSeed(entry.settings.seed) : '—'],
    ['Fragments', String(entry.arrangement.order.length)],
    [entry.arrangement.erased ? 'Erased' : 'Moved', entry.arrangement.erased ? String(entry.arrangement.erased.length) : entry.displacement.toFixed(1)],
  ];
  readings.forEach(([label, value], i) => {
    const y = TOP - 32 - (readings.length - 1 - i) * 34;
    ctx.fillStyle = p.muted;
    ctx.textAlign = 'left';
    ctx.fillText(label, M + 32, y);
    ctx.fillStyle = p.text;
    ctx.textAlign = 'right';
    ctx.fillText(value, W / 2 - 32, y);
  });
  ctx.textAlign = 'left';

  drawDiagram(ctx, entry, p, W / 2 + 8, M + 8, W / 2 - M - 16, TOP - M - 16);

  // The material on paper, as large as will fit; past that, the first lines and a note.
  const box = { x: M + 56, y: TOP + 56, w: W - 2 * M - 112, h: H - M - 96 - TOP - 96 };
  ctx.fillStyle = p.paper;
  ctx.fillRect(M + 24, TOP + 24, W - 2 * M - 48, H - M - 96 - TOP - 48);
  const source = tokenLines(entry);
  // The largest size at which the lines fit without wrapping; failing that, the largest that fits.
  const layout = (size: number) => {
    ctx.font = `${size}px ${FONTS.type}`;
    return wrap(ctx, source, box.w);
  };
  const sizes = Array.from({ length: 10 }, (_, i) => 40 - i * 2);
  const fitsBox = (size: number, n: number) => n * size * 1.6 <= box.h;
  const fontSize =
    sizes.find((size) => {
      const n = layout(size).length;
      return n === source.length && fitsBox(size, n);
    }) ??
    sizes.find((size) => fitsBox(size, layout(size).length)) ??
    sizes[sizes.length - 1];
  const lines = layout(fontSize);
  const lineHeight = fontSize * 1.6;
  const fits = Math.max(1, Math.floor(box.h / lineHeight));
  const truncated = lines.length > fits;
  const shown = truncated ? lines.slice(0, fits - 1) : lines;
  ctx.textBaseline = 'alphabetic';
  shown.forEach((line, i) => {
    let x = box.x;
    const y = box.y + fontSize + i * lineHeight;
    for (const token of line) {
      if (token.gap) x += ctx.measureText(token.gap).width;
      const w = ctx.measureText(token.text).width;
      if (token.erased) {
        ctx.fillStyle = p.text;
        ctx.fillRect(x, y - fontSize * 0.82, w, fontSize * 1.08);
      } else {
        ctx.fillStyle = p.text;
        ctx.fillText(token.text, x, y);
      }
      x += w;
    }
  });
  if (truncated) {
    ctx.font = `italic 20px ${FONTS.mono}`;
    ctx.fillStyle = p.muted;
    ctx.fillText(`… and ${lines.length - shown.length} more lines`, box.x, box.y + fontSize + shown.length * lineHeight);
  }

  // The recipe and the colophon.
  ctx.font = `20px ${FONTS.mono}`;
  ctx.fillStyle = p.soft;
  ctx.fillText(describeCut(entry), M + 32, H - M - 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.fillText(COLOPHON, W - M - 32, H - M - 40);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png'));
}
