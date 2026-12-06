import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { viteSingleFile } from "vite-plugin-singlefile";
import pkg from "./package.json" with { type: "json" };

// Claude takes the artifact title from the page's <title>, so a preview build must carry its own name there.
const appTitle = {
  name: "app-title",
  transformIndexHtml: (html: string) => html.replace("<title>ClaudeConfigKit</title>", `<title>${process.env.VITE_APP_NAME || "ClaudeConfigKit"}</title>`),
};

export default defineConfig({
  plugins: [svelte(), viteSingleFile(), appTitle],
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(pkg.version) },
});
