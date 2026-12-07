<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { effective, type Column } from "../lib/views/effective";
  import { fullText, truncate, valueText } from "../lib/views/format";
  import { projectName } from "../lib/scan/projects";

  const COLS: [Column, string][] = [
    ["desktop", "Desktop"],
    ["global", "Global"],
    ["project-shared", "Project shared"],
    ["project-local", "Project local"],
  ];

  let choice = $state<string | null>(null);
  const shown = $derived(app.prefs.projects.filter((p) => !app.prefs.projectMeta[p]?.hidden));
  const project = $derived(choice !== null && shown.includes(choice) ? choice : shown[0]);
  const rows = $derived(project ? effective(app.items, project) : []);
  const managed = $derived(new Set(app.items.filter((i) => i.layer === "managed").map((i) => `${i.kind}:${i.name}`)));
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
          {#each COLS as [, label]}<th>{label}</th>{/each}
          <th>Effective</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as r (r.key)}
          <tr>
            <th scope="row" title={r.key}>{r.key}</th>
            {#each COLS as [col]}
              {@const cell = r.cells[col]}
              <td class:winner={r.contributes.includes(col)} class:loser={!!r.winner && r.winner !== col && col !== "desktop"}>
                {#if cell}
                  <a href={href("home", cell.itemId)} title={fullText(cell.value)} aria-label="{r.key} in {col}{r.contributes.includes(col) ? ', applies' : ''}">
                    {truncate(valueText(cell.value), 48)}
                  </a>
                {/if}
              </td>
            {/each}
            <td>
              <div class="applied">
                {#if managed.has(r.key)}
                  <span class="badge warn" title="A managed policy sets this key">managed policy</span>
                {:else if r.result !== undefined}
                  <span class="value" title={fullText(r.result)}>{truncate(valueText(r.result), 48)}</span>
                {:else}
                  <span class="value">all {r.contributes.length} apply</span>
                {/if}
                {#each r.flags as f}<span class="badge">{f}</span>{/each}
              </div>
            </td>
          </tr>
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
  td.winner {
    background: var(--sel);
  }
  td.winner a {
    font-weight: 600;
  }
  td.loser a {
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
