# The Cut Up Machine: plan

A phased plan for taking the Cut Up Machine from a single-file toy to a small, polished tool that writers, poets, lyricists and artists will actually come back to.

It is a small app and should stay one. Each phase is sized to ship on its own, and every phase ends with something deployable.

**Sizes:** S = under half a day · M = one to two days · L = three days or more. They are rough.

---

## Guardrails

These hold across every phase.

1. **Stay small.** One static page. No backend, no accounts. Works offline.
2. **Chance, not generation.** The machine rearranges *your* words. It never writes words of its own. Randomness comes from a seeded generator, so any cut can be reproduced.
3. **Keep the engine pure.** Everything in `src/core/` is a plain function with no DOM access, and randomness is passed in. A new method is a pure function and its tests first, and UI second.
4. **Accessible by default.** Each phase leaves the app at least as accessible as it found it, and the Playwright suite proves it.

---

## Phase overview

| Phase | Theme | Outcome | Size |
| --- | --- | --- | --- |
| 0 | Restructure | Modular, tested, GitHub-ready codebase. Bugs fixed. | **Done** |
| 1 | Foundations | Reproducible cuts, a better chaos model, persistence, accessibility baseline, ready for GitHub Pages and offline use | **Done** |
| 2 | User experience | A clear flow, feedback, undo, lock/drop/drag fragments, an editable result, samples, mobile polish, theme switch | **Done** |
| 3 | Visual design | The "Schematic" redesign from the reference, with a live cut diagram | **Done** |
| 4 | Tools for creatives | New methods, multiple sources, constraints, import/export, share links, a notebook, read aloud | **Done** |
| 5 | Experiments | Tape (audio) cut-ups, image cut-ups, live mode, an embeddable widget | Open-ended |

**If you only do five things:** 1.1 seeded cuts, 1.2 the chaos model, 2.6 lock/drop, 3 the redesign, and 4.1 Tzara's hat and the true fold-in. All five are done.

---

## Phase 0: restructure (done)

What this first pass did:

- **One file became a Vite + TypeScript project** with the same conventions as `morse` and `toki-pona`: Vitest unit tests in `tests/`, Playwright end-to-end tests in `e2e/`, `base: './'` so the build works from any sub-path, and an MIT licence.
- **The engine moved to `src/core/`** as pure functions (`cutUp`, `shuffle`, `getFragments`, `foldIn`, `toLines`). Randomness is injected, and a seeded generator (`createSeededRng`) is already in place for phase 1.
- **The UI is split by job** in `src/ui/` (controls, output, fragment picker, history), and the stylesheet is split by component in `src/styles/`.
- **The original is kept unchanged** in `legacy/index.html` for reference.
- **CI** (`.github/workflows/ci.yml`) runs the typecheck, unit tests and end-to-end tests on every push and pull request.

### Bugs fixed

| Bug | Effect | Fix |
| --- | --- | --- |
| `animateScissors()` looked up `#scissorIcon`, which didn't exist | **Cut Up never showed a result.** It threw before the output was drawn. Every cut failed. | The ✂ is now a real `<span class="scissor-anim">` inside the button. An e2e test fails the build on any page error. |
| The word-line layout advanced by the *next* line's length | Words were **dropped or repeated** in almost every words-mode cut (200 out of 200 test runs) | `toLines()` advances by the current line length, with a regression test over 200 seeds |
| History stored the 120-character preview | Restoring a long cut brought back a **truncated** version ending in "…" | Full text is stored and only the preview is shortened |
| Two competing theme scripts read `window.parent.document` | Fragile outside the original embed. They could loop on their own class changes. | Theme is pure CSS: `light-dark()` tokens and `color-scheme` |

### Small hardening done in passing

- Fonts are self-hosted with Fontsource, so there are no Google Fonts requests and the app works offline. The Tabler icon webfont was loaded from an unpinned `@latest` CDN, and three inline SVGs replace it.
- The page has a visible title (`.cut-title` was styled but never used), a background, and a centred column, so it works standalone and not only when embedded.
- Real `<label>`s are tied to the text box and the slider. Mode buttons carry `aria-pressed`. The result is a polite live region. Fragment tags and history items are now `<button>`s, so they work with a keyboard.
- Inline `onclick` handlers and inline styles are gone, replaced with module event listeners and CSS classes. `hidden` replaces `style="display:none"`.
- The snip animation respects `prefers-reduced-motion`.

