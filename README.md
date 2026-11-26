# The Cut Up Machine

Cut up, fold in and rearrange text with chance operations, after William Burroughs, Brion Gysin and Tristan Tzara.

Paste in any text (a poem, a letter, a dream), open a file or pick a sample, choose a method, set the chaos, and cut. Cut up to four texts against each other. Then work the result by hand: lock what you like, drop what you don't, drag things around, and re-cut the rest. Keep the best in a notebook, share a link that reproduces the cut, or print it.

The interface is drawn as a technical drawing of the cut. A live diagram shows how far each fragment travelled (arcs above moved later, below moved earlier) and how far the chaos setting lets them travel. Only your text, the material being cut, is typewritten.

| Method | What it does |
| --- | --- |
| **Words** | Shuffles individual words and breaks them into lines of four to eight words |
| **Phrases** | Splits at punctuation and shuffles the phrases, each keeping the punctuation that closed it |
| **Lines** | Shuffles whole lines |
| **Hat** | Tzara's 1920 recipe: every word into a hat, drawn out one at a time (or all at once) |
| **Permute** | Every ordering of the first line, after Gysin's permutation poems |
| **Fold-in** | Folds the page and reads across the fold. With two texts, the left half of A's lines meets the right half of B's, as Burroughs did it |
| **Quarters** | Cuts the page down the middle and across the middle, rearranges the four sections and reads across |
| **Columns** | Sets texts side by side in narrow columns and reads straight across; chaos slides the columns out of line |
| **Erasure** | Blacks out words where they stand, after Tom Phillips' *A Humument*; click a word to erase it or bring it back |
| **Markov** | A seeded walk from word to word through what follows in your text. It never invents a word |

### Several texts

**Add a text to cut against** opens tabs A to D. Each text's **Share** sets how much of it goes into the mix. In the result, each text's words are underlined differently (A plain, B dotted, C dashed, D wavy), and hovering names the text.

### Shape

The **Shape** panel sets words a line, stanzas (couplets to octaves), how many lines to keep, the case, and a lipogram: leave out every word containing a letter.

### Working with a result

- **Click** a fragment to lock it: it stays where it is when you **Re-cut**. **Alt/Option-click** drops it. Flip the *Click to* switch to make a plain click drop.
- **Drag** a fragment to move it (on a phone, press and hold first).
- **Keyboard:** Tab into the result, move with the arrow keys, **Enter** locks, **Delete** drops, **Space** picks up and puts down.
- **Edit** the result as plain text, **Copy** it, or **Use as input** to cut it again. Cuts made from a result remember it.
- **Cut Up** always starts afresh from your text. **Re-cut** reshuffles what's on screen (or, in an erasure, erases afresh around the words you chose).
- **Read aloud** reads it a line at a time; chaos makes the voice wander.

### Keeping and sharing

- **Save to notebook** keeps a result in the browser, with tags and the chain of results it was cut from. The notebook is separate from the history, so clearing the history leaves it alone, and it exports as Markdown.
- **Share and export:** copy a link (with or without your text) that reproduces the cut, copy as Markdown, download `.txt`, download a **specimen card** (PNG), or **print** an A5 page. A link never sends your text to a server: it lives in the part of the address after `#`.

### Chance you can repeat

- **Chaos** (0–100) is a dial. At 10 a few words drift a place or two; at 100 everything is scrambled.
- **Every cut has a seed**, shown under the result. Type one into the **Seed** box (or press **Pin seed**) and every cut uses it: the same text, settings and seed always give the same cut. ⌘/Ctrl+Shift+Enter cuts again with the current seed, to see what other settings do to the same chance.

### Everything else

- **History** keeps your last 50 steps (cuts, re-cuts, moves, drops and edits). Undo and redo step through it (⌘/Ctrl+Z). Star the ones to keep: clearing never removes them. Restoring an entry brings back its settings.
- **Strip punctuation** removes it from the result, keeping words like *don't* and *well-known* intact.
- Japanese, Chinese, Thai and other languages written without spaces are split into real words.
- **Open a file** (or drop one on the text box): `.txt` and `.md`.
- Your texts, settings and history are saved in the browser. The app works offline, can be installed, and has light and dark themes.
- Press **?** for keyboard shortcuts.

