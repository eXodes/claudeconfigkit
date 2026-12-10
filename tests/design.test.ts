import { existsSync, readdirSync, readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";

/** Custom properties derived in CSS, which the design tokens do not carry. */
const EXEMPT = ["--primary-hover", "--err-bg", "--warn-bg", "--ok-bg", "--ring", "--ring-inset", "--inset", "--shadow-sm", "--shadow-md", "--shadow-lg"];

type Props = Record<string, string>;

let appCss = "";
const front: Props = {};
const css: { light: Props; dark: Props } = { light: {}, dark: {} };
const tokens: { light: Props; dark: Props } = { light: {}, dark: {} };

/** Flattens the YAML front matter to dotted paths; handles nested maps with scalar values only. */
const walk = (doc: string) => {
  const stack: [number, string][] = [];
  for (const line of doc.split("---\n")[1].split("\n")) {
    const m = line.match(/^( *)([^#:][^:]*):\s*(.*)$/);
    if (!m) continue;
    const [, indent, key, value] = m;
    while (stack.length && stack.at(-1)![0] >= indent.length) stack.pop();
    stack.push([indent.length, key.replace(/"/g, "")]);
    if (value) front[stack.map(([, k]) => k).join(".")] = value.replace(/^"(.*)"$/, "$1");
  }
};

const cssName = (path: string): string | undefined => {
  const [group, a, b] = path.split(".");
  if (group === "colors") return a === "light" || a === "dark" ? `--${b}` : `--${a}-${b}`;
  if (group === "typography" && (a === "mono" || a === "serif")) return b === "fontFamily" ? `--${a}` : undefined;
  if (group === "typography") return b === "fontSize" ? `--t-${a}` : undefined;
  if (group === "rounded") return `--r-${a}`;
  if (group === "spacing" && a === "layout") return b ? `--${b}` : undefined;
  if (group === "spacing") return `--${a}`;
  if (group === "motion" && b === "duration") return `--dur-${a}`;
  if (path === "motion.base.timingFunction") return "--ease-out";
  if (path === "motion.slow.timingFunction") return "--ease-emph";
};

const declarations = (block: string): Props =>
  Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.replace(/\s+/g, " ").trim()]));

beforeAll(() => {
  appCss = readFileSync("src/app.css", "utf8");
  const bare = appCss.replace(/\/\*[\s\S]*?\*\//g, "");
  css.light = declarations(bare.match(/:root\s*{([^}]*)}/)?.[1] ?? "");
  css.dark = declarations(bare.match(/prefers-color-scheme: dark\)\s*{\s*:root:not\(:has\(\.landing\)\)\s*{([^}]*)}/)?.[1] ?? "");

  walk(readFileSync("DESIGN.md", "utf8"));
  for (const [path, value] of Object.entries(front)) {
    const name = path.startsWith("components.") ? undefined : cssName(path);
    if (!name) continue;
    const scheme = path.startsWith("colors.dark.") ? "dark" : "light";
    tokens[scheme][name] = value.replace(/\{([^}]+)\}/g, (_, ref: string) => `var(${cssName(ref)})`);
  }
});

test("front matter tokens match app.css", () => {
  expect(css.light).toEqual(expect.objectContaining(tokens.light));
  expect(css.dark).toEqual(expect.objectContaining(tokens.dark));
  expect(front["motion.fast.timingFunction"]).toBe(front["motion.base.timingFunction"]);
});

test("app.css has no token DESIGN.md lacks", () => {
  for (const scheme of ["light", "dark"] as const) {
    const names = Object.keys(css[scheme]);
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => !(n in tokens[scheme]) && !EXEMPT.includes(n))).toEqual([]);
  }
});

test("component references resolve", () => {
  const refs = Object.entries(front)
    .filter(([path]) => path.startsWith("components."))
    .flatMap(([, value]) => [...value.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]));
  const paths = Object.keys(front).filter((p) => !p.startsWith("components."));
  expect(refs.length).toBeGreaterThan(0);
  // A reference may name one value or a whole group such as a typography level.
  expect(refs.filter((ref) => !paths.some((p) => p === ref || p.startsWith(`${ref}.`)))).toEqual([]);
});