### Known issues carried over (each is picked up below)

- ~~Low contrast on the small grey labels: `#7a7672` on `#121212` is 4.16:1, and the placeholder inside the text box is 3.7:1. Both are below WCAG AA (4.5:1) at 11–13px.~~ Fixed in 1.6.
- ~~Phrases mode throws away the punctuation it splits on.~~ Fixed in 1.3.
- ~~"Cut selected" always lays fragments out as word lines, even in phrases or lines mode.~~ The picker was replaced by lock and drop in 2.6.
- ~~The chaos slider stays active in fold-in mode, where it does nothing.~~ Fixed in 2.1.
- ~~Empty input is signalled only by a red flash, which is a colour-only cue.~~ Fixed in 2.2.
- ~~History lives in memory and holds five entries.~~ Saved since 1.4, and 50 entries with stars since 2.5.

---

## Phase 1: foundations (done)

**Goal:** make cuts reproducible and the chaos control meaningful. Remember the user's work, meet an accessibility baseline, and be ready for GitHub Pages.

| # | Item | What was built |
| --- | --- | --- |
| 1.1 | **Seeded cuts** | Every cut gets a 24-bit seed, shown as six hex digits (e.g. `4F2A9C`) in a line under the result with the method, chaos and how far fragments moved. `cutUp()` takes the seed instead of a random generator, so the same text and settings always give the same cut. Re-cut draws a new seed. A control to repeat or type in a seed is left for 2.3. |
| 1.2 | **Chaos as a dial** | `shuffleOrder()` uses the displacement model. Each fragment moves with probability `chaos/100`, a moving fragment's reach grows with the square of that, and 100 is a uniform Fisher–Yates shuffle. Tests show that at chaos 10 nothing in a 100-word text moves more than four places, that average travel rises with chaos, and that 100 is uniform. `meanDisplacement()` gives the "moved" figure, and later the phase 3 diagram. |
| 1.3 | **Tokeniser** | `src/core/tokenize.ts`. `Intl.Segmenter` splits Japanese, Chinese, Thai and similar scripts into real words, and joins them back without spaces. Phrases keep their closing punctuation ("listen,") and are joined with spaces. Ellipses, colons, runs like "?!", closing quotes and spaced en dashes are boundaries; 3.5 and 1,000 are not. A **Strip punctuation** toggle removes it everywhere (keeping *don't* and *well-known*; dashes become spaces), and stripped phrases are joined with " / ". |
| 1.4 | **Persistence** | Source text, method, chaos, punctuation, history and the last cut are saved to `localStorage` under `cum:v1`, shortly after each change and when the page is hidden. Loading validates field by field, so one bad value never loses the rest, and `migrate()` is ready for format changes. History entries store their full settings. (2.5 raised history from five entries to 50.) |
| 1.5 | **Store** | `src/app/store.ts`, about 30 lines: `get`, `set`, `subscribe`. The page is redrawn from state. The Preact decision stays at 3.0. |
| 1.6 | **Accessibility** | Grey text is now `#8a8682` (dark) and `#726e6a` (light): at least 4.6:1 everywhere. Keyboard focus rings. The mode buttons are a radio group with arrow keys, Home and End. 44px targets on touch screens. `e2e/a11y.spec.ts` runs axe (WCAG 2.2 AA plus best practice) in both themes, before and after a cut, and fails on any violation; run against the old colours, it catches them. |
| 1.7 | **Clipboard fallback** | Falls back to a hidden text area and `execCommand('copy')` where the Clipboard API is missing or blocked. |
| 1.8 | **Size budget** | `scripts/check-size.mjs` runs after every build. JS is 5.0 kB of a 15 kB budget, CSS 2.4 kB of 6 kB (gzipped). |
| 1.9 | **Deploy and offline** | `.github/workflows/deploy.yml` publishes to GitHub Pages on every push to `main` (it needs the one-off setting under *GitHub setup*). `vite-plugin-pwa` adds a manifest, icons and a service worker that precaches the app and its fonts. An e2e test cuts text with the network switched off. |

**Done when:** a cut can be reproduced from its seed ✓. Chaos 10 reads as "nudged" and 100 as "scrambled" ✓. Reloading keeps your text and history ✓. axe reports no violations ✓. Live on Pages and installable: ready, and live once you push and switch Pages on.

---

## Phase 2: user experience (done)

**Goal:** a first-time visitor understands the machine within a few seconds, and a returning one can work fast.

| # | Item | What was built |
| --- | --- | --- |
| 2.1 | **A clear flow** | Four numbered steps: *1 Your text · 2 Method · 3 Result · 4 History*. Each method has a one-line note on what it does and where it comes from (Tzara's hat, Burroughs' cut-up novels and fold-in), in `src/content/methods.ts`. In fold-in, the chaos slider and seed box are switched off, and the note says why. |
| 2.2 | **Feedback** | "Copied ✓" on the copy button. Messages in words, not a red flash: "Add some text to cut first.", "Only one word here. Add more text to rearrange.", plus seed and edit errors. A count of words, phrases and lines under the text box. A screen-reader live region announces cuts, locks, drops, moves and copies. |
| 2.3 | **Keyboard and seeds** | ⌘/Ctrl+Enter cuts (even from the text box). ⌘/Ctrl+Shift+Enter cuts again with the same seed, to see what other settings do to the same chance. `?` opens a shortcuts dialog. No single-key shortcuts fire while typing. From 1.1: a **Seed** box (empty means random) and a **Pin seed** button that copies the result's seed into it. |
| 2.4 | **Undo and redo** | History is a timeline: ⌘/Ctrl+Z steps back through it and ⌘⇧Z (Ctrl+Y) steps forward, with Undo and Redo buttons above the result. *Change from the plan:* ← → move between fragments inside the result instead of stepping through history. |
| 2.5 | **Richer history** | 50 entries, saved. Starred entries are never pushed out or cleared. Restoring an entry (by click or undo) brings back its method, chaos and punctuation. Each entry says what made it (Cut, Re-cut, Moved, Dropped or Edited), with its settings and time, and long ones expand with **Show all**. |
| 2.6 | **Lock and drop** | The "pick your fragments" panel is gone. Fragments in the result are now buttons. A click locks one (it stays in place, and on screen, through re-cuts), and Alt/Option-click drops it. A **Click to: Lock / Drop** switch swaps the two, which also serves touch screens. **Re-cut** now reshuffles the result on screen, keeping locks and leaving drops out. **Cut Up** always starts afresh from your text, and Re-cut does too if the text, method or punctuation has changed. The result is stored as an *arrangement* (fragments, order, line lengths; `src/core/arrangement.ts`) instead of a string, which is what makes all of this possible. |
| 2.7 | **Editable result** | **Edit** turns the result into a text box. Saving keeps your line breaks and adds an *Edited* step to the history (so undo works). Escape cancels. |
| 2.8 | **Drag to reorder** | Drag with a mouse; on touch, press and hold, then drag (a plain swipe still scrolls). A ghost follows the pointer and a marker shows where the fragment will land. With the keyboard, Space picks a fragment up, the arrow keys move it, Space puts it down and Escape cancels. |
| 2.9 | **Samples** | When the text box is empty: Shakespeare's Sonnet 18, Whitman's *Song of Myself* (section 1), the opening of *Moby-Dick* and Ecclesiastes 1:2–9 (King James Version), all public domain. The texts are loaded only when picked, to keep the first download small. |
| 2.10 | **Mobile** | On phones, Cut Up is a bar fixed to the bottom of the screen. The text box grows with its content (up to 60% of the screen). Every control is at least 44px on touch screens. |
| 2.11 | **Theme switch** | **Auto / Light / Dark** in the header, remembered, and applied before the page draws so it never flashes. |

**Also in this phase:**
- Every action (cut, re-cut, lock, drop, move, edit, undo, restore, star) is a pure function in `src/app/actions.ts` that returns a state patch and a sentence to announce, so the rules are unit-tested without a browser.
- Saved data moved to version 2 (arrangements instead of text). Version 1 data from phase 1 is migrated, keeping its line breaks. If storage fills up, the oldest unstarred entries are left out until it fits.
- The size budget (1.8) was raised on purpose, from 15 kB to 20 kB of initial JavaScript: the app is now 13.7 kB, and the samples load separately (1.7 kB).
- The accessibility suite covers locked and dropped fragments, a keyboard move in progress, edit mode, fold-in, error messages, the dialog and a forced theme, in both colour schemes, and finds no violations.

**Done when:** a new user can cut a sample, lock two words, re-cut, undo and copy without instructions ✓. Everything is reachable by keyboard ✓. The phone layout needs no zooming ✓.

---

## Phase 3: visual design, "Schematic" (done)

**Goal:** give the machine a distinctive identity drawn from the reference (the Gravion CSS hero), without losing the typewriter character that makes it feel like cut paper.

### What we take from the reference

- **A technical drawing, not a web page.** A near-black, slightly blue ground divided into panels by 1px hairline rules.
- **One huge, light-weight display line ending in a full stop** ("Singularity."). It is confident and quiet.
- **An annotation layer.** Tiny italic labels and formulas sit beside the geometry ("V = c", "Vt", "at"), with crosshair `+` markers labelled with letters.
- **A generative figure does the decorating.** Concentric circles tangent at one point carry the visual weight, so nothing else has to.
- **A spec table in the corner.** Small grey keys, mono values, and one oversized numeral ("1.0").
- **Monochrome plus one accent**, the blue of the logo, used sparingly.

### How it translates (the plan; what was built follows below)

**Concept: machine and material.** The interface is the *machine*: a schematic in grotesk and mono, hairlines and numbers. The text is the *material*: Special Elite, used only for the user's source and the result. That contrast is the whole idea. It keeps the typewriter identity while gaining the reference's precision.

**Display line.** A huge light line naming the current method, with a full stop: **"Cut up."**, **"Fold in."**, **"Splice."**, **"Draw."** It changes when the method changes.

**The cut diagram.** This replaces the reference's circles with a figure that means something. Each fragment is a point on a set of tangent arcs in source order. Each cut draws a chord from the fragment's old position to its new one, so you *see* how far the words travelled. Dragging the chaos slider reshapes the figure live. Crosshairs mark **a** (source) and **b** (result). Annotations read `p = 0.70`, `n = 37`, `Δ̄ = 12.4` (mean displacement, from 1.2) and `seed 4F2A9C`. In fold-in, the figure becomes a vertical fold line with the two half-pages mirrored. In the quadrant cut (4.1), it becomes a page cut into four.

**Spec table.** It sits at the bottom of the left panel, like the reference's. *Source* (words: 142), *Method* (Cut up), *Chaos* (70), *Seed* (4F2A9C), *Fragments* (37) and *Displacement* (12.4), with the cut number as the oversized numeral (**07**).

**Layout.**

```
┌───────────────────────────────┬──────────────────────────────────────────┐
│ ✂ Cut Up Machine              │                               theme  ?   │
├───────────────────────────────┼──────────────────────────────────────────┤
│                               │                                          │
│  Cut up.            p = 0.70  │          ◯ ◯ ◯  cut diagram  ◯ ◯ ◯       │
│                               │      + a ───────────────────────── + b   │
│  [source text]                │                                          │
│                               ├──────────────────────────────────────────┤
│  WORDS│PHRASES│LINES│FOLD     │  result (typewriter, on "paper")         │
│  CHAOS ├──┼──┼──●──┼──┤ 70    │                                          │
│                               │                          copy  repeat …  │
├──────────┬──────────┬─────────┼──────────────────────────────────────────┤
│ Source   │ Method   │ Cut no. │  history strip                           │
│ 142 w    │ Cut up   │   07    │                                          │
│ #4F2A9C  │ Δ̄ 12.4   │         │                                          │
└──────────┴──────────┴─────────┴──────────────────────────────────────────┘
          [ ✂  CUT  ─────────────────────────────────────────── ]
```

On mobile it becomes a single column. The diagram shrinks to a short strip above the result, and the spec table becomes two columns.

**Type** (all OFL, all on Fontsource):

- **Display:** Inter Tight, variable, at weights 200–300. It is close to the reference's thin grotesk.
- **Interface and meta:** DM Mono. Keep it, since it already matches the reference's mono labels.
- **Material:** Special Elite. Keep it, but use it only for text being cut.

**Colour tokens** (to be contrast-checked when built):

| Token | Dark | Light ("blueprint paper") |
| --- | --- | --- |
| ground | `#0b0b12` | `#f3f2ee` |
| panel | `#10101a` | `#ffffff` |
| hairline | `rgb(255 255 255 / 0.12)` | `rgb(11 11 18 / 0.15)` |
| text | `#e9e8e4` | `#0b0b12` |
| muted | `#8f8c88` (aim ≥ 4.5:1) | `#5f5c58` |
| accent | `#3d7bff` | `#1f5fe0` |

Use the accent in three places only: the active method, the cut chords in the diagram, and focus rings.

**Controls.** Pills become a squared segmented control sharing the grid's hairlines. The slider gets ticks every 10 and a large mono read-out. **Cut** becomes a full-width bar at the foot of the panel, and on press a dashed "cut line" runs across it.

**Motion.** On a cut, the chords draw from a to b (stroke-dashoffset, about 400ms, eased), and the result's fragments fade in in their new order (staggered about 8ms). With reduced motion, everything is instant.

**Optional texture.** A faint paper grain on the result panel only, to sell the "material".

### What was built

| # | Item | What was built |
| --- | --- | --- |
| 3.0 | **Vanilla TypeScript, kept** | No framework. The redesign added a diagram view and a hero module; initial JS is 16.1 kB of a 20 kB budget. |
| 3.1 | **Tokens and their check** | `tokens.css` holds the whole palette, the type and the spacing scale (values below). `scripts/check-tokens.mjs` fails `npm run check` and `npm run build` if any other stylesheet uses a raw colour. |
| 3.2 | **Hairline grid** | A frame with a title strip. A hero row puts the method in large type with the spec table under it on the left, and the diagram on the right. Below it is the workspace: controls on the left; the Cut bar, result and history on the right. Below 960px it becomes one column, ordered title, controls, result, diagram, spec and history. |
| 3.3 | **Cut diagram** | Geometry in `src/core/geometry.ts` (12 unit tests), SVG drawing in `src/ui/diagram.ts`. Every fragment sits on an axis from **a** (start of the text) to **b** (end). Each move is an arc from the old place to the new one: above if it moved later, below if earlier. Behind the arcs, nine circles tangent at **a** show the chaos dial's reach (p² of the text) and change as you drag the slider, even before a cut. Fold-in shows the fold line instead. Locked fragments are small squares on the axis. Annotations read p, reach, Δ and seed. It redraws at the panel's real pixel size, thins out beyond 600 arcs, and gives screen readers a sentence such as "37 fragments: 15 moved later, 18 moved earlier, 4 stayed in place." |
| 3.4 | **Display line, spec table, annotations** | The display names the method as a verb with a full stop: **Cut up.** (words), **Splice.** (phrases), **Shuffle.** (lines), **Fold in.**, with `p = 0.70` set beside it like the reference's `V = c`. The spec table reads Method, Seed, Fragments, Moved, Locked and Dropped, with the step number as the large numeral ("01 of 03"). |
| 3.5 | **Controls and motion** | Method is a four-cell control with the accent along the chosen cell's top edge. Chaos is a ruled scale with a tick every ten and a large reading. Buttons are squared and outlined. The **Cut bar** runs full width; on press, the scissors run along its dashed line, leaving it solid behind them. That is the one orchestrated moment: at the same time the arcs draw themselves from old place to new and the fragments arrive in their new order. Reduced motion turns it all off. The paper behind the text has a faint grain. |
| 3.6 | **Visual snapshots** | `e2e/visual.spec.ts` (tagged `@visual`) photographs the empty page and a seeded cut, in both themes, on desktop and phone: 8 images. Everything that could vary is pinned (clock, seed, text, fonts, whole-pixel diagram size), and six consecutive runs matched exactly. Run with `npm run test:visual`; record or refresh with `npm run test:visual:update`. |

### Changes from the plan, and why

- **Archivo, not Inter Tight.** Inter is the face everyone reaches for. Archivo's wide, thin letterforms read as 1960s engineering lettering, which suits a technical drawing of a cut.
- **The Cut bar sits at the top of the result column**, not the foot of the controls. On a laptop-height screen the foot of the controls is below the first view. A sticky version covered the punctuation and seed controls whenever it was pinned, which the accessibility tests caught. Above the result it is always in the first view, right on top of what it produces, and it reads as the cut between the drawing and the material.
- **Sentence-case labels, no step numbers, no middle-dot strings.** The reference labels its title block in small sentence case ("Title", "Build"), and the all-caps labels were inherited chrome. The two-column layout now carries the flow that step numbers did in phase 2. The cut's details live in the spec table, and history shows them as aligned columns.
- **Sample texts are a sentence of links** ("Try Sonnet 18, Song of Myself, Moby-Dick or Ecclesiastes."). That makes them lighter, and brings Method into the first view on a laptop.
- **Visual snapshots are not in CI yet.** Reference images are per platform, so Linux images would have to be recorded on CI's own browser. For now, record Mac images with `npm run test:visual:update` and compare locally. Adding a CI job that records and compares Linux images is a small follow-up.
- **CSS budget raised** from 6 kB to 8 kB on purpose: the redesign is 5.7 kB.

### Final palette and type

| Token | Light | Dark |
| --- | --- | --- |
| ground | `#f2f1ec` | `#0c0b16` |
| panel | `#f8f7f3` | `#12111f` |
| paper | `#fdfcf9` | `#171627` |
| text | `#0c0b16` | `#e8e6ef` |
| soft text | `#3d3b48` | `#b9b6c6` |
| muted text | `#5f5c69` (≥ 5.7:1) | `#8f8c9f` (≥ 5.4:1) |
| accent | `#1f55d6` | `#5b8cff` |

Type: **Archivo** (variable, at 112% width; weight 220 for display, 320–420 for prose) for the machine; **DM Mono** for readings and labels; **Special Elite** for the material only.

**Done when:** the app reads as one coherent schematic in both themes ✓. The diagram responds to chaos and explains each cut ✓. Contrast passes, with axe finding no violations in 15 scanned states ✓. Visual snapshots exist and are stable; running them in CI is the follow-up above.

---

## Phase 4: tools for creatives

**Goal:** make it worth coming back to. Each item stands alone, so pick by appetite. Every method is a pure function in `src/core/methods/` with its own tests.

### 4.1 More methods

| Method | What it does | Size |
| --- | --- | --- |
| **Tzara's hat** | Draws words one at a time from a "bag", after Tzara's 1920 recipe for a Dadaist poem. Includes a **Draw next** button, so the poem is built word by word, live. | S |
| **True fold-in** | Burroughs' version uses two *different* pages: the left half of each line of page A joined to the right half of the matching line of page B. Needs 4.2. | S (after 4.2) |
| **Quadrant cut** | The classic Burroughs/Gysin page cut: split the text into four blocks (top/bottom × left/right half-lines) and reassemble them in a new order. | S |
| **Permutation** | After Gysin's permutation poems: every ordering of a short phrase, one per line ("I AM THAT I AM"). Capped at 7 words (5,040 lines), or sampled. | S |
| **Column splice** | Sets two or three sources side by side and reads straight across the columns, newspaper style. | M |
| **Erasure** | Keeps words in place and blacks out the rest, after Tom Phillips' *A Humument*. Click to keep. Export shows the black bars. | M |
| **Markov remix** (optional) | Seeded n-gram walks over the source. It is still chance applied to your own words, and never introduces new ones. | M |

### 4.2–4.8 The rest

| # | Item | Size |
| --- | --- | --- |
| 4.2 | **Multiple sources.** Two to four labelled source panels with mix weights (e.g. 70/30). Each fragment in the result carries its provenance as a subtle per-source underline, and hovering names the source. This is how Burroughs worked: his text against Rimbaud, a newspaper, a letter. | L |
| 4.3 | **Constraints and shaping** (Oulipo-flavoured). Line length min/max, stanza size, line count, punctuation kept or stripped, case (as-is, lower, UPPER, Title), a lipogram filter that excludes a letter, and the option to pin the first or last line. | M |
| 4.4 | **Import.** Drag and drop `.txt` and `.md` files, with large-text handling (a warning above about 50,000 words). `.epub` and `.pdf` later, if wanted (pdf.js is a heavy dependency). | S–M |
| 4.5 | **Export.** Copy as plain text or Markdown, and download `.txt`. A **specimen card** as PNG or SVG in the schematic style (result, spec table and seed) for sharing. A print stylesheet that lays out an A5 zine with no library. | M |
| 4.6 | **Share links.** The URL carries method, chaos and seed, and the source text only if the user opts in (compressed with `CompressionStream`, base64url, with a length limit). Anyone opening the link sees the identical cut. | M |
| 4.7 | **Notebook.** Save cuts in IndexedDB, tag and star them, and export everything as Markdown. **Lineage**: each cut remembers its parent ("Use as input"), so you can trace how a piece evolved. | L |
| 4.8 | **Read aloud.** The Web Speech API, with optional random rate and pitch per fragment, a nod to the tape experiments. No server. | S |

**Done when:** each shipped method has tests, a description in the UI, and a diagram state. Export and share links round-trip, so the same link gives the same cut.

### What was built

| # | Item | What was built |
| --- | --- | --- |
| 4.1 | **Six new methods** | Ten methods in all, in two rows: the shuffles (Words, Phrases, Lines, Hat, Permute) and the page methods (Fold-in, Quarters, Columns, Erasure, Markov). Each is a pure function in `src/core/methods/` or `cut-up.ts`, with a note on its lineage in the UI, a display word (**Draw.**, **Permute.**, **Cut in four.**, **Read across.**, **Erase.**, **Chain.**) and a diagram state. **Hat**: the seed decides the whole draw; the result starts with one word and you **Draw a word** or **Draw the rest**. **Permute**: every ordering of the first line up to five words, a sorted sample of 120 for six or seven, with repeated lines shown once (I AM THAT I AM gives 30). **Quarters**: each line is cut at its middle word and the page across the middle; the four sections are rearranged into one of the 23 other layouts and read across. Prose is set into lines first. **Columns**: texts side by side (one text is split in two), five words wide, read straight across; chaos slides the later columns out of line. **Erasure**: words stay where they stand and about chaos % are blacked out; a click erases or restores a word and locks your choice, so Re-cut redraws only the rest. **Markov**: a seeded walk from word to word through what actually follows in the text; below chaos 50 it follows pairs of words, so more of the source survives. **Fold-in** with two texts is Burroughs' version: left half of A's line, right half of B's. |
| 4.2 | **Several texts** | Up to four texts, A to D, as tabs over one editor. With more than one, a **Share of** slider sets how much of each goes in (each fragment is kept with that chance) and fragments from different texts are spread evenly through the base order before chaos acts. Provenance is shown as underline style (A plain, B dotted, C dashed, D wavy), a "From B" tooltip and screen-reader label, and a legend under the result. Locking moved to a tinted frame so the underline is free for this. |
| 4.3 | **Shape** | A folding panel: words a line (min and max), stanzas (couplets to octaves), keep the first N lines, case (as written, lower, UPPER, Title) and a lipogram (leave out every word containing a letter, accents included). The closed panel reads what is set, e.g. "3–5 words a line, quatrains, no “e”". A changed shape is stored with the cut and restored with it. |
| 4.4 | **Opening files** | **Open a file** or drop a `.txt` or `.md` file on the editor. Markdown loses its markup. Other files, and files over 5 MB, are refused with a reason; above 50,000 words a note says the result may take a moment to draw and points to Shape. |
| 4.5 | **Export** | Under **Share and export**: copy as Markdown (hard line breaks, escaped, the recipe in italics), download `.txt`, a **specimen card** (a 1200×1500 PNG in the Schematic style and the current theme, with the method, the diagram, the readings and the text at the largest size that fits), and **Print (A5)**, a print stylesheet that sets the method, the text and the recipe on one A5 page. Erased words stay as bars in Markdown, the card and print. |
| 4.6 | **Share links** | The recipe goes in the URL's hash, so it never reaches a server: method, chaos, seed, punctuation, shape and, if **Include the text** is ticked, the texts. Compressed with `CompressionStream` (deflate-raw) and base64url, with a plain JSON fallback and an 8,000-character limit, past which the link carries the recipe only and says so. A link with texts reproduces the cut exactly; if you have text of your own, a banner asks before replacing it. A link without texts sets the method and pins the seed. Everything in a link is checked before it is used. |
| 4.7 | **Notebook** | **Save to notebook** keeps a result in IndexedDB (through `idb-keyval`), apart from the history, which forgets. History and Notebook are tabs under the result. Each item has tags (with a filter), **Open** (which puts it back in the history if it has gone) and a two-click **Delete**, and the notebook exports as one Markdown file. **Lineage**: **Use as input** links the next cuts to the result they came from; saving records the whole chain, as far back as the history and earlier saved items go, so it survives the history being cleared. |
| 4.8 | **Read aloud** | Speech synthesis reads the result a line at a time, highlighting the line being read. Chaos makes the voice wander: rate and pitch change from line to line, by up to 45% and 60% at chaos 100, the same way every time for the same seed. **Stop reading** stops it, and so does a new cut. |

Supporting work:

- **State** now holds `sources`, `activeSource`, `shape`, `sourceParent`, `notebook` and the open panel. Saved data moved to version 3, and version 2 (one text) migrates to text A. History entries can carry a hat still being drawn and a `parentId`. A single full-weight text has the same fingerprint as before, so saved cuts from phases 2 and 3 can still be re-cut.
- **Re-cut** keeps locks for the shuffles and erasure, and starts afresh for the other methods, or when the text, weights, punctuation or shape have changed. Fresh cuts drop what a method leaves out by design (the folded-under halves, lines past a limit), so only what you drop counts as dropped.
- **Lazy loading:** the notebook, sharing and export, the card and read aloud load only when used (each 0.7–2.7 kB gzipped). The notebook loads once the page is idle.
- **Tests:** 236 unit tests (up from 155), covering every method, mixing, shape, files, share links, export and the notebook. The end-to-end suite covers every new feature on desktop and phone, and axe now scans 25 page states across the two themes (up from 15). The 8 visual snapshots were re-recorded.

### Changes from the plan, and why

- **Erasure is click to erase, not click to keep.** Chance does the first erasure, so the obvious next move is to argue with it word by word. Every word you touch is locked, so Re-cut redraws only the words you left to chance. Alt-click locks a word without changing it.
- **The hat draws in an order the seed decides.** That keeps every cut reproducible: the same seed gives the same poem, however you pace the drawing. Re-cut puts every word back and draws again. Rearranging waits until the hat is empty.
- **Permute takes the first line and samples above five words.** All 5,040 orderings of seven words is a wall, not a poem. Gysin's poems are short phrases, so the first line is the phrase.
- **Shape has no "pin the first or last line".** Lock already does that for the shuffles, so a second control for it would duplicate it. "Keep the first N lines" was added instead.
- **The notebook has tags but no stars.** Everything in it is kept on purpose, so stars stay in the history, where they protect entries from clearing.
- **The card is PNG only.** An SVG card would need the fonts embedded to look right anywhere; a PNG at 1200×1500 prints well at A6 and posts anywhere.
- **Read aloud goes line by line**, not fragment by fragment. Speech engines pause between utterances, so single words came out as a list, not a reading. Varying the voice per line keeps the rhythm of the cut.
- **Links carry the recipe, not hand changes.** Moves, drops and erasures made by hand would make links long and fragile. The panel says so, and a link with the texts still reproduces the cut itself exactly.
- **Initial JS budget raised** from 20 to 28 kB on purpose (27.6 kB now): the six methods, mixing, shape and files are part of every cut. Everything else loads on demand.
- **Not done:** `.epub` and `.pdf` import (pdf.js alone is larger than the whole app).

---

## Phase 5: experiments (optional)

- **Tape cut-ups.** Load an audio file, slice it at silences or fixed lengths, shuffle it with the same engine, play it back and export WAV. You already have a WAV writer in `morse/src/audio/wav.ts`.
- **Image cut-ups.** Slice an image into strips or a grid with canvas, rearrange it, and export PNG. This is Gysin's and Dada collage territory.
- **Live mode.** Re-cut as you type, or a slow "cut-up radio" that keeps recombining a text, optionally read aloud.
- **Embeddable widget.** A library build like `morse`'s `build:lib` and `embed.ts`, so the machine can sit on your portfolio or another site.

---

## Not planned

- **AI or LLM text generation.** The point of the method is chance applied to existing language. The machine never writes words of its own (Markov remix stays inside the source's vocabulary).
- **Accounts, a backend, real-time collaboration.** The app stays static and private, and share links cover sharing.
- **A framework rewrite before phase 3.** There is no need until the UI grows (see 3.0).

---

## GitHub setup suggestions

- **Repository:** `cut-up-machine`. Description: *"Cut up, fold in and rearrange text with chance operations, after Burroughs, Gysin and Tzara."* Topics: `cut-up`, `burroughs`, `dada`, `generative-text`, `creative-coding`, `poetry`.
- **Milestones:** one per phase. **Issues:** one per numbered item above. **Labels:** `foundations`, `ux`, `design`, `method`, `a11y`, `bug`.
- **CI** (`.github/workflows/ci.yml`) and **deploy** (`.github/workflows/deploy.yml`) are ready. **Pages:** before the first push, set *Settings → Pages → Build and deployment → Source* to *GitHub Actions*, or the first deploy run fails.
