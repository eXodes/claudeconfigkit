# Action progress in the Inspector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show which action is running, with a spinner in its button, while an Inspector action (mostly `claude` CLI calls) is in flight.

**Architecture:** Inspector tracks the running action locally. The button label, a spinner in the button, `aria-busy` and a hidden `role="status"` line derive from it. The first version (callout plus indeterminate bar) was replaced after review in the mock: the progress is not measurable.

**Tech Stack:** Svelte 5 runes, vitest + happy-dom, plain CSS tokens from `DESIGN.md`.

**Spec:** `docs/superpowers/specs/2026-12-12-action-progress-design.md`

## Global Constraints

- Motion uses `dur("base")` from `src/lib/motion`, never a literal duration; instant under reduced motion.
- No spec or plan references in code, tests or comments.
- Gates before each commit: `npm run check` (0 errors, 0 warnings), `npx vitest run`, `npx vite build`.
- Commit scope is the page: `fix(home): ...`.
- Work on branch `fix/action-progress`, never on `main`.

## Review Focus

- An action that fails: the status line must go and the error notice show (running is reset in `finally`).
- A thrown error from `app.act`: same, the catch path sets the error notice and running resets.
- A second click while running: buttons are disabled, so no second `app.act` call.
- Reduced motion: the spinner stops turning (the verb label still says what runs).

---

### Task 1: Running state in the Inspector

**Files:**
- Modify: `src/components/Inspector.svelte` (script lines 74-101, actions block lines 199-205, notice line 224)
- Test: `tests/ui/inspector.svelte.test.ts`

**Interfaces:**
- Consumes: `app.act(item, action, input?, wholeProject?) => Promise<ActionResult>` and `app.notice: { ok: boolean; text: string } | null` from `src/lib/state.svelte.ts`.
- Produces: nothing other tasks use.

- [ ] **Step 1: Write the failing tests** in `tests/ui/inspector.svelte.test.ts`. Mount `Inspector` with a `plugin` item (`kind: "plugin"`, `layer: "global"`, `keyPath: ["enabledPlugins", "fmt@acme"]`, `value: true`, so `availableActions` offers Disable, Remove, Add). Replace `app.act` with a `vi.spyOn(app, "act")` returning a promise the test resolves by hand. Restore the spy and clear `app.notice` in `afterEach`.
  - `it("shows the running action and a status line until it finishes")`: set `app.notice = { ok: true, text: "Enable done." }`, click the Disable button, then `flushSync()`. Expect the button text to be `Disabling…` with `aria-busy="true"`, `document.querySelector('[role="status"] progress')` not null, and `app.notice` null. Resolve with `{ ok: true, entry: null }`, await a microtask tick, `flushSync()`. Expect no `progress` element, and the status element's text to be `Disable done.`.
  - `it("clears the running state when the action fails")`: resolve with `{ ok: false, reason: "io", message: "boom" }`. Expect no `progress`, the notice text `boom`, and the Disable button enabled again with no `aria-busy`.
  - `it("clears the running state when the action throws")`: reject with `new Error("x")`. Expect no `.spinner` and the `.callout` text `x`.
  - `it("does not call act twice while running")`: click Disable twice before resolving. Expect `app.act` called once.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/ui/inspector.svelte.test.ts`
Expected: the four new tests FAIL (no `aria-busy`, no `progress`).

- [ ] **Step 3: Implement in `Inspector.svelte`.**
  - `let running = $state<Action | null>(null); const busy = $derived(running !== null);` replacing `let busy = $state(false)`. Existing `disabled={busy}` bindings stay.
  - `const PROGRESS: Record<Action, string> = { enable: "Enabling…", disable: "Disabling…", add: "Adding…", remove: "Removing…", install: "Installing…" };`
  - In `run()`, after the confirm/input early return: `running = a; app.notice = null;`; the `finally` sets `running = null`.
  - Action button: label is `PROGRESS[a]` when `running === a`, add `aria-busy={running === a}`. The `add` form's submit button keeps `Add` but also reads `Adding…` while `running === "add"`.
  - Inside the running button (and the add form's submit button) render `<span class="spinner" aria-hidden="true"></span>` before the label while `running === a`. Before the notice, an always-present `<span class="sr" role="status">{running ? "Applying change…" : ""}</span>`. Scoped style `.spinner`: 0.9em ring, 2px `currentColor` border with a transparent right edge, `--r-full`, animated `spin` over `calc(var(--dur-slow) * 3)` linear infinite.

- [ ] **Step 4: Leave `src/app.css` unchanged.** The spinner is scoped to the component; `--dur-slow` is 0 under reduced motion, which stops it.

- [ ] **Step 5: Run to verify they pass**

Run: `npx vitest run tests/ui/inspector.svelte.test.ts`
Expected: all PASS. Then `npm run check` shows 0 errors and 0 warnings.

- [ ] **Step 6: Commit**

```bash
git add src/components/Inspector.svelte src/app.css tests/ui/inspector.svelte.test.ts docs/superpowers/specs/2026-12-12-action-progress-design.md docs/superpowers/plans/2026-12-12-action-progress.md
git commit -m "fix(home): show progress while an action runs"
```

### Task 2: Design doc, mock case and visual check

**Files:**
- Modify: `DESIGN.md` (Running action entry), `docs/ui-behaviour.md` (new Actions subsection under Inspector)
- Modify: `tests/mock/main.ts`

**Interfaces:**
- Consumes: the running button spinner from Task 1.
- Produces: nothing.

- [ ] **Step 1: Update the docs.** `DESIGN.md` Running action entry for the look (spinner ring, duration, centered row). `docs/ui-behaviour.md` Inspector Actions subsection for the behaviour (verb label, buttons disabled, notice cleared then replaced, hidden status line).

- [ ] **Step 2: Slow the mock CLI.** In `tests/mock/main.ts`, after `const host = createMemoryHost(...)`, wrap `host.exec` so commands containing ` plugin ` or ` mcp ` wait 2000 ms before delegating to the original `exec`.

- [ ] **Step 3: Look at it.** Run `npx vite`, open `/tests/mock/`, then disable and enable a plugin and add and remove an MCP server. Check light, dark, a 900 px wide window, and reduced motion (no shimmer, instant swap). The button keeps its place and nothing jumps.

- [ ] **Step 4: Run the gates**

Run: `npm run check && npx vitest run && npx vite build`
Expected: 0 errors, 0 warnings, all tests pass, build succeeds.

- [ ] **Step 5: Commit**

```bash
git add DESIGN.md tests/mock/main.ts
git commit -m "docs(home): describe the running action state and slow the mock CLI"
```
