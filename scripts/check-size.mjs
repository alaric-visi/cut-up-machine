// Fails the build when what the browser downloads grows past its budget (gzipped).
// Raise a budget deliberately, in a commit that says why.
//
// History of the budget:
// - Phase 1: initial JS 15 kB (the app was 5 kB).
// - Phase 2: initial JS 20 kB. The interactive result, history, shortcuts and the store took
//   the app to about 12 kB; 20 leaves room for phases 3 and 4. Sample texts load on demand.
// - Phase 3: CSS 8 kB. The Schematic redesign (grid layout, ruled slider, diagram, Cut bar,
//   paper grain) took the stylesheet from 3.8 to about 5.6 kB.
// - Phase 4: initial JS 28 kB. Six new methods, mixing up to four texts, shaping and file
//   opening took the app to about 25 kB. Sharing, export, the notebook and reading aloud
//   load on demand, each under the lazy budget.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGETS = { initialJs: 28 * 1024, css: 8 * 1024, lazyChunk: 10 * 1024 };
const DIST = 'dist';
const ASSETS = join(DIST, 'assets');

const gz = (file) => gzipSync(readFileSync(join(ASSETS, file))).length;
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;

// Files the page loads up front are the ones index.html links to; other JS chunks load on demand.
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const linked = new Set([...html.matchAll(/assets\/([^"'\s>]+)/g)].map((m) => m[1]));
const files = readdirSync(ASSETS);
const js = files.filter((f) => f.endsWith('.js'));

const checks = [
  ['Initial JS', js.filter((f) => linked.has(f)).reduce((t, f) => t + gz(f), 0), BUDGETS.initialJs],
  ['CSS', files.filter((f) => f.endsWith('.css')).reduce((t, f) => t + gz(f), 0), BUDGETS.css],
  ...js.filter((f) => !linked.has(f)).map((f) => [`Lazy ${f.replace(/-[\w-]{8}\.js$/, '')}`, gz(f), BUDGETS.lazyChunk]),
];

let failed = false;
for (const [name, size, budget] of checks) {
  const over = size > budget;
  failed ||= over;
  console.log(`${over ? '✗' : '✓'} ${name.padEnd(22)} ${kb(size).padStart(8)} gzip (budget ${kb(budget)})`);
}
if (failed) {
  console.error('Size budget exceeded. See scripts/check-size.mjs.');
  process.exit(1);
}
