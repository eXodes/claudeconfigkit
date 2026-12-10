// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import ClaudeSettings from "../../src/components/ClaudeSettings.svelte";
import Preferences from "../../src/pages/Preferences.svelte";
import { go } from "../../src/lib/router.svelte";
import { app, createApp, type App } from "../../src/lib/state.svelte";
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

describe("Preferences page", () => {
  let cmp: ReturnType<typeof mount> | undefined;
  afterEach(() => {
    if (cmp) unmount(cmp);
    cmp = undefined;
    document.body.innerHTML = "";
    app.stop();
  });

  async function boot(extra: Record<string, string> = {}, projects = [APP]) {
    const host = createMemoryHost({ ...homeFiles(), ...extra, [`${DATA}/prefs.json`]: JSON.stringify({ projects }) });
    app.store = undefined as never; // boot keeps the first host while a store exists
    await app.boot(fakeDesktop(host).desktop);
  }
  const over = JSON.stringify({ model: "opus" });
  const mountSettings = () => {
    cmp = mount(ClaudeSettings, { target: document.body });
    flushSync();
  };

  it("overridden by shows one layer pill per beating layer", async () => {
    await boot({ [`${APP}/.claude/settings.json`]: over, [`${APP}/.claude/settings.local.json`]: over });
    mountSettings();
    const note = [...document.querySelectorAll(".notes")].find((n) => n.textContent?.includes("Overridden by"))!;
    const pills = note.querySelectorAll(".layer-pill");
    expect(pills).toHaveLength(2);
    pills.forEach((p) => expect(p.querySelector("[role=img]") ?? p.querySelector("[aria-hidden=true]")).not.toBeNull());
    expect([...pills].map((p) => p.textContent?.trim())).toEqual(["app (local)", "app (shared)"]);
    expect(document.querySelector(".badge.warn")?.textContent ?? "").not.toContain("Overridden by");
  });

  it("write target shows its layer mark", async () => {
    await boot();
    mountSettings();
    const row = document.querySelector("#write-target")!.closest(".field")!;
    expect(row.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Global");
  });

  it("two projects with the same folder name both show their pill", async () => {
    const a = `${H}/one/app`;
    const b = `${H}/two/app`;
    await boot({ [`${a}/.claude/settings.local.json`]: over, [`${b}/.claude/settings.local.json`]: over }, [a, b]);
    mountSettings();
    const note = [...document.querySelectorAll(".notes")].find((n) => n.textContent?.includes("Overridden by"))!;
    expect([...note.querySelectorAll(".layer-pill")].map((p) => p.textContent?.trim())).toEqual(["app (local)", "app (local)"]);
  });

  it("the global agent mark is decorative so the label name is not repeated", async () => {
    await boot();
    mountSettings();
    const label = [...document.querySelectorAll("fieldset label")].find((l) => l.textContent?.includes("reviewer"))!;
    expect(label.querySelector("[role=img]")).toBeNull();
    expect(label.textContent).toContain("Global");
  });

  it("unsaved App tab edits survive a tab switch", async () => {
    await boot();
    go("preferences", "app");
    cmp = mount(Preferences, { target: document.body });
    flushSync();
    const input = document.querySelector<HTMLInputElement>("#app-drift")!;
    input.value = "9";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();
    go("preferences", "claude");
    flushSync();
    go("preferences", "app");
    flushSync();
    expect(document.querySelector<HTMLInputElement>("#app-drift")!.value).toBe("9");
  });

  it("All settings opens, closes and survives a double click", async () => {
    await boot();
    mountSettings();
    const details = document.querySelector("details")!;
    const summary = details.querySelector("summary")!;
    const content = () => details.querySelector(".filter");
    // happy-dom toggles <details> before the delegated handler can cancel the click; browsers do not.
    summary.addEventListener("click", (e) => e.preventDefault());
    const click = () => (summary.click(), flushSync());
    expect(details.open).toBe(false);
    expect(content()).toBeNull();
    click();
    expect(details.open).toBe(true);
    expect(content()).not.toBeNull();
    click();
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    expect(content()).toBeNull();
    expect(details.open).toBe(false);
    click();
    click();
    click();
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    expect(details.open).toBe(true);
    expect(content()).not.toBeNull();
  });
});