test("native elements are restyled", () => {
  expect(appCss).toMatch(/appearance:\s*none/);
  expect(appCss).toMatch(/(^|\n)select\s*\{[^}]*appearance:\s*none/);
  for (const part of [
    'input[type="checkbox"]',
    "::details-content",
    "overflow-clip-margin: 4px",
    "::backdrop",
    "@starting-style",
    "data:image/svg+xml",
    "scrollbar-color",
    "::selection",
  ])
    expect(appCss).toContain(part);
});

test("checkboxes and radios keep the platform control in forced colours", () => {
  expect(appCss).toMatch(/forced-colors: active\)[^@]*appearance:\s*auto/);
});

test("the scrollbar thumb and a focused invalid field stay visible", () => {
  expect(appCss).toMatch(/scrollbar-color:\s*var\(--text-3\) transparent/);
  expect(appCss).toMatch(/\[aria-invalid="true"\]:focus-visible\s*\{[^}]*outline-color:\s*var\(--err\)/);
});

test("a control scrolled into view by focus keeps room for its ring", () => {
  expect(appCss).toMatch(/:where\([^)]*button[^)]*\)\s*\{\s*scroll-margin:\s*var\(--s2\)/);
});

test("the landing page is excluded from dark mode", () => {
  expect(appCss).toContain(":root:not(:has(.landing))");
  expect(readFileSync("src/pages/Landing.svelte", "utf8")).toContain('<main class="landing">');
});

test("the landing page keeps clear of global form classes and fits a 320px phone", () => {
  const landing = readFileSync("src/pages/Landing.svelte", "utf8");
  expect(landing).toMatch(/\.hero\s*\{[^}]*font-size: clamp\(/);
  expect(landing).not.toMatch(/class="[^"]*\bfield\b/);
  expect(landing).toMatch(/@media \(max-width: 28rem\)\s*\{\s*\.preview\s*\{\s*grid-template-columns: 1fr;[^}]*\}\s*\.side\s*\{\s*display: none;/);
});

test("the README shows the screenshot", () => {
  expect(readFileSync("README.md", "utf8")).toContain("](docs/screenshot.png)");
  expect(existsSync("docs/screenshot.png")).toBe(true);
});

test("every focusable element shares one ring, and no component draws its own", () => {
  expect(appCss).toMatch(/\n:focus-visible\s*\{\s*outline: 1px solid var\(--accent\);\s*outline-offset: 0;[^}]*box-shadow: var\(--ring\) !important;/);
  for (const file of readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".svelte"))) {
    // a forced-colours outline marks state, not focus
    const css = readFileSync(`src/${file}`, "utf8").replace(/@media \(forced-colors: active\)\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, "");
    expect(css, file).not.toMatch(/outline-offset:\s*-?2px/);
    if (!file.endsWith("Map.svelte")) expect(css, file).not.toMatch(/outline(-color)?:\s*(none|var\(--accent)/);
  }
});

test("neighbours leave the focus ring whole", () => {
  expect(readFileSync("src/components/Sidebar.svelte", "utf8")).toMatch(/a:focus-visible\s*\{\s*position: relative;\s*z-index: 1;/);
});

test("the map viewport leaves the focus ring whole", () => {
  const map = readFileSync("src/pages/Map.svelte", "utf8");
  expect(map).toMatch(/\.box\s*\{[^}]*padding: var\(--s1\)/);
  expect(map).toMatch(/svg\s*\{[^}]*overflow: visible/);
});

test("a hidden project row is dimmed without fading its suggestion list", () => {
  expect(readFileSync("src/components/AppPrefs.svelte", "utf8")).not.toMatch(/\n  \.dim\s*\{/);
});

test("the progress bar is themed", () => {
  expect(appCss).toMatch(/(^|\n)progress\s*\{[^}]*appearance:\s*none/);
  expect(appCss).toContain("::-webkit-progress-value");
});

test("diff lines scroll by default with a full-width highlight, and wrap only on request", () => {
  const diff = readFileSync("src/components/DiffView.svelte", "utf8");
  expect(diff).toContain("class:wrap={app.prefs.wrapDiff}");
  expect(diff).toMatch(/code\s*\{[^}]*width: max-content;[^}]*min-width: 100%;/);
  expect(diff).toMatch(/\n  span\s*\{[^}]*white-space: pre;/);
  expect(diff).toMatch(/\.wrap span\s*\{[^}]*white-space: pre-wrap;[^}]*overflow-wrap: anywhere;/);
  for (const f of ["components/ProposalCard", "components/ProposalGroup", "components/QuickChange"])
    expect(readFileSync(`src/${f}.svelte`, "utf8"), f).toContain("grid-template-columns: minmax(0, 1fr);");
});

