# Landing Install State Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The landing page offers to open an installed app, and its copy matches the README.

**Architecture:** All changes are in `src/pages/Landing.svelte`. The CTA renders from one `phase` value, re-read on focus and visibility.

**Tech Stack:** Svelte 5 runes, Vitest, happy-dom.

**Spec:** `docs/superpowers/specs/2026-12-08-landing-install-state-design.md`

## Global Constraints

- Button labels: `Install as app`, `Open app`.
- Never tell a person who has the app to install it. Never show a button that cannot work.
- No `{@html}`. Existing button and `.note` styles only.
- Conventional Commits.

## Review Focus

- `open()` fails or rejects: the button stays, an error shows, no install advice (Task 1).
- Focus fires right after a failed click: the error stays visible (Task 1).
- `request()` is cancelled: the Install button stays (Task 1).
- `state()` rejects: the desktop-app note plus the error (Task 1).
- Focus fires while a click is in flight: no re-read (Task 1).

---

### Task 1: Install call to action

**Files:**
- Modify: `src/pages/Landing.svelte` (script lines 12-47, markup lines 79-88)
- Test: `tests/ui/landing.svelte.test.ts` (create)

**Interfaces:**
- Consumes: `ClaudeDesktop.Install` (`state()`, `request()`, optional `open()`).
- Produces: nothing for later tasks.

- [ ] **Step 1: Write the failing tests**

```ts
// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Landing from "../../src/pages/Landing.svelte";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

const settle = async () => {
  await new Promise((r) => setTimeout(r));
  flushSync();
};
const show = async (install: object | null) => {
  cmp = mount(Landing, { target: document.body, props: { desktop: install && ({ install } as unknown as ClaudeDesktop) } });
  flushSync();
  await settle();
};
const cta = () => document.querySelector(".cta")!.textContent!.replace(/\s+/g, " ").trim();
const button = () => document.querySelector<HTMLButtonElement>(".cta button");
const is = (s: string) => vi.fn(async () => s);

it("opens an installed app", async () => {
  const open = is("opened");
  await show({ state: is("installed"), open });
  expect(button()!.textContent).toBe("Open app");
  button()!.click();
  await settle();
  expect(open).toHaveBeenCalledOnce();
  expect(button()!.textContent).toBe("Open app");
});

it("says the app is installed when it cannot be opened from the page", async () => {
  await show({ state: is("installed") });
  expect(button()).toBeNull();
  expect(cta()).toContain("is installed. Open it from your Applications folder or Launchpad.");
});

it("offers to install and keeps the button when the person cancels", async () => {
  const request = is("cancelled");
  await show({ state: is("available"), request });
  expect(button()!.textContent).toBe("Install as app");
  button()!.click();
  await settle();
  expect(request).toHaveBeenCalledOnce();
  expect(button()!.textContent).toBe("Install as app");
});

it("points to the desktop app when there is no desktop capability", async () => {
  await show(null);
  expect(button()).toBeNull();
  expect(cta()).toContain("runs as a desktop app. Open this page in the Claude desktop app on macOS to install it.");
});

it("shows why the state check failed", async () => {
  await show({ state: vi.fn(async () => Promise.reject(new Error("EPERM: no"))) });
  expect(cta()).toContain("Install is unavailable: EPERM: no.");
});

it.each([
  ["resolves failed", is("failed")],
  ["rejects", vi.fn(async () => Promise.reject(new Error("EPERM: no")))],
])("keeps the open button and the error when open %s, even after a focus", async (_, open) => {
  await show({ state: is("installed"), open });
  button()!.click();
  await settle();
  window.dispatchEvent(new Event("focus"));
  await settle();
  expect(button()!.textContent).toBe("Open app");
  expect(cta()).toContain("Could not open the app");
  expect(cta()).not.toContain("install it");
});

it.each([
  ["focus", () => window.dispatchEvent(new Event("focus"))],
  ["visibilitychange", () => document.dispatchEvent(new Event("visibilitychange"))],
])("reads the state again on %s", async (_, fire) => {
  const state = vi.fn().mockResolvedValueOnce("unavailable").mockResolvedValue("installed");
  await show({ state, open: is("opened") });
  expect(button()).toBeNull();
  fire();
  await settle();
  expect(button()!.textContent).toBe("Open app");
});

it("does not read the state while a click is in flight", async () => {
  const state = is("available");
  await show({ state, request: () => new Promise(() => {}) });
  button()!.click();
  window.dispatchEvent(new Event("focus"));
  await settle();
  expect(state).toHaveBeenCalledOnce();
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/ui/landing.svelte.test.ts`
Expected: FAIL (labels, copy and re-read are missing)

- [ ] **Step 3: Implement in `src/pages/Landing.svelte`**

