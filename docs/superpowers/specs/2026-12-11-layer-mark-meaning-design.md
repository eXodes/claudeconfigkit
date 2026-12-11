# Layer mark meaning on Home

## Intent
Home shows a layer mark in the tree and in the Inspector, and some are wrong. The tree mark means "applies from" (where the item is sourced from). The Inspector mark means "stored in" (the layer whose file a change to the item is saved in). Today neither says which it is, and each has a bug.

## Findings
- Tree rows in the Desktop, Global and Managed sections take the raw file layer (`row()` in `src/lib/views/tree.ts`), so a synced claude.ai skill or connector shows Global. Project sections already map origin to layer, so they are right.
- The Inspector meta mark uses `itemLayer()`, which remaps synced skills and connectors to claude.ai. A change to them is saved in the file's own layer (Global for `~/.claude/skills` and `~/.claude.json`), so the remap names the wrong place.
- The Inspector meta mark ignores "Apply to the whole project". With it ticked, a project state toggle is written to `<project>/.claude/settings.json` (Project), not to the state item's own layer.

## Goals
- Tree mark: always "applies from"; claude.ai-sourced rows in any section show the claude.ai mark.
- Inspector meta mark: always "stored in"; the item's own file layer, except a state toggle with the whole-project tick on, which is Project.
- Each mark's `title` and `aria-label` carry the meaning: "Applies from: Global", "Stored in: Project local".

## Non-goals
- No visible words next to either mark; the meaning is tooltip and aria only.
- No change to the Inspector "Defined in" row, override links, or marks on other pages.
- No change to which layer a state item belongs to in the scan.

## Constraints
- `DESIGN.md` § Layer mark records both meanings in the same branch.
- Claude.ai content that is overridden in global or project files is stored in that file's layer; the mark follows the file.

## Approaches
- **Meaning**: tooltip and aria prefix only (chosen) vs a visible "Stored in" label in the Inspector meta line. Tooltip keeps the meta line as it is; the user picked it.
- **Where the mapping lives**: `itemLayer` stays as the "applies from" helper and a new `storedIn` in `src/lib/views/layer.ts` is the "stored in" helper (chosen) vs one helper with a mode argument. Two named helpers read clearer at the two call sites.
- **Prefix**: an optional `prefix` prop on `LayerMark` (chosen) vs a second component. One prop is less code.

## Left to the builder
Test placement within `tests/layer.test.ts`, `tests/views/tree.test.ts` and the existing UI tests; the mock-data case for a synced skill and connector in `tests/mock/main.ts`.
