<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { graph, highlight, type Node } from "../lib/views/graph";
  import { lensGraph, withoutOff } from "../lib/views/lens";
  import { layout, ROW_H, HEAD, PAD_L, GAP } from "../lib/views/layout";
  import { representative } from "../lib/views/nodeItem";
  import { truncate } from "../lib/views/format";
  import { projectName } from "../lib/scan/projects";
  import Icon from "../components/Icon.svelte";
  import { layerMark, type LayerKey } from "../lib/views/layer";

  const MIN_W = 320;
  const HEADERS = ["Sources", "Plugins", "MCP servers"];

  // "" = all projects
  let choice = $state("");
  let width = $state(800);
  let box: HTMLDivElement;
  let query = $state("");
  let conflicts = $state(false);
  let showOff = $state(true);
  let hover = $state<string | null>(null);
  let pinned = $state<string | null>(null);

  const shown = $derived(app.prefs.projects.filter((p) => !app.prefs.projectMeta[p]?.hidden));
  const project = $derived(shown.includes(choice) ? choice : "");
  const g = $derived.by(() => {
    const hidden = (p: string) => !!app.prefs.projectMeta[p]?.hidden;
    // a plugin installed only in hidden projects is hidden with them
    const gone = new Set(app.plugins.filter((p) => p.projects?.every(hidden)).map((p) => p.id));
    const plugins = app.plugins.filter((p) => !gone.has(p.id)).map((p) => (p.projects ? { ...p, projects: p.projects.filter((x) => !hidden(x)) } : p));
    const items = app.items.filter((i) => (!i.project || shown.includes(i.project)) && !gone.has(i.fromPlugin ?? ""));
    const name = (p: string) => projectName(app.prefs.projectMeta, p);
    if (!project) return graph(items, {}, name, plugins);
    const lens = lensGraph(items, project, name, plugins);
    return showOff ? lens : withoutOff(lens);
  });
  const lay = $derived(layout(g, width));
  const focus = $derived(pinned ?? hover);
  const lit = $derived(highlight(g, { focus: focus ?? undefined, query, conflicts }));
  const focused = $derived(g.nodes.find((n) => n.id === focus));
  const link = $derived(pinned ? representative(app.items, pinned, project || undefined)?.id : undefined);
  const dimmed = (id: string) => lit !== null && !lit.has(id);

  $effect(() => {
    if (pinned && !g.nodes.some((n) => n.id === pinned)) pinned = null;
  });

  $effect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.max(MIN_W, Math.floor(entry.contentRect.width));
      if (w !== width) width = w;
    });
    ro.observe(box);
    return () => ro.disconnect();
  });

  const clearFocus = () => (pinned = hover = null);
  const toggle = (n: Node) => (pinned === n.id ? clearFocus() : (pinned = n.id));
  function key(e: KeyboardEvent, n: Node) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle(n);
    }
  }
</script>

