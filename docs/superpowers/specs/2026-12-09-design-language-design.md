# Design language: layer identity and a stronger DESIGN.md — design

Date: 2026-12-09 · Status: draft, awaiting approval

## Intent

Two design passes have shipped: the 2026-12-04 revamp (warm tokens) and the 2026-12-07 design system (`DESIGN.md`, drift test, motion, focus rings). The owner says the app still feels generic, and `DESIGN.md` is weak.

- **Generic.** The palette is Claude's own, and nothing visual comes from the product's core idea: config layers and which one wins. Layers appear only as muted words. The navigation sidebar is as visually loud as the content. Finding groups on Home are headed by raw check ids. A disabled primary button reads as faded terracotta.
- **Weak document.** It has no brief or principles for deciding cases it does not list. Region sizes are hard-coded in components (sidebar 200px, top bar 36px, tree row 28px). Its Components section mixes behaviour rules (tree sort order, link targets, state-toggle logic) with visual rules. It has no icon or data-display rules.

Success: a screenshot is recognizable as this app, every place a value or file shows says which layer it comes from, and a builder (human or Claude) can decide an unlisted UI case from `DESIGN.md` alone.

## Goals

- `DESIGN.md` opens with a brief and four principles that settle unlisted cases.
- A **layer mark** appears wherever a value or file is shown, so the layer is readable without reading the path.
- Navigation recedes and content leads; finding groups have readable titles.
- Layout sizes are tokens, mirrored in `src/app.css` and checked by the drift test.
- Behaviour rules live outside `DESIGN.md`, in `docs/ui-behaviour.md`.
- Landing preview and README screenshot match the new look.

## Non-goals

- A new palette, font or accent colour. The warm palette stays.
- Renaming existing tokens.
- New pages, new checks or new write paths.
- Changes to `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/`, `src/lib/claude/redact.ts`, `src/lib/claude/tools.ts`, `src/lib/platform/host.ts` or the `index.html` manifest.
- Dark mode for the landing page. It stays light-only.

## Anti-goals (a failure even if it works)

- A layer shown by colour alone.
- A new npm dependency, or any remote script, style, font or image (`tests/build.test.ts` must pass).
- Layer hues that read as `err`, `warn` or `ok`.
- A wrapper component around a native element just to style it.
- Layout size literals creeping back into components.

## Constraints

- Text contrast stays WCAG AA in light and dark, including chip text on its tint.
- The UI works at the 900px minimum window width.
- `npm run check` reports 0 errors and 0 warnings; `npx vitest run` and `npx vite build` pass.
- Motion keeps using the existing steps and respects `prefers-reduced-motion`.

## Approaches

| Approach | Trade-off | Outcome |
|---|---|---|
| **Layer identity** | Keeps the warm palette. Identity comes from the product itself, so it serves the core task. A moderate UI change across several views. | **Picked by owner** |
| New visual identity (own accent, retuned greys, new type scale) | Most distinct, but the largest diff, and it risks feeling foreign next to Claude Desktop. | Rejected |
| Documentation and hierarchy only | Smallest change, but the look stays close to today's generic feel. | Rejected |

Layer mark form:

| Option | Trade-off | Outcome |
|---|---|---|
| **Monogram chip** (letter or icon in a tinted pill) | Readable without colour, compact, ownable. Adds 7 hue tokens. | **Picked by owner** |
| Hue stripe plus word | Quietest, but the stripe alone is not readable without colour and gives less identity. | Rejected |
| Precedence ramp (one hue at stepped strength) | Encodes merge order, but six steps are hard to tell apart and it does not say which layer. | Rejected |

## Design

### Brief

> Warm productivity, quiet by default. Cream surfaces, one terracotta accent, system type, and mono as the second voice for anything you could paste into a file. Every value carries the mark of the layer it lives in, so you can see where config comes from and what wins. Chrome recedes; the config is the content.

Audience: people who maintain Claude Code and Claude Desktop config daily. Density: scan-friendly rows (28px), dense enough to see a project's whole tree without scrolling for a small project.

### Principles

1. **Layers are the story.** Wherever a value or file shows, its layer mark shows too.
2. **Work over chrome.** Navigation and tree recede; the selected item and its problems lead.
3. **Structure felt, not seen.** Spacing and background before lines; elevation only for what floats or presses.
4. **Text is the interface.** Paths, keys and commands are mono and copyable; labels are plain words.

### Layer mark

Marks: `M` managed, `D` Claude Desktop, `G` global, `P` project shared, `L` project local. Plugin items use a plug icon and claude.ai items use a cloud icon (two new paths in `src/components/Icon.svelte`).

Chip: a 16px-tall pill (`--r-full`), `--t-xs`, weight 600, mono letter. Text is the layer hue. Background is the hue mixed at about 14% into the surface. Every chip carries `title` and `aria-label` with the full layer name.

Tokens: seven layer hues, `colors.light.layer-*` and `colors.dark.layer-*` (managed, desktop, global, project, local, plugin, claude-ai). Values are the builder's call within these limits: muted, warm-leaning, visually apart from `err`/`warn`/`ok`, and text on its 14% tint at least 4.5:1 in both schemes. A test asserts this.

