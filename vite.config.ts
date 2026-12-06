import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { viteSingleFile } from "vite-plugin-singlefile";
import pkg from "./package.json" with { type: "json" };

export default defineConfig({
  plugins: [svelte(), viteSingleFile()],
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(pkg.version) },
});