test("a long unbroken word in an answer wraps inside the page", () => {
  const ask = readFileSync("src/pages/Ask.svelte", "utf8");
  expect(ask).toMatch(/\.answer\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);[^}]*overflow-wrap: anywhere;/);
});

const LAYERS = ["managed", "desktop", "global", "project", "local", "plugin", "claude-ai"].map((n) => `--layer-${n}`);

const rgb = (hex: string) => {
  const full = hex.length === 4 ? "#" + [...hex.slice(1)].map((c) => c + c).join("") : hex;
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16));
};
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** A token's hex in a scheme; the dark block inherits what it does not redefine from `:root`. */
const hex = (scheme: "light" | "dark", name: string): string => {
  const v = tokens[scheme][name] ?? tokens.light[name];
  const ref = v?.match(/^var\((--[\w-]+)\)$/);
  return ref ? hex(scheme, ref[1]) : v;
};
const SCHEMES = ["light", "dark"] as const;

test("the warm palette and the terracotta accent are in place", () => {
  for (const step of ["100", "200", "400", "500", "600", "700"]) expect(appCss).toContain(`--accent-${step}:`);
  expect(front["colors.light.accent"]).toBe("{colors.accent.500}");
  expect(front["colors.dark.accent"]).toBe("{colors.accent.400}");
  expect(css.light).toMatchObject({ "--grey-50": "#faf9f5", "--bg": "var(--grey-50)", "--sel": "var(--accent-100)", "--sel-text": "var(--accent-700)" });
  const sources = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(svelte|css)$/.test(f));
  for (const file of sources) expect(readFileSync(`src/${file}`, "utf8"), file).not.toContain("--focus");
  expect(Object.keys(front).filter((p) => p.endsWith(".focus"))).toEqual([]);
});

