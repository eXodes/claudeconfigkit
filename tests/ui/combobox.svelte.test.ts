// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Combobox from "../../src/components/Combobox.svelte";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

function setup(value = "opus", options = ["sonnet", "opus", "haiku"]) {
  const got = { input: [] as string[], commit: [] as string[] };
  cmp = mount(Combobox, {
    target: document.body,
    props: { id: "x", value, options, oninput: (v: string) => got.input.push(v), oncommit: (v: string) => got.commit.push(v) },
  });
  flushSync();
  const el = document.querySelector<HTMLInputElement>("#x")!;
  const shown = () => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent!.trim());
  const key = (k: string) => (el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })), flushSync());
  const type = (v: string) => ((el.value = v), el.dispatchEvent(new Event("input", { bubbles: true })), flushSync());
  return { el, got, shown, key, type };
}

it("opens with every option even when the field is filled", () => {
  const { el, shown } = setup();
  expect(el.getAttribute("aria-expanded")).toBe("false");
  el.click();
  flushSync();
  expect(shown()).toEqual(["sonnet", "opus", "haiku"]);
  expect(el.getAttribute("aria-expanded")).toBe("true");
});

it("filters while typing and keeps free text", () => {
  const { got, shown, type } = setup("");
  type("OP");
  expect(shown()).toEqual(["opus"]);
  type("claude-x");
  expect(shown()).toEqual([]);
  expect(got.input.at(-1)).toBe("claude-x");
});

it("picks with the keyboard and wraps", () => {
  const { el, got, shown, key } = setup("");
  key("ArrowDown");
  key("ArrowUp");
  expect(el.getAttribute("aria-activedescendant")).toBe(document.querySelectorAll('[role="option"]')[2].id);
  key("Enter");
  expect(el.value).toBe("haiku");
  expect(got.input).toEqual(["haiku"]);
  expect(got.commit).toEqual(["haiku"]);
  expect(shown()).toEqual([]);
});

it("picks with the pointer and closes on Escape without changing text", () => {
  const { el, got, shown, key } = setup();
  el.click();
  flushSync();
  document.querySelector<HTMLElement>('[role="option"]')!.click();
  flushSync();
  expect(el.value).toBe("sonnet");
  el.click();
  flushSync();
  key("Escape");
  expect(shown()).toEqual([]);
  expect(el.value).toBe("sonnet");
  expect(got.commit).toEqual(["sonnet"]);
});

it("leaves keys to the input method while composing", () => {
  const { el, shown } = setup("");
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", isComposing: true, bubbles: true, cancelable: true }));
  flushSync();
  expect(shown()).toEqual([]);
});

it("names the list", () => {
  setup();
  expect(document.querySelector('[role="listbox"]')!.getAttribute("aria-label")).toBe("Suggestions");
});

it("scrolls to the highlighted option when opening upwards", () => {
  const seen: string[] = [];
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
    seen.push(this.textContent!.trim());
  };
  try {
    setup("").key("ArrowUp");
    expect(seen).toEqual(["haiku"]);
  } finally {
    HTMLElement.prototype.scrollIntoView = original;
  }
});

it("is a plain input without options", () => {
  const { el } = setup("", []);
  expect(el.getAttribute("role")).toBeNull();
});
