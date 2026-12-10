<script lang="ts">
  import { slide } from "svelte/transition";
  import { flip } from "svelte/animate";
  import { dur } from "../lib/motion";
  import { app, canEdit } from "../lib/state.svelte";
  import { sha256 } from "../lib/history/hash";
  import { getAt } from "../lib/json/keypath";
  import { parseFrontmatter } from "../lib/scan/frontmatter";
  import { projectName } from "../lib/scan/projects";
  import { formFields, parseField, PINNED, showField, type Field } from "../lib/schema/settings";
  import { effective } from "../lib/views/effective";
  import { layerFile, overriddenBy, setFrontmatterKey, targets } from "../lib/views/prefs";
  import LayerMark from "./LayerMark.svelte";
  import SettingInput from "./SettingInput.svelte";
  import Combobox from "./Combobox.svelte";

  const FIELDS = formFields();
  const common = FIELDS.filter((f) => PINNED.includes(f.key.join(".")));
  const rest = FIELDS.filter((f) => !PINNED.includes(f.key.join(".")));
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
  const shown = (f: Field) => drafts[id(f)] ?? showField(current(f));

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
    const p = parseField(f, drafts[id(f)] ?? "");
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
  let open = $state(false);
  let want = $state(false);
  const toggle = (e: Event) => {
    e.preventDefault();
    if (want) want = false;
    else open = want = true;
  };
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
    <span class="help"><LayerMark layer={target.layer} /> <code>{file.replace(app.host.home, "~")}</code></span>
  </div>


  {#snippet row(f: Field)}
    {@const over = overriddenBy(app.items, target, f.key, app.prefs.projects, rows, app.prefs.projectMeta)}
    {@const value = shown(f)}
    {@const ignored = id(f) === "permissions.defaultMode" && target.layer !== "global" && (value === "auto" || value === "bypassPermissions")}
    <div class="field">
      <label for="s-{id(f)}" title={f.description}><code>{id(f)}</code></label>
      <div class="inline">
        <SettingInput id="s-{id(f)}" field={f} {value} oninput={(s) => (drafts[id(f)] = s)} />
        <button onclick={() => save(f)} disabled={busy || drafts[id(f)] === undefined || drafts[id(f)] === showField(current(f))}>Save</button>
      </div>
      {#if over.length || ignored || f.description}
        <span class="help notes">
          {#if over.length}
            <span class="over">
              <span class="over-lead">Overridden by</span>
              {#each over as o (o.layer + o.label)}
                <span class="layer-pill"><LayerMark layer={o.layer} decorative />{o.layer === "managed" ? "Managed policy" : o.label}</span>
              {/each}
            </span>
          {/if}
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

  <details {open}>
    <summary onclick={toggle}>All settings <span class="muted">{rest.length}</span></summary>
    {#if want}
      <div transition:slide={{ duration: dur("base") }} onoutroend={() => (open = false)}>
        <input class="filter" type="search" bind:value={filter} placeholder="Filter settings" aria-label="Filter settings" />
        <div class="fields">
          {#each shownRest as f (id(f))}<div animate:flip={{ duration: dur("base") }}>{@render row(f)}</div>{/each}
        </div>
        <p class="muted">Lists, objects, hooks and env are edited from Home.</p>
      </div>
    {/if}
  </details>

  <fieldset>
    <legend>Agent models</legend>
    {#if agents.length}
      <div class="fields">
        {#each agents as a, i (a.id)}
          <div class="field">
            <label for="agent-{i}" title={a.file}>{a.name} <small class="where"><LayerMark layer={a.layer} />{a.project ? projectName(app.prefs.projectMeta, a.project) : "Global"}</small></label>
            <div class="inline">
              <Combobox id="agent-{i}" value={agentDrafts[a.file] ?? agentModel(a.value)} options={AGENT_MODELS} oninput={(v) => (agentDrafts[a.file] = v)} placeholder="Not set" />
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
    font-size: var(--t-sm);
    font-weight: 600;
    color: var(--text-2);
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
  .field .inline :global(.combobox) {
    flex: 1;
    min-width: 0;
  }
  .field .inline :global(:is(input, select, textarea)) {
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
  .over,
  .where {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--s1) var(--s2);
    align-items: center;
  }
  .over-lead {
    color: var(--text-2);
  }
  summary {
    cursor: default;
    font-size: var(--t-sm);
    font-weight: 600;
    color: var(--text-2);
    margin: var(--s2) 0;
  }
  .filter {
    width: 100%;
    max-width: 36rem;
    box-sizing: border-box;
    margin-bottom: var(--s2);
  }
</style>
