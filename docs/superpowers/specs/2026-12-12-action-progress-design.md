# Action progress in the Inspector

## Intent

Actions that run through the `claude` CLI (plugin install, enable, disable, remove and add; MCP add and remove) take several seconds. The CLI runs, then the app rescans. During that time the Inspector shows nothing: the action buttons are disabled and the previous "done" notice stays on screen, so the view looks finished or frozen. The user should see that work is in progress and which action it is.

## Root cause

`Inspector.svelte` tracks a single `busy` flag that only sets `disabled` on buttons. There is no label change, no status text, no `aria-busy`, and `app.notice` from the previous action is not cleared when a new one starts. `app.act` is called only from the Inspector, so one fix there covers every CLI route.

## Goals

- While an action runs, its button reads as a progressive verb (Enabling…, Disabling…, Installing…, Removing…, Adding…) and is marked `aria-busy`.
- A status line with an indeterminate progress bar appears where the result notice appears, and is replaced in place by the result notice when the action ends.
- The stale notice is cleared when an action starts.
- Motion follows `DESIGN.md` steps and is instant under reduced motion.

## Non-goals

- No cancel button, no per-command output, no timeout UI (the 120 s CLI timeout already reports an error).
- No change to `app.act`, `actions.ts`, `write.ts` or history.
- No progress for other pages (Editor, AppPrefs keep their own `busy`).

## Approaches

1. **Inspector-local state (chosen).** Track the running action in the component; label, `aria-busy` and status line derive from it. Smallest diff, no state-layer change, covers the only call site.
2. **Progress flag on `App`** (`app.running`). Lets any page show it, but nothing else needs it today. Speculative.
3. **Global toast or overlay.** Visible everywhere, but breaks the rule that the acted-on element keeps its place and adds a new component.

The user approved approach 1 in the plan.

## Design

- `Inspector.svelte`: replace `busy` with `running: Action | null`; keep `busy` as a derived boolean so existing `disabled={busy}` bindings stay. `run()` sets `running = a` and clears `app.notice` before awaiting, and resets `running` in `finally`. A `Record<Action, string>` maps actions to progressive labels. The running button gets `aria-busy="true"`. A `role="status"` callout with `<progress aria-label="Working">` and the text "Applying change…" renders while `running`, using the same `slide` transition and `dur("base")` as the notice.
- `app.css`: an indeterminate `<progress>` has no `::-webkit-progress-value`, so the existing shimmer never shows. Add a `progress:indeterminate` rule that animates the shimmer gradient on the track, reusing `@keyframes shimmer`, with the same reduced-motion opt-out.
- `DESIGN.md`: extend the Progress entry with the indeterminate variant and the running-action pattern (verb label plus status line, replaced by the notice).
- `tests/mock/main.ts`: make `claude plugin` and `claude mcp` exec calls wait about two seconds so the state can be looked at.

## Constraints

- Gates: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- UI is not done until looked at in the mock in light and dark, at 900 px width, and with reduced motion.
- No spec or plan references in code, tests or comments.

## Test

A UI test in `tests/ui/inspector.svelte.test.ts`: hold the host `exec` promise open, click an action on a plugin item, and expect the progressive label with `aria-busy`, a `role="status"` line, and the earlier notice gone. Resolve it and expect the status line gone and the result notice shown.

## Left to the builder

Exact copy of the progressive labels beyond the five listed, and the precise indeterminate gradient sizing.
