<script lang="ts">
  import { app } from "../lib/state.svelte";
  import { CHECKS } from "../lib/checks";
  import { expandHome } from "../lib/platform/host";
  import { reorder } from "../lib/views/prefs";
  import { baseName, isHome, suggestProjects, type ProjectMeta } from "../lib/scan/projects";

  let { section, dirty = $bindable(false) }: { section: "projects" | "app"; dirty?: boolean } = $props();

  const snap = () => {
    const { claude, disabledChecks, driftMs, retention, redactPatterns } = $state.snapshot(app.prefs);
    return {
      tier: claude.modelTier,
      model: claude.model ?? "",
      effort: claude.effort ?? "",
      off: disabledChecks,
      drift: String(driftMs / 1000),
      age: retention.maxAgeDays ? String(retention.maxAgeDays) : "",
      entries: retention.maxEntries ? String(retention.maxEntries) : "",
      patterns: redactPatterns.join("\n"),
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
  const posInt = (s: string) => (s.trim() ? (/^\d+$/.test(s.trim()) && Number(s) > 0 ? Number(s) : NaN) : undefined);

  const problem = $derived.by(() => {
    const secs = Number(d.drift);
    if (!Number.isFinite(secs) || secs < 2) return "Check for changes every 2 seconds or more";
    if (Number.isNaN(posInt(d.age)) || Number.isNaN(posInt(d.entries))) return "Retention limits must be whole numbers";
    if (/["\n]/.test(d.model.trim())) return "Model names cannot contain quotes";
    for (const p of d.patterns.split("\n").filter((x) => x.trim()))
      try {
        new RegExp(p.trim(), "i");
      } catch {
        return `Not a valid pattern: ${p.trim()}`;
      }
    return null;
  });

  async function save() {
    if (problem) return;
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
  suggestProjects(app.host).then((s) => (suggestions = s)).catch(() => {});
  const untracked = $derived(suggestions.filter((s) => !app.prefs.projects.includes(s.path)));
  const labels = $derived([...new Set(Object.values(app.prefs.projectMeta).flatMap((m) => (m.label ? [m.label] : [])))]);
  const meta = (p: string, patch: ProjectMeta) => app.setProjectMeta(p, patch).catch((e) => (trackMsg = e instanceof Error ? e.message : String(e)));
  async function move(from: number, to: number) {
    if (busy) return;
    busy = true;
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

  async function track(projects: string[], desktop = app.prefs.includeDesktop) {
    busy = true;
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
        <span>{p}</span>
        <input value={m.name ?? ""} placeholder={baseName(p)} aria-label="Name for {p}" onchange={(e) => meta(p, { name: e.currentTarget.value })} />
        <input value={m.label ?? ""} placeholder="Label" list="project-labels" aria-label="Label for {p}" onchange={(e) => meta(p, { label: e.currentTarget.value })} />
        <label class="check"><input type="checkbox" checked={!m.hidden} onchange={(e) => meta(p, { hidden: !e.currentTarget.checked })} />Show</label>
        <button onclick={() => move(i, i - 1)} disabled={busy || i === 0} aria-label="Move {p} up">↑</button>
        <button onclick={() => move(i, i + 1)} disabled={busy || i === app.prefs.projects.length - 1} aria-label="Move {p} down">↓</button>
        <button onclick={() => track(app.prefs.projects.filter((x) => x !== p))} disabled={busy}>Remove</button>
      </li>
    {:else}
      <li class="muted">No projects tracked.</li>
    {/each}
  </ul>
  <datalist id="project-labels">{#each labels as l}<option value={l}></option>{/each}</datalist>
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
  <div class="row">
    <input bind:value={newPath} placeholder="~/path/to/project" aria-label="Project folder" onkeydown={(e) => e.key === "Enter" && addPath()} />
    <button onclick={addPath} disabled={busy || !newPath.trim()}>Add folder</button>
  </div>
  <label class="check">
    <input type="checkbox" checked={app.prefs.includeDesktop} onchange={(e) => track(app.prefs.projects, e.currentTarget.checked)} disabled={busy} />
    Include Claude Desktop
  </label>
  {#if trackMsg}<p class="callout err">{trackMsg}</p>{/if}
  {:else}
  <h3>Built-in Claude</h3>
  <div class="grid">
    <span>Model tier</span>
    <select bind:value={d.tier}><option value="quick">Quick</option><option value="default">Default</option><option value="complex">Complex</option></select>
    <span>Specific model</span>
    <input bind:value={d.model} placeholder="Use the tier" list="sample-models" />
    <span>Effort</span>
    <select bind:value={d.effort}><option value="">Not set</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
  </div>
  <datalist id="sample-models"><option value="claude-sonnet-5-5"></option><option value="claude-opus-5-5"></option></datalist>

  <h3>Checks</h3>
  {#each CHECKS as c (c.id)}
    <label class="check">
      <input type="checkbox" checked={!d.off.includes(c.id)} onchange={(e) => (d.off = e.currentTarget.checked ? d.off.filter((x) => x !== c.id) : [...d.off, c.id])} />
      {label(c.id)}
    </label>
  {/each}

  <h3>History</h3>
  <div class="grid">
    <span>Check for changes every (seconds)</span>
    <input bind:value={d.drift} inputmode="decimal" />
    <span>Keep entries for (days)</span>
    <input bind:value={d.age} inputmode="numeric" placeholder="Forever" />
    <span>Keep at most (entries)</span>
    <input bind:value={d.entries} inputmode="numeric" placeholder="No limit" />
  </div>

  <h3>Extra redaction patterns</h3>
  <p class="muted">One pattern per line. Keys matching a pattern are hidden from Claude, like token or password.</p>
  <textarea bind:value={d.patterns} rows="3" spellcheck="false" aria-label="Extra redaction patterns"></textarea>

  {#if problem && changed}<p class="callout err">{problem}</p>{/if}
  {#if status}<p class="callout {status.ok ? 'ok' : 'err'}" role="status">{status.text}</p>{/if}
  <div class="row">
    <button class="primary" onclick={save} disabled={busy || !changed || !!problem}>Save</button>
    <button onclick={() => (d = snap())} disabled={busy || !changed}>Revert</button>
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
    box-shadow: var(--shadow-1);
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
    flex: 1 1 100%;
    font-size: var(--t-sm);
    color: var(--text-2);
  }
  .proj input:not([type]) {
    width: 12rem;
  }
  .dim {
    opacity: 0.6;
  }
  .grid {
    display: grid;
    grid-template-columns: 15rem 14rem;
    gap: var(--s2) var(--s3);
    align-items: center;
  }
  .row {
    display: flex;
    gap: var(--s2);
  }
  .row input {
    width: 22rem;
  }
  .check {
    display: flex;
    gap: var(--s2);
    align-items: center;
  }
  textarea {
    max-width: 36rem;
    font: var(--t-sm)/1.5 var(--mono);
  }
</style>