Where it appears:

| Place | Treatment |
|---|---|
| Tree | Rows whose sources mix (project sections). Sections with a single source skip it. State words (`off`, `disabled`, `overridden`, plugin name) stay as detail text. |
| Inspector | The meta line, before the badges. |
| Effective | Column headers. |
| Map | Layer nodes: hue stroke plus the letter. |
| Timeline | Entry file lines. |

Data: a pure helper `src/lib/views/layer.ts`, `layerMark(layer, opts)`, returns `{ key, letter | icon, label }`. The tree `Row` gains an optional `layer` field, set where `source()` and `ORIGIN` in `src/lib/views/tree.ts` already decide rank. `src/components/LayerMark.svelte` renders the chip and wraps no native element.

### Hierarchy

- Sidebar: idle links use `text-2`, icons use `text-3`, the active link keeps the `sel` tint.
- Home finding groups are headed by a readable title. `Check` (`src/lib/checks/types.ts`) gains a `title`, and each registered check supplies it. Sentence case, no tracked capitals.
- A disabled primary button uses the neutral surface with `text-3`, not faded terracotta.

### Layout tokens

New `spacing.layout` group: `--side-w` 200px, `--bar-h` 36px, `--row-h` 28px, `--inspector-min` 260px. Components replace these literals: `src/App.svelte`, `src/components/Sidebar.svelte`, `src/components/Tree.svelte`, `src/components/Editor.svelte` (also `--t-sm` and `--mono` instead of raw font values) and the badge radius in `src/app.css` (`--r-full`). `tests/design.test.ts` maps the new group and the `layer-*` colours.

### DESIGN.md and docs

- Same section order as the format spec. Overview gains the brief, principles, audience and density.
- Typography gets a role table: title `xl`, heading `lg`, body `md`, label and meta `sm`, eyebrow and badge `xs`, code `mono`. Existing token names stay.
- Layout documents the regions, their tokens, row density and the 900px minimum.
- Components keeps visual entries only and adds Layer mark and Icons (16px grid, 1.5 stroke, `currentColor`, only through `Icon.svelte`).
- Behaviour rules (tree sort and link targets, inspector order, state toggle, expandable rows) move to `docs/ui-behaviour.md`, referenced from `DESIGN.md` as `@docs/ui-behaviour.md`.
- Do's and Don'ts gain "never mark a layer by colour alone" and "no layout size literals".

### Landing

The `.preview` mock in `src/pages/Landing.svelte` shows chips and the dimmer navigation, then `docs/screenshot.png` is regenerated. The page stays light-only.

## Verification

- Gates: `npm run check`, `npx vitest run`, `npx vite build`.
- Unit: `layerMark` covers all seven marks; tree rows carry the expected `layer`; the drift test fails when one layer token is changed and passes when reverted; the contrast test passes in both schemes.
- Visual: `npx vite`, open `/tests/mock/`, check light, dark and 900px on tree, inspector, Effective, Map, Timeline and Home. `tests/mock/main.ts` must include managed, Desktop, plugin and claude.ai items so every mark shows. Tab through the chips and confirm each has a readable label.

## Builder's calls (stated, correctable)

- **claude.ai is view-only.** `Layer` in `src/lib/scan/tracked.ts` keeps its six values; the scan model does not change. `layerMark` takes a key of `Layer | "claude-ai"`. The tree passes `claude-ai` where it already detects it (`SOURCE.claudeAi`, synced plugins, connector origins, `SYNCED_SKILL` skills). In the tree, Inspector and Timeline a synced skill shows the cloud (via `itemLayer`).
- **Tree rule.** "Sources mix" is decided per section: if a section's rows come from more than one source, every row in it shows a chip. A row's own project file shows `P`, or `L` for `project-local`; the word "local" leaves the detail text because the chip now carries it. Rows from a plugin show the plug, from a connector or synced item the cloud, from the home folder `G`, and from managed settings `M`. `off`, `disabled` and `overridden` stay as detail words.
- **Map.** Layer nodes are drawn from the existing graph; they get the hue stroke and letter in SVG. Where the graph has plugin or claude.ai nodes they use the icon marks. No view-model change beyond a key per node.
- **Timeline.** A file line shows a mark only when its path matches a tracked item in app state (`app.items` by `file`). An unmatched path (a file since removed) shows no mark. No path-to-layer resolver is added.
- **Effective.** The four existing columns (Desktop, Global, Project shared, Project local) get chips next to their header labels: `D`, `G`, `P`, `L`. No columns are added.
- **Drift test.** `cssName` special-cases `spacing.layout.<name>` to `--<name>`. `layer-*` colours already map through the existing `light`/`dark` rule to `--layer-managed` and so on.
- **Tint is not a token.** The 14% background is `color-mix` in CSS, like `--err-bg`; it joins the test's derived-property exempt list.
- **Hue separation.** "Visually apart from `err`/`warn`/`ok`" is checked by eye in the mock; only contrast (4.5:1) is asserted.

## Left to the builder

Exact layer hue values, chip padding, the plug and cloud artwork, per-check titles, and how `docs/ui-behaviour.md` is split into sections.
