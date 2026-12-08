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

it("shows an exec-form hook with its args, redacted", () => {
  const d = details([], [], item({ kind: "hook", name: "Stop", value: { hooks: [{ type: "command", command: "node", args: ["send.js", "--api-key=abc12345"], timeout: 5 }] } }));
  expect(rows(d).Command).toBe("node send.js --api-key=‹redacted› · timeout 5s");
});

it("names the server and tool of an MCP tool hook, never its input", () => {
  const d = details([], [], item({ kind: "hook", name: "Stop", value: { hooks: [{ type: "mcp_tool", server: "mem", tool: "save", input: { note: "s3cret" }, timeout: 5 }] } }));
  expect(rows(d)).toEqual({ Event: "Stop", "MCP tool": "mem · save · timeout 5s" });
  expect(JSON.stringify(d)).not.toContain("s3cret");
});

it("redacts frontmatter rows", () => {
  const d = details([], [], item({ kind: "skill", value: { frontmatter: { metadata: "token: abc12345" }, body: "" } }));
  expect(rows(d)).toHaveProperty("metadata");
  expect(JSON.stringify(d)).not.toContain("abc12345");
});

it("masks a frontmatter row by its key name, but not author or keywords", () => {
  const d = details([], [], item({ kind: "skill", value: { frontmatter: { apiKey: "opaque1", secrets: ["opaque2"], author: "Jane", keywords: ["pdf"] }, body: "" } }));
  expect(rows(d)).toEqual({ apiKey: "‹redacted›", secrets: "‹redacted›", author: "Jane", keywords: "pdf" });
});

it("takes an extension's version from the manifest, else from the value", () => {
  const version = (value: unknown) => rows(details([], [], item({ kind: "extension", value }))).Version;
  expect(version({ version: "1.0.0", manifest: { version: "2.0.0" } })).toBe("2.0.0");
  expect(version({ version: "1.0.0", manifest: {} })).toBe("1.0.0");
});

it("redacts a server URL's key", () => {
  const d = details([], [], item({ kind: "mcp", value: { url: "https://x.test/mcp?api_key=abc12345" } }));
  expect(rows(d).URL).toContain("‹redacted›");
  expect(JSON.stringify(d)).not.toContain("abc12345");
});
