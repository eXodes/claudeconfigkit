<script lang="ts">
  import { sha256 } from "../lib/history/hash";
  import { getAt, parseJson } from "../lib/json/keypath";
  import { app, validateText } from "../lib/state.svelte";
  import { fieldAt, formParts, formValue, isSettingsFile, parseField, settingWarnings, showField } from "../lib/schema/settings";
  import type { Item } from "../lib/scan/model";
  import DiffView from "./DiffView.svelte";
  import SettingInput from "./SettingInput.svelte";

  let { item, onclose }: { item: Item; onclose: () => void } = $props();

  const keyed = $derived(!!item.keyPath);
  const pretty = (v: unknown) => JSON.stringify(v, null, 2) ?? "";
  const settingKey = $derived(item.kind === "setting" && isSettingsFile(item.file) ? item.keyPath : undefined);
  const hasForm = $derived(settingKey?.length === 1 && (settingKey[0] === "permissions" || !!fieldAt(settingKey)));

  let original = $state("");
  let text = $state("");
  let baseHash = $state<string | null>(null);
  let baseValue = $state<unknown>(undefined);
  let mode = $state<"form" | "json">("json");
  let formBase = $state.raw<unknown>(undefined);
  // Replaced, never mutated: an entry exists only once its control was edited.
  let drafts = $state.raw<Record<string, string>>({});
  let loaded = $state(false);
  let saving = $state(false);
  let showDiff = $state(false);
  let failure = $state("");
  let conflict = $state<{ current: string | null; value?: unknown } | null>(null);

  async function load(current?: string | null) {
    failure = "";
    conflict = null;
    if (item.keyPath) {
      const raw = current === undefined ? await app.host.read(item.file) : current;
      const p = raw === null ? null : parseJson(raw);
      const value = p?.ok ? getAt(p.value, item.keyPath) : current === undefined ? item.value : undefined;
      baseValue = value;
      original = text = pretty(value);
      formBase = value;
      drafts = {};
      mode = settingKey && formParts(settingKey, value) ? "form" : "json";
    } else {
      const raw = current === undefined ? await app.host.read(item.file) : current;
      baseHash = raw === null ? null : await sha256(raw);
      original = text = raw ?? "";
    }
    loaded = true;
  }

  // Home remounts the editor per item id; refreshes hand in a new item object and must not reload the text.
  load().catch((e) => (failure = `Could not read ${item.file}: ${e instanceof Error ? e.message : e}`));

  const parts = $derived(settingKey ? formParts(settingKey, formBase) : null);
  const result = $derived(mode === "form" ? formValue(parts!, formBase, drafts) : null);
  const invalid = $derived(
    typeof result === "string" ? parts!.find((p) => Object.hasOwn(drafts, p.name) && typeof parseField(p.field, drafts[p.name]) === "string")?.name : undefined,
  );
  const current = $derived(result === null ? text : typeof result === "string" ? original : pretty(result.value));

  const error = $derived.by(() => {
    if (result !== null) return typeof result === "string" ? result : null;
    if (keyed || item.file.endsWith(".json")) {
      const p = parseJson(text);
      return p.ok ? null : `Invalid JSON: ${p.error}`;
    }
    return validateText(item.file, text);
  });

  const warnings = $derived.by(() => {
    if (error || !isSettingsFile(item.file)) return [];
    const p = parseJson(current);
    return p.ok ? settingWarnings(item.keyPath ?? [], p.value) : [];
  });

  const canToggle = $derived.by(() => {
    if (mode === "form") return !error && current !== "";
    const p = parseJson(text);
    return p.ok && !!formParts(settingKey!, p.value);
  });

  function toggle() {
    if (mode === "form") {
      text = current;
      mode = "json";
    } else {
      formBase = JSON.parse(text);
      drafts = {};
      mode = "form";
    }
  }

  const shown = (name: string) => drafts[name] ?? showField(name ? getAt(formBase, [name]) : formBase);

  async function save() {
    saving = true;
    failure = "";
    let r;
    try {
      r = keyed
        ? await app.saveKey(item, result && typeof result !== "string" ? result.value : JSON.parse(text), baseValue)
        : await app.saveText(item.file, text, baseHash);
    } catch (e) {
      failure = `Save failed: ${e instanceof Error ? e.message : e}`;
      return;
    } finally {
      saving = false;
    }
    if (r.ok) return onclose();
    if (r.reason === "conflict") {
      const cur = r.current ?? null;
      if (keyed && cur !== null) {
        const p = parseJson(cur);
        conflict = { current: cur, value: p.ok ? getAt(p.value, item.keyPath!) : undefined };
      } else conflict = { current: cur };
    } else failure = r.message;
  }

  const conflictText = $derived(conflict ? (keyed ? pretty(conflict.value) : (conflict.current ?? "")) : "");
</script>

<section>
  <header>
    <h2>Edit {item.name}</h2>
    <code>{item.file}{#if item.keyPath}{" · "}{item.keyPath.join(".")}{/if}</code>
  </header>

  {#if conflict}
    <div class="conflict">
      <p class="callout warn">This changed on disk since you opened it. The current content is shown below with your edits as changes.</p>
      <DiffView before={conflictText} after={current} />
      <div class="row">
        <button onclick={() => load(conflict!.current)}>Reload</button>
        <button onclick={() => (conflict = null)}>Keep editing</button>
      </div>
    </div>
  {/if}

  {#if loaded}
    {#if mode === "form"}
      <div class="fields">
        {#each parts! as { name, field } (name)}
          {@const id = name ? `setting-${name}` : "setting"}
          <div class="field">
            <label for={id} title={field.description}>{field.key.at(-1)}</label>
            <SettingInput {id} {field} value={shown(name)} oninput={(s) => (drafts = { ...drafts, [name]: s })} errorId={name === invalid ? "setting-error" : undefined} />
          </div>
        {/each}
      </div>
    {:else}
      <textarea bind:value={text} spellcheck="false" aria-invalid={!!error}></textarea>
    {/if}
    {#if error}<p id="setting-error" class="callout err">{error}</p>{:else}<p class="status">{current === original ? "No changes" : "Valid"}</p>{/if}
    {#each warnings as w}<p class="callout warn">{w}</p>{/each}
    {#if showDiff && current !== original}<DiffView before={original} after={current} />{/if}
  {/if}
  {#if failure}<p class="callout err">{failure}</p>{/if}

  <div class="row">
    <button class="primary" onclick={save} disabled={!loaded || saving || !!error || current === original || !!conflict}>Save</button>
    <button onclick={() => (showDiff = !showDiff)} disabled={current === original}>{showDiff ? "Hide changes" : "Show changes"}</button>
    <button onclick={onclose}>Cancel</button>
    {#if loaded && hasForm}<button onclick={toggle} disabled={!canToggle}>{mode === "form" ? "Edit as JSON" : "Edit as form"}</button>{/if}
  </div>
</section>

<style>
  section {
    padding: 0 1.5rem 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-height: 0;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
  }
  code {
    color: var(--text-2);
    font-size: 12px;
    word-break: break-all;
  }
  textarea {
    min-height: 22rem;
    resize: vertical;
    font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
    tab-size: 2;
  }
  textarea[aria-invalid="true"] {
    border-color: var(--err);
  }
  .status,
  .callout {
    font-size: var(--t-sm);
  }
  .status {
    margin: 0;
    color: var(--text-2);
  }
  .row {
    display: flex;
    gap: 0.4rem;
  }
  .conflict {
    display: grid;
    gap: 0.5rem;
  }
</style>
