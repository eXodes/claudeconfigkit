import { afterEach, describe, expect, it } from "vitest";
import { createApp, type App } from "../../src/lib/state.svelte";
import { createMemoryHost } from "../support/memory-host";
import { fakeDesktop } from "../support/fake-desktop";
import { APP, homeFiles } from "../fixtures/home";
import { layerFile } from "../../src/lib/views/prefs";

const H = "/Users/exo";
const DATA = `${H}/Library/Application Support/ClaudeConfigKit`;
const LOG = `${DATA}/history/log.jsonl`;

const apps: App[] = [];
afterEach(() => apps.splice(0).forEach((a) => a.stop()));

async function ready(projects = [APP]) {
  const host = createMemoryHost({ ...homeFiles(), [`${DATA}/prefs.json`]: JSON.stringify({ projects }) });
  const a = createApp();
  apps.push(a);
  await a.boot(fakeDesktop(host).desktop);
  const log = () => (host.files.get(LOG) ?? "").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { source: string; prompt?: string });
  return { a, host, log };
}

describe("app writes for Ask and Preferences", () => {
  it("records a claude write with its prompt", async () => {
    const { a, host, log } = await ready();
    const f = `${H}/.claude/settings.json`;
    const r = await a.writeKey(f, ["model"], "opus", "sonnet", "claude", "use opus");
    expect(r.ok).toBe(true);
    expect(JSON.parse(host.files.get(f)!).model).toBe("opus");
    expect(log().at(-1)).toMatchObject({ source: "claude", prompt: "use opus" });
    expect(a.items.find((i) => i.file === f && i.name === "model")?.value).toBe("opus");
  });

  it("creates a missing project-local settings file from Preferences", async () => {
    const { a, host, log } = await ready();
    const f = layerFile(H, { layer: "project-local", project: APP });
    host.files.delete(f);
    const r = await a.writeKey(f, ["model"], "haiku", undefined, "preferences");
    expect(r.ok).toBe(true);
    expect(JSON.parse(host.files.get(f)!)).toEqual({ model: "haiku" });
    expect(log().at(-1)?.source).toBe("preferences");
  });

  it("setTreeWidth clamps, saves and does not rescan", async () => {
    const { a, host } = await ready();
    const items = a.items;
    await a.setTreeWidth(10);
    expect(JSON.parse(host.files.get(`${DATA}/prefs.json`)!).treeWidth).toBe(200);
    expect(a.prefs.treeWidth).toBe(200);
    expect(a.items).toBe(items);
  });

  it("setProjectOrder saves the new order and does not rescan", async () => {
    const other = `${H}/other`;
    const { a, host } = await ready([APP, other]);
    const items = a.items;
    await a.setProjectOrder([other, APP]);
    expect(JSON.parse(host.files.get(`${DATA}/prefs.json`)!).projects).toEqual([other, APP]);
    expect(a.prefs.projects).toEqual([other, APP]);
    expect(a.items).toBe(items);
  });

  it("setProjectOrder rejects a list that adds or drops a project", async () => {
    const other = `${H}/other`;
    const { a, host } = await ready([APP, other]);
    const before = host.files.get(`${DATA}/prefs.json`);
    await expect(a.setProjectOrder([APP])).rejects.toThrow("Project list changed");
    await expect(a.setProjectOrder([APP, `${H}/unknown`])).rejects.toThrow("Project list changed");
    expect(host.files.get(`${DATA}/prefs.json`)).toBe(before);
    expect(a.prefs.projects).toEqual([APP, other]);
  });

  it("updatePrefs saves app prefs, keeps tracking and reruns checks", async () => {
    const { a, host } = await ready();
    const checks = new Set(a.findings.map((f) => f.check));
    const off = [...checks][0];
    await a.updatePrefs({ ...a.prefs, disabledChecks: [off], driftMs: 5000, claude: { modelTier: "quick", effort: "low" } });
    const saved = JSON.parse(host.files.get(`${DATA}/prefs.json`)!);
    expect(saved).toMatchObject({ projects: [APP], driftMs: 5000, disabledChecks: [off], claude: { modelTier: "quick", effort: "low" } });
    expect(a.findings.some((f) => f.check === off)).toBe(false);
  });
});
