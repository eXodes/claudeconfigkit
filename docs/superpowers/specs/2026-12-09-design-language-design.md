# Design language: layer identity and a stronger DESIGN.md — design

Date: 2026-12-09 · Status: draft, awaiting approval · Amended 2026-12-09 after owner review of the open PR: a second pass ("Strata") replaces the warm palette and letter marks.

## Intent

Two design passes have shipped: the 2026-12-04 revamp (warm tokens) and the 2026-12-07 design system (`DESIGN.md`, drift test, motion, focus rings). The owner says the app still feels generic, and `DESIGN.md` is weak.

- **Generic.** The palette is Claude's own, and nothing visual comes from the product's core idea: config layers and which one wins. Layers appear only as muted words. The navigation sidebar is as visually loud as the content. Finding groups on Home are headed by raw check ids. A disabled primary button reads as faded terracotta.
- **Weak document.** It has no brief or principles for deciding cases it does not list. Region sizes are hard-coded in components (sidebar 200px, top bar 36px, tree row 28px). Its Components section mixes behaviour rules (tree sort order, link targets, state-toggle logic) with visual rules. It has no icon or data-display rules.

Success: a screenshot is recognizable as this app, every place a value or file shows says which layer it comes from, and a builder (human or Claude) can decide an unlisted UI case from `DESIGN.md` alone.

**Second pass.** The first pass (chips, calmer nav, layout tokens, doc rewrite) kept the cream and terracotta palette, the system sans and the existing surfaces, so the app still looks much the same at a glance. The owner asked for a bolder change. Cream plus terracotta is also a look many generated UIs share, so it does not make the app distinctive. The second pass changes the palette, adds a serif for titles and makes layer precedence the visual centre of the Inspector and Effective views: the layer that wins a value is a solid block in its own colour, and layers it beat are hollow with struck values. Layer marks become icons instead of letters.

## Goals

- `DESIGN.md` opens with a brief and four principles that settle unlisted cases.
- A **layer mark** appears wherever a value or file is shown, so the layer is readable without reading the path.
- Navigation recedes and content leads; finding groups have readable titles.
- Layout sizes are tokens, mirrored in `src/app.css` and checked by the drift test.
- Behaviour rules live outside `DESIGN.md`, in `docs/ui-behaviour.md`.
- Landing preview and README screenshot match the new look.
- The winner of a value is visible at a glance in the Inspector and Effective views (solid block versus hollow, struck rows).
- A palette and type voice that no longer read as the generic cream-and-terracotta default.

## Non-goals

- Remote or bundled fonts. Type stays on system stacks (`ui-serif`, `system-ui`, `ui-monospace`).
- Restructuring the layout of pages other than Inspector and Effective. Tree, Map, Timeline, Home, Ask and Preferences take the new palette, type and icons through tokens only; the winner treatment and band layout are not spread to them in this pass.
- Token names stay unless the palette swap makes a name false (for example `accent` for a colour that is no longer an accent). A rename is allowed then, and `DESIGN.md`, `src/app.css` and the drift test change together.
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
| **Layer identity** | Identity comes from the product itself, so it serves the core task. First pass kept the warm palette and changed little at a glance. | **Picked by owner**, then extended by the second pass |
| New visual identity (own accent, retuned greys, new type scale) | Most distinct, but the largest diff, and it risks feeling foreign next to Claude Desktop. | Rejected in the first pass; **reopened by the owner** and combined with layer identity as "Strata" |
| Documentation and hierarchy only | Smallest change, but the look stays close to today's generic feel. | Rejected |

Layer mark form:

| Option | Trade-off | Outcome |
|---|---|---|
| **Chip** (mark in a tinted pill) | Readable without colour, compact, ownable. Adds 7 hue tokens. | **Picked by owner**; the mark inside it is now an icon, not a letter |
| Hue stripe plus word | Quietest, but the stripe alone is not readable without colour and gives less identity. | Rejected |
| Precedence ramp (one hue at stepped strength) | Encodes merge order, but six steps are hard to tell apart and it does not say which layer. | Rejected |

Second pass scope (owner chose after seeing mockups):