test("layer icons meet 3:1 on their tint", () => {
  for (const scheme of SCHEMES)
    for (const name of LAYERS) {
      expect(tokens[scheme][name], `${scheme} ${name}`).toMatch(/^#[0-9a-f]{6}$/i);
      const hue = rgb(tokens[scheme][name]);
      for (const base of ["--panel", "--bg"]) {
        const under = rgb(hex(scheme, base));
        const tint = hue.map((v, i) => v * 0.14 + under[i] * 0.86);
        expect(contrast(hue, tint), `${scheme} ${name} on ${base}`).toBeGreaterThanOrEqual(3);
        const band = hue.map((v, i) => v * 0.32 + under[i] * 0.68);
        expect(contrast(hue, band), `${scheme} ${name} band on ${base}`).toBeGreaterThanOrEqual(3);
      }
      // the Effective detail gutter mark has no fill of its own and sits on the line's 18% tint over bg
      const bg = rgb(hex(scheme, "--bg"));
      expect(contrast(hue, hue.map((v, i) => v * 0.18 + bg[i] * 0.82)), `${scheme} ${name} on a detail line`).toBeGreaterThanOrEqual(3);
      for (const state of ["--err", "--warn", "--ok"]) expect(tokens[scheme][name].toLowerCase()).not.toBe(hex(scheme, state).toLowerCase());
    }
});

test("text on a winner tint meets AA", () => {
  for (const scheme of SCHEMES)
    for (const name of LAYERS) {
      const hue = rgb(hex(scheme, name));
      for (const base of ["--bg", "--panel"]) {
        const under = rgb(hex(scheme, base));
        const tint = hue.map((v, i) => v * 0.18 + under[i] * 0.82);
        expect(contrast(rgb(hex(scheme, "--text")), tint), `${scheme} ${name} on ${base}`).toBeGreaterThanOrEqual(4.5);
      }
    }
});

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

/** sRGB to CIE Lab (D65), so a distance tracks how far apart two colours look. */
const lab = (c: number[]) => {
  const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const xyz = [
    (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047,
    0.2126 * r + 0.7152 * g + 0.0722 * b,
    (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883,
  ];
  const [fx, fy, fz] = xyz.map((t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116));
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
};

// 19 sits just under the closest pair today, so a hue nudged toward a status or another layer fails here first.
test("each layer hue is at least 19 apart in CIE76 from the other layers, the status colours and the accent", () => {
  const accent = { light: "--accent-600", dark: "--accent-400" };
  for (const scheme of SCHEMES) {
    const names = [...LAYERS, "--err", "--warn", "--ok", accent[scheme]];
    // status against accent is out of scope here: only pairs with a layer hue in them
    for (const [i, a] of LAYERS.entries())
      for (const b of names.slice(i + 1))
        expect(distance(lab(rgb(hex(scheme, a))), lab(rgb(hex(scheme, b)))), `${scheme} ${a} ${b}`).toBeGreaterThanOrEqual(19);
  }
});

// 60 is most of the 69 that separates warn from err, so local reads as a third colour, not a shade of the accent or a status.
test("local is at least 60 apart in RGB from the accent, warn and err", () => {
  const against = { light: ["--accent-600", "--warn", "--err"], dark: ["--accent", "--warn", "--err"] };
  for (const scheme of SCHEMES) {
    const local = rgb(hex(scheme, "--layer-local"));
    for (const other of against[scheme]) expect(distance(local, rgb(hex(scheme, other))), `${scheme} ${other}`).toBeGreaterThanOrEqual(60);
  }
});

test("a selected row stands apart from a hovered one and keeps AA text", () => {
  for (const scheme of SCHEMES) {
    const t = { ...tokens.light, ...tokens[scheme] };
    const hover = t["--hover"].match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/);
    expect(hover, `${scheme} --hover`).not.toBeNull();
    const alpha = Number(hover![4]);
    const bg = rgb(hex(scheme, "--bg"));
    const hovered = bg.map((v, i) => Number(hover![i + 1]) * alpha + v * (1 - alpha));
    const sel = rgb(hex(scheme, "--sel"));
    expect(distance(sel, hovered), scheme).toBeGreaterThanOrEqual(12);
    expect(contrast(rgb(hex(scheme, "--sel-text")), sel), scheme).toBeGreaterThanOrEqual(4.5);
  }
});

test("primary text and every text token meet AA", () => {
  for (const scheme of SCHEMES) {
    expect(contrast(rgb(hex(scheme, "--on-primary")), rgb(hex(scheme, "--primary"))), `${scheme} primary`).toBeGreaterThanOrEqual(4.5);
    // --sel is not a surface here: only --sel-text sits on it, which the selection test measures,
    // and every selected surface rebinds --text-2 and --text-3 to it (next test).
    for (const text of ["--text", "--text-2", "--text-3", "--link"])
      for (const base of ["--bg", "--panel", "--side"])
        expect(contrast(rgb(hex(scheme, text)), rgb(hex(scheme, base))), `${scheme} ${text} on ${base}`).toBeGreaterThanOrEqual(4.5);
  }
});

test("secondary text inside a selected surface takes the selected text colour", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".svelte"));
  let surfaces = 0;
  for (const file of files) {
    const style = readFileSync(`src/${file}`, "utf8").split("<style>")[1]?.replace(/\/\*[\s\S]*?\*\//g, "") ?? "";
    const rules = [...style.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sels: sel.split(",").map((s) => s.trim()), body }));
    const rebinds = rules.filter((r) => /--text-2:\s*var\(--sel-text\)/.test(r.body) && /--text-3:\s*var\(--sel-text\)/.test(r.body)).flatMap((r) => r.sels);
    for (const rule of rules.filter((r) => /(background|fill):\s*var\(--sel\)/.test(r.body))) {
      expect(rule.body, file).not.toMatch(/(^|[^-])color:\s*var\(--text-[23]\)/);
      // An SVG rect paints the fill, but its text siblings live in the parent group.
      for (const sel of rule.sels.map((s) => s.replace(/ rect$/, ""))) {
        surfaces++;
        expect(rebinds, `${file} ${sel}`).toContain(sel);
      }
    }
  }
  expect(surfaces).toBeGreaterThan(0);
});

