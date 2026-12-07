<script lang="ts">
  import { slide } from "svelte/transition";
  import { dur } from "../lib/motion";
  import { app, canEdit } from "../lib/state.svelte";
  import { sha256 } from "../lib/history/hash";
  import { getAt } from "../lib/json/keypath";
  import { parseFrontmatter } from "../lib/scan/frontmatter";
  import { projectName } from "../lib/scan/projects";
  import { formFields, metaAt, PINNED, rangeError, type Field } from "../lib/schema/settings";
  import { effective } from "../lib/views/effective";
  import { layerFile, overriddenBy, setFrontmatterKey, targets } from "../lib/views/prefs";

  const FIELDS = formFields();
  const common = FIELDS.filter((f) => PINNED.includes(f.key.join(".")));
  const rest = FIELDS.filter((f) => !PINNED.includes(f.key.join(".")));
  const ALIASES = ["default", "best", "sonnet", "opus", "haiku", "fable", "sonnet[1m]", "opus[1m]", "opusplan", "opusplan[1m]", "claude-sonnet-5", "claude-opus-5-5"];
  const AGENT_MODELS = ["inherit", "sonnet", "opus", "haiku", "fable", "claude-sonnet-5", "claude-opus-5-5"];

  const options = $derived(targets(app.prefs.projects, app.prefs.projectMeta));
  let targetId = $state("global");
  const target = $derived((options.find((o) => o.id === targetId) ?? options[0]).target);
  const file = $derived(layerFile(app.host.home, target));
  const rows = $derived(new Map(app.prefs.projects.map((p) => [p, effective(app.items, p)])));

  let drafts = $state<Record<string, string>>({});
  let status = $state<{ ok: boolean; text: string } | null>(null);
  let busy = $state(false);
  const id = (f: Field) => f.key.join(".");

  const current = (f: Field): unknown => {
    const it = app.items.find((i) => i.file === file && i.kind === "setting" && i.name === f.key[0]);
    return it ? getAt(it.value, f.key.slice(1)) : undefined;
  };
  const show = (v: unknown) => (v === undefined ? "" : typeof v === "boolean" ? (v ? "on" : "off") : String(v));
  const shown = (f: Field) => drafts[id(f)] ?? show(current(f));

  function parse(f: Field, s: string): { value: unknown } | string {
    const t = s.trim();
    if (!t) return { value: undefined };
    if (f.type === "bool") return { value: t === "on" };
    if (f.type === "int" && !/^-?\d+$/.test(t)) return "Use a whole number";
    if (f.type === "number" && !Number.isFinite(Number(t))) return "Use a number";
    if (f.type !== "int" && f.type !== "number") return { value: t };
    const range = rangeError(metaAt(f.key), Number(t));
    return range ? `${id(f)} must be ${range}` : { value: Number(t) };
  }

  async function run(fn: () => Promise<{ ok: true } | { ok: false; reason: string; message: string }>, done: string) {
    busy = true;
    status = null;
    try {
      const r = await fn();
      if (r.ok) status = { ok: true, text: done };
      else if (r.reason === "conflict") {
        status = { ok: false, text: "This changed on disk. The current value is shown now." };
        await app.refresh(false);
      } else status = { ok: false, text: r.message };
      return r.ok || r.reason === "conflict";
    } catch (e) {
      status = { ok: false, text: e instanceof Error ? e.message : String(e) };
      return false;
    } finally {
      busy = false;
    }
  }

  async function save(f: Field) {
    const p = parse(f, drafts[id(f)] ?? "");
    if (typeof p === "string") return void (status = { ok: false, text: p });
    const label = options.find((o) => o.id === targetId)?.label ?? "Global";
    if (await run(() => app.writeKey(file, f.key, p.value, current(f), "preferences"), `Saved ${id(f)} in ${label}.`)) delete drafts[id(f)];
  }

  const agents = $derived(app.items.filter((i) => i.kind === "agent" && canEdit(i)));
  const agentModel = (v: unknown) => {
    const m = (v as { frontmatter?: Record<string, unknown> })?.frontmatter?.model;
    return typeof m === "string" ? m : "";
  };
  let filter = $state("");
  const shownRest = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    return q ? rest.filter((f) => `${id(f)} ${f.description ?? ""}`.toLowerCase().includes(q)) : rest;
  });

  let agentDrafts = $state<Record<string, string>>({});

  async function saveAgent(file: string, name: string) {
    const v = (agentDrafts[file] ?? "").trim();
    if (/["\n]/.test(v)) return void (status = { ok: false, text: "Model names cannot contain quotes or line breaks" });
    const ok = await run(async () => {
      const text = await app.host.read(file);
      if (text === null) return { ok: false, reason: "io", message: "The agent file is gone" };
      const next = setFrontmatterKey(text, "model", v || undefined);
      if (!parseFrontmatter(next).ok) return { ok: false, reason: "invalid", message: "Could not update the frontmatter" };
      return app.writeFile(file, next, await sha256(text), "preferences");
    }, `Saved the model for ${name}.`);
    if (ok) delete agentDrafts[file];
  }
</script>

<section>
  <div class="field">
    <label for="write-target">Write to</label>
    <select id="write-target" bind:value={targetId} onchange={() => ((drafts = {}), (status = null))}>
      {#each options as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
    </select>
    <span class="help"><code>{file.replace(app.host.home, "~")}</code></span>
  </div>

  <datalist id="model-aliases">{#each ALIASES as a}<option value={a}></option>{/each}</datalist>
  <datalist id="agent-models">{#each AGENT_MODELS as a}<option value={a}></option>{/each}</datalist>

  {#snippet row(f: Field)}
    {@const over = overriddenBy(app.items, target, f.key, app.prefs.projects, rows, app.prefs.projectMeta)}
    {@const value = shown(f)}
    {@const ignored = id(f) === "permissions.defaultMode" && target.layer !== "global" && (value === "auto" || value === "bypassPermissions")}
    <div class="field">
      <label for="s-{id(f)}" title={f.description}><code>{id(f)}</code></label>
      <div class="inline">
        {#if f.type === "select" || f.type === "bool"}
          <select id="s-{id(f)}" value={value} onchange={(e) => (drafts[id(f)] = e.currentTarget.value)}>
            <option value="">Not set</option>
            {#if f.type === "select" && value && !f.options!.includes(value)}<option value={value}>{value}</option>{/if}
            {#each f.type === "bool" ? ["on", "off"] : f.options! as o}<option value={o}>{f.type === "bool" ? (o === "on" ? "On" : "Off") : o}</option>{/each}
          </select>
        {:else}
          <input id="s-{id(f)}" value={value} oninput={(e) => (drafts[id(f)] = e.currentTarget.value)} list={id(f) === "model" ? "model-aliases" : f.suggest ? `opts-${id(f)}` : undefined} inputmode={f.type === "int" ? "numeric" : f.type === "number" ? "decimal" : undefined} placeholder="Not set" />
          {#if f.suggest}<datalist id="opts-{id(f)}">{#each f.suggest as o}<option value={o}></option>{/each}</datalist>{/if}
        {/if}
        <button onclick={() => save(f)} disabled={busy || drafts[id(f)] === undefined || drafts[id(f)] === show(current(f))}>Save</button>
      </div>
      {#if over.length || ignored || f.description}
        <span class="help notes">
          {#if over.length}<span class="badge warn">Overridden by {over.join(", ")}</span>{/if}
          {#if ignored}
            <span class="badge warn">Ignored from project files</span>
          {/if}
          {#if !over.length && f.description}<span>{f.description}</span>{/if}
        </span>
      {/if}
    </div>
  {/snippet}

  <div class="fields">
    {#each common as f (id(f))}{@render row(f)}{/each}
  </div>

  <details>
    <summary>All settings <span class="muted">{rest.length}</span></summary>
    <input class="filter" type="search" bind:value={filter} placeholder="Filter settings" aria-label="Filter settings" />
    <div class="fields">
      {#each shownRest as f (id(f))}{@render row(f)}{/each}
    </div>
    <p class="muted">Lists, objects, hooks and env are edited from Home.</p>
  </details>

  <fieldset>
    <legend>Agent models</legend>
    {#if agents.length}
      <div class="fields">
        {#each agents as a, i (a.id)}
          <div class="field">
            <label for="agent-{i}" title={a.file}>{a.name} <small>{a.project ? projectName(app.prefs.projectMeta, a.project) : "Global"}</small></label>
            <div class="inline">
              <input id="agent-{i}" value={agentDrafts[a.file] ?? agentModel(a.value)} oninput={(e) => (agentDrafts[a.file] = e.currentTarget.value)} list="agent-models" placeholder="Not set" />
              <button onclick={() => saveAgent(a.file, a.name)} disabled={busy || agentDrafts[a.file] === undefined || agentDrafts[a.file] === agentModel(a.value)}>Save</button>
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <p class="help">No editable agents.</p>
    {/if}
  </fieldset>

  {#if status}<p class="callout {status.ok ? 'ok' : 'err'}" role="status" in:slide={{ duration: dur("base") }}>{status.text}</p>{/if}
</section>

<style>
  section {
    display: grid;
    gap: var(--s4);
  }
  p {
    margin: 0;
  }
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
  }
  legend {
    font-weight: 600;
    padding: 0;
    margin-bottom: var(--s2);
  }
  code,
  small {
    color: var(--text-2);
    font-size: var(--t-sm);
  }
  label code {
    color: var(--text);
    word-break: break-all;
  }
  .inline {
    display: flex;
    gap: var(--s2);
  }
  .field .inline :is(input, select) {
    flex: 1;
    min-width: 0;
    width: auto;
  }
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s2);
    align-items: center;
  }
  summary {
    cursor: default;
    font-weight: 600;
    margin: var(--s2) 0;
  }
  .filter {
    width: 100%;
    max-width: 36rem;
    box-sizing: border-box;
    margin-bottom: var(--s2);
  }
</style>
