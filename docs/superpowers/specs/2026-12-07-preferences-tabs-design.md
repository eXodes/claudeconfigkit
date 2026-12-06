# Preferences tabs and standard form fields

## Intent
Preferences is one long page with inconsistent form fields. Group it into tabs and give every field the same standard shape: a real label, the control, then help text.

## Goals
- Three tabs: **Claude Code**, **Projects**, **App**.
- One shared field pattern in `src/app.css`: stacked `<label for>`, full-width control, help text, inline validation state.
- Selected tab lives in the URL (`#/preferences/<tab>`), so reload and back/forward work.
- Unsaved App edits survive tab switches and are flagged on the tab.

## Non-goals
- No change to what is stored, to `src/lib/write.ts`, `actions.ts`, history, or the `Host` interface.
- No new dependency, no tab library.
- No change to Claude Code per-field save, or to the immediate project-tracking actions.

## Constraints
- Writes to user files stay on the safe-write path.
- Drafts persist, so panels stay mounted and are hidden, not destroyed.
- Svelte 5 runes, native ARIA tabs (`tablist`, `tab`, `tabpanel`, roving tabindex, arrow/Home/End keys).

## Approaches
1. **Native ARIA tabs driven by the router param** (chosen). No new state, deep-linkable, smallest diff.
2. Local `$state` tab index. Simpler, but loses reload and deep links.
3. Tab library. Adds a dependency for about 30 lines of markup.

Saving model (user choice): Claude Code keeps per-field Save. Projects keeps immediate actions. App keeps a Save/Revert footer, and its tab shows a dot while dirty.

## Design
- `src/lib/views/prefs.ts`: `PREF_TABS` (id and label) and `prefTab(param)`, which returns a valid tab id and defaults to `claude`. Unit tested.
- `src/pages/Preferences.svelte`: tablist plus three panels. App's dirty state is bound up from the App panel.
- `src/components/ClaudeSettings.svelte`: fields use the shared pattern. The write target is a field. Agent models sit in a `<fieldset>`.
- `src/components/AppPrefs.svelte`: takes a `section` prop (`projects` or `app`). The App section uses a `<fieldset>` per group. Validation marks the offending field with `aria-invalid` and shows the message in its help line.
- `src/app.css`: `.field`, `.fields`, `.help`, `.check`, `.form-foot`, `.tabs`, and disabled/invalid input states. Remove the per-component grid and width CSS.

## Left to the builder
Exact spacing and tab styling, using existing tokens. Id generation for `for`/`id` pairs.