test("layout sizes are tokens, not literals", () => {
  expect(css.light).toMatchObject({ "--side-w": "200px", "--bar-h": "36px", "--row-h": "28px", "--inspector-min": "260px" });
  for (const f of ["App", "components/Sidebar", "components/Tree", "components/Editor"]) {
    const src = readFileSync(`src/${f}.svelte`, "utf8");
    expect(src, f).not.toMatch(/grid-template-columns:\s*200px/);
    expect(src, f).not.toMatch(/height:\s*(36|28)px/);
    expect(src, f).not.toMatch(/font(-size)?:\s*\d+px/);
  }
  expect(appCss).toMatch(/\.badge\s*\{[^}]*border-radius: var\(--r-full\)/);
  expect(readFileSync("src/pages/Home.svelte", "utf8")).toMatch(/grid-template-columns:[^;]*minmax\(var\(--inspector-min\), 1fr\)/);
});

test("a disabled primary button is neutral, not a faded fill", () => {
  const rule = appCss.match(/button\.primary:disabled\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(rule).toMatch(/background:/);
  expect(rule).not.toMatch(/var\(--primary\)/);
  expect(rule).toMatch(/color: var\(--text-3\)/);
  // without these it reads as an enabled plain button
  expect(rule).toMatch(/border-style: dashed/);
  expect(rule).toMatch(/box-shadow: none/);
  const bg = rule.match(/background:\s*var\((--[\w-]+)\)/)?.[1] ?? "";
  expect(["--panel", "--bg", "--side"], "solid surface token").toContain(bg);
  for (const scheme of SCHEMES) expect(contrast(rgb(hex(scheme, "--text-3")), rgb(hex(scheme, bg))), scheme).toBeGreaterThanOrEqual(4.5);
});

test("DESIGN.md opens with the brief and the five principles", () => {
  const doc = readFileSync("DESIGN.md", "utf8");
  const overview = doc.match(/\n## Overview\n([\s\S]*?)\n## /)?.[1] ?? "";
  expect(overview).toContain("Stratified and quiet");
  expect(overview).toContain("Chrome recedes; the config is the content.");
  for (const name of ["Layers are the story", "Work over chrome", "Structure felt, not seen", "Text is the interface", "The winner is tinted"])
    expect(overview).toContain(name);
});

test("DESIGN.md describes serif titles and layer icons on the warm palette", () => {
  const doc = readFileSync("DESIGN.md", "utf8");
  expect(doc).toContain("--serif");
  expect(doc).toMatch(/[Ss]entence case/);
  for (const icon of ["shield", "monitor", "globe", "folder", "folder-dashed", "plug", "cloud"]) expect(doc).toContain(`\`${icon}\``);
  expect(doc).toContain("Winner treatment");
  const colors = doc.match(/\n## Colors\n([\s\S]*?)\n## /)?.[1] ?? "";
  expect(colors).toContain("terracotta");
  expect(colors).toContain("--accent");
  for (const gone of [/no accent/i, /\bchalk\b/i, /\bcool\b/i, /\bink\b/i, /--focus/]) expect(doc).not.toMatch(gone);
});

test("DESIGN.md Motion names the easing the progress fill really uses", () => {
  const [, dur, ease] = appCss.match(/::-webkit-progress-value\s*\{[^}]*transition:\s*inline-size var\((--dur-\w+)\) var\((--ease-\w+)\)/) ?? [];
  expect(ease).toBeDefined();
  const motion = readFileSync("DESIGN.md", "utf8").match(/\n## Motion\n([\s\S]*?)\n## /)?.[1] ?? "";
  const lines = motion.split("\n").filter((l) => /progress/i.test(l));
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) {
    expect(line).toContain(ease);
    expect(line).toContain(dur.replace("--dur-", ""));
    for (const other of ["--ease-out", "--ease-emph"].filter((e) => e !== ease)) expect(line).not.toContain(other);
  }
});

test("the behaviour doc covers the Inspector Layers section and the Effective cell states", () => {
  const doc = readFileSync("docs/ui-behaviour.md", "utf8");
  const layers = doc.match(/\n### Layers\n([\s\S]*?)\n##/)?.[1] ?? "";
  for (const word of ["applies", "not set", "Managed", "Desktop"]) expect(layers, word).toContain(word);
  const cells = doc.match(/\n## Effective\n([\s\S]*?)(\n## |$)/)?.[1] ?? "";
  for (const word of ["applies", "beaten", "neutral"]) expect(cells, word).toContain(word);
});

test("DESIGN.md keeps visual rules and points to the behaviour doc", () => {
  const doc = readFileSync("DESIGN.md", "utf8");
  expect(doc).toContain("`@docs/ui-behaviour.md`");
  expect(existsSync("docs/ui-behaviour.md")).toBe(true);
  expect(doc).toContain("Layer mark");
  expect(doc).toContain("Icons");
  for (const moved of ["Tree row:", "State toggle:", "Expandable table row:"]) expect(doc).not.toContain(moved);
});

test("idle sidebar icons are fainter than the label", () => {
  const src = readFileSync("src/components/Sidebar.svelte", "utf8");
  expect(src).toMatch(/a:not\(\.active\) :global\(svg\)\s*\{[^}]*color: var\(--text-3\)/);
});

test("page title and Inspector item name use the serif, and no label is uppercase", () => {
  expect(appCss).toMatch(/--serif: ui-serif, "New York", Georgia, serif;/);
  const title = appCss.match(/\.page-head h1\s*{([^}]*)}/)?.[1] ?? "";
  expect(title).toContain("font-family: var(--serif)");
  expect(title).toContain("letter-spacing: -0.01em");
  const inspector = readFileSync("src/components/Inspector.svelte", "utf8").match(/\n\s*h2\s*{([^}]*)}/)?.[1] ?? "";
  expect(inspector).toContain("font-family: var(--serif)");
  expect(inspector).toContain("letter-spacing: -0.01em");
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(svelte|css)$/.test(f));
  for (const file of files) expect(readFileSync(`src/${file}`, "utf8").replace(/\n  \.grp \{[^}]*\}/, ""), file).not.toMatch(/text-transform:\s*uppercase/);
});

/** Bodies of the Inspector rules whose selector passes `match`; throws when none does, so an assertion cannot pass on nothing. */
const inspectorRules = (match: (selector: string) => boolean, label: string) => {
  const src = readFileSync("src/components/Inspector.svelte", "utf8");
  const style = src.split("<style>")[1]?.replace(/\/\*[\s\S]*?\*\//g, "") ?? "";
  const bodies = [...style.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.split(",").some((x) => match(x.trim()))).map(([, , body]) => body);
  if (!bodies.length) throw new Error(`no Inspector rule matches ${label}`);
  return bodies.join("\n");
};
const inspectorRule = (sel: string) => inspectorRules((s) => s === sel, sel);

test("the Inspector lists the layers with the winner filled", () => {
  const markup = readFileSync("src/components/Inspector.svelte", "utf8").split("<style>")[0];
  expect(markup).toContain("layerRows(");
  expect(markup).toContain(">Layers<");
  expect(markup).toContain("applies");
  expect(markup).toMatch(/<li class=\{row\.state\}/);
  for (const sel of ["li.applies", "li.beaten .val", "li.neutral .val", "li.unset .val"]) expect(inspectorRule(sel), sel).not.toBe("");
  const applies = inspectorRule("li.applies");
  expect(applies).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--hue\) 18%,\s*var\(--bg\)\)/);
  expect(applies).not.toContain("--on-layer");
  expect(applies).not.toMatch(/var\(--text-[23]\)/);
  const baseStyle = readFileSync("src/components/Inspector.svelte", "utf8").split("<style>")[1].replace(/@media \(forced-colors: active\)\s*\{[\s\S]*?\n  \}/, "");
  expect(baseStyle.match(/li\.applies\s*\{([^}]*)\}/)?.[1]).not.toMatch(/outline/);
  expect(inspectorRule("li.applies .band")).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--hue\) 32%,\s*var\(--bg\)\)/);
  expect(inspectorRule("li.beaten .val")).toContain("text-decoration: line-through");
  const base = inspectorRule("li");
  expect(base).not.toMatch(/background/);
  expect(base).toMatch(/box-shadow:[^;]*var\(--line\)/);
  expect(inspectorRules((s) => /^li\.beaten(\s|$)/.test(s), "beaten").replace(/text-decoration:[^;]*;/, "")).not.toMatch(/background|--hue/);
  expect(inspectorRule("li.neutral .val")).not.toContain("line-through");
  expect(inspectorRule("li.unset .val")).toMatch(/font-style:\s*italic/);
});

