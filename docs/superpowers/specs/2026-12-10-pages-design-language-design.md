# Design language for Overview, Timeline, Ask and Preferences — design

Date: 2026-12-10 · Status: draft, awaiting approval

## Intent

The design-language pass (`2026-12-09-design-language-design.md`) restructured Inspector, Effective, Map and Landing. Overview (Home with nothing selected), Timeline, Ask and Preferences only received the new tokens. The owner wants them brought in line, and named three problems: **motion gaps**, **inconsistent parts**, and pages that **feel generic** (no layer identity). This is not a layout restructure: each page keeps its structure and order.

Success: every view change on these pages animates with the `DESIGN.md` motion steps, every file or value on them carries its layer mark, and no part uses a colour for something it does not mean (selection tint as decoration, status colour for a layer).

## Goals

- Every open, close, appear, filter and tab switch on the four pages moves with `fast`, `base` or `slow`, and is instant under reduced motion.
- Layer marks (`LayerMark.svelte`, `markFor`) beside every file or value shown on the four pages, per principle 1.
- One shared look for the parts that repeat: a disclosure that slides, a tool-call line, a hollow layer pill.
- `DESIGN.md` documents each new or changed component in the same branch.

## Non-goals

- A new layout, new pages, new checks or new write paths.
- Any change to `src/lib/write.ts`, `src/lib/actions.ts`, `src/lib/history/`, `src/lib/claude/redact.ts`, `src/lib/claude/tools.ts`, `src/lib/platform/host.ts` or the `index.html` manifest.
- New npm dependencies, remote assets, `{@html}`.
- Inspector, Effective, Map, Tree and Landing (already done).

## Anti-goals

- A layer shown by colour alone.
- The selection tint used for anything but selection, or a status colour used for a layer.
- A transition with a literal duration.
- A wrapper component around a native element just to style it.

## Constraints

- AA contrast in light and dark; works at the 900px minimum width.
- Gates: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Motion uses `dur()` from `src/lib/motion.ts`; the acted-on element keeps its place.

## Approaches

| Approach | Trade-off | Outcome |
|---|---|---|
| **Shared parts first**: add the missing shared pieces to `src/app.css` and `DESIGN.md`, then apply them page by page in one branch | Most consistent; `DESIGN.md` grows | **Picked by owner** |
| Page by page, one PR each | Smaller reviews; the pages drift apart and shared fixes repeat | Rejected |
| Marks and motion only | Smallest diff; leaves the ad-hoc bubble, chip and badges | Rejected |

## Owner's picks (from mockups, light and dark)

| Part | Pick | Result |
|---|---|---|
| Ask prompt surface | **B** (changed from A after first click) | A right-aligned `panel` card with a `line` border, no fill. The `sel` tint leaves the chat. |
| Ask tool-call chip | **3** | A plain line in `text-2` with a layer mark and the target in mono, no pill. A failed call keeps the `warn` tint. |
| Overview finding row | **B** | Dot, name, message, then the layer mark and the short file name at the right. The full path moves to the `title`. |
| Overview recent changes | **B** | Timeline-style cards: source badge, relative time, layer mark and short file name. |
| Preferences "Overridden by" | **B** | One hollow pill per beating layer: layer mark and layer name. The write target also gets its mark. |

## Design

### Shared parts (`src/app.css`, `DESIGN.md` Components)

- **Disclosure.** A panel that opens uses Svelte `slide` with `dur("base")`. Closing folds back into its trigger. Used by Timeline entries and file diffs, "All settings", and the Overview and Ask results.
- **Tool line.** `.tool-line`: `sm`, `text-2`, layer mark first, target in mono; `.tool-line.bad` takes `warn` text on `--warn-bg`.
- **Layer pill.** `.layer-pill`: a hollow pill, `1px line` outline, `--r-full`, a layer chip then the layer name at `sm`, `text-2`. It uses the existing `layer-chip`.
- **Prompt card.** `.you` in Ask: `panel` surface, `line` border, `--r-md`, right-aligned, max width 80%.

### Overview (`Overview.svelte`, `QuickChange.svelte`)

- Findings: row order becomes dot, name, message, layer mark, short file name (`shortPath` basename, full path in `title`). A finding whose file is not a tracked item shows no mark.
- Recent changes: rendered as the Timeline's entry cards (same badge, time, mark), not muted text. Each is a link to `timeline` filtered to that file.
- New findings groups and quick-change results fade or slide in with `base`.

### Timeline (`Timeline.svelte`, `FileDiff.svelte`, `RestoreDialog.svelte`)

- Entry body and file diff body use the disclosure slide.
- A single-file entry summary gets the layer mark before the file name.
- "Show more" entries enter with `fade` on `fast`.
- The restore panel is inline, not a modal: it slides open on `base` and each change row shows its layer mark.

### Ask (`Ask.svelte`, `ProposalCard.svelte`, `ProposalGroup.svelte`)

- Prompt card and tool line as above. New turns enter with `fly` on `base`; the scope line slides.
- `ProposalCard`: the file line gets its layer mark.

### Preferences (`Preferences.svelte`, `ClaudeSettings.svelte`, `AppPrefs.svelte`)

- "Write to" shows the target's layer mark.
- "Overridden by" becomes one `.layer-pill` per beating layer, not a `badge warn`. `overriddenBy` in `src/lib/views/prefs.ts` returns `{ layer, label }[]` instead of `string[]`, so the view can show the mark. The "Ignored from project files" badge stays a `warn` badge, because it is a status.
- `legend` and `summary` labels follow the section-label rule (`sm`, weight 600, `text-2`).
- "All settings" opens with the disclosure slide. Filtering the list moves rows with `flip` on `base`.
- Tab panels swap with a `fast` fade instead of toggling `hidden`.
- Agent rows replace the `<small>Global</small>` text with the layer mark and project name.

### Mock data

`tests/mock/main.ts` gains: history entries (a baseline, a tool change, an outside edit), an Ask turn with a tool event, a failed tool event and a multi-change proposal, findings from several layers, and a setting overridden at two layers.

## Verification

- Gates: `npm run check`, `npx vitest run`, `npx vite build`.
- Unit: `overriddenBy` returns the layer key and label for managed, project and project-local, in rank order; any new pure helper gets a failing test first.
- Visual: `npx vite`, open `/tests/mock/`, check all four pages in light, dark and at 900px. Each disclosure, filter, tab and new turn animates; with reduced motion on they are instant.

## Builder's calls (stated, correctable)

- **Dialog.** The restore panel is not a modal, so it slides open on `base` instead of the scale-in `DESIGN.md` describes for dialogs.
- **Pill content.** The pill shows layer mark and name only. `overriddenBy` yields no value, and adding one would widen the view-model for little gain.
- **Managed.** "managed policy" gets the `shield` mark and the pill reads "Managed policy".
- **Timeline summary.** Several-file entries show no single mark; the count stays.
- **Recent changes link.** Each card links to the Timeline filtered to its first file.
- **Tool line mark.** `ToolEvent` in `src/lib/views/segments.ts` has only a text label today. It gains an optional `itemId`, set where `ask.svelte.ts` already resolves the item for `read_item`. The tool line shows a mark only when `itemId` resolves to an item; `List items`, `List findings` and `Propose change` show none. `claude/tools.ts` is not touched.
- **Tab panels.** All three Preferences panels stay mounted (the App tab keeps unsaved edits), so the tab change fades the panels with CSS instead of remounting them.
- **Drift test.** No new colour tokens; the pill uses `line` and `text-2`, already checked.

## Left to the builder

Class names, the exact animation of the tab fade, pill spacing, and how `DESIGN.md` words each new component.
