# Effective page: show what Claude Code applies

## Intent

The page flags any key set in two or more layers as `duplicate`, and as `conflict` when the values differ. Claude Code layers config instead: lists and objects merge, hooks and memory all load. The page should show the value that applies.

## Goals, non-goals, anti-goals

- Goal: an **Effective** column with the applied value for each key.
- Non-goal: per-entry origin inside a merged value, the `modelPicker` ignore rule for project files, the managed `availableModels` lock.
- Anti-goal: red or warning badges for normal layering.

## Approaches

1. Relabel only (`overridden` / `merged`, highlight contributing cells). Small, but the reader still merges values by hand.
2. Add a computed Effective column. More logic, but the page answers its own question. **Picked by the user.**

## Rules

Claude Code layers, closest first: project local, project shared, global. Source: https://code.claude.com/docs/en/settings#lists-merge-instead-of-overriding

| Case | Applied value | Badge |
|---|---|---|
| Scalar, MCP server, plugin on/off, mixed types | closest layer | `overridden` if a lower layer differs |
| `fallbackModel`, `modelPicker` | closest layer, whole | same |
| Setting that is a list in every layer | lists joined, duplicates removed | `merged` if 2+ layers |
| Setting that is an object in every layer | merged key by key, recursively | `merged` if 2+ layers |
| Hook, memory file | every layer applies ("all N apply") | `merged` if 2+ layers |
| Managed key, single value | none | `managed policy` (warning tint) |
| Managed key that merges, or a hook or memory file | the user layers, as above | `+ managed policy` |

The cached server-managed settings (`~/.claude/remote-settings.json`) count as managed.

- Desktop is a separate app. Its value never joins a Claude Code row. A key set only in Desktop applies the Desktop value.
- Files that failed to read or parse are left out.

## Page

The Flags column becomes **Effective**: the applied value, then neutral badges. Cells that contribute are highlighted. Overridden cells are muted. Desktop cells are never muted.

## Row detail

Long and multi-line values are cut off in the table. Clicking a row shows them in full.

Approaches: (1) a panel under the row, which keeps the table context and lets several rows stay open; (2) a native dialog, with more room but one row at a time. **The user picked 1.**

- Clicking anywhere on a row, except a link, opens or closes its panel. The key name is a button, so the keyboard works too.
- The panel shows the applied value, formatted and wrapped. A tall value scrolls inside the panel.
- A row with no single value (hooks or memory from several layers) shows each contributing layer's value, labelled.
- A managed row says that a managed policy sets the key. Policy values are not shown.
- Selecting text does not close the panel. Source cells still open Home.

## Left to the builder

Names and layout details. No new component or token. `DESIGN.md` gains the expandable table row.
