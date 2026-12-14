// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import ProposalGroup from "../../src/components/ProposalGroup.svelte";
import type { ProposalEntry, Writer } from "../../src/lib/claude/apply";

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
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
  expect(document.body.textContent).toContain("More changes may still arrive.");

  props.live = false;
  flushSync();
  expect(button("Apply selected (2)").disabled).toBe(false);
  expect(button("Discard rest").disabled).toBe(false);
});