const effectiveSrc = readFileSync("src/pages/Effective.svelte", "utf8");
const effectiveRules = (match: (selector: string) => boolean, label: string) => {
  const style = effectiveSrc.split("<style>")[1]?.replace(/\/\*[\s\S]*?\*\//g, "") ?? "";
  const bodies = [...style.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.split(",").some((x) => match(x.trim()))).map(([, , body]) => body);
  if (!bodies.length) throw new Error(`no Effective rule matches ${label}`);
  return bodies.join("\n");
};
const effectiveRule = (sel: string) => effectiveRules((s) => s === sel, sel);

test("the Effective table tints winners and hollows the beaten cells", () => {
  const markup = effectiveSrc.split("<style>")[0];
  expect(markup).toContain("cellState(");
  expect(markup).toContain("layerMark(col).token");
  expect(markup).toMatch(/<td class=\{state\}/);
  expect(markup).not.toMatch(/class:winner|class:loser/);
  expect(markup).toContain(", overridden");
  expect(markup).toContain('aria-label="{r.key} in {LABELS[col]}');
  expect(markup).toMatch(/<span class="dash" aria-hidden="true">/);
  for (const sel of ["td.applies", "td.applies a", "td.beaten a", "td.neutral a", ".dash"]) expect(effectiveRule(sel), sel).not.toBe("");
  const applies = effectiveRule("td.applies");
  expect(applies).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--hue\) 18%,\s*var\(--bg\)\)/);
  expect(applies).not.toContain("--on-layer");
  expect(effectiveRule("td.applies a")).toMatch(/text-decoration:\s*underline/);
  expect(effectiveRule("td.applies a")).toMatch(/font-weight:\s*600/);
  expect(effectiveSrc.split("<style>")[1]).not.toContain("td.applies a:focus-visible");
  expect(effectiveRules((s) => /^td\.applies(\s|$)/.test(s), "applies")).not.toMatch(/var\(--text-[23]\)|muted/);
  expect(effectiveRule("td.beaten a")).toContain("text-decoration: line-through");
  expect(effectiveRules((s) => /^td\.beaten(\s|$)/.test(s), "beaten").replace(/text-decoration:[^;]*;/g, "")).not.toMatch(/background|--hue/);
  expect(effectiveRule("td.beaten")).toMatch(/box-shadow:[^;]*var\(--line\)/);
  expect(effectiveRule("td.neutral a")).not.toContain("line-through");
  expect(effectiveRule("td.neutral")).toMatch(/box-shadow:[^;]*var\(--line\)/);
});