## Run it locally

You need Node 22 or later.

```sh
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Typecheck, production build in `dist/`, then the size budget check |
| `npm run preview` | Serve the production build |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end and accessibility tests (Playwright + axe) against the production build, desktop and mobile. Run `npx playwright install chromium` once first. |
| `npm run test:visual:update` | Record the visual snapshots (once, and after deliberate design changes) |
| `npm run test:visual` | Compare the page against the recorded snapshots |
| `npm run check` | Typecheck, token check and unit tests |
| `npm run test:all` | Everything except the visual snapshots |
| `npm run lint:tokens` | Fails if a stylesheet uses a raw colour instead of a design token |
| `npm run size` | The size budget check on its own (after a build) |

## Project structure

```
cut-up-machine/
├── index.html                 Page markup (Vite entry)
├── public/                    Favicon and app icons
├── src/
│   ├── main.ts                Loads fonts and styles, starts the app
│   ├── core/                  The cut-up engine: pure functions, no DOM
│   │   ├── cut-up.ts          cutUp() for a fresh cut (any method, one to four texts), recut() and recutErasure()
│   │   ├── methods/           Quarters, permute, columns, erasure, Markov, and setting text in lines
│   │   ├── sources.ts         Several texts: weights, sampling, spreading them through one order
│   │   ├── shape.ts           Line length, stanzas, line limit, case, lipogram
│   │   ├── share.ts           Share links: encode, compress, check, decode
│   │   ├── text-file.ts       Checking opened files; Markdown to plain text
│   │   ├── arrangement.ts     A cut as data (fragments, order, lines); move, drop, render
│   │   ├── tokenize.ts        Words, phrases, lines, punctuation and counts
│   │   ├── fragments.ts       The methods, and which tokeniser each uses
│   │   ├── shuffle.ts         The chaos dial (displacement model)
│   │   ├── fold-in.ts         The fold-in method
│   │   ├── layout.ts          Random line lengths for words mode
│   │   ├── geometry.ts        The cut diagram as numbers: arcs, reach circles, fold line
│   │   └── random.ts          Seeded generator and seed formatting
│   ├── app/                   State and rules, with no DOM
│   │   ├── actions.ts         Every user action as a pure function: state in, patch out
│   │   ├── store.ts           A small observable store
│   │   ├── state.ts           The shape of the app's state
│   │   ├── history.ts         History entries, undo/redo steps, descriptions
│   │   ├── persistence.ts     Saving, loading and migrating (localStorage)
│   │   ├── notebook.ts        The notebook: items, tags, lineage, Markdown export
│   │   └── export.ts          Plain text, Markdown, the page with erasures, file names
│   ├── content/               Words, not code
│   │   ├── methods.ts         What each method does and where it comes from
│   │   ├── samples.ts         The sample list (texts load on demand from sample-texts.ts)
│   │   └── sample-texts.ts
│   ├── ui/                    Connects everything to the page
│   │   ├── app.ts             Wiring; draws the page from state
│   │   ├── result-view.ts     The interactive result: lock, drop, drag, keyboard moves
│   │   ├── diagram.ts         Draws the cut diagram as SVG, at the panel's real size
│   │   ├── hero.ts            The display line and the spec table
│   │   ├── history-list.ts    History with star, restore and show-all
│   │   ├── sources-view.ts    Text tabs, share slider, opening and dropping files
│   │   ├── shape-view.ts      The Shape panel
│   │   ├── notebook-view.ts   The notebook panel and its storage (loads after the page)
│   │   ├── share-export.ts    Share links, downloads and print (loads when used)
│   │   ├── card.ts            The specimen card (loads when used)
│   │   ├── speech.ts          Read aloud (loads when used)
│   │   ├── shortcuts.ts       Keyboard shortcuts and the help dialog
│   │   ├── controls.ts        Chaos slider and seed box
│   │   ├── radio-group.ts     Method, theme and click-action switches
│   │   ├── source.ts          Text box sizing, counts, samples, field messages
│   │   ├── output.ts          Copy, snip animation
│   │   ├── theme.ts           Applies the light/dark choice
│   │   ├── announcer.ts       Screen-reader announcements
│   │   └── dom.ts             Typed element lookups
│   └── styles/                tokens.css holds every colour, size and typeface; one file per area
├── tests/                     Vitest unit tests for core/ and app/
├── e2e/                       Playwright end-to-end, axe accessibility and visual snapshot tests
├── scripts/
│   ├── check-size.mjs         Size budget for what the browser downloads
│   └── check-tokens.mjs       Keeps raw colours out of everything but tokens.css
├── legacy/index.html          The original single-file version, unchanged
├── PLAN.md                    Phased roadmap
└── .github/workflows/
    ├── ci.yml                 Typecheck, unit, e2e and accessibility tests on every push
    └── deploy.yml             Publishes to GitHub Pages on every push to main
