// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Home from "../../src/pages/Home.svelte";
import { app } from "../../src/lib/state.svelte";
import { route } from "../../src/lib/router.svelte";
import { createMemoryHost } from "../support/memory-host";
import { fakeDesktop } from "../support/fake-desktop";

const H = "/Users/exo";
const FILE = `${H}/.claude/settings.json`;
const host = createMemoryHost({
  [`${H}/Library/Application Support/ClaudeConfigKit/prefs.json`]: JSON.stringify({ projects: [`${H}/app`] }),
  [FILE]: JSON.stringify({ model: "opus" }, null, 2) + "\n",
});
let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  app.stop();
  document.body.innerHTML = "";
  route.param = undefined;
});

const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);

it("a route change closes the editor", async () => {
  await app.boot(fakeDesktop(host).desktop);
  app.selected = app.items.find((i) => i.file === FILE && i.name === "model")!.id;
  cmp = mount(Home, { target: document.body });
  flushSync();
  button("Edit")!.click();
  flushSync();
  await vi.waitFor(() => expect(button("Save")).toBeDefined());
  route.param = "elsewhere";
  flushSync();
  expect(button("Save")).toBeUndefined();
  expect(button("Edit")).toBeDefined();
});
