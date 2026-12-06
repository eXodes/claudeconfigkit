## Summary

<!-- What changes and why, in a few lines. -->

## Changes

-

Spec: <!-- Spec file from /docs/superpowers/plans -->
Plan: <!-- Plan file from /docs/superpowers/specs -->

## Safety

<!-- ClaudeConfigKit edits real Claude config. Tick what applies, explain anything unchecked. -->

- [ ] User files are only written through the safe-write path (validated, conflict-checked, temp + rename, history entry)
- [ ] User files are only deleted via the Trash
- [ ] Nothing new reaches the built-in Claude without redaction
- [ ] No remote scripts or `{@html}` with config values or Claude output

## Testing

- [ ] `npm run check`
- [ ] `npx vitest run`
- [ ] `npx vite build`
- [ ] Checked in the installed app on macOS

## Notes

<!-- Follow-ups, known gaps, screenshots. -->
