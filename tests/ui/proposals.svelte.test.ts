// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import ProposalGroup from "../../src/components/ProposalGroup.svelte";
import type { ProposalEntry, Writer } from "../../src/lib/claude/apply";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const entry = (k: string): ProposalEntry => ({
  p: { itemId: k, file: "/h/s.json", keyPath: [k], before: "{}", after: "{}", reason: k },
  status: "open",
  include: true,
});

const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent!.trim() === name)!;

it("holds the batch actions while the turn is still running", () => {
  const props = $state({ entries: [entry("a"), entry("b")], prompt: "x", writer: {} as Writer, live: true });
  cmp = mount(ProposalGroup, { target: document.body, props });
  flushSync();
  expect(button("Apply selected (2)").disabled).toBe(true);
  expect(button("Discard rest").disabled).toBe(true);
  expect(button("Select all").disabled).toBe(false);
  expect(button("Select none").disabled).toBe(false);
  expect(document.body.textContent).toContain("More changes may still arrive.");
  const hint = [...document.querySelectorAll("p")].find((p) => p.textContent === "More changes may still arrive.")!;
  expect(hint.id).not.toBe("");
  expect(button("Apply selected (2)").getAttribute("aria-describedby")).toBe(hint.id);
  expect(button("Discard rest").getAttribute("aria-describedby")).toBe(hint.id);

  props.live = false;
  flushSync();
  expect(button("Apply selected (2)").disabled).toBe(false);
  expect(button("Discard rest").disabled).toBe(false);
  expect(document.body.textContent).not.toContain("More changes may still arrive.");
  expect(button("Apply selected (2)").hasAttribute("aria-describedby")).toBe(false);
  expect(button("Discard rest").hasAttribute("aria-describedby")).toBe(false);
});

it("ticking a proposal changes it without an ownership warning", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const props = $state({ entries: [entry("a"), entry("b")], prompt: "x", writer: {} as Writer, live: false });
  cmp = mount(ProposalGroup, { target: document.body, props });
  flushSync();
  document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
  flushSync();
  expect(props.entries[0].include).toBe(false);
  expect(button("Apply selected (1)")).toBeDefined();
  expect(warn.mock.calls.some(([m]) => String(m).includes("ownership_invalid_mutation"))).toBe(false);
});
