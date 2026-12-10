// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Sidebar from "../../src/components/Sidebar.svelte";
import QuickOpen from "../../src/components/QuickOpen.svelte";

let cmps: ReturnType<typeof mount>[] = [];
beforeEach(() => {
  vi.stubGlobal("claude", { use: () => Promise.reject(new Error("no access")) });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  cmps = [Sidebar, QuickOpen].map((c) => mount(c, { target: document.body }));
  flushSync();
});
afterEach(() => {
  vi.unstubAllGlobals();
  cmps.forEach((c) => unmount(c));
  document.body.innerHTML = "";
});

const find = () => document.querySelector<HTMLButtonElement>("aside button.find")!;

it("Find config button sits after the nav links", () => {
  expect(find().textContent).toContain("Find config");
  expect(document.querySelector("nav")!.compareDocumentPosition(find()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("Find config opens the dialog", () => {
  expect(document.querySelector("dialog[open]")).toBeNull();
  find().click();
  flushSync();
  expect(document.querySelector("dialog[open]")).not.toBeNull();
});

it("the dialog closes on a backdrop click", () => {
  expect(document.querySelector("dialog")!.getAttribute("closedby")).toBe("any");
});
