import { expect, it } from "vitest";
import { details } from "../../src/lib/views/details";
import type { Item } from "../../src/lib/scan/model";

const item = (o: Partial<Item> & Pick<Item, "kind" | "value">): Item =>
  ({ id: o.kind, name: "db", layer: "global", file: "/f", readonly: false, ...o });
const rows = (d: ReturnType<typeof details>) => Object.fromEntries(d.rows.map((r) => [r.label, r.text ?? r.links?.map((l) => l.itemId)]));

it("describes a server, naming env and headers without their values", () => {
  const d = details([], [], item({ kind: "mcp", value: { command: "npx", args: ["srv", "--api-key=abc12345"], env: { DB_URL: "s3cret" }, headers: { Authorization: "hush" } } }));
  expect(rows(d)).toMatchObject({ Type: "stdio", Env: "DB_URL", Headers: "Authorization" });
  expect(rows(d).Command).toContain("‹redacted›");
  expect(JSON.stringify(d)).not.toMatch(/s3cret|hush|abc12345/);
});

it("lists what a plugin ships for a state with no enabledPlugins entry", () => {
  const skill = item({ id: "s", kind: "skill", name: "lint", layer: "plugin", fromPlugin: "a@m", value: { frontmatter: {}, body: "" } });
  const state = item({ kind: "plugin-state", name: "a@m", layer: "project-local", project: "/p", value: { enabled: true } });
  const d = details([skill, state], [{ id: "a@m", source: "synced", enabled: true, version: "1.0.0", description: "Lints." }], state);
  expect(d.description).toBe("Lints.");
  expect(rows(d)).toEqual({ Version: "1.0.0", Skills: ["s"] });
});

it("describes a server state with its own project's definition", () => {
  const def = (project: string, url: string) =>
    item({ id: project, kind: "mcp", layer: "project-shared", project, file: `${project}/.mcp.json`, value: { url } });
  const state = item({ kind: "mcp-state", layer: "project-local", project: "/b", file: "/b/.mcp.json", value: { origin: "project", enabled: true } });
  expect(rows(details([def("/a", "https://a"), def("/b", "https://b"), state], [], state))).toEqual({ Type: "http", URL: "https://b" });
});

it("turns frontmatter into rows and leaves out hooks and servers", () => {
  const d = details([], [], item({ kind: "agent", value: { frontmatter: { name: "x", description: "Does x.", "allowed-tools": ["Read", "Bash"], hooks: "TOKEN=zzz", mcpServers: "k: zzz" }, body: "# Hi" } }));
  expect(d).toEqual({ description: "Does x.", rows: [{ label: "allowed-tools", text: "Read, Bash" }], body: "# Hi" });
});

it("describes a hook", () => {
  const d = details([], [], item({ kind: "hook", name: "PreToolUse:Bash", value: { matcher: "Bash", hooks: [{ type: "command", command: "lint.sh", timeout: 5 }] } }));
  expect(rows(d)).toEqual({ Event: "PreToolUse", Matcher: "Bash", Command: "lint.sh · timeout 5s" });
});

it("survives values of the wrong shape and has nothing for settings", () => {
  for (const kind of ["mcp", "hook", "skill", "extension", "setting"] as const)
    expect(details([], [], item({ kind, value: "oops" })).rows.filter((r) => r.label !== "Event")).toEqual([]);
  expect(details([], [], item({ kind: "mcp", value: { command: "x", args: "no" } })).rows.map((r) => r.label)).toEqual(["Type", "Command"]);
  expect(() => details([], [], item({ kind: "mcp", value: { command: "x", args: [{ toString: 1 }] } }))).not.toThrow();
  expect(details([], [], item({ kind: "memory", value: "# M" }))).toEqual({ rows: [], body: "# M" });
});

it("shows no document when the frontmatter did not parse, as the text still holds it", () => {
  const text = "---\nhooks:\n  env: s3cret\n";
  const d = details([], [], item({ kind: "agent", error: "invalid-frontmatter: unterminated frontmatter", value: { frontmatter: {}, body: text } }));
  expect(d).toEqual({ rows: [] });
});
