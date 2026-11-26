import { CHAOS_MODES, SEEDED_MODES } from '../core/fragments';
import { describeDiagram, diagramModel, reachChaos, reachFraction, type DiagramInput, type DiagramModel } from '../core/geometry';
import { formatSeed } from '../core/random';

const SVG = 'http://www.w3.org/2000/svg';

export interface DiagramState extends DiagramInput {
  seed: number | null;
  displacement: number | null;
}

export interface Diagram {
  render(state: DiagramState, options?: { animate?: boolean }): void;
}

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}, cls?: string) {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (cls) node.setAttribute('class', cls);
  return node;
}

function text(x: number, y: number, content: string, cls = 'dg-label', anchor: 'start' | 'middle' | 'end' = 'start') {
  const t = el('text', { x, y, 'text-anchor': anchor }, cls);
  t.textContent = content;
  return t;
}

/** The annotations for a method: its governing number, the reach, how far things moved, the seed. */
function readings(state: DiagramState, model: DiagramModel): string[] {
  const { mode, chaos } = state;
  const reachAt = reachChaos(mode, chaos);
  const notes: string[] = [];
  if (mode === 'fold') notes.push('fold-in');
  else if (mode === 'quarters') notes.push('½ × ½');
  else if (mode === 'permute') notes.push('n!');
  else if (mode === 'markov') notes.push(`chain of ${chaos < 50 ? 2 : 1}`);
  else if (mode === 'hat') notes.push('p = 1.00');
  else if (CHAOS_MODES.includes(mode)) notes.push(`p = ${(chaos / 100).toFixed(2)}`);
  if (reachAt !== null) notes.push(`reach ≈ ${Math.round(reachFraction(reachAt) * 100)}%`);
  if (mode === 'erasure') {
    if (model.count > 0) notes.push(`erased ${model.erasedAt.length}`);
  } else if (state.displacement !== null && mode !== 'permute' && mode !== 'markov') {
    notes.push(`Δ = ${state.displacement.toFixed(1)}`);
  }
  if (state.seed !== null && SEEDED_MODES.includes(mode)) notes.push(`seed ${formatSeed(state.seed)}`);
  return notes;
}

/** A small crosshair, like the reference's construction points. */
function cross(x: number, y: number) {
  return el('path', { d: `M ${x - 6} ${y} H ${x + 6} M ${x} ${y - 6} V ${y + 6}` }, 'dg-cross');
}

function draw(model: DiagramModel, state: DiagramState): SVGSVGElement {
  const { width, height, axisY, x0, x1 } = model;
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-labelledby': 'dgTitle', 'aria-describedby': 'dgDesc' });
  const title = el('title', { id: 'dgTitle' });
  title.textContent = 'How the fragments moved';
  const desc = el('desc', { id: 'dgDesc' });
  desc.textContent = describeDiagram(model, state.chaos, state.mode);
  svg.append(title, desc);

  // The chaos dial's reach: circles tangent at a.
  const reach = el('g', {}, 'dg-reach');
  for (const c of model.reach) reach.append(el('circle', { cx: c.cx, cy: c.cy, r: c.r }));
  svg.append(reach);
  if (model.reachLine) {
    const { x1: lx1, y1: ly1, x2: lx2, y2: ly2 } = model.reachLine;
    svg.append(el('line', { x1: lx1, y1: ly1, x2: lx2, y2: ly2 }, 'dg-reach-line'));
    const mx = (lx1 + lx2) / 2;
    const my = (ly1 + ly2) / 2;
    if (mx < width - 40 && my > 16) svg.append(text(mx + 6, my - 6, 'reach', 'dg-label dg-label--quiet'));
  }

  if (model.fold !== null) {
    svg.append(el('line', { x1: model.fold, y1: 12, x2: model.fold, y2: height - 12 }, 'dg-fold'));
    svg.append(text(model.fold + 8, 24, state.mode === 'quarters' ? 'cut' : 'fold', 'dg-label dg-label--quiet'));
  }

  // Axis, ticks and the two construction points.
  svg.append(el('line', { x1: x0, y1: axisY, x2: x1, y2: axisY }, 'dg-axis'));
  const ticks = el('g', {}, 'dg-ticks');
  for (const x of model.ticks) ticks.append(el('line', { x1: x, y1: axisY - 3, x2: x, y2: axisY + 3 }));
  svg.append(ticks);

  // The cut: an arc for every fragment that moved, drawn from its old place to its new one.
  const arcs = el('g', {}, 'dg-arcs');
  model.arcs.forEach((arc, i) => {
    const path = el('path', { d: arc.d, pathLength: 1 }, `dg-arc ${arc.later ? 'dg-arc--later' : 'dg-arc--earlier'}`);
    path.style.setProperty('--i', String(i));
    arcs.append(path);
  });
  svg.append(arcs);

  // An erasure moves nothing: the words that went are bars on the axis.
  const bar = Math.max(1.5, Math.min(6, (x1 - x0) / Math.max(1, model.count) - 1));
  for (const x of model.erasedAt) svg.append(el('rect', { x: x - bar / 2, y: axisY - 7, width: bar, height: 14 }, 'dg-erased'));
  for (const x of model.locks) svg.append(el('rect', { x: x - 3, y: axisY - 3, width: 6, height: 6 }, 'dg-lock'));

  svg.append(cross(x0, axisY), cross(x1, axisY));
  svg.append(text(x0 + 6, axisY + 16, 'a'), text(x1 - 6, axisY + 16, 'b', 'dg-label', 'end'));
  svg.append(text((x0 + x1) / 2, axisY - 8, model.count > 0 ? `n = ${model.count}` : 'n = 0', 'dg-label', 'middle'));

  // Readings, top right, in the reference's annotation style.
  svg.append(...readings(state, model).map((note, i) => text(width - 14, 22 + i * 16, note, 'dg-label dg-label--note', 'end')));

  if (model.count > 0 && model.later + model.earlier > 0) {
    svg.append(text(14, 22, 'above: moved later', 'dg-label dg-label--quiet'));
    svg.append(text(14, height - 14, 'below: moved earlier', 'dg-label dg-label--quiet'));
  }
  if (model.omitted > 0) {
    svg.append(text(14, 38, `${model.omitted} arcs not drawn`, 'dg-label dg-label--quiet'));
  }
  return svg;
}

/** The cut diagram. Redraws at the container's real pixel size, so text stays crisp at any width. */
export function createDiagram(container: HTMLElement): Diagram {
  let last: DiagramState | null = null;
  // Whole pixels only: sub-pixel layout changes (fonts arriving, say) must not change the drawing.
  let size = { width: Math.round(container.clientWidth), height: Math.round(container.clientHeight) };

  const paint = (animate: boolean) => {
    if (!last || size.width === 0 || size.height === 0) return;
    const model = diagramModel(last, size);
    const svg = draw(model, last);
    if (animate) {
      // Draw the arcs in, then drop the animation state so the finished drawing is plain lines.
      svg.classList.add('is-drawing');
      const duration = 600 + Math.min(model.arcs.length, 120) * 3 + 100;
      window.setTimeout(() => svg.classList.remove('is-drawing'), duration);
    }
    container.replaceChildren(svg);
  };

  new ResizeObserver(([entry]) => {
    const width = Math.round(entry.contentRect.width);
    const height = Math.round(entry.contentRect.height);
    if (width === size.width && height === size.height) return;
    size = { width, height };
    paint(false);
  }).observe(container);

  return {
    render(state, { animate = false } = {}) {
      last = state;
      paint(animate);
    },
  };
}
