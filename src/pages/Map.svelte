<script lang="ts">
  import { tick } from "svelte";
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { NOUNS, agentUses, graph, highlight, only, rule, type Column, type Edge, type Node } from "../lib/views/graph";
  import { layout, KINDS, ROW_H } from "../lib/views/layout";
  import { anchor, fit, step, MAX, MIN } from "../lib/views/zoom";
  import { representative } from "../lib/views/nodeItem";
  import { projectName } from "../lib/scan/projects";
  import { layerMark, type LayerKey } from "../lib/views/layer";
  import Icon from "../components/Icon.svelte";
  import LayerMark from "../components/LayerMark.svelte";

  const NH = ROW_H - 4;
  const CHIP = { x: 4, w: 24, h: 16 };
  // a pinch sends many small deltas and a mouse notch one large one: step once per this much of either
  const WHEEL_STEP = 50;

  // "" = all projects
  let choice = $state("");
  let kind = $state<Column | "">("");
  let query = $state("");
  let conflicts = $state(false);
  let showOff = $state(true);
  let hover = $state<string | null>(null);
  // the pinned node and the plugin it keeps open
  let pin = $state<{ id: string; plugin?: string } | null>(null);
  const pinned = $derived(pin?.id ?? null);
  let view = $state({ w: 0, h: 0 });
  let zoom = $state(1);
  let box: HTMLDivElement;

  const shown = $derived(app.prefs.projects.filter((p) => !app.prefs.projectMeta[p]?.hidden));
  const project = $derived(shown.includes(choice) ? choice : "");
  const name = (p: string) => projectName(app.prefs.projectMeta, p);
  const visible = $derived.by(() => {
    const hidden = (p: string) => !!app.prefs.projectMeta[p]?.hidden;
    // a plugin installed only in hidden projects is hidden with them
    const gone = new Set(app.plugins.filter((p) => p.projects?.every(hidden)).map((p) => p.id));
    const plugins = app.plugins.filter((p) => !gone.has(p.id)).map((p) => (p.projects ? { ...p, projects: p.projects.filter((x) => !hidden(x)) } : p));
    const items = app.items.filter((i) => (!i.project || shown.includes(i.project)) && !gone.has(i.fromPlugin ?? ""));
    return { items, plugins };
  });
  const opts = $derived({ project: project || undefined, showOff: !project || showOff, name });
  const full = $derived(graph(visible.items, visible.plugins, { ...opts, expanded: pin?.plugin }));
  const kinds = $derived(KINDS.filter(([c]) => full.nodes.some((n) => n.group === c)));
  const col = $derived(kinds.some(([c]) => c === kind) ? kind : "");
  const g = $derived(only(full, col || undefined));
  const lay = $derived(layout(g, view.w || 800));
  const byId = $derived(new Map(g.nodes.map((n) => [n.id, n])));
  const focus = $derived(pinned ?? hover);
  const lit = $derived(highlight(g, { focus: focus ?? undefined, query, conflicts }));
  const focused = $derived(focus ? byId.get(focus) : undefined);
  const into = $derived(focused ? g.edges.filter((e) => e.to === focused.id) : []);
  const layersBy = (...kinds: Edge["kind"][]) => [...new Set(into.filter((e) => kinds.includes(e.kind)).flatMap((e) => byId.get(e.from)?.layer ?? []))];
  const link = $derived(pinned ? representative(visible.items, pinned, project || undefined)?.id : undefined);
  const dimmed = (id: string) => lit !== null && !lit.has(id);
  const label = (l: LayerKey) => layerMark(l).label;
  const isFold = (n: Node) => n.id.startsWith("fold:");
  // a plugin node discloses what it provides; a folded row is a closed disclosure for its plugin
  const opens = $derived(new Set(g.edges.filter((e) => e.kind === "provides").map((e) => e.from)));

  // counted with the plugin open, where each thing it provides is its own node
  const provided = $derived.by(() => {
    const p = focused?.plugin;
    if (!p || !(focused!.group === "plugins" || isFold(focused!))) return "";
    const open = p === pin?.plugin ? full : graph(visible.items, visible.plugins, { ...opts, expanded: p });
    const kinds = open.edges.filter((e) => e.kind === "provides" && e.from === `entry:plugins:${p}`).map((e) => e.to.split(":")[1]);
    return NOUNS.flatMap(([k, noun]) => {
      const c = kinds.filter((x) => x === k).length;
      return c ? [`${c} ${noun}${c === 1 ? "" : "s"}`] : [];
    }).join(", ");
  });
  // a folded row stands for many entries, so the names come from the agent's own frontmatter
  const used = $derived.by(() => {
    if (!focused || focused.group !== "agents" || isFold(focused)) return [];
    const item = representative(visible.items, focused.id, project || undefined);
    const named = item ? agentUses(item) : { skills: [], servers: [] };
    return into.filter((e) => e.kind === "uses").flatMap((e) => {
      const s = byId.get(e.from)!;
      if (!isFold(s)) return [s.label];
      const short = s.plugin!.split("@")[0];
      return (s.group === "mcp" ? named.servers : named.skills).filter((n) => n.startsWith(`${short}:`) || n.startsWith(`plugin:${short}:`));
    });
  });

  $effect(() => {
    if (pin && !byId.has(pin.id)) pin = null;
  });

  $effect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      view = { w: Math.floor(width), h: Math.floor(height) };
    });
    ro.observe(box);
    return () => ro.disconnect();
  });

  async function zoomTo(z: number, at = { x: view.w / 2, y: view.h / 2 }) {
    if (z === zoom) return;
    const s = anchor({ x: box.scrollLeft, y: box.scrollTop }, at, zoom, z);
    zoom = z;
    await tick();
    const fitIn = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));
    box.scrollTo(fitIn(s.x, box.scrollWidth - box.clientWidth), fitIn(s.y, box.scrollHeight - box.clientHeight));
  }

  // The box has no size until it is first measured, and fit() of nothing is NaN.
  function fitView() {
    if (view.w && view.h) zoom = fit({ w: lay.width, h: lay.height }, view);
    box.scrollTo(0, 0);
  }

  // A wheel listener only stops the page zooming when it is not passive, which Svelte's onwheel is.
  $effect(() => {
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) < WHEEL_STEP) return;
      const r = box.getBoundingClientRect();
      zoomTo(step(zoom, acc < 0 ? 1 : -1), { x: e.clientX - r.left - box.clientLeft, y: e.clientY - r.top - box.clientTop });
      acc = 0;
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  });

  function boxKey(e: KeyboardEvent) {
    if (e.key === "Escape") return void setPin(null);
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") zoomTo(step(zoom, 1));
    else if (e.key === "-") zoomTo(step(zoom, -1));
    else if (e.key === "0") zoomTo(1);
    else return;
    e.preventDefault();
  }

  // Opening or closing a plugin removes the folded row or member that may hold keyboard focus;
  // focus then moves to the new pin, else the plugin node, else the map, so its keys keep working.
  async function setPin(next: typeof pin) {
    const had = box.contains(document.activeElement);
    const was = pin?.plugin;
    pin = next;
    await tick();
    if (!had || box.contains(document.activeElement)) return;
    const node = (id?: string) => (id ? box.querySelector<SVGElement>(`[data-id="${CSS.escape(id)}"]`) : null);
    (node(next?.id) ?? node(was && `entry:plugins:${was}`) ?? box).focus();
  }
  const clearFocus = () => ((hover = null), setPin(null));
  function toggle(n: Node) {
    if (pinned === n.id) return clearFocus();
    // a folded row goes away once its plugin opens, so the plugin node holds the pin
    setPin({ id: isFold(n) ? `entry:plugins:${n.plugin}` : n.id, plugin: n.plugin });
  }
  function key(e: KeyboardEvent, n: Node) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle(n);
    }
  }

  // SVG text does not ellipsize, so labels are cut to the measured width of the node font
  const pen = document.createElement("canvas").getContext("2d")!;
  let font = $state("");
  $effect(() => {
    // measured again when nodes appear; column headings use another weight and are only a fallback
    void g.nodes.length;
    const cs = getComputedStyle(box.querySelector("text.label") ?? box.querySelector("text") ?? box);
    font = pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  });
  function cut(s: string, max: number) {
    pen.font = font;
    if (pen.measureText(s).width <= max) return s;
    let n = s.length;
    while (n > 1 && pen.measureText(s.slice(0, n) + "…").width > max) n--;
    return s.slice(0, n) + "…";
  }
  const width = (s: string) => ((pen.font = font), pen.measureText(s).width);

  const sourceText =(n: Node) => (n.detail && !project ? `${n.label} · ${n.detail}` : n.label);
  function title(n: Node) {
    if (n.group === "source") return `${n.label}${n.detail ? ` (${n.detail})` : ""}${n.rank !== undefined ? `, rank ${n.rank + 1}` : ""}`;
    const parts = [n.label];
    if (isFold(n)) parts.push("select to show each");
    if (n.winner) parts.push(`${n.state === "off" ? "set" : "applies"} from ${label(n.winner)}`);
    if (n.beaten) parts.push(`beats ${n.beaten}`);
    if (n.state === "off") parts.push(`off: ${n.reason}`);
    return parts.join(", ");
  }