<div class="page">
  <header class="page-head">
    <h1>Map</h1>
    <label>
      Project
      <select value={project} onchange={(e) => (choice = e.currentTarget.value)}>
        <option value="">All projects</option>
        {#each shown as p}<option value={p}>{projectName(app.prefs.projectMeta, p)}</option>{/each}
      </select>
    </label>
  </header>

  <div class="toolbar">
    <label>
      Search
      <input type="search" bind:value={query} oninput={clearFocus} placeholder="Filter by name" />
    </label>
    <label class="check"><input type="checkbox" bind:checked={conflicts} onchange={clearFocus} /> Conflicts only</label>
    {#if project}
      <label class="check"><input type="checkbox" bind:checked={showOff} onchange={clearFocus} /> Show disabled</label>
    {/if}
  </div>

  <span class="sr" aria-live="polite">{pinned ? (g.nodes.find((n) => n.id === pinned)?.label ?? "") : ""}</span>
  <div class="detail">
    {#if focused}
      <strong>{focused.label}</strong>
      {#if focused.detail}<span class="muted">{focused.detail}</span>{/if}
      {#if focused.state === "off"}<span class="muted">{focused.reason}</span>{/if}
      {#if focused.warn}<span class="warn">{focused.warn}</span>{/if}
      {#if link}<a href={href("home", link)}>Open on Home</a>{/if}
    {:else}
      <span class="muted">Hover or select a node to trace its connections.</span>
    {/if}
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="box" bind:this={box} onkeydown={(e) => e.key === "Escape" && (pinned = null)} onclick={(e) => !(e.target as Element).closest(".node") && (pinned = null)}>
    <svg width={Math.max(width, lay.width)} height={lay.height} role="group" aria-label="Connections between layers, projects, plugins and MCP servers">
      {#each HEADERS as h, c}
        <text class="head" x={PAD_L + c * (lay.colW + GAP)} y={HEAD / 2} dominant-baseline="middle">{h}</text>
      {/each}
      {#each g.edges as e}
        {@const a = lay.pos[e.from]}
        {@const b = lay.pos[e.to]}
        {#if a && b}
          {#if e.kind !== "overrides"}
            {@const x1 = a.x + lay.colW}
            {@const mx = (x1 + b.x) / 2}
            <path d="M{x1} {a.y} C{mx} {a.y} {mx} {b.y} {b.x} {b.y}" class="edge {e.kind}" class:dim={dimmed(e.from) || dimmed(e.to)} />
          {:else}
            {@const cx = Math.max(2, PAD_L - 4 - (Math.abs(a.y - b.y) / ROW_H) * 2)}
            <path d="M{a.x} {a.y} C{cx} {a.y} {cx} {b.y} {b.x} {b.y}" class="edge overrides" class:dim={dimmed(e.from)} />
          {/if}
        {/if}
      {/each}
      {#each g.nodes as n (n.id)}
        {@const p = lay.pos[n.id]}
        {@const m = n.group === "layer" ? layerMark(n.id.slice("layer:".length) as LayerKey) : undefined}
        <g
          transform="translate({p.x} {p.y - (ROW_H - 4) / 2})"
          class="node {n.group}"
          class:dim={dimmed(n.id)}
          class:pinned={pinned === n.id}
          class:off={n.state === "off"}
          style={m ? `--hue: var(${m.token})` : undefined}
          role="button"
          tabindex="0"
          aria-pressed={pinned === n.id}
          onpointerenter={() => (hover = n.id)}
          onpointerleave={() => (hover = null)}
          onfocus={() => (hover = n.id)}
          onblur={() => (hover = null)}
          onclick={() => toggle(n)}
          onkeydown={(e) => key(e, n)}
        >
          <title>{n.state === "off" && n.reason ? `${n.label}: ${n.reason}` : m && m.label !== n.label ? `${n.label} (${m.label})` : n.label}</title>
          <rect width={lay.colW} height={ROW_H - 4} rx="4" />
          {#if m}<g class="mark" transform="translate(8 {(ROW_H - 4) / 2 - 6.5})"><Icon name={m.icon} size={13} /></g>{/if}
          <text class="label" x={m ? 24 : 8} y={(ROW_H - 4) / 2} dominant-baseline="middle">{truncate(n.label, Math.floor(lay.colW / 7) - (m ? 3 : 0) - (n.warn ? 2 : n.state === "off" ? 4 : 0))}</text>
          {#if n.warn}
            <text class="flag" x={lay.colW - 8} y={(ROW_H - 4) / 2} text-anchor="end" dominant-baseline="middle">⚠</text>
          {:else if n.state === "off"}
            <text class="offmark" x={lay.colW - 8} y={(ROW_H - 4) / 2} text-anchor="end" dominant-baseline="middle">off</text>
          {/if}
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
    <li><span class="sw provides"></span> provides</li>
    {#if project}
      <li><span class="sw inherits"></span> inherited</li>
      <li><span class="sw disabled"></span> disabled here</li>
    {:else}
      <li><span class="sw disabled"></span> disabled</li>
      <li><span class="sw overrides"></span> overrides</li>
      <li><span class="flag">⚠</span> conflict</li>
    {/if}
  </ul>
</div>

<style>
  label select,
  label input[type="search"] {
    margin-left: var(--s2);
  }
  .toolbar {
    display: flex;
    gap: var(--s4);
    align-items: center;
    margin-bottom: var(--s2);
  }
  .detail {
    min-height: 1.5em;
    margin-bottom: var(--s2);
    display: flex;
    gap: var(--s3);
    align-items: baseline;
  }
  .warn,
  .flag {
    color: var(--warn);
  }
  .box {
    overflow-x: auto;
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
    stroke: var(--text-2);
    stroke-width: 1.5;
    transition: opacity var(--dur-fast) var(--ease-out);
  }
  .edge.overrides {
    stroke: var(--text);
    stroke-dasharray: 6 3;
  }
  .edge.inherits {
    stroke: var(--text-3);
    stroke-width: 1;
  }
  .edge.disabled {
    stroke: var(--text-3);
    stroke-dasharray: 6 3;
  }
  .node.off text.label {
    fill: var(--text-3);
    text-decoration: line-through;
  }
  .node {
    cursor: pointer;
    outline: none;
    transition: opacity var(--dur-fast) var(--ease-out);
  }
  .node rect {
    fill: var(--side);
    stroke: var(--text-3);
    stroke-width: 1.5;
    transition:
      fill var(--dur-fast) var(--ease-out),
      stroke var(--dur-fast) var(--ease-out);
  }
  .node.layer rect {
    stroke: var(--hue, var(--text-2));
  }
  .node.project rect {
    stroke: var(--text);
  }
  .node.plugin rect {
    stroke: var(--layer-plugin);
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
    stroke: var(--focus);
    stroke-width: 2;
    filter: drop-shadow(0 0 3px color-mix(in srgb, var(--focus) 20%, transparent));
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
  .mark {
    color: var(--hue);
    pointer-events: none;
  }
  text.flag {
    fill: var(--warn);
  }
  text.offmark {
    fill: var(--text-3);
  }
  .legend {
    display: flex;
    gap: var(--s4);
    list-style: none;
    margin: var(--s2) 0 0;
    padding: 0;
    color: var(--text-2);
  }
  .sw {
    display: inline-block;
    width: var(--s5);
    border-top: 2px solid var(--text-2);
    vertical-align: middle;
  }
  .sw.overrides {
    border-top: 2px dashed var(--text);
  }
  .sw.inherits {
    border-top: 1px solid var(--text-3);
  }
  .sw.disabled {
    border-top: 2px dashed var(--text-3);
  }
</style>
