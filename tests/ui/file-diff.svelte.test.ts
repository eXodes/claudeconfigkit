// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import FileDiff from "../../src/components/FileDiff.svelte";
import { app } from "../../src/lib/state.svelte";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

const settle = async () => {
  flushSync();
  await new Promise((r) => setTimeout(r));
  flushSync();
};

function render(get: (h: string) => Promise<string>, open: boolean) {
  app.store = { get } as unknown as typeof app.store;
  app.host = { home: "/h" } as unknown as typeof app.host;
  cmp = mount(FileDiff, { target: document.body, props: { file: { path: "/h/a.json", before: "b1", after: "b2" }, open, onrestore: () => {} } });
}

it("loads the diff when mounted open", async () => {
  render(async (h) => `blob ${h}\n`, true);
  await settle();
  expect(document.querySelector("pre.diff")).not.toBeNull();
});

it("loads the diff only once it is opened", async () => {
  let reads = 0;
  render(async (h) => (reads++, `blob ${h}\n`), false);
  await settle();
  expect(reads).toBe(0);
  document.querySelector<HTMLButtonElement>("button.toggle")!.click();
  await settle();
  expect(document.querySelector("pre.diff")).not.toBeNull();
});

it("shows the error after a failed load and does not retry on reopen", async () => {
  let reads = 0;
  render(async () => (reads++, Promise.reject(new Error("gone"))), true);
  await settle();
  expect(document.querySelector(".callout.err")!.textContent).toContain("no longer stored");
  const toggle = document.querySelector<HTMLButtonElement>("button.toggle")!;
  toggle.click();
  flushSync();
  toggle.click();
  await settle();
  expect(reads).toBe(2);
  expect(document.querySelector(".callout.err")).not.toBeNull();
});
