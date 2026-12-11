<script lang="ts">
  import { errorText } from "../lib/util";
  import { app } from "../lib/state.svelte";
  import { route } from "../lib/router.svelte";
  import { fly } from "svelte/transition";
  import { dur } from "../lib/motion";
  import Tree from "../components/Tree.svelte";
  import Inspector from "../components/Inspector.svelte";
  import Editor from "../components/Editor.svelte";
  import Overview from "../components/Overview.svelte";
  import { TREE_WIDTH, clampTreeWidth } from "../lib/prefs";

  let editing = $derived.by(() => (void route.param, false));
  const item = $derived(app.items.find((i) => i.id === app.selected));

  let width = $state(app.prefs.treeWidth ?? TREE_WIDTH.default);
  let dragging = $state(false);
  let homeEl: HTMLElement;

  let savedWidth = app.prefs.treeWidth ?? TREE_WIDTH.default;
  const save = () => {
    if (width === savedWidth) return;
    savedWidth = width;
    return app.setTreeWidth(width).catch((e) => (app.notice = { ok: false, text: errorText(e) }));
  };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    const w = e.clientX - homeEl.getBoundingClientRect().left;
    if (Number.isFinite(w)) width = clampTreeWidth(w);
  };
  const end = () => {
    if (!dragging) return;
    dragging = false;
    save();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    width = clampTreeWidth(width + (e.key === "ArrowRight" ? 16 : -16));
    save();
  };

  $effect(() => {
    void route.param;
    app.notice = null;
  });
</script>

<div class={["home", { dragging }]} bind:this={homeEl} style:--tree-w="{width}px">
  <div class="pane tree">
    <Tree items={app.items} findings={app.findings} projects={app.prefs.projects} missing={app.missingProjects} meta={app.prefs.projectMeta} plugins={app.plugins} selected={app.selected} />
  </div>
  <!-- a focusable separator is a widget per WAI-ARIA; svelte only knows it as non-interactive -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="divider"
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize sidebar"
    tabindex="0"
    aria-valuenow={width}
    aria-valuemin={TREE_WIDTH.min}
    aria-valuemax={TREE_WIDTH.max}
    onpointerdown={(e) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragging = true;
    }}
    onpointermove={move}
    onpointerup={end}
    onpointercancel={end}
    onkeydown={key}
    ondblclick={() => {
      width = TREE_WIDTH.default;
      save();
    }}
  ></div>
  <div class="pane main">
    <!-- One key for all three views: a key inside an if branch would be new each switch and never play. -->
    {#key item ? `${editing}:${item.id}` : ""}
      <div class="swap" in:fly={{ y: -4, duration: dur("base") }}>
        {#if item && editing}
          <Editor {item} onclose={() => (editing = false)} />
        {:else if item}
          <Inspector {item} onedit={() => (editing = true)} />
        {:else}
          <Overview />
        {/if}
      </div>
    {/key}
  </div>
</div>

<style>
  .home {
    display: grid;
    grid-template-columns: min(var(--tree-w), 50%) auto minmax(var(--inspector-min), 1fr);
    height: 100%;
    min-height: 0;
  }
  .pane {
    overflow: auto;
    min-height: 0;
  }
  .main {
    min-width: 0;
  }
  .swap {
    height: 100%;
  }
  .home.dragging {
    user-select: none;
  }
  .divider {
    width: 8px;
    cursor: col-resize;
    touch-action: none;
    background: linear-gradient(var(--line), var(--line)) center / 1px 100% no-repeat;
  }
  .divider:focus-visible {
    --ring: var(--ring-inset);
    outline-offset: -1px;
  }
  .divider:hover,
  .divider:focus-visible,
  .dragging .divider {
    background-image: linear-gradient(var(--link), var(--link));
    background-size: 2px 100%;
  }
</style>
