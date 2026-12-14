<script lang="ts">
  import { slide } from "svelte/transition";
  import { dur } from "../lib/motion";
  import { availableActions, type Action } from "../lib/actions";
  import { app, canEdit } from "../lib/state.svelte";
  import { href } from "../lib/router.svelte";
  import { effective, type Column } from "../lib/views/effective";
  import { definitionOf } from "../lib/views/tree";
  import { details } from "../lib/views/details";
  import { SKILL_MODES, type SkillState } from "../lib/scan/skill-state";
  import { KIND_LABEL, type Item } from "../lib/scan/model";
  import { projectName } from "../lib/scan/projects";
  import { ENV_NAMES, settingMeta } from "../lib/schema/settings";
  import { itemLayer, layerMark, storedIn } from "../lib/views/layer";
  import { layerRows } from "../lib/views/layers";
  import { truncate, valueText } from "../lib/views/format";
  import { checkTitle } from "../lib/checks";
  import Icon from "./Icon.svelte";
  import LayerMark from "./LayerMark.svelte";
  import Markdown from "./Markdown.svelte";
  import { errorText } from "../lib/util";

  let { item, onedit }: { item: Item; onedit: () => void } = $props();

  const COLS: Column[] = ["desktop", "global", "project-shared", "project-local"];
  const LAYER: Record<string, string> = {
    desktop: "Desktop",
    global: "Global",
    "project-shared": "Project (shared)",
    "project-local": "Project (local)",
    managed: "Managed",
    plugin: "Plugin",
  };

  const layers = $derived(layerRows(app.items, item));
  const overrides = $derived.by(() => {
    const col = COLS.find((c) => c === item.layer);
    if (!col) return [];
    return (item.project ? [item.project] : app.prefs.projects).flatMap((p) => {
      const row = effective(app.items, p).find((r) => r.cells[col]?.itemId === item.id);
      if (!row?.winner || row.winner === col) return [];
      return [{ project: p, layer: row.winner, itemId: row.cells[row.winner]!.itemId }];
    });
  });
  const meta = $derived(item.kind === "setting" && item.layer !== "desktop" ? settingMeta(item.name) : undefined);
  const customEnv = $derived(
    item.kind === "setting" && item.name === "env" && item.value && typeof item.value === "object" ? Object.keys(item.value).filter((k) => !ENV_NAMES.has(k)) : [],
  );
  const isState = $derived(item.kind === "mcp-state" || item.kind === "plugin-state" || item.kind === "skill-state");
  const definition = $derived(isState ? definitionOf(app.items, item) : undefined);
  const lock = $derived(isState ? (item.value as { locked?: string; localLocked?: string }) : undefined);
  const locked = $derived(lock?.locked ?? lock?.localLocked);
  const findings = $derived(app.findings.filter((f) => f.itemId === item.id));
  const id = $derived(item.id);
  // overridable derived: unticks for another item, not when a rescan replaces the same one
  let wholeProject = $derived.by(() => (void id, false));
  const shareable = $derived(isState && availableActions(item, true).length > 0);
  // the destructive one goes last
  const actions = $derived(availableActions(item, wholeProject).sort((a, b) => Number(a === "remove") - Number(b === "remove")));
  const editable = $derived(canEdit(item));
  // a skill's state shows the skill's own text
  const content = $derived(item.kind === "skill-state" && definition ? definition.value : item.value);
  const doc = $derived(
    content && typeof content === "object" && "body" in content && "frontmatter" in content
      ? (content as { frontmatter: Record<string, unknown>; body: string })
      : null,
  );
  const mode = $derived(item.kind === "skill-state" ? (item.value as SkillState).mode : "on");
  const info = $derived(details(app.items, app.plugins, item));
  const description = $derived(meta?.description ?? info.description);
  const folded = $derived(info.rows.length > 0 || !!info.body);
  const show = (v: unknown) => (typeof v === "string" ? v : (JSON.stringify(v, null, 2) ?? "undefined"));

  let pending = $state<Action | null>(null);
  let input = $state({ name: "", json: "" });
  let running = $state<Action | null>(null);
  const busy = $derived(running !== null);
  const PROGRESS: Record<Action, string> = { enable: "Enabling…", disable: "Disabling…", add: "Adding…", remove: "Removing…", install: "Installing…" };

  const needsInput = (a: Action) => a === "add";
  const needsConfirm = (a: Action) => a === "remove";

  async function run(a: Action) {
    if ((needsInput(a) || needsConfirm(a)) && pending !== a) {
      pending = a;
      app.notice = null;
      return;
    }
    running = a;
    app.notice = null;
    let r;
    try {
      r = await app.act(item, a, needsInput(a) ? { name: input.name, ...(item.kind === "mcp" ? { json: input.json } : {}) } : undefined, wholeProject);
    } catch (e) {
      app.notice = { ok: false, text: errorText(e) };
      return;
    } finally {
      running = null;
    }
    if (r.ok || !needsInput(a)) pending = null;
    if (r.ok && needsInput(a)) input = { name: "", json: "" };
    app.notice = r.ok ? { ok: true, text: r.message ?? `${a[0].toUpperCase() + a.slice(1)} done.` } : { ok: false, text: r.message };
  }
