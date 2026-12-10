<script lang="ts">
  import LayerMark from "./LayerMark.svelte";
  import Combobox from "./Combobox.svelte";
  import { slide } from "svelte/transition";
  import { dur } from "../lib/motion";
  import { app } from "../lib/state.svelte";
  import { CHECKS } from "../lib/checks";
  import { expandHome } from "../lib/platform/host";
  import { posInt, prefProblems, reorder } from "../lib/views/prefs";
  import { baseName, isHome, suggestProjects, type ProjectMeta } from "../lib/scan/projects";

  const SAMPLE_MODELS = ["claude-sonnet-5-5", "claude-opus-5-5"];
  let { section, dirty = $bindable(false) }: { section: "projects" | "app"; dirty?: boolean } = $props();

  const snap = () => {
    const { claude, disabledChecks, driftMs, retention, redactPatterns, wrapDiff } = $state.snapshot(app.prefs);
    return {
      tier: claude.modelTier,
      model: claude.model ?? "",
      effort: claude.effort ?? "",
      off: disabledChecks,
      drift: String(driftMs / 1000),
      age: retention.maxAgeDays ? String(retention.maxAgeDays) : "",
      entries: retention.maxEntries ? String(retention.maxEntries) : "",
      patterns: redactPatterns.join("\n"),
      wrap: wrapDiff,
    };
  };
  let saved = $state(snap());
  let d = $state(snap());
  const changed = $derived(JSON.stringify(d) !== JSON.stringify(saved));
  $effect(() => {
    if (section === "app") dirty = changed;
  });
  let status = $state<{ ok: boolean; text: string } | null>(null);
  let busy = $state(false);

  const NAMES: Record<string, string> = {
    "invalid-json": "Invalid JSON",
    "hook-missing-script": "Hook script missing",
    "mcp-duplicate": "Duplicate MCP server",
    "setting-shadowed": "Shadowed setting",
    "plugin-unused": "Unused plugin",
    "unknown-setting": "Unknown setting",
    "deprecated-setting": "Deprecated setting",
    "global-config-setting": "Global config key in settings",
  };
  const label = (id: string) => NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, " ");

  const problem = $derived(prefProblems(d));

  async function save() {
    if (Object.keys(problem).length) return;
    busy = true;
    status = null;
    const maxAgeDays = posInt(d.age);
    const maxEntries = posInt(d.entries);
    try {
      await app.updatePrefs({
        claude: { modelTier: d.tier, ...(d.model.trim() ? { model: d.model.trim() } : {}), ...(d.effort ? { effort: d.effort as "low" | "medium" | "high" } : {}) },
        disabledChecks: d.off,
        driftMs: Math.round(Number(d.drift) * 1000),
        retention: { ...(maxAgeDays ? { maxAgeDays } : {}), ...(maxEntries ? { maxEntries } : {}) },
        redactPatterns: [...new Set(d.patterns.split("\n").map((x) => x.trim()).filter(Boolean))],
        wrapDiff: d.wrap,
      });
      saved = snap();
      d = snap();
      status = { ok: true, text: "Saved." };
    } catch (e) {
      status = { ok: false, text: `Could not save: ${e instanceof Error ? e.message : e}` };
    } finally {
      busy = false;
    }
  }

  let suggestions = $state<{ path: string; exists: boolean }[]>([]);
  $effect(() => {
    if (section === "projects") suggestProjects(app.host).then((s) => (suggestions = s)).catch(() => {});
  });
  const untracked = $derived(suggestions.filter((s) => !app.prefs.projects.includes(s.path)));
  const labels = $derived([...new Set(Object.values(app.prefs.projectMeta).flatMap((m) => (m.label ? [m.label] : [])))]);
  const meta = (p: string, patch: ProjectMeta) => app.setProjectMeta(p, patch).catch((e) => ((fromAdd = false), (trackMsg = e instanceof Error ? e.message : String(e))));
  async function move(from: number, to: number) {
    if (busy) return;
    busy = true;
    fromAdd = false;
    trackMsg = "";
    try {
      await app.setProjectOrder(reorder(app.prefs.projects, from, to));
    } catch (e) {
      trackMsg = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
  const ROW = "application/x-project-row";
  let dragFrom = -1;
  let newPath = $state("");
  let trackMsg = $state("");
  let fromAdd = $state(false);

  async function track(projects: string[], desktop = app.prefs.includeDesktop) {
    busy = true;
    fromAdd = false;
    trackMsg = "";
    try {
      await app.setTracking(projects, desktop);
    } catch (e) {
      trackMsg = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

  async function addPath() {
    await tryAdd();
    fromAdd = !!trackMsg;
  }

  async function tryAdd() {
    const p = expandHome(app.host.home, newPath.trim()).replace(/\/+$/, "");
    if (!p.startsWith("/")) return void (trackMsg = "Use a full path, like ~/work/app");
    if (isHome(app.host.home, p)) return void (trackMsg = "Pick a project folder, not your home folder");
    if (app.prefs.projects.includes(p)) return void (trackMsg = "Already tracked");
    const st = await app.host.stat(p);
    if (!st?.isDir) return void (trackMsg = "Folder not found");
    await track([...app.prefs.projects, p]);
    if (!trackMsg) newPath = "";
  }
</script>

<section>
  {#if section === "projects"}
  <h3>Tracked projects</h3>
  <ul>
    {#each app.prefs.projects as p, i (p)}
      {@const m = app.prefs.projectMeta[p] ?? {}}
      <li
        class="proj"
        transition:slide={{ duration: dur("base") }}
        class:dim={m.hidden}
        draggable="true"
        ondragstart={(e) => {
          if (e.target !== e.currentTarget) return;
          dragFrom = i;
          e.dataTransfer?.setData(ROW, "");
        }}
        ondragend={() => (dragFrom = -1)}
        ondragover={(e) => dragFrom >= 0 && e.dataTransfer?.types.includes(ROW) && e.preventDefault()}
        ondrop={(e) => {
          if (dragFrom < 0 || !e.dataTransfer?.types.includes(ROW)) return;
          e.preventDefault();
          if (!busy && dragFrom !== i) move(dragFrom, i);
          dragFrom = -1;
        }}
      >
        <span class="path"><LayerMark layer="project-shared" />{p}</span>
        <input value={m.name ?? ""} placeholder={baseName(p)} aria-label="Name for {p}" onchange={(e) => meta(p, { name: e.currentTarget.value })} />
        <Combobox value={m.label ?? ""} options={labels} placeholder="Label" aria-label="Label for {p}" oncommit={(v) => meta(p, { label: v })} />
        <label class="check"><input type="checkbox" checked={!m.hidden} onchange={(e) => meta(p, { hidden: !e.currentTarget.checked })} />Show</label>
        <button onclick={() => move(i, i - 1)} disabled={busy || i === 0} aria-label="Move {p} up">↑</button>
        <button onclick={() => move(i, i + 1)} disabled={busy || i === app.prefs.projects.length - 1} aria-label="Move {p} down">↓</button>
        <button onclick={() => track(app.prefs.projects.filter((x) => x !== p))} disabled={busy}>Remove</button>
      </li>
    {:else}
      <li class="muted">No projects tracked.</li>
    {/each}
  </ul>
  {#if untracked.length}
    <p class="muted">From your Claude Code history:</p>
    <ul>
      {#each untracked as s (s.path)}
        <li class:muted={!s.exists}>
          <span>{s.path}</span>
          {#if s.exists}<button onclick={() => track([...app.prefs.projects, s.path])} disabled={busy}>Add</button>{:else}<small>Folder not found</small>{/if}
        </li>
      {/each}
    </ul>
  {/if}
  <div class="fields">
    <div class="field">
      <label for="proj-add">Add a project folder</label>
      <div class="inline">
        <input id="proj-add" bind:value={newPath} placeholder="~/path/to/project" aria-invalid={fromAdd && !!trackMsg ? "true" : undefined} aria-describedby="proj-add-help" onkeydown={(e) => e.key === "Enter" && addPath()} />
        <button onclick={addPath} disabled={busy || !newPath.trim()}>Add folder</button>
      </div>
      <span id="proj-add-help" class="help" class:bad={!!trackMsg}>{trackMsg || "Use a full path, like ~/work/app"}</span>
    </div>
    <label class="check">
      <input type="checkbox" checked={app.prefs.includeDesktop} onchange={(e) => track(app.prefs.projects, e.currentTarget.checked)} disabled={busy} />
      <span>Include Claude Desktop</span>
    </label>
  </div>
  {:else}
  <div class="fields">
    <fieldset>
      <legend>Built-in Claude</legend>
      <div class="field">
        <label for="app-tier">Model tier</label>
        <select id="app-tier" bind:value={d.tier}><option value="quick">Quick</option><option value="default">Default</option><option value="complex">Complex</option></select>
      </div>
      <div class="field">
        <label for="app-model">Specific model</label>
        <Combobox id="app-model" value={d.model} options={SAMPLE_MODELS} oninput={(v) => (d.model = v)} placeholder="Use the tier" aria-invalid={problem.model ? "true" : undefined} aria-describedby={problem.model ? "app-model-help" : undefined} />
        {#if problem.model}<span id="app-model-help" class="help bad">{problem.model}</span>{/if}
      </div>
      <div class="field">
        <label for="app-effort">Effort</label>
        <select id="app-effort" bind:value={d.effort}><option value="">Not set</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
      </div>
    </fieldset>

    <fieldset>
      <legend>Checks</legend>
      {#each CHECKS as c (c.id)}
        <label class="check">
          <input type="checkbox" checked={!d.off.includes(c.id)} onchange={(e) => (d.off = e.currentTarget.checked ? d.off.filter((x) => x !== c.id) : [...d.off, c.id])} />
          <span>{label(c.id)}</span>
        </label>
      {/each}
    </fieldset>

    <fieldset>
      <legend>History</legend>
      <div class="field">
        <label for="app-drift">Check for changes every (seconds)</label>
        <input id="app-drift" bind:value={d.drift} inputmode="decimal" aria-invalid={problem.drift ? "true" : undefined} aria-describedby="app-drift-help" />
        <span id="app-drift-help" class="help" class:bad={!!problem.drift}>{problem.drift ?? "Minimum 2 seconds"}</span>
      </div>
      <div class="field">
        <label for="app-age">Keep entries for (days)</label>
        <input id="app-age" bind:value={d.age} inputmode="numeric" placeholder="Forever" aria-invalid={problem.age ? "true" : undefined} aria-describedby="app-age-help" />
        <span id="app-age-help" class="help" class:bad={!!problem.age}>{problem.age ?? "Leave empty to keep forever"}</span>
      </div>
      <div class="field">
        <label for="app-entries">Keep at most (entries)</label>
        <input id="app-entries" bind:value={d.entries} inputmode="numeric" placeholder="No limit" aria-invalid={problem.entries ? "true" : undefined} aria-describedby="app-entries-help" />
        <span id="app-entries-help" class="help" class:bad={!!problem.entries}>{problem.entries ?? "Leave empty for no limit"}</span>
      </div>
    </fieldset>

    <fieldset>
      <legend>Diffs</legend>
      <label class="check">
        <input type="checkbox" bind:checked={d.wrap} />
        <span>Wrap long lines in diffs</span>
      </label>
    </fieldset>

    <fieldset>
      <legend>Redaction</legend>
      <div class="field">
        <label for="app-patterns">Extra redaction patterns</label>
        <textarea id="app-patterns" bind:value={d.patterns} rows="3" spellcheck="false" aria-invalid={problem.patterns ? "true" : undefined} aria-describedby="app-patterns-help"></textarea>
        <span id="app-patterns-help" class="help" class:bad={!!problem.patterns}>{problem.patterns ?? "One pattern per line. Keys matching a pattern are hidden from Claude, like token or password."}</span>
      </div>
    </fieldset>

    {#if status}<p class="callout {status.ok ? 'ok' : 'err'}" role="status" in:slide={{ duration: dur("base") }}>{status.text}</p>{/if}
    <div class="form-foot">
      <button class="primary" onclick={save} disabled={busy || !changed || Object.keys(problem).length > 0}>Save</button>
      <button onclick={() => (d = snap())} disabled={busy || !changed}>Revert</button>
    </div>
  </div>
  {/if}
</section>

<style>
  section {
    display: grid;
    gap: var(--s2);
  }
  h3 {
    font-size: var(--t-md);
    font-weight: 600;
    margin: var(--s2) 0 0;
  }
  p {
    margin: 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-radius: var(--r-md);
    background: var(--panel);
    box-shadow: var(--shadow-sm);
  }
  li {
    display: flex;
    gap: var(--s2);
    align-items: center;
    padding: var(--s1) var(--s3);
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  li span {
    flex: 1;
    word-break: break-all;
  }
  .proj {
    flex-wrap: wrap;
  }
  .proj span {
    display: flex;
    gap: var(--s2);
    align-items: center;
    flex: 1 1 100%;
    font-size: var(--t-sm);
    color: var(--text-2);
  }
  .proj input:not([type]),
  .proj :global(.combobox) {
    width: 12rem;
  }
  /* Opacity on the row itself would also fade and trap the label's suggestion list. */
  .dim > :not(:global(.combobox)),
  .dim :global(.combobox > input) {
    opacity: 0.6;
  }
  .inline {
    display: flex;
    gap: var(--s2);
  }
  .inline input {
    flex: 1;
  }
  .help.bad {
    color: var(--err);
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--s3);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--s2);
    font-size: var(--t-md);
    font-weight: 600;
  }
  textarea {
    font: var(--t-sm)/1.5 var(--mono);
  }
</style>
