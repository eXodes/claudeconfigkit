// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Editor from "../../src/components/Editor.svelte";
import { app } from "../../src/lib/state.svelte";
import { createMemoryHost, type MemoryHost } from "../support/memory-host";
import { fakeDesktop } from "../support/fake-desktop";

const H = "/Users/exo";
const FILE = `${H}/.claude/settings.json`;
// The app singleton keeps its first host, so every test shares one; without a tracked project boot waits on onboarding.
const host: MemoryHost = createMemoryHost({ [`${H}/Library/Application Support/ClaudeConfigKit/prefs.json`]: JSON.stringify({ projects: [`${H}/app`] }) });
let cmp: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (cmp) unmount(cmp);
  cmp = undefined;
  app.stop();
  document.body.innerHTML = "";
});

const q = <T extends Element = HTMLInputElement>(s: string) => document.querySelector<T & HTMLInputElement>(s)!;
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
const type = (el: HTMLInputElement, v: string) => {
  el.value = v;
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  flushSync();
};

async function open(settings: Record<string, unknown>, key: string) {
  host.files.set(FILE, JSON.stringify(settings, null, 2) + "\n");
  await app.boot(fakeDesktop(host).desktop);
  const item = app.items.find((i) => i.file === FILE && i.name === key)!;
  let closed = false;
  cmp = mount(Editor, { target: document.body, props: { item, onclose: () => (closed = true) } });
  await vi.waitFor(() => expect(q("#setting, textarea")).not.toBeNull());
  const saved = async () => {
    button("Save").click();
    await vi.waitFor(() => expect(closed).toBe(true));
    return JSON.parse(host.files.get(FILE)!);
  };
  return { host, saved };
}

it("edits a string without quotes and toggles to JSON and back", async () => {
  const { saved } = await open({ model: "opus" }, "model");
  expect(q("#setting").value).toBe("opus");
  expect(button("Save").disabled).toBe(true);
  type(q("#setting"), "sonnet");
  button("Edit as JSON").click();
  flushSync();
  expect(q<HTMLTextAreaElement>("textarea").value).toBe('"sonnet"');
  button("Edit as form").click();
  flushSync();
  expect((await saved()).model).toBe("sonnet");
});

it("keeps untouched and unknown permission sub-keys", async () => {
  const { saved } = await open({ permissions: { allow: [], custom: 1 } }, "permissions");
  type(q("#setting-defaultMode"), "plan");
  expect((await saved()).permissions).toEqual({ allow: [], custom: 1, defaultMode: "plan" });
});

it("blocks bad numbers instead of removing the key", async () => {
  await open({ cleanupPeriodDays: 5 }, "cleanupPeriodDays");
  type(q("#setting"), "abc");
  expect(button("Save").disabled).toBe(true);
  expect(document.body.textContent).toContain("Use a whole number");
});

it("removes the key when the field is cleared", async () => {
  const { saved } = await open({ model: "opus", fastMode: true }, "model");
  type(q("#setting"), "");
  expect(await saved()).toEqual({ fastMode: true });
});

it("saves an empty list when a list setting is cleared", async () => {
  const { saved } = await open({ allowedHttpHookUrls: ["https://a.test/*"] }, "allowedHttpHookUrls");
  type(q("#setting"), "");
  expect(await saved()).toEqual({ allowedHttpHookUrls: [] });
});

it("ties the parse error to the offending control", async () => {
  await open({ cleanupPeriodDays: 5 }, "cleanupPeriodDays");
  const el = q("#setting");
  expect(el.hasAttribute("aria-invalid")).toBe(false);
  type(el, "abc");
  expect(el.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(el.getAttribute("aria-describedby")!)?.textContent).toBe("Use a whole number");
  type(el, "6");
  expect(el.hasAttribute("aria-invalid")).toBe(false);
  expect(el.hasAttribute("aria-describedby")).toBe(false);
});

it("offers no form toggle for a key without a form", async () => {
  await open({ env: { A: "1" } }, "env");
  expect(button("Edit as form")).toBeUndefined();
  expect(button("Edit as JSON")).toBeUndefined();
});

it("opens a mismatched value as JSON", async () => {
  await open({ fastMode: "yes" }, "fastMode");
  expect(q<HTMLTextAreaElement>("textarea").value).toBe('"yes"');
  expect(button("Edit as form").disabled).toBe(true);
});

it("picks the editor again when reloading after a conflict", async () => {
  const { host } = await open({ model: "opus" }, "model");
  type(q("#setting"), "sonnet");
  host.files.set(FILE, JSON.stringify({ model: "a\nb" }));
  button("Save").click();
  await vi.waitFor(() => expect(button("Reload")).toBeDefined());
  button("Reload").click();
  await vi.waitFor(() => expect(q<HTMLTextAreaElement>("textarea").value).toBe('"a\\nb"'));
});
