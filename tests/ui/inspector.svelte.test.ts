// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Inspector from "../../src/components/Inspector.svelte";
import { href } from "../../src/lib/router.svelte";
import { app } from "../../src/lib/state.svelte";
import type { Item } from "../../src/lib/scan/model";

const state: Item = {
  id: "state", kind: "mcp-state", name: "db", layer: "project-local", project: "/p", file: "/p/.mcp.json",
  value: { origin: "project", enabled: true }, readonly: false,
};
const definition: Item = { id: "def", kind: "mcp", name: "db", layer: "project-shared", project: "/p", file: "/p/.mcp.json", value: {}, readonly: false };

let cmp: ReturnType<typeof mount>;
afterEach(() => {
  unmount(cmp);
  document.body.innerHTML = "";
  app.items = [];
});

function definedIn(items: Item[]) {
  app.items = items;
  cmp = mount(Inspector, { target: document.body, props: { item: state, onedit: () => {} } });
  flushSync();
  return [...document.querySelectorAll("dt")].find((d) => d.textContent === "Defined in")?.nextElementSibling;
}

it("links a project's server state to the server definition", () => {
  const link = definedIn([state, definition])!.querySelector("a")!;
  expect(link.getAttribute("href")).toBe(href("home", definition.id));
  expect(link.textContent).toBe(definition.file);
});

it("has no definition link when the server is not defined in any tracked file", () => {
  expect(definedIn([state])).toBeUndefined();
});