</script>

<div class="page map">
  <header class="page-head">
    <h1>Map</h1>
    <label>
      Project
      <select value={project} onchange={(e) => { choice = e.currentTarget.value; zoom = 1; box.scrollTo(0, 0); clearFocus(); }}>
        <option value="">All projects</option>
        {#each shown as p}<option value={p}>{name(p)}</option>{/each}
      </select>
    </label>
  </header>

  <div class="toolbar">
    <label>
      Search
      <input type="search" bind:value={query} oninput={clearFocus} placeholder="Filter by name" />
    </label>
    <label>
      Kind
      <select value={col} onchange={(e) => { kind = e.currentTarget.value as Column | ""; clearFocus(); }}>
        <option value="">All kinds</option>
        {#each kinds as [c, l]}<option value={c}>{l}</option>{/each}
      </select>
    </label>
    <label class="check"><input type="checkbox" bind:checked={conflicts} onchange={clearFocus} /> Conflicts only</label>
    {#if project}
      <label class="check"><input type="checkbox" bind:checked={showOff} onchange={clearFocus} /> Show disabled</label>
    {/if}
    <div class="zoom" role="group" aria-label="Zoom">
      <button type="button" aria-label="Zoom out" disabled={zoom <= MIN} onclick={() => zoomTo(step(zoom, -1))}>−</button>
      <button type="button" class="pct" aria-label="Zoom {Math.round(zoom * 100)}%, reset to 100%" onclick={() => zoomTo(1)}>{Math.round(zoom * 100)}%</button>
      <button type="button" aria-label="Zoom in" disabled={zoom >= MAX} onclick={() => zoomTo(step(zoom, 1))}>+</button>
      <button type="button" aria-label="Fit the map in view" onclick={fitView}>Fit</button>
    </div>
  </div>

  <span class="sr" aria-live="polite">{pinned ? (byId.get(pinned)?.label ?? "") : ""}</span>
  <div class="detail">
    {#if focused}
      <strong>{focused.group === "source" ? sourceText(focused) : focused.label}</strong>
      {#each layersBy("applies") as l}
        <span class="who"><LayerMark layer={l} decorative /> {label(l)} applies</span>
      {/each}
      {#each [["beats", layersBy("beaten")], ["from", layersBy("loads")]] as const as [word, ls]}
        {#if ls.length}
          <span class="who muted">{word} {#each ls as l}<LayerMark layer={l} decorative /> {label(l)}{" "}{/each}</span>
        {/if}
      {/each}
      {#if focused.state === "off"}<span class="muted">Off: {focused.reason}</span>{/if}
      {#if provided}<span class="muted">Provides {provided}</span>{/if}
      {#if used.length}<span class="muted">Uses {used.join(", ")}</span>{/if}
      {#if rule(g, focused)}<span class="muted">{rule(g, focused)}</span>{/if}
      {#if link}<a href={href("home", link)}>Open on Home</a>{/if}
    {:else}
      <span class="muted">Hover or select a node to see which source applies.</span>
    {/if}
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <div
    class="box"
    bind:this={box}
    tabindex="0"
    role="region"
    aria-label="Map. Plus and minus zoom, 0 resets to 100%."
    onkeydown={boxKey}
    onclick={(e) => !(e.target as Element).closest(".node") && setPin(null)}
  >
    <svg
      width={lay.width * zoom}
      height={lay.height * zoom}
      viewBox="0 0 {lay.width} {lay.height}"
      role="group"
      aria-label="Which source applies for each memory file, plugin, hook, MCP server, skill and agent"
    >
      {#each lay.columns as c}
        <text class="head" x={c.x} y={ROW_H / 2} dominant-baseline="middle">{c.label}</text>
      {/each}
      {#each g.edges as e}
        {@const a = lay.pos[e.from]}
        {@const b = lay.pos[e.to]}
        {@const src = byId.get(e.from)}
        {#if a && b}
          {@const x1 = a.x + lay.colW}
          {@const mx = (x1 + b.x) / 2}
          <path
            d="M{x1} {a.y} C{mx} {a.y} {mx} {b.y} {b.x} {b.y}"
            class="edge {e.kind}"
            class:dim={dimmed(e.from) || dimmed(e.to)}
            style={e.kind === "applies" && src?.layer ? `--hue: var(${layerMark(src.layer).token})` : undefined}
          />
        {/if}
      {/each}
      {#each g.nodes as n (n.id)}
        {@const p = lay.pos[n.id]}
        {@const chip = n.group === "source" ? n.layer : isFold(n) ? "plugin" : n.winner}
        {@const m = chip ? layerMark(chip) : undefined}
        {@const tag = n.group === "source" ? (n.rank !== undefined ? String(n.rank + 1) : "") : n.state === "off" ? "off" : n.beaten ? `+${n.beaten}` : ""}
        {@const left = m ? CHIP.x + CHIP.w + 5 : 8}
        <g
          transform="translate({p.x} {p.y - NH / 2})"
          class="node"
          class:source={n.group === "source"}
          class:wins={n.group !== "source" && n.winner && n.state !== "off"}
          class:hollow={n.group !== "source" && (!n.winner || n.state === "off")}
          class:off={n.state === "off"}
          class:dim={dimmed(n.id)}
          class:pinned={pinned === n.id}
          style={m ? `--hue: var(${m.token})` : undefined}
          role="button"
          tabindex="0"
          data-id={n.id}
          aria-pressed={pinned === n.id}
          aria-expanded={isFold(n) ? false : opens.has(n.id) ? pin?.plugin === n.plugin : undefined}
          onpointerenter={() => (hover = n.id)}
          onpointerleave={() => (hover = null)}
          onfocus={() => (hover = n.id)}
          onblur={() => (hover = null)}
          onclick={() => toggle(n)}
          onkeydown={(e) => key(e, n)}
        >
          <title>{title(n)}</title>
          <rect width={lay.colW} height={NH} rx="6" />
          {#if m}
            <rect class="chip" x={CHIP.x} y={(NH - CHIP.h) / 2} width={CHIP.w} height={CHIP.h} rx={CHIP.h / 2} />
            <g class="mark" transform="translate({CHIP.x + (CHIP.w - 13) / 2} {(NH - 13) / 2})"><Icon name={m.icon} size={13} /></g>
          {/if}
          <text class="label" x={left} y={NH / 2} dominant-baseline="middle">
            {cut(n.group === "source" ? sourceText(n) : n.label, lay.colW - left - (tag ? 14 + width(tag) : 8))}
          </text>
          {#if tag}<text class="tag" x={lay.colW - 8} y={NH / 2} text-anchor="end" dominant-baseline="middle">{tag}</text>{/if}
        </g>
      {/each}
    </svg>
  </div>

  {#if !g.nodes.length}
    <p class="muted">Nothing to show for this selection.</p>
  {:else if lit?.size === 0}
    <p class="muted">{query.trim() ? "No match" : "No conflicts"}</p>
  {/if}
  <ul class="legend">
    <li><span class="sw applies"></span> applies, in the winner's colour</li>
    <li><span class="sw beaten"></span> beaten</li>
    <li><span class="sw loads"></span> loads</li>
    <li><span class="sw provides"></span> plugin provides</li>
    <li><span class="sw uses"></span> agent uses</li>
    <li><span class="tint wins"></span> winner</li>
    <li><span class="tint hollow"></span> no winner or off</li>
  </ul>
</div>

<style>
  .map {
    display: flex;
    flex-direction: column;
  }
  label select,
  label input[type="search"] {
    margin-left: var(--s2);
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2) var(--s4);
    align-items: center;
    margin-bottom: var(--s2);
  }
  .zoom {
    display: flex;
    gap: var(--s1);
    margin-left: auto;
  }
  .zoom button {
    min-width: var(--s6);
    padding-inline: var(--s2);
  }
  .pct {
    font-variant-numeric: tabular-nums;
  }
  /* two lines reserved, so hovering a node with a long rule does not shift the map */
  .detail {
    min-height: calc(2lh + var(--s1));
    margin-bottom: var(--s2);
    display: flex;
    flex-wrap: wrap;
    gap: var(--s1) var(--s3);
    align-items: center;
  }
  .who {
    display: inline-flex;
    align-items: center;
    gap: var(--s1);
  }
  .box {
    flex: 1;
    min-height: 16rem;
    overflow: auto;
    /* room for the focus glow of the outermost nodes */
    padding: var(--s1);
    border-radius: var(--r-md);
    background: var(--panel);
  }
  svg {
    display: block;
    overflow: visible;
  }
  .edge {
    fill: none;
    stroke: var(--text-3);
    stroke-width: 1;
    transition: opacity var(--dur-fast) var(--ease-out);
  }
  .edge.applies {
    stroke: var(--hue);
    stroke-width: 1.8;
  }
  .edge.beaten {
    stroke-width: 1.2;
    stroke-dasharray: 5 3;
  }
  .edge.provides {
    stroke: var(--layer-plugin);
  }
  .edge.uses {
    stroke-dasharray: 1 3;
    stroke-linecap: round;
  }
  .node {
    cursor: pointer;
    outline: none;
    transition: opacity var(--dur-fast) var(--ease-out);
  }
  .node rect {
    fill: var(--panel);
    stroke: var(--line);
    stroke-width: 1;
    transition:
      fill var(--dur-fast) var(--ease-out),
      stroke var(--dur-fast) var(--ease-out);
  }
  .node.source rect {
    stroke: var(--hue, var(--text-3));
    stroke-width: 1.5;
  }
  .node.wins rect {
    fill: color-mix(in srgb, var(--hue) 18%, var(--bg));
    stroke: none;
  }
  .node:hover rect,
  .node:focus-visible rect,
  .node.pinned rect {
    fill: var(--sel);
  }
  .node:hover,
  .node:focus-visible,
  .node.pinned {
    --text-2: var(--sel-text);
    --text-3: var(--sel-text);
  }
  /* SVG takes no box-shadow; the drop shadow is the same glow. */
  .node:focus-visible rect {
    stroke: var(--accent);
    stroke-width: 2;
    filter: drop-shadow(0 0 3px var(--accent));
  }
  /* after the node states, so the chip keeps its own fill whatever the node does */
  .node rect.chip {
    fill: color-mix(in srgb, var(--hue) 14%, var(--panel));
    stroke: none;
    filter: none;
  }
  .node.wins rect.chip {
    fill: none;
  }
  .mark {
    color: var(--hue);
    pointer-events: none;
  }
  .node.off text.label {
    fill: var(--text-2);
    text-decoration: line-through;
  }
  .dim {
    opacity: 0.15;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  text {
    font-size: var(--t-xs);
    fill: var(--text);
    pointer-events: none;
  }
  text.head {
    fill: var(--text-2);
    font-weight: 600;
  }
  text.tag {
    fill: var(--text-2);
    font-variant-numeric: tabular-nums;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s1) var(--s4);
    list-style: none;
    margin: var(--s2) 0 0;
    padding: 0;
    color: var(--text-2);
    font-size: var(--t-sm);
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: var(--s1);
  }
  .sw {
    display: inline-block;
    width: var(--s5);
    border-top: 1px solid var(--text-3);
  }
  .sw.applies {
    border-top: 2px solid var(--text);
  }
  .sw.beaten {
    border-top: 1px dashed var(--text-3);
  }
  .sw.provides {
    border-top-color: var(--layer-plugin);
  }
  .sw.uses {
    border-top-style: dotted;
  }
  .tint {
    display: inline-block;
    width: var(--s5);
    height: var(--s3);
    border-radius: var(--r-sm);
  }
  .tint.wins {
    --hue: var(--layer-global);
    background: color-mix(in srgb, var(--hue) 18%, var(--bg));
  }
  .tint.hollow {
    box-shadow: inset 0 0 0 1px var(--line);
  }
  /* Forced colours drop the tint, so a winning node needs a line of its own. */
  @media (forced-colors: active) {
    .node.wins rect:not(.chip) {
      stroke: CanvasText;
      stroke-width: 2;
    }
  }
</style>