| Option | Trade-off | Outcome |
|---|---|---|
| Full Strata across every page | Biggest visible change, most work. | Rejected for now |
| Re-skin only (palette, type, shape) | Safe, but the structure stays the same. | Rejected |
| **Inspector and Effective first** | The winner treatment is the one memorable thing; other pages inherit palette, type and icons through tokens. Later passes can spread it. | **Picked by owner** |

Winner treatment (owner chose "A" after seeing both):

| Option | Trade-off | Outcome |
|---|---|---|
| **Bands**: the winning layer's row fills solid in its colour; losers are hollow with struck values | Loud, unmistakable at a glance. | **Picked by owner** |
| Ledger: filled square marks the winner, winning value larger | Quieter, more rows per screen. | Rejected |

## Design

### Brief

> Stratified and quiet. Cool chalk surfaces and ink text; the only strong colour is the colour of a layer. Titles in a serif, body in the system sans, and mono as the second voice for anything you could paste into a file. Every value carries the mark of the layer it lives in, and the layer that wins is a solid block while the layers it beat are hollow. Chrome recedes; the config is the content.

Audience: people who maintain Claude Code and Claude Desktop config daily. Density: scan-friendly rows (28px), dense enough to see a project's whole tree without scrolling for a small project.

### Principles

1. **Layers are the story.** Wherever a value or file shows, its layer mark shows too.
2. **Work over chrome.** Navigation and tree recede; the selected item and its problems lead.
3. **Structure felt, not seen.** Spacing and background before lines; elevation only for what floats or presses.
4. **Text is the interface.** Paths, keys and commands are mono and copyable; labels are plain words.
5. **The winner is solid.** Where several layers set the same value, the one that applies is a solid block in its layer colour; layers it beat are hollow with struck values. Only winning rows and cells get a layer-hue fill (ink-filled primary buttons and the selection tint are not layer colours).

### Strata palette and type

Named values the owner saw in the mockups. The builder derives the full ramps and semantic tokens from them and verifies contrast.

| Name | Light | Dark | Role |
|---|---|---|---|
| paper | `#F0F2EE` | `#14181F` | page background (`bg`); panel and side surfaces are builder-derived steps of it |
| ink | `#14181F` | `#ECEEF1` | text; primary buttons fill with ink and use paper as their text colour |
| graphite | `#566070` | `#98A2B3` | secondary text |
| line | `#D8DCD5` | `#2B323D` | hairlines and hollow-row outlines |

There is no separate accent colour. The `accent-*` ramp and the `--accent` property are deleted; users move to ink or to the cool `grey-*` ramp, which stays complete (the light-only landing page reads the raw ramps). Focus ring and selection tint are ink-based (ring: solid ink edge plus soft glow at about 20% ink; selection: ink at about 14% over the surface, so a selected row stands apart from the 5% hover). Links are ink, underlined. The landing page's primary button is ink. `tests/design.test.ts` rules that name `--accent` (focus outline, no per-component outlines) change to the new focus token in the same commit. `err`, `warn` and `ok` keep their roles. Light `local` amber (`#9F5409`) is nearly the same colour as `warn` (`#93600a`): `warn` keeps its value because it is a status colour, and `local` moves to a hue the builder verifies by eye as clearly different from both `warn` and `err`, with white text on it at least 4.5:1. Tests assert `local` differs from `warn` and `err`.

Type, system stacks only: titles in `ui-serif` (New York on macOS; fallback `Georgia, serif`) at weight 600 with slightly negative tracking, body in `system-ui`, values, keys and paths in `ui-monospace`. The serif is used for the page title and the Inspector item name only. A new `--serif` custom property holds the stack. All caps labels are not used; the existing uppercase eyebrows become sentence case.

### Winner treatment (Inspector and Effective)