```

### How it fits together

- **`src/core/` never touches the page.** `cutUp(textOrTexts, { mode, chaos, seed, punctuation, shape })` returns an *arrangement* (which fragments, in what order, on which lines) and its text. `recut()` reshuffles an arrangement, keeping locked fragments in place. Both are fully reproducible.
- **`src/app/` holds the rules.** Each action in `actions.ts` takes the state and returns either a patch and a sentence to announce, or an error message. There is one store; the parts worth keeping are saved under `cum:v1` in `localStorage`.
- **`src/ui/` only translates.** It turns clicks and keys into actions, applies their outcomes, and redraws from the store.
- **To add a method:** write a pure function in `src/core/methods/` with tests, add it to `CutMode` in `fragments.ts` and a case in `cut-up.ts`, give it a name (`app/history.ts`), a note (`content/methods.ts`) and a display word (`ui/hero.ts`), and add a radio button in `index.html`. TypeScript points out anything missed.
- **Saved data:** state under `cum:v1` in `localStorage` (data version 3; older versions migrate), the theme under `cum:theme`, and the notebook under `cum:notebook` in IndexedDB.
- **Theme:** colours in `src/styles/tokens.css` use `light-dark()`. The theme switch sets `color-scheme` on the page, and every colour follows. Other stylesheets may only use tokens; `npm run lint:tokens` enforces it.

## Design

"Schematic", after a technical-drawing reference: hairline cells, a very large thin display line, readings in a title-block table, and one accent (blue), used only for the chosen method, the cut arcs and keyboard focus.

- **Type:** Archivo (wide and thin) for the machine; DM Mono for readings; Special Elite only for the text being cut.
- **The diagram:** fragments sit on an axis from **a** (start of the text) to **b** (end). Each move is an arc from old place to new. The circles tangent at **a** show the chaos dial's reach, and grow as you drag it.
- **Motion:** one moment, on a cut. The scissors run the Cut bar's dashed line, the arcs draw themselves and the fragments arrive in order. Reduced motion turns it off.

Visual snapshots are per platform, so record yours once with `npm run test:visual:update` and commit the images in `e2e/visual.spec.ts-snapshots/`.

## Putting it on GitHub

From this folder:

```sh
git init -b main
git add .
git commit -m "The Cut Up Machine: modular Vite + TypeScript app"
```

Then create the repository and push, either with the GitHub CLI:

```sh
gh repo create cut-up-machine --public --source . --push
```

or by creating an empty repository on github.com and running:

```sh
git remote add origin https://github.com/<your-username>/cut-up-machine.git
git push -u origin main
```

CI runs on every push. To publish the site, open the repository's **Settings → Pages**, set **Source** to **GitHub Actions**, then push again or run the *Deploy to GitHub Pages* workflow from the Actions tab. The site appears at `https://<your-username>.github.io/cut-up-machine/`.

## Roadmap

See [PLAN.md](PLAN.md). Phases 0 to 4 (restructure, foundations, user experience, the visual redesign, and tools for writers and artists) are done. Phase 5 is a set of optional experiments.

## Licence

[MIT](LICENSE)