test("the Landing sample uses the same winner tint", () => {
  const style = readFileSync("src/pages/Landing.svelte", "utf8").split("<style>")[1];
  expect(style.match(/\.layer\.applies\s*\{([^}]*)\}/)?.[1]).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--hue\) 18%,\s*var\(--bg\)\)/);
});

test("--on-layer is gone", () => {
  expect(appCss).not.toContain("on-layer");
  expect(readFileSync("DESIGN.md", "utf8")).not.toContain("on-layer");
  for (const f of readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(svelte|css|ts)$/.test(f)))
    expect(readFileSync(`src/${f}`, "utf8"), f).not.toContain("on-layer");
});

/** The rule body for `sel` inside a component's forced-colours block; throws when the block or the selector is missing. */
const forcedRule = (file: string, sel: string) => {
  const style = readFileSync(file, "utf8").split("<style>")[1]?.replace(/\/\*[\s\S]*?\*\//g, "") ?? "";
  const block = style.match(/@media \(forced-colors: active\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/)?.[1];
  if (block === undefined) throw new Error(`no forced-colors block in ${file}`);
  const body = [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.split(",").some((x) => x.trim() === sel))?.[2];
  if (body === undefined) throw new Error(`no forced-colors rule for ${sel} in ${file}`);
  return body;
};

test("an applying layer row and Effective cell keep an outline in forced colours", () => {
  for (const [file, sel] of [["src/components/Inspector.svelte", "li.applies"], ["src/pages/Effective.svelte", "td.applies"]]) {
    const body = forcedRule(file, sel);
    expect(body, file).toMatch(/outline:\s*2px solid CanvasText/);
    expect(body, file).toMatch(/outline-offset:\s*-2px/);
  }
});

test("the Effective detail row shows owned lines in one block and slides with dur", () => {
  const [markup, style] = effectiveSrc.split("<style>");
  expect(markup).toContain('transition:slide={{ duration: dur("base") }}');
  expect(markup).toMatch(/import \{[^}]*\bslide\b[^}]*\} from "svelte\/transition"/);
  expect(markup).toMatch(/import \{[^}]*\bdur\b[^}]*\} from "\.\.\/lib\/motion"/);
  const detail = markup.split("{#if open.has(r.key)}")[1] ?? "";
  expect(detail).toContain("ownedLines(");
  expect(detail).toContain("<LayerMark");
  expect(detail).not.toContain("{@html");
  expect(effectiveRule(".panel")).toMatch(/padding:\s*var\(--s2\) 0;/);
  expect(effectiveRule(".lines")).toMatch(/max-height/);
  expect(effectiveRule(".lines")).toMatch(/overflow-wrap:\s*anywhere/);
  const owned = effectiveRule(".run.owned");
  expect(owned).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--hue\) 18%,\s*var\(--bg\)\)/);
  expect(owned).toMatch(/color:\s*var\(--text\)/);
  const lost = effectiveRules((x) => /^\.run\.lost(\s|$)/.test(x), "lost run");
  expect(lost).toContain("line-through");
  expect(lost).toMatch(/box-shadow:[^;]*var\(--line\)/);
  expect(lost).toMatch(/color:\s*var\(--text-2\)/);
  expect(forcedRule("src/pages/Effective.svelte", ".run.owned")).toMatch(/border-left:\s*3px solid CanvasText/);
  expect(forcedRule("src/pages/Effective.svelte", ".run:not(.owned)")).toMatch(/padding-left:\s*3px/);
  expect(effectiveRule(".run")).toMatch(/display:\s*grid/);
  expect(effectiveRule(".run")).toMatch(/grid-template-columns:\s*var\(--s7\) minmax\(0, 1fr\)/);
  expect(effectiveRule(".gutter")).toMatch(/align-self:\s*center/);
  expect(effectiveRule(".gutter")).toMatch(/display:\s*flex/);
  expect(effectiveRule(".gutter")).toMatch(/justify-content:\s*flex-end/);
  expect(effectiveRule(".gutter :global(.layer-chip)")).toMatch(/background:\s*none/);
  expect(style).not.toMatch(/(^|[\s,{])\.(block|grid)\b/);
  expect(style).not.toMatch(/[\d.]m?s\b/);
});