- **Inspector, settings.** For a Claude Code `setting` item that belongs to a project (layer `project-shared` or `project-local`), a "Layers" section is added above the existing "Overridden by" links. One row per layer that sets the key, in precedence order, plus "not set" rows for Managed, Global, Project and Project local when they do not set it. Each row is `[layer icon band] [layer name] [value]`. A row that applies is filled with its layer colour (text and band use the `on-layer` colour); a row that does not apply is hollow with a `line` outline, struck mono value and graphite name. "not set" is italic graphite. An applying row also says "applies" after its name. Managed counts any managed source (`isManaged`, which includes `remote-settings.json`); plugin-layer settings get no row. A global or Desktop item, and every other kind (hooks, MCP servers, skills, commands, agents, plugins, state items), keeps its current detail list and "Overridden by" links, with the layer mark in the meta line; only the title and palette change for them.
- **What "applies" means** follows `effective()` in `src/lib/views/effective.ts`, which has three modes. In `override` mode only the winning layer applies and every layer it beat is hollow and struck. In `merge` mode (arrays and objects such as `permissions`, `env`) and `all` mode (hooks, memory) every contributing layer applies: all contributing rows are solid, none struck. Managed applies, and is solid, whenever a managed value exists for the key; layers it beats are hollow. Desktop is a separate app: its row or cell is solid only when it is the winner (no Claude Code layer sets the key) and otherwise hollow without strike, because it neither wins nor loses against Claude Code layers.
- **Effective.** The four existing columns (Desktop, Global, Project shared, Project local) stay. In each row, winning or contributing cells are filled with their layer colour (using the rules above); beaten cells are hollow with struck values; empty cells show a faint dash. The "Effective" column is unchanged. No Managed column is added; the Inspector shows managed values.
- **Not colour alone.** The fill is always paired with the layer icon and name, and "applies" appears in the Inspector row.

### Layer mark

Marks are icons, not letters. One icon per layer, drawn on the 16px grid with a 1.5 stroke (added to `src/components/Icon.svelte`; the builder draws final artwork close to the owner-approved mockup):

| Layer | Icon | `Icon` name |
|---|---|---|
| managed | shield with a check | `shield` |
| Claude Desktop | monitor | `monitor` |
| global | globe | `globe` |
| project shared | folder | `folder` |
| project local | dashed folder (not committed) | `folder-dashed` |
| plugin | plug | `plug` |
| claude.ai | cloud | `cloud` |

Chip: a pill (`--r-full`), icon drawn in the layer hue at 13px in the tree and 16px in Inspector bands, on a background of the hue mixed at about 14% into the surface. Every chip carries `title` and `aria-label` with the full layer name; the full name also appears as text wherever there is room (Inspector rows, Effective headers). The letters M, D, G, P and L are removed from `layerMark` and from the UI.

Tokens: seven layer hues, `colors.light.layer-*` and `colors.dark.layer-*` (managed, desktop, global, project, local, plugin, claude-ai). Starting values from the owner-approved mockups, the builder tunes them to pass contrast:

| Layer | Light | Dark |
|---|---|---|
| managed | `#5B3FD0` | `#A594FF` |
| desktop | `#7A4A8C` | `#D3A0E6` |
| global | `#0E7C86` | `#4FC3CF` |
| project | `#2D6AE3` | `#7EA8FF` |
| local | `#9F5409` | `#F0A55A` |
| plugin | `#5E7A1E` | `#B4D467` |
| claude-ai | `#3A6E8F` | `#8CC4E8` |

Limits: all seven visually apart from each other and from `err`/`warn`/`ok`. The layer icon on its 14% tint is non-text, so it needs at least 3:1 (WCAG non-text contrast); the layer name always sits beside it as text. Text on a solid layer fill needs at least 4.5:1 in both schemes. A test asserts both thresholds. A new `on-layer` token holds the text colour used on solid layer fills: `#fff` in light and the dark paper colour `#14181F` in dark (not the dark text colour, which is near white).

Where it appears:

| Place | Treatment |
|---|---|
| Tree | Rows whose sources mix (project sections). Sections with a single source skip it. State words (`off`, `disabled`, `overridden`, plugin name) stay as detail text. |
| Inspector | The meta line, before the badges; every row of the settings "Layers" section. |
| Effective | Column headers. |
| Map | Layer nodes: hue stroke plus the layer icon. |
| Timeline | Entry file lines. |

