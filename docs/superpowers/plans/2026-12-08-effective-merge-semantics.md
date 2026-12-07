# Effective Merge Semantics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Effective page shows the value Claude Code applies for each key.

**Architecture:** `effective()` stays a pure view model and computes the applied value. The page only renders it.

**Tech Stack:** Svelte 5, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-effective-merge-semantics-design.md`

## Global Constraints

- `npm run check`: 0 errors, 0 warnings. `npx vitest run` and `npx vite build` pass.
- No `{@html}`, no new dependency, no new token.
- No spec or task references in code or tests.

## Review Focus

- A key that is a string in one layer and an object in another: closest wins, no merge.
- A list set in only one layer: shown as is, no badge.
- The same scalar in two layers: no badge.
- A broken settings file: no row for it.
- A key in Desktop and Claude Code with different values: no badge, Desktop not muted.

---

### Task 1: View model and page

One task: the row type changes, so the page must change in the same commit to pass `npm run check`.

**Files:**
- Modify: `src/lib/views/effective.ts`
- Modify: `src/pages/Effective.svelte`
- Modify: `README.md` (the **Effective** bullet)
- Test: `tests/views/effective.test.ts`

**Interfaces:**
- `effective(items: Item[], project: string): Row[]` (signature unchanged)
- `Row = { key; kind; cells; mode: "override" | "merge" | "all"; contributes: Column[]; winner?: Column; result?: unknown; flags: ("overridden" | "merged")[] }`

- [ ] **Step 1: Rewrite the failing tests**

Keep the `item` and `row` helpers. Cases, with `local = { layer: "project-local", project: "/p" }` and `shared = { layer: "project-shared", project: "/p" }`:

| Input | Expected |
|---|---|
| `model`: global `"a"`, local `"b"` | mode `override`, winner `project-local`, result `"b"`, contributes `["project-local"]`, flags `["overridden"]` |
| `model`: global `"a"`, local `"a"` | flags `[]` |
| `permissions`: global `{allow:["A","B"], defaultMode:"plan"}`, shared `{allow:["B","C"], defaultMode:"auto"}` | mode `merge`, result `{allow:["A","B","C"], defaultMode:"auto"}`, contributes `["project-shared","global"]`, winner undefined, flags `["merged"]` |
| `env`: global `{X:"1",Y:"1"}`, local `{Y:"2"}` | result `{X:"1",Y:"2"}` |
| list setting in global only `["A"]` | result `["A"]`, flags `[]` |
| `fallbackModel`: global `["a"]`, local `["b"]` | mode `override`, result `["b"]`, flags `["overridden"]` |
| `statusLine`: global `"x"`, local `{type:"command"}` | mode `override`, result `{type:"command"}` |
| hook `Stop`: global `1`, shared `2` | mode `all`, result undefined, winner undefined, contributes both, flags `["merged"]` |
| memory `CLAUDE.md` in global only `"hi"` | mode `all`, result `"hi"`, flags `[]` |
| mcp `fs`: desktop `1`, global `2` | winner `global`, result `2`, contributes `["global"]`, flags `[]` |
| mcp desktop only `1` | winner `desktop`, result `1`, contributes `["desktop"]`, flags `[]` |
| setting global `1` + managed `2` | winner and result undefined, contributes `[]`, flags `[]` |
| setting with `error: "invalid-json: x"` | no row |
| other project, `plugin` layer, `skill` kind | no row |

- [ ] **Step 2: Run** `npx vitest run tests/views/effective.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement in `effective.ts`**

- Skip items with `it.error`.
- Code columns of a row: `CODE.filter((c) => r.cells[c])`, closest first.
- `all` for `hook` and `memory`. `merge` for a `setting` outside `fallbackModel` / `modelPicker` whose Code values are all arrays or all plain objects. Otherwise `override`.
- Merge folds lowest to highest:

```ts
function layer(lo: unknown, hi: unknown): unknown {
  if (Array.isArray(lo) && Array.isArray(hi)) return [...new Map([...lo, ...hi].map((v) => [stable(v), v])).values()];
  if (isObj(lo) && isObj(hi)) return Object.fromEntries([...new Set([...Object.keys(lo), ...Object.keys(hi)])].map((k) => [k, k in hi ? (k in lo ? layer(lo[k], hi[k]) : hi[k]) : lo[k]]));
  return hi;
}
```

Reuse an existing `isObj` if one is exported; otherwise a one-line local.

- [ ] **Step 4: Update `Effective.svelte`**

- Last header: `Effective`.
- Effective cell: `managed policy` for managed keys; else `truncate(valueText(result), 48)` with `title={fullText(result)}`; else `all {contributes.length} apply`. Badges follow, plain `.badge` for `overridden` / `merged`, `.badge warn` for `managed`. Value truncates, badges stay visible (flex wrapper inside the `td`).
- Source cells: `class:winner={r.contributes.includes(col)}`, `class:loser={!!r.winner && r.winner !== col && col !== "desktop"}`. aria-label suffix `, applies` for contributing cells.
- Empty-state sentence "which values win" becomes "which values apply".

- [ ] **Step 5: README bullet** becomes: `- **Effective**: what each layer sets for a project and what Claude Code applies.`

- [ ] **Step 6: Run** `npm run check && npx vitest run && npx vite build`. Expected: all pass.

- [ ] **Step 7: Commit** `feat(effective): show the applied value instead of conflict flags`

---

### Task 2: Row detail

**Files:**
- Modify: `src/pages/Effective.svelte`
- Modify: `DESIGN.md` (Components list)
- Test: `tests/ui/effective.svelte.test.ts` (new)

**Interfaces:**
- Consumes: `Row` from `effective()` (`result`, `contributes`, `managed`, `cells`), `fullText` from `views/format`.

- [ ] **Step 1: Write the failing test**

Mount the page with happy-dom, as `tests/ui/tree.svelte.test.ts` does. Set `app.prefs.projects = ["/p"]` and `app.items`. Assert:

| Action | Expected |
|---|---|
| before any click | no `pre`; the key button has `aria-expanded="false"` |
| click the key button of a `permissions` row merged from two layers | one `pre` with `JSON.stringify(merged, null, 2)`; `aria-expanded="true"` |
| click it again | no `pre` |
| click the row's Effective cell | the panel opens |
| click a source link | the panel does not open |
| open a `Stop` hook row set in two layers | two `pre`, labelled `Project shared` and `Global` |
| open a managed `model` row | no `pre`; text contains `A managed policy sets this key` |
| open two rows | both panels stay |

- [ ] **Step 2: Run** `npx vitest run tests/ui/effective.svelte.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement**

- Open rows: a `SvelteSet<string>` of row keys.
- The key `th` holds a borderless `button` with `aria-expanded`. The `tr` `onclick` toggles too, and does nothing when the target is inside `a, button` or text is selected. The button has its own handler.
- Detail: a second `tr` with one `td colspan={COLS.length + 2}`, rendered only when open.
- `pre`: `tabindex="0"`, `white-space: pre-wrap`, `overflow-wrap: anywhere`, `max-height: 20rem`. The detail cell resets the table's `nowrap`.
- Managed with an applied value: show the value, then "A managed policy sets this key. Its entries are not shown." Managed without one: the first sentence only.

- [ ] **Step 4: `DESIGN.md`** Components list: `- **Expandable table row:** click the row or its key button to open a full-width panel under it. Links in the row keep their own action.`

- [ ] **Step 5: Run** `npm run check && npx vitest run && npx vite build`. Expected: all pass.

- [ ] **Step 6: Commit** `feat(effective): show the full value of a row on click`
