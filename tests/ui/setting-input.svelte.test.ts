// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import SettingInput from "../../src/components/SettingInput.svelte";
import { fieldAt } from "../../src/lib/schema/settings";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
});

const show = (key: string[], value: string, oninput: (s: string) => void = () => {}, errorId?: string) => {
  cmp = mount(SettingInput, { target: document.body, props: { id: "x", field: fieldAt(key)!, value, oninput, errorId } });
  flushSync();
  return document.querySelector<HTMLInputElement>("#x")!;
};

it("renders a string as unquoted text with model suggestions", () => {
  const el = show(["model"], "opus");
  expect(el.tagName).toBe("INPUT");
  expect(el.value).toBe("opus");
  el.click();
  flushSync();
  expect([...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)).toContain("sonnet");
});

it("renders an enum as a select that keeps an off-list value", () => {
  const el = show(["effortLevel"], "max");
  expect(el.tagName).toBe("SELECT");
  expect(el.value).toBe("max");
});

it("renders a list as a textarea and reports typing", () => {
  let got = "";
  const el = show(["claudeMdExcludes"], "a\nb", (s) => (got = s));
  expect(el.tagName).toBe("TEXTAREA");
  el.value = "a";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  expect(got).toBe("a");
});

it("marks every kind of control invalid and points at the message", () => {
  for (const key of [["model"], ["effortLevel"], ["claudeMdExcludes"]]) {
    const el = show(key, "", () => {}, "why");
    expect(el.getAttribute("aria-invalid")).toBe("true");
    expect(el.getAttribute("aria-describedby")).toBe("why");
    unmount(cmp);
    document.body.innerHTML = "";
  }
  show(["model"], "");
});