</script>

{#snippet raw()}
  {#if doc}
    {#if Object.keys(doc.frontmatter).length}<pre>{show(doc.frontmatter)}</pre>{/if}
    <pre>{doc.body}</pre>
  {:else}
    <pre>{show(content)}</pre>
  {/if}
{/snippet}

<article>
  <header>
    <h2>{item.name}</h2>
    <p class="meta">
      <LayerMark layer={storedIn(item, wholeProject)} prefix="Stored in" />
      <span class="badge">{KIND_LABEL[item.kind]}</span>
      {#if item.disabled}<span class="badge warn">disabled</span>{:else if mode !== "on"}<span class="badge">{SKILL_MODES[mode]}</span>{/if}
    </p>
    {#if description}<p class="desc">{#if meta?.deprecated}<b>Deprecated.</b> {/if}{description}</p>{/if}
  </header>

  {#if item.error}<p class="callout err">{item.error}</p>{/if}
  {#if locked}<p class="callout">{locked}</p>{/if}
  {#each findings as f}
    <p class="callout {f.severity === 'error' ? 'err' : f.severity === 'warning' ? 'warn' : ''}"><b>{checkTitle(f.check)}</b> {f.message}</p>
  {/each}

  {#if layers}
    <section>
      <h3>Layers</h3>
      <ul>
        {#each layers as row (row.layer)}
          {@const mark = layerMark(row.layer)}
          {@const text = row.state === "unset" ? "" : valueText(row.value)}
          <li class={row.state} style="--hue: var({mark.token})">
            <span class="band"><Icon name={mark.icon} /></span>
            <span class="name">{mark.label}{#if row.state === "applies"}<span class="sr">{", "}</span><b>applies</b>{:else if row.state === "beaten"}<span class="sr">, overridden</span>{/if}</span>
            {#if row.state === "unset"}
              <span class="val">not set</span>
            {:else}
              <code class="val" title={text}>{truncate(text, 80)}</code>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <dl>
    <dt class="faint">File</dt>
    <dd><code>{item.file}</code></dd>
    {#if item.keyPath}
      <dt class="faint">Key</dt>
      <dd><code>{item.keyPath.join(".")}</code></dd>
    {/if}
    {#if item.project}
      <dt class="faint">Project</dt>
      <dd>{item.project}</dd>
    {/if}
    {#if definition}
      <dt class="faint">Defined in</dt>
      <dd><LayerMark layer={itemLayer(definition)} /> <a href={href("home", definition.id)}>{definition.file}</a></dd>
    {/if}
    {#if customEnv.length}
      <dt class="faint">Custom variables</dt>
      <dd>{customEnv.join(", ")}</dd>
    {/if}
    {#if item.fromPlugin}
      <dt class="faint">Provided by</dt>
      <dd>Plugin {item.fromPlugin}</dd>
    {/if}
    {#if overrides.length}
      <dt class="faint">Overridden by</dt>
      <dd>
        {#each overrides as o}
          <LayerMark layer={o.layer} decorative /> <a href={href("home", o.itemId)}>{LAYER[o.layer]} in {projectName(app.prefs.projectMeta, o.project)}</a><br />
        {/each}
      </dd>
    {/if}
    {#each info.rows as r}
      <dt class="faint">{r.label}</dt>
      {#if r.links}
        <dd class="links">
          {#each r.links as l (l.itemId)}<a href={href("home", l.itemId)}>{l.label}</a>{/each}
        </dd>
      {:else if r.label === "Command" || r.label === "URL"}
        <dd class="text"><code>{r.text}</code></dd>
      {:else}
        <dd class="text">{r.text}</dd>
      {/if}
    {/each}
  </dl>

  {#if shareable}
    <label class="check"><input type="checkbox" bind:checked={wholeProject} disabled={busy} /> Apply to the whole project</label>
  {/if}
  <div class="actions">
    {#if editable}<button class="primary" onclick={onedit}>Edit</button>{/if}
    {#each actions as a (a)}
      <button onclick={() => run(a)} disabled={busy} aria-busy={running === a} class={{ danger: a === "remove" }}>
        {#if running === a}<span class="spinner" aria-hidden="true"></span>{/if}
        {running === a ? PROGRESS[a] : pending === a && needsConfirm(a) ? `Confirm remove ${item.name}` : a[0].toUpperCase() + a.slice(1)}
      </button>
    {/each}
    <span class="more">
      <a class="link-btn" href={href("timeline", item.file)}><Icon name="history" /> History</a>
      <a class="link-btn" href={href("ask", item.id)}><Icon name="sparkle" /> Ask Claude</a>
    </span>
  </div>

  {#if pending === "add"}
    <form class="add" onsubmit={(e) => (e.preventDefault(), run("add"))}>
      <input placeholder={item.kind === "plugin" ? "name@marketplace" : "Server name"} bind:value={input.name} />
      {#if item.kind === "mcp"}
        <textarea rows="4" placeholder={'{"command": "npx", "args": []}'} bind:value={input.json} spellcheck="false"></textarea>
      {/if}
      <div>
        <button type="submit" disabled={busy || !input.name.trim()} aria-busy={running === "add"}>
          {#if running === "add"}<span class="spinner" aria-hidden="true"></span>{/if}
          {running === "add" ? PROGRESS.add : "Add"}
        </button>
        <button type="button" onclick={() => (pending = null)}>Cancel</button>
      </div>
    </form>
  {/if}
  <span class="sr" role="status">{running ? "Applying change…" : ""}</span>
  {#if app.notice}<p class="callout {app.notice.ok ? 'ok' : 'err'}" role="status" in:slide={{ duration: dur("base") }}>{app.notice.text}</p>{/if}

  {#if info.body}<div class="doc"><Markdown text={info.body} /></div>{/if}

  {#if folded}
    {#key id}
      <details>
        <summary>Raw value</summary>
        {@render raw()}
      </details>
    {/key}
  {:else}
    <h3>Value</h3>
    {@render raw()}
  {/if}
  {#each item.sources ?? [] as src (src.file)}
    <h3>Extension settings</h3>
    <p class="src"><code>{src.file}</code></p>
    <pre>{show(src.value)}</pre>
  {/each}
</article>

<style>
  article {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s3);
    padding: 0 var(--s5) var(--s6);
  }
  h2 {
    margin: 0;
    font-family: var(--serif);
    font-size: var(--t-xl);
    font-weight: 600;
    letter-spacing: -0.01em;
    word-break: break-all;
  }
  h3 {
    margin: var(--s4) 0 0;
    font-size: var(--t-sm);
    font-weight: 600;
    color: var(--text-2);
  }
  section h3 {
    margin: 0 0 var(--s2);
  }
  ul {
    display: grid;
    gap: var(--s1);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--t-sm);
  }
  li {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr);
    align-items: center;
    min-height: var(--row-h);
    border-radius: var(--r-sm);
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .band {
    align-self: stretch;
    display: grid;
    place-items: center;
    padding: 0 var(--s2);
    border-radius: var(--r-sm) 0 0 var(--r-sm);
    color: var(--hue);
    background: color-mix(in srgb, var(--hue) 14%, var(--bg));
  }
  .name {
    padding: 0 var(--s2);
    color: var(--text-2);
    white-space: nowrap;
  }
  .name b {
    margin-left: var(--s2);
    font-weight: 600;
  }
  .val {
    min-width: 0;
    padding: 0 var(--s2) 0 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: right;
    font-family: var(--mono);
    background: none;
  }
  li.applies {
    background: color-mix(in srgb, var(--hue) 18%, var(--bg));
    color: var(--text);
    box-shadow: none;
  }
  li.applies .band {
    color: var(--hue);
    background: color-mix(in srgb, var(--hue) 32%, var(--bg));
  }
  li.applies .name,
  li.applies .val {
    color: var(--text);
  }
  li.beaten .val {
    text-decoration: line-through;
    color: var(--text-2);
  }
  li.neutral .val {
    color: var(--text);
  }
  li.unset .val {
    font-style: italic;
    font-family: inherit;
    color: var(--text-2);
  }
  /* Forced colours drop the tint, so the applying row needs a line of its own. */
  @media (forced-colors: active) {
    li.applies {
      outline: 2px solid CanvasText;
      outline-offset: -2px;
    }
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s1);
    margin: var(--s1) 0 0;
  }
  .desc {
    margin: var(--s2) 0 0;
    overflow-wrap: anywhere;
  }
  .src {
    margin: 0;
    color: var(--text-2);
    font-size: var(--t-sm);
    word-break: break-all;
  }
  dl {
    display: grid;
    grid-template-columns: fit-content(7rem) minmax(0, 1fr);
    gap: var(--s2) var(--s3);
    margin: 0;
    font-size: var(--t-sm);
  }
  dt,
  dd {
    overflow-wrap: anywhere;
  }
  dd {
    margin: 0;
  }
  .text {
    white-space: pre-wrap;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s1) var(--s3);
  }
  .doc {
    margin-top: var(--s4);
    overflow-wrap: anywhere;
  }
  summary {
    margin-top: var(--s4);
    font-size: var(--t-sm);
    color: var(--text-2);
  }
  details pre {
    margin-top: var(--s2);
  }
  dd a {
    color: var(--link);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s2);
  }
  .more {
    display: flex;
    gap: var(--s2);
    margin-left: auto;
  }
  .actions .link-btn {
    display: inline-flex;
    align-items: center;
    gap: var(--s1);
  }
  button[aria-busy="true"] {
    display: inline-flex;
    align-items: center;
    gap: var(--s2);
  }
  .spinner {
    flex: none;
    width: 0.9em;
    height: 0.9em;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: var(--r-full);
    /* a zero --dur-slow under reduced motion stops the turn; the label still says what runs */
    animation: spin calc(var(--dur-slow) * 3) linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  .add {
    display: grid;
    gap: var(--s2);
    max-width: 32rem;
  }
  pre {
    font-size: var(--t-sm);
    line-height: 1.5;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 28rem;
  }
</style>
