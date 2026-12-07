import { flushSync } from "svelte";

export const PAGES = ["home", "map", "effective", "timeline", "ask", "preferences"] as const;
export type Page = (typeof PAGES)[number];
export type Route = { page: Page; param?: string };

export function parse(hash: string): Route {
  const [p, ...rest] = hash.replace(/^#\/?/, "").split("/");
  const page = PAGES.find((x) => x === p) ?? "home";
  const raw = rest.join("/");
  let param: string | undefined;
  try {
    param = raw ? decodeURIComponent(raw) : undefined;
  } catch {
    param = raw;
  }
  return param === undefined ? { page } : { page, param };
}

export const href = (page: Page, param?: string) => `#/${page}${param ? `/${encodeURIComponent(param)}` : ""}`;

export const route = $state<Route>(parse(typeof location === "undefined" ? "" : location.hash));

// Reads the hash when it runs, so a delayed transition callback never restores a stale route.
const apply = () => {
  const r = parse(location.hash);
  route.page = r.page;
  route.param = r.param;
};

// The page snapshots paint above the top layer, so they would cover a dialog that is still fading out.
const dialogFading = () =>
  document.getAnimations?.().some((a) => (a.effect as KeyframeEffect | null)?.target instanceof HTMLDialogElement) ?? false;

if (typeof window !== "undefined")
  window.addEventListener("hashchange", () => {
    if (
      !document.startViewTransition ||
      parse(location.hash).page === route.page ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      dialogFading()
    )
      return apply();
    document.startViewTransition(() => {
      apply();
      flushSync();
    });
  });

export const go = (page: Page, param?: string) => {
  location.hash = href(page, param);
};
