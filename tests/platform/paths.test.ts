import { expect, test } from "vitest";
import { migrateLegacyAppData, paths } from "../../src/lib/platform/paths";
import { createMemoryHost } from "../support/memory-host";

test("paths for macOS home", () => {
  expect(paths("/Users/exo")).toEqual({
    appData: "/Users/exo/Library/Application Support/ClaudeConfigKit",
    claudeDir: "/Users/exo/.claude",
    claudeJson: "/Users/exo/.claude.json",
    syncedPlugins: "/Users/exo/.claude/plugins/synced",
    desktopConfig: "/Users/exo/Library/Application Support/Claude/claude_desktop_config.json",
  });
});

test("migrateLegacyAppData", async () => {
  const old = "/Users/exo/Library/Application Support/ClaudeKit";
  const next = paths("/Users/exo").appData;
  const run = async (files: Record<string, string>, fail = false) => {
    const host = createMemoryHost(files);
    const calls: string[] = [];
    host.rename = async (a, b) => {
      if (fail) throw new Error("EPERM");
      calls.push(`mv ${a} ${b}`);
    };
    host.trash = async (p) => void calls.push(`trash ${p}`);
    await migrateLegacyAppData(host);
    return calls;
  };
  const mv = `mv ${old} ${next}`;
  expect(await run({ [`${old}/prefs.json`]: "{}" })).toEqual([mv]);
  expect(await run({ [`${old}/prefs.json`]: "{}", [`${next}/prefs.json`]: "{}" })).toEqual([]);
  expect(await run({ [`${old}/prefs.json`]: "{}", [`${next}/history/.keep`]: "" })).toEqual([`trash ${next}`, mv]);
  expect(await run({})).toEqual([]);
  await expect(run({ [`${old}/prefs.json`]: "{}" }, true)).rejects.toThrow("EPERM");
});
