# Plugin name label in the tree

**Intent:** plugin names under Plugins show as small bold caption text. They should read like the other tree rows ("Skills", "CLAUDE.md").

**Goal:** plugin name at `--t-md`, weight 500. Group rows ("Plugins", "Skills") get the same 8px chevron gap as other rows; today it is 4px.

**Non-goals:** the status note (`synced · global`), off styling, counts, section headers.

**Constraints:** existing tokens only.

## Approaches

- **Share the group-row type rule (picked):** CSS only, one source for both.
- **Add `class="group"` to plugin sections:** also changes layout and padding.

**Left to the builder:** selector shape.
