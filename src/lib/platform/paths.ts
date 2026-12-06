import type { Host } from "./host";

export const paths = (home: string) => ({
  appData: `${home}/Library/Application Support/ClaudeConfigKit`,
  claudeDir: `${home}/.claude`,
  claudeJson: `${home}/.claude.json`,
  syncedPlugins: `${home}/.claude/plugins/synced`,
  desktopConfig: `${home}/Library/Application Support/Claude/claude_desktop_config.json`,
});

/**
 * Moves the pre-rename "ClaudeKit" data folder to the current one. A current folder that holds no
 * prefs or history (an earlier build created it empty) is trashed first so it cannot block the move.
 * Errors propagate: continuing would create a fresh folder and orphan the old data.
 */
export async function migrateLegacyAppData(host: Host): Promise<void> {
  const old = `${host.home}/Library/Application Support/ClaudeKit`;
  const next = paths(host.home).appData;
  if (!(await host.stat(old))?.isDir) return;
  if (await host.stat(next)) {
    const used = (await host.read(`${next}/prefs.json`)) !== null || (await host.read(`${next}/history/log.jsonl`)) !== null;
    if (used) return;
    await host.trash(next);
  }
  await host.rename(old, next);
}
