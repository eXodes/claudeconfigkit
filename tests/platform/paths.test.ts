import { expect, test } from "vitest";
import { migrateLegacyAppData, paths } from "../../src/lib/platform/paths";
import { createMemoryHost } from "../support/memory-host";

test("paths for macOS home", () => {
  expect(paths("/Users/exo")).toEqual({
    appData: "/Users/exo/Library/Application Support/ClaudeConfigKit",
    claudeDir: "/Users/exo/.claude",
    claudeJson: "/Users/exo/.claude.json",
    desktopConfig: "/Users/exo/Library/Application Support/Claude/claude_desktop_config.json",
  });
});

test("migrateLegacyAppData moves the old folder only when the new one is absent", async () => {
  const old = "/Users/exo/Library/Application Support/ClaudeKit";
  const next = paths("/Users/exo").appData;
  const run = async (files: Record<string, string>) => {
    const host = createMemoryHost(files);
    const renames: string[][] = [];
    host.rename = async (a, b) => void renames.push([a, b]);
    await migrateLegacyAppData(host);
    return renames;
  };
  expect(await run({ [`${old}/prefs.json`]: "{}" })).toEqual([[old, next]]);
  expect(await run({ [`${old}/prefs.json`]: "{}", [`${next}/prefs.json`]: "{}" })).toEqual([]);
  expect(await run({})).toEqual([]);
});
