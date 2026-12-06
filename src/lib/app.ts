export const APP_NAME = import.meta.env.VITE_APP_NAME || "ClaudeConfigKit";
// Set from package.json at build time; undefined under vitest.
export const APP_VERSION: string | undefined = import.meta.env.VITE_APP_VERSION;
