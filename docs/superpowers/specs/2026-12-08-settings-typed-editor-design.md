# Typed inputs for settings.json in the Home editor

## Intent

Home → Edit shows every setting as pretty-printed JSON in a textarea. A string such as `model` appears as `"opus"` with quotes, and booleans, enums, numbers and lists get no fitting control. Editing a setting should use a control that matches its schema type, with raw JSON one click away.

## Goals

- Typed controls for `settings.json` / `settings.local.json` keys: text, select (enum), on/off, number, string list.
- `permissions` is edited as separate sub-fields.
- "Edit as JSON" / "Edit as form" toggle.
- Preferences and Home share one control component.

## Non-goals

- Forms for other objects (`env`, `sandbox`, `hooks`, …), object arrays, multi-type keys, MCP entries, or non-settings files. These keep the JSON textarea.
- Adding settings that are not in a file yet.
- Showing list or `permissions` fields in Preferences. It stays scalar-only.

## Anti-goals

- Opening and saving must never change a value the user did not touch.
- Invalid input must never silently remove a key.

## Constraints

- Writes keep the current path (`app.saveKey` → `writeJsonKey`). No change to `write.ts`, `actions.ts`, `history/`, `host.ts` or the manifest.
- No new dependencies.

## Schema

`schema/claude-code-settings.schema.json` was compared with `https://json.schemastore.org/claude-code-settings.json` on 2026-12-08: 142 properties, none added, removed or changed.

The generated metadata drops array item types, so a string list cannot be told from an object list. `scripts/gen-settings-meta.mjs` adds `items: { type, enum? }` (following `$ref`) for array properties, including those under `permissions`.

## Approaches

1. **Typed form inside the editor, driven by the existing metadata (picked).** Reuses the field model Preferences already has; the save path is untouched.
2. A generic JSON-schema form renderer. Too much for 142 mostly flat keys.
3. Send Home edits to Preferences. Loses the per-file target and has no lists or permissions.

## Behavior

### Which editor opens

The form opens when all of these hold; otherwise the JSON textarea opens, as today.

- The file is a settings file and the item is a `setting` with a one-segment key path.
- The key is `permissions`, or it has a field: a boolean, integer, number, string, enum, or array of strings.
- The current value fits the field: boolean, number, string without line breaks, or array of strings without line breaks. An off-list enum value fits. For `permissions`, the value is an object and every known sub-key in it fits.

Deprecated, managed-only and global-config keys get a form too, since they exist in files. Preferences still hides them.

### Controls

| Field | Control |
|---|---|
| string with enum | select: Not set, the options, plus the current value if off-list |
| boolean | select: Not set, On, Off |
| integer, number | text input with `inputmode`; range checked |
| string | text input, with suggestions where the schema or the model aliases give them |
| string list | textarea, one item per line |

Numbers use a text input because `type="number"` reports an empty value for unparsable text, which would read as "remove the key".

### Values

- A field the user has not edited keeps its original value exactly (so `"allow": []` stays).
- An edited field is trimmed and parsed. List lines are trimmed and blank lines dropped.
- An edited scalar left empty removes the key, as in Preferences. Under `permissions` it removes that sub-key.
- An edited list left empty is saved as `[]`, since for allowlists a missing key means no restriction and `[]` blocks all. A list that was absent stays absent.
- Removal is a valid form result: Save stays enabled, "Show changes" shows the value going away, and nothing tries to parse the empty text as JSON.
- Sub-keys of `permissions` that the schema does not list are preserved.
- A parse or range error shows under the form, marks the offending control invalid and disables Save.

### Form and JSON

The pretty-printed value is still what drives validation, warnings, "Show changes" and the conflict view. "Edit as JSON" starts from the form's current value. The toggle shows only for keys that can have a form. "Edit as form" is available only when the JSON parses and fits.

After a conflict, "Reload" re-reads the value and picks the editor again.

## Left to the builder

Layout and styling within the existing design tokens, and component prop names.
