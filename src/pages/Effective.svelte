<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { cellState, effective, type Column } from "../lib/views/effective";
  import { layerMark } from "../lib/views/layer";
  import { fullText, truncate, valueText } from "../lib/views/format";
  import { projectName } from "../lib/scan/projects";
  import { slide } from "svelte/transition";
  import { dur } from "../lib/motion";
  import LayerMark from "../components/LayerMark.svelte";

  const COLS: [Column, string][] = [
    ["desktop", "Desktop"],
    ["global", "Global"],
    ["project-shared", "Project shared"],
    ["project-local", "Project local"],
  ];

  const LABELS = Object.fromEntries(COLS) as Record<Column, string>;

  const open = new SvelteSet<string>();
  const toggle = (key: string) => {
    if (!open.delete(key)) open.add(key);
  };
  // links and the key button act on their own, and selecting text is not a click
  function rowClick(e: MouseEvent, key: string) {
    if ((e.target as Element).closest("a, button") || getSelection()?.toString()) return;
    toggle(key);
  }

  let choice = $state<string | null>(null);
  const shown = $derived(app.prefs.projects.filter((p) => !app.prefs.projectMeta[p]?.hidden));
  const project = $derived(choice !== null && shown.includes(choice) ? choice : shown[0]);
  const rows = $derived(project ? effective(app.items, project) : []);
</script>

