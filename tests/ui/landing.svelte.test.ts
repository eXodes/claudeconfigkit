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
  ["resolves unavailable", is("unavailable")],
  ["rejects", vi.fn(async () => Promise.reject(new Error("EPERM: no")))],
])("keeps the open button and the error when open %s, even after a focus", async (_, open) => {
  await show({ state: is("installed"), open });
  button()!.click();
  await settle();
  window.dispatchEvent(new Event("focus"));
  await settle();
  expect(button()!.textContent).toBe("Open app");
  expect(document.querySelector('.cta [role="alert"]')!.textContent).toContain("Could not open the app");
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

it("drops the open error once a retry opens the app", async () => {
  const open = vi.fn().mockResolvedValueOnce("failed").mockResolvedValue("opened");
  await show({ state: is("installed"), open });
  button()!.click();
  await settle();
  expect(cta()).toContain("Could not open the app.");
  button()!.click();
  await settle();
  expect(cta()).toBe("Open app");
});

it("drops the install error once a retry installs the app", async () => {
  const request = vi.fn().mockResolvedValueOnce("failed").mockResolvedValue("installed");
  await show({ state: is("available"), request, open: is("opened") });
  button()!.click();
  await settle();
  expect(cta()).toContain("Could not install the app.");
  button()!.click();
  await settle();
  expect(button()!.textContent).toBe("Open app");
  expect(cta()).not.toContain("Could not");
});

it.each([
  ["installed", "Open app"],
  ["available", "Install as app"],
])("keeps a known %s state when a later read fails", async (known, label) => {
  const state = vi.fn().mockResolvedValueOnce(known).mockRejectedValue(new Error("EPERM: no"));
  await show({ state, open: is("opened") });
  window.dispatchEvent(new Event("focus"));
  await settle();
  expect(state).toHaveBeenCalledTimes(2);
  expect(button()!.textContent).toBe(label);
  expect(cta()).toBe(label);
});

it("keeps the click error when a later read fails", async () => {
  const state = vi.fn().mockResolvedValueOnce("installed").mockRejectedValue(new Error("EPERM: no"));
  await show({ state, open: is("failed") });
  button()!.click();
  await settle();
  window.dispatchEvent(new Event("focus"));
  await settle();
  expect(cta()).toBe("Open app Could not open the app.");
});

it("does not read the state while a click is in flight", async () => {
  const state = is("available");
  await show({ state, request: () => new Promise(() => {}) });
  button()!.click();
  window.dispatchEvent(new Event("focus"));
  await settle();
  expect(state).toHaveBeenCalledOnce();
});

it("lists the same features as the app has", async () => {
  await show(null);
  expect([...document.querySelectorAll(".features strong")].map((e) => e.textContent)).toEqual([
    "Home", "Map", "Effective", "Timeline", "Ask Claude", "Preferences", "Local checks", "Actions", "Quick open",
  ]);
});
