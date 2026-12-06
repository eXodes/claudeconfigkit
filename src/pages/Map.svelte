<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { graph, highlight, type Node } from "../lib/views/graph";
  import { layout, ROW_H, HEAD, PAD_L, GAP } from "../lib/views/layout";
  import { representative } from "../lib/views/nodeItem";
  import { truncate } from "../lib/views/format";
  import { projectName } from "../lib/scan/projects";

  const MIN_W = 320;
  const HEADERS = ["Sources", "Plugins", "MCP servers"];

  // "" = all projects
  let choice = $state("");
  let width = $state(800);
  let box: HTMLDivElement;
  let query = $state("");
  let conflicts = $state(false);
  let hover = $state<string | null>(null);
  let pinned = $state<string | null>(null);

  const shown = $derived(app.prefs.projects.filter((p) => !app.prefs.projectMeta[p]?.hidden));
  const project = $derived(shown.includes(choice) ? choice : "");
  const filter = $derived(project ? { project } : {});
  const g = $derived(graph(app.items.filter((i) => !i.project || shown.includes(i.project)), filter, (p) => projectName(app.prefs.projectMeta, p)));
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

  const toggle = (n: Node) => (pinned = pinned === n.id ? null : n.id);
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
      <input type="search" bind:value={query} placeholder="Filter by name" />
    </label>
    <label class="check"><input type="checkbox" bind:checked={conflicts} /> Conflicts only</label>
  </div>

  <div class="detail" aria-live="polite">
    {#if focused}
      <strong>{focused.label}</strong>
      {#if focused.warn}<span class="warn">{focused.warn}</span>{/if}
      {#if link}<a href={href("home", link)}>Open on Home</a>{/if}
    {:else}
      <span class="muted">Hover or select a node to trace its connections.</span>
    {/if}
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="box" bind:this={box} onkeydown={(e) => e.key === "Escape" && (pinned = null)}>
    <svg {width} height={lay.height} role="group" aria-label="Connections between layers, projects, plugins and MCP servers">
      {#each HEADERS as h, c}
        <text class="head" x={PAD_L + c * (lay.colW + GAP)} y={HEAD / 2} dominant-baseline="middle">{h}</text>
      {/each}
      {#each g.edges as e}
        {@const a = lay.pos[e.from]}
        {@const b = lay.pos[e.to]}
        {#if a && b}
          {#if e.kind === "provides"}
            {@const x1 = a.x + lay.colW}
            {@const mx = (x1 + b.x) / 2}
            <path d="M{x1} {a.y} C{mx} {a.y} {mx} {b.y} {b.x} {b.y}" class="edge provides" class:dim={dimmed(e.from) || dimmed(e.to)} />
          {:else}
            <path d="M{a.x} {a.y} C{PAD_L / 2} {a.y} {PAD_L / 2} {b.y} {b.x} {b.y}" class="edge overrides" class:dim={dimmed(e.from) || dimmed(e.to)} />
          {/if}
        {/if}
      {/each}
      {#each g.nodes as n (n.id)}
        {@const p = lay.pos[n.id]}
        <g
          transform="translate({p.x} {p.y - (ROW_H - 4) / 2})"
          class="node {n.group}"
          class:dim={dimmed(n.id)}
          class:pinned={pinned === n.id}
          role="button"
          tabindex="0"
          aria-pressed={pinned === n.id}
          onpointerenter={() => (hover = n.id)}
          onpointerleave={() => (hover = null)}
          onclick={() => toggle(n)}
          onkeydown={(e) => key(e, n)}
        >
          <title>{n.label}</title>
          <rect width={lay.colW} height={ROW_H - 4} rx="4" />
          <text x="8" y={(ROW_H - 4) / 2} dominant-baseline="middle">{truncate(n.label, Math.floor(lay.colW / 7))}</text>
          {#if n.warn}<text class="flag" x={lay.colW - 8} y={(ROW_H - 4) / 2} text-anchor="end" dominant-baseline="middle">⚠</text>{/if}
        </g>
      {/each}
    </svg>
  </div>

  {#if !g.nodes.length}
    <p class="muted">Nothing to show for this selection.</p>
  {:else if query.trim() && lit?.size === 0}
    <p class="muted">No match</p>
  {/if}
  <ul class="legend">
    <li><span class="sw provides"></span> provides</li>
    <li><span class="sw overrides"></span> overrides</li>
    <li><span class="flag">⚠</span> conflict</li>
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
    border-radius: var(--r-md);
    background: var(--panel);
  }
  svg {
    display: block;
  }
  .edge {
    fill: none;
    stroke: var(--text-2);
    stroke-width: 1.5;
    transition: opacity 0.15s;
  }
  .edge.overrides {
    stroke: var(--accent);
    stroke-dasharray: 6 3;
  }
  .node {
    cursor: pointer;
    outline: none;
    transition: opacity 0.15s;
  }
  .node rect {
    fill: var(--side);
    stroke: var(--text-3);
    stroke-width: 1.5;
  }
  .node.layer rect {
    stroke: var(--accent-500);
  }
  .node.project rect {
    stroke: var(--text);
  }
  .node.plugin rect {
    stroke: var(--warn);
  }
  .node:hover rect,
  .node:focus-visible rect,
  .node.pinned rect {
    fill: var(--sel);
  }
  .node:focus-visible rect {
    stroke-width: 3;
  }
  .dim {
    opacity: 0.15;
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
  text.flag {
    fill: var(--warn);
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
    border-top: 2px dashed var(--accent);
  }
</style>