- State: `phase: "available" | "installed" | "unavailable"`, `busy`, `error: string` (a whole sentence). Drop `canOpen`; derive `hasOpen = !!desktop?.install.open`.
- `refresh()`: no-op while `busy` or without `desktop`. On a new `phase`, set it and clear `error`; on an unchanged one, leave `error`. On rejection: `unavailable`, `Install is unavailable: {message}.`
- `$effect`: call `refresh()`, listen to `window` `focus` and `document` `visibilitychange` (only when `visibilityState === "visible"`), remove both in the cleanup. `refresh` must not make the effect depend on `busy` or `phase` (wrap the first call in `untrack`).
- `act()`: open when `phase === "installed"`, else request. `installed` sets `phase`. Request `unavailable` sets `phase`. `failed` (either) and open `unavailable` set `Could not {open|install} the app.` A rejection sets `Could not {open|install} the app: {message}.` `opened` and `cancelled` change nothing.
- Markup: button for `available`, or `installed && hasOpen`; installed note; desktop-app note (copy from the spec table); then `{#if error}<p class="note error">{error}</p>{/if}` outside the branches.

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run tests/ui/landing.svelte.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/Landing.svelte tests/ui/landing.svelte.test.ts
git commit -m "fix(landing): offer to open an installed app"
```

### Task 2: Feature list

**Files:**
- Modify: `src/pages/Landing.svelte` (the `features` array)
- Test: `tests/ui/landing.svelte.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
it("lists the same features as the app has", async () => {
  await show(null);
  expect([...document.querySelectorAll(".features strong")].map((e) => e.textContent)).toEqual([
    "Home", "Map", "Effective", "Timeline", "Ask Claude", "Preferences", "Local checks", "Actions", "Quick open",
  ]);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/ui/landing.svelte.test.ts`
Expected: FAIL, `Local checks` and `Actions` missing

- [ ] **Step 3: Replace the changed entries with this copy**

| Name | Text |
| --- | --- |
| Home | Open on a health overview, then browse every config item in a layered tree (Desktop, Global, Managed, Plugins, each project) with an inspector for the source file, key and what overrides it. |
| Effective | See what each layer sets for a project and what Claude Code applies. |
| Ask Claude | Ask for reviews or edits in plain language. Secrets are redacted before anything reaches Claude, and you approve every change as a diff. |
| Preferences | Change Claude Code settings, agent models and tracked projects through forms; settings follow the official schema. |
| Local checks | Catch invalid JSON, missing hook scripts, duplicate MCP servers, unused plugins, and shadowed, unknown or deprecated settings. |
| Actions | Enable, disable, add and remove plugins and MCP servers; enable, disable and remove skills; remove agents and commands; turn MCP servers and claude.ai connectors on or off per project. |

- [ ] **Step 4: Run the gates**

Run: `npm run check && npx vitest run && npx vite build`
Expected: 0 errors, 0 warnings, all tests pass, build succeeds

- [ ] **Step 5: Commit**

```bash
git add src/pages/Landing.svelte tests/ui/landing.svelte.test.ts
git commit -m "fix(landing): sync the feature list with the app"
```

### Task 3: Link to Claude Desktop from a browser

**Files:**
- Create: `src/lib/platform/desktop-link.ts`
- Modify: `src/pages/Landing.svelte` (the unavailable branch of the call to action)
- Test: `tests/ui/landing.svelte.test.ts`, `tests/platform/desktop-link.test.ts`

**Interfaces:**
- Produces: `desktopLink(hostname: string): string | null`

- [ ] **Step 1: Write the failing tests**

```ts
// tests/platform/desktop-link.test.ts
import { expect, it } from "vitest";
import { desktopLink } from "../../src/lib/platform/desktop-link";

it("links an artifact's own host to its page in Claude Desktop", () => {
  expect(desktopLink("00000000-0000-4000-8000-000000000001.frame.claudeusercontent.com")).toBe(
    "https://claude.ai/desktop/artifact/111111114bZ6BZRUqUqZep",
  );
});

it.each(["", "localhost", "claude.ai", "00000000-0000-4000-8000-000000000001.example.com"])("gives no link for %j", (host) => {
  expect(desktopLink(host)).toBeNull();
});
```

In `tests/ui/landing.svelte.test.ts`, set the happy-dom URL to
`https://00000000-0000-4000-8000-000000000001.frame.claudeusercontent.com/` for one test and restore it after:
with no desktop capability the call to action holds a link with text `Open in Claude Desktop`, that `href`,
`target="_blank"`, `rel="noopener noreferrer"`, the text `You need the Claude desktop app on macOS.`, and not
`runs as a desktop app`. The same link shows when `state()` reads `unavailable`, and not when it reads
`installed` or `available`. The existing no-capability test stays as the non-artifact case.

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run tests/platform/desktop-link.test.ts tests/ui/landing.svelte.test.ts`
Expected: FAIL, module not found

- [ ] **Step 3: Implement**

`desktopLink` matches the whole hostname against `<uuid>.frame.claudeusercontent.com`, converts the UUID with
`BigInt` to base58 (alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`), and pads to 22 with
`1`. `Landing.svelte` calls it once with `location.hostname`; the link looks like the existing primary button.

- [ ] **Step 4: Run the gates**

Run: `npm run check && npx vitest run && npx vite build`
Expected: 0 errors, 0 warnings, all tests pass

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "fix(landing): link to Claude Desktop from a browser"
```