Data: a pure helper `src/lib/views/layer.ts`, `layerMark(layer, opts)`, returns `{ key, icon, label, token }` (no `letter`). The tree `Row` gains an optional `layer` field, set where `source()` and `ORIGIN` in `src/lib/views/tree.ts` already decide rank. `src/components/LayerMark.svelte` renders the chip and wraps no native element.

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
- Unit: `layerMark` covers all seven marks (icon, label, token; no letters); tree rows carry the expected `layer`; the drift test fails when one layer token is changed and passes when reverted; the contrast tests pass in both schemes (icon on tint, text on solid layer fill, ink and graphite text on paper and panel, primary button text on ink, `local` and `warn` not equal).
- A view-model helper (builder names it, pure and tested) turns a setting item into its Layers rows: one per layer in precedence order, which row applies, "not set" rows for Managed, Global, Project and Project local; Effective already has the winning column per row.
- Visual: `npx vite`, open `/tests/mock/`, check light, dark and 900px on tree, inspector, Effective, Map, Timeline and Home. `tests/mock/main.ts` must include a setting set in several layers (so one row applies and others are beaten), plus managed, Desktop, plugin and claude.ai items so every mark shows. The solid winner row and hollow rows must stay legible at 900px width.

## Builder's calls (stated, correctable)

- **claude.ai is view-only.** `Layer` in `src/lib/scan/tracked.ts` keeps its six values; the scan model does not change. `layerMark` takes a key of `Layer | "claude-ai"`. The tree passes `claude-ai` where it already detects it (`SOURCE.claudeAi`, synced plugins, connector origins, `SYNCED_SKILL` skills). In the tree, Inspector and Timeline a synced skill shows the cloud (via `itemLayer`).
- **Tree rule.** "Sources mix" is decided per section: if a section's rows come from more than one source, every row in it shows a chip. A row's own project file shows the folder, or the dashed folder for `project-local`; the word "local" leaves the detail text because the chip now carries it. Rows from a plugin show the plug, from a connector or synced item the cloud, from the home folder the globe, and from managed settings the shield. `off`, `disabled` and `overridden` stay as detail words.
- **Map.** Layer nodes are drawn from the existing graph; they get the hue stroke and the layer icon in SVG. Where the graph has plugin or claude.ai nodes they use the icon marks. No view-model change beyond a key per node.
- **Timeline.** A file line shows a mark only when its path matches a tracked item in app state (`app.items` by `file`). An unmatched path (a file since removed) shows no mark. No path-to-layer resolver is added.
- **Effective.** The four existing columns (Desktop, Global, Project shared, Project local) get chips (icons) next to their header labels. No columns are added.
- **Drift test.** `cssName` special-cases `spacing.layout.<name>` to `--<name>`. `layer-*` colours already map through the existing `light`/`dark` rule to `--layer-managed` and so on.
- **Tint is not a token.** The 14% background is `color-mix` in CSS, like `--err-bg`; it joins the test's derived-property exempt list.
- **Hue separation.** "Visually apart from `err`/`warn`/`ok`" is checked by eye in the mock; contrast (3:1 for icons, 4.5:1 for text) and `local` differing from `warn` and `err` are asserted.
- **Hollow outlines.** Hollow rows use the `line` colour for their outline. It is decoration only (low contrast is fine): layer identity comes from the icon and the name.
- **Layers rows scope.** The Layers section is for project settings only; global and Desktop settings keep today's detail list. This keeps the view model to one project's `effective()` result plus the managed value, and avoids choosing among several projects.

## Left to the builder

Final hue values within the limits above, the derived grey and surface ramps, chip padding, final icon artwork, per-check titles, how `docs/ui-behaviour.md` is split into sections, and the name of the Layers-rows helper.

## Second-pass additions to the earlier design

- Typography role table in `DESIGN.md` gains the serif role (page title, Inspector item name); `xl` and `lg` sizes stay.
- `DESIGN.md` brief, principles (now five) and Colors section are rewritten for Strata; the Layer mark and Icons entries list the seven icons.
- Landing preview and `docs/screenshot.png` are redrawn in the new palette, type and icons. The landing page stays light-only and uses ramps, so the ramps it reads must exist after the palette swap.