test("clickable elements show a pointer", () => {
  const rule = (sel: string) => appCss.match(new RegExp(`(?:^|\\n)${sel.replace(/[()[\]]/g, "\\$&")} \{([^}]*)\}`))?.[1] ?? "";
  expect(rule(":where(button)")).toMatch(/cursor:\s*pointer/);
  expect(rule("summary")).toMatch(/cursor:\s*pointer/);
  const shared = appCss.match(/:where\(([^{]*)\) \{\s*cursor: pointer;\s*\}/)?.[1] ?? "";
  for (const s of ["select", "[role=\"option\"]", "a[href]", 'input[type="checkbox"]', 'input[type="radio"]', "label:has("]) expect(shared).toContain(s);
  const off = appCss.match(/:where\(([^{]*)\) \{\s*cursor: default;\s*\}/g)?.join(" ") ?? "";
  for (const s of ["button:disabled", "select:disabled", 'input[type="checkbox"]:disabled', 'input[type="radio"]:disabled', "label:has(> input:disabled)"]) expect(off).toContain(s);
  expect(rule(":where(button)")).not.toMatch(/cursor:\s*default/);
  expect(rule("summary")).not.toMatch(/cursor:\s*default/);
});

test("tree group labels are uppercase and DESIGN.md names the exception", () => {
  const rule = readFileSync("src/components/Tree.svelte", "utf8").match(/\n  \.grp \{([^}]*)\}/)?.[1] ?? "";
  expect(rule).toMatch(/text-transform:\s*uppercase/);
  expect(rule).not.toMatch(/letter-spacing/);
  expect(readFileSync("DESIGN.md", "utf8")).toContain("tree group labels");
});
