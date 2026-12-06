import type { Host } from "./host";

export const paths = (home: string) => ({
  appData: `${home}/Library/Application Support/ClaudeConfigKit`,
  claudeDir: `${home}/.claude`,
  claudeJson: `${home}/.claude.json`,
  desktopConfig: `${home}/Library/Application Support/Claude/claude_desktop_config.json`,
});

/** Moves the pre-rename "ClaudeKit" data folder to the current one, if only the old exists. */
export async function migrateLegacyAppData(host: Host): Promise<void> {
  const old = `${host.home}/Library/Application Support/ClaudeKit`;
  const next = paths(host.home).appData;
  if ((await host.stat(old))?.isDir && !(await host.stat(next))) await host.rename(old, next);
}