<div class="page">
  <header class="page-head">
    <h1>Effective</h1>
    {#if shown.length}
      <label>
        Project
        <select value={project} onchange={(e) => (choice = e.currentTarget.value)}>
          {#each shown as p}<option value={p}>{projectName(app.prefs.projectMeta, p)}</option>{/each}
        </select>
      </label>
    {/if}
  </header>

  {#if !project}
    <p class="muted">Add a project in Preferences to see which values apply.</p>
  {:else if !rows.length}
    <p class="muted">No settings, hooks, MCP servers, plugins or memory files for this project.</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>Key</th>
          {#each COLS as [col, label]}<th title={label}><LayerMark layer={col} decorative /> {label}</th>{/each}
          <th>Effective</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.key)}
          <!-- the key button is the keyboard route for the same action -->
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <tr class="row" onclick={(e) => rowClick(e, r.key)}>
            <th scope="row" title={r.key}>
              <button type="button" aria-expanded={open.has(r.key)} onclick={() => toggle(r.key)}>{r.key}</button>
            </th>
            {#each COLS as [col]}
              {@const cell = r.cells[col]}
              {@const state = cellState(r, col)}
              <td class={state} style="--hue: var({layerMark(col).token})">
                {#if cell}
                  <a href={href("home", cell.itemId)} title={fullText(cell.value)} aria-label="{r.key} in {LABELS[col]}{state === 'applies' ? ', applies' : state === 'beaten' ? ', overridden' : ''}">
                    {truncate(valueText(cell.value), 48)}
                  </a>
                {:else}
                  <span class="dash" aria-hidden="true">–</span>
                {/if}
              </td>
            {/each}
            <td>
              <div class="applied">
                {#if r.result !== undefined}
                  <span class="value" title={fullText(r.result)}>{truncate(valueText(r.result), 48)}</span>
                {:else if r.contributes.length}
                  <span class="value">all {r.contributes.length} apply</span>
                {/if}
                {#each r.flags as f}<span class="badge">{f}</span>{/each}
                {#if r.managed}
                  <span class="badge warn" title="A managed policy sets this key">{r.contributes.length ? "+ managed policy" : "managed policy"}</span>
                {/if}
              </div>
            </td>
          </tr>
          {#if open.has(r.key)}
            <tr>
              <td class="detail" colspan={COLS.length + 2}>
                <div class="panel" transition:slide={{ duration: dur("base") }}>
                  <div class="grid">
                    <div class="block key">
                      <h2>Key</h2>
                      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                      <pre tabindex="0">{r.key}</pre>
                    </div>
                    {#each COLS as [col, label]}
                      {@const cell = r.cells[col]}
                      {@const state = cellState(r, col)}
                      <div class="block {state}" style="--hue: var({layerMark(col).token})">
                        <h2>{label}{#if state === "applies"}<span class="sr">, applies</span>{:else if state === "beaten"}<span class="sr">, overridden</span>{/if}</h2>
                        {#if cell}
                          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                          <pre tabindex="0">{fullText(cell.value)}</pre>
                        {:else}
                          <span class="dash" aria-hidden="true">–</span>
                        {/if}
                      </div>
                    {/each}
                    <div class="block">
                      <h2>Effective</h2>
                      {#if r.result !== undefined}
                        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                        <pre tabindex="0">{fullText(r.result)}</pre>
                      {:else if r.contributes.length}
                        <span class="value">all {r.contributes.length} apply</span>
                      {/if}
                    </div>
                  </div>
                  {#if r.managed}
                    <p class="muted">A managed policy sets this key.{r.contributes.length ? " Its entries are not shown." : ""}</p>
                  {/if}
                </div>
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  /* Keeps a focused link from scrolling in under the sticky table header. */
  .page {
    scroll-padding-top: var(--s7);
  }
  label select {
    margin-left: var(--s2);
  }
  table {
    width: 100%;
    table-layout: fixed;
  }
  th,
  td {
    padding: var(--s2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: baseline;
  }
  thead th {
    position: sticky;
    /* sticky offsets start inside the page's top padding */
    top: calc(-1 * var(--s1));
    background: var(--bg);
  }
  tbody th {
    font-weight: 500;
    width: 16%;
  }
  .row {
    cursor: pointer;
  }
  tbody th button {
    all: unset;
    display: block;
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  tbody th button:focus-visible {
    --ring: var(--ring-inset);
    outline: 1px solid var(--accent);
    outline-offset: -1px;
  }
  .detail {
    padding: 0;
    white-space: normal;
  }
  .panel {
    padding: var(--s2) 0;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .grid {
    display: grid;
    grid-template-columns: 16% repeat(5, minmax(0, 1fr));
  }
  .block {
    min-width: 0;
    padding: var(--s2);
    border-radius: var(--r-sm);
  }
  .detail h2 {
    margin: 0 0 var(--s1);
    font-size: var(--t-sm);
    color: var(--text-2);
  }
  .detail pre {
    max-height: 20rem;
    margin: 0;
    padding: 0;
    background: none;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: var(--t-sm);
  }
  .block.applies {
    background: color-mix(in srgb, var(--hue) 18%, var(--bg));
    color: var(--text);
    font-weight: 600;
  }
  .block.beaten,
  .block.neutral {
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .block.beaten pre {
    color: var(--text-2);
    text-decoration: line-through;
  }
  /* The link truncates itself, so the cell never crops its focus ring. */
  td a {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--text);
    text-decoration: none;
    font: var(--t-sm) var(--mono);
  }
  td a:hover {
    text-decoration: underline;
  }
  td.applies {
    background: color-mix(in srgb, var(--hue) 18%, var(--bg));
    color: var(--text);
  }
  td.applies a {
    color: var(--text);
    font-weight: 600;
    text-decoration: underline;
  }
  td.beaten,
  td.neutral {
    box-shadow: inset 0 0 0 1px var(--line);
  }
  td.beaten a {
    color: var(--text-2);
    text-decoration: line-through;
  }
  td.beaten a:hover {
    text-decoration: underline line-through;
  }
  td.neutral a {
    color: var(--text);
  }
  /* Forced colours drop the tint, so the winning cell needs a line of its own. */
  @media (forced-colors: active) {
    td.applies,
    .block.applies {
      outline: 2px solid CanvasText;
      outline-offset: -2px;
    }
  }
  .dash {
    color: var(--text-3);
  }
  .applied {
    display: flex;
    align-items: baseline;
    gap: var(--s1);
  }
  .value {
    overflow: hidden;
    text-overflow: ellipsis;
    font: var(--t-sm) var(--mono);
  }
  .badge {
    flex: none;
  }
</style>
