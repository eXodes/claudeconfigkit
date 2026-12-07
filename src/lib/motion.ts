/** Milliseconds of a duration token, read from CSS so reduced motion applies to scripted motion too. */
export function dur(name: "fast" | "base" | "slow"): number {
  if (typeof document === "undefined") return 0;
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--dur-${name}`).trim();
  // The CSS minifier may rewrite 120ms as .12s.
  return parseFloat(value) * (value.endsWith("ms") ? 1 : 1000) || 0;
}
