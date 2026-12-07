import raw from "./settings-meta.json";

export type Meta = {
  type?: string | string[];
  enum?: unknown[];
  options?: unknown[];
  default?: unknown;
  description?: string;
  deprecated?: true;
  managed?: true;
  globalConfig?: true;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  items?: { type?: string; enum?: unknown[] };
  properties?: Record<string, Meta>;
};

export const SETTINGS: Record<string, Meta> = raw.settings as Record<string, Meta>;

// Keys the config reference documents that the schema lacks, where the form needs them.
const REFERENCE: Record<string, Meta> = {
  maxEffortLevel: {
    type: "string",
    enum: ["low", "medium", "high", "xhigh", "max"],
    description: "Cap on the effort level; the lowest cap across scopes applies and max means no cap.",
  },
};
const ALL: Record<string, Meta> = { ...SETTINGS, ...REFERENCE };
export const settingMeta = (key: string): Meta | undefined => (Object.hasOwn(ALL, key) ? ALL[key] : undefined);
export const ENV_NAMES: ReadonlySet<string> = new Set(raw.env);

export const isSettingsFile = (path: string) => /\/\.claude\/settings(\.local)?\.json$/.test(path);

export const metaAt = (keyPath: string[]): Meta | undefined =>
  keyPath.length === 1 ? settingMeta(keyPath[0]) : keyPath.length === 2 ? settingMeta(keyPath[0])?.properties?.[keyPath[1]] : undefined;

export function rangeError(m: Meta | undefined, v: unknown): string | null {
  if (!m || typeof v !== "number") return null;
  if (m.minimum !== undefined && v < m.minimum) return `at least ${m.minimum}`;
  if (m.exclusiveMinimum !== undefined && v <= m.exclusiveMinimum) return `more than ${m.exclusiveMinimum}`;
  if (m.maximum !== undefined && v > m.maximum) return `at most ${m.maximum}`;
  if (m.exclusiveMaximum !== undefined && v >= m.exclusiveMaximum) return `less than ${m.exclusiveMaximum}`;
  return null;
}

const typeOf = (v: unknown) =>
  v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v;

const show = (v: unknown) => JSON.stringify(v);

function check(key: string, m: Meta | undefined, v: unknown): string[] {
  if (!m || v === undefined) return [];
  const t = typeOf(v);
  const types = [m.type ?? []].flat();
  if (types.length && !types.includes(t) && !(t === "integer" && types.includes("number")))
    return [`"${key}" should be ${types.join(" or ")}, not ${t}`];
  if (m.enum && !m.enum.includes(v)) return [`"${key}" should be one of ${m.enum.map(show).join(", ")}`];
  const range = rangeError(m, v);
  return range ? [`"${key}" should be ${range}`] : [];
}

// Schema mismatches for a settings key path ([] means the whole file); advisory only.
export function settingWarnings(keyPath: string[], value: unknown): string[] {
  const isObj = (v: unknown): v is Record<string, unknown> => typeOf(v) === "object";
  if (!keyPath.length) return isObj(value) ? Object.entries(value).flatMap(([k, v]) => settingWarnings([k], v)) : [];
  if (keyPath.length > 2) return [];
  const key = keyPath.join(".");
  const out = check(key, metaAt(keyPath), value);
  if (out.length || keyPath.length > 1) return out;
  if (keyPath[0] === "permissions" && isObj(value))
    return Object.entries(value).flatMap(([k, v]) => check(`permissions.${k}`, SETTINGS.permissions.properties?.[k], v));
  if (keyPath[0] === "env" && isObj(value))
    return Object.entries(value).flatMap(([k, v]) => (typeof v === "string" ? [] : [`"env.${k}" should be string, not ${typeOf(v)}`]));
  return out;
}

export type Field = { key: string[]; type: "text" | "select" | "bool" | "int" | "number" | "list"; options?: string[]; suggest?: string[]; description?: string };

export const PINNED = [
  "model", "effortLevel", "maxEffortLevel", "permissions.defaultMode", "alwaysThinkingEnabled", "fastMode", "outputStyle", "language",
  "theme", "editorMode", "autoUpdatesChannel", "autoMemoryEnabled", "cleanupPeriodDays",
];

function field(key: string[], m: Meta): Field | null {
  const types = [m.type ?? []].flat().filter((t) => t !== "null");
  if (types.length !== 1) return null;
  const description = m.description;
  const strs = (a?: unknown[]) => a?.filter((x): x is string => typeof x === "string");
  if (types[0] === "boolean") return { key, type: "bool", description };
  if (types[0] === "integer") return { key, type: "int", description };
  if (types[0] === "number") return { key, type: "number", description };
  if (types[0] === "array" && m.items?.type === "string")
    return { key, type: "list", ...(m.items.enum ? { options: strs(m.items.enum) } : {}), description };
  if (types[0] !== "string") return null;
  if (m.enum) return { key, type: "select", options: strs(m.enum), description };
  return { key, type: "text", ...(m.options ? { suggest: strs(m.options) } : {}), description };
}

export function fieldAt(keyPath: string[]): Field | null {
  const m = metaAt(keyPath);
  return m ? field(keyPath, m) : null;
}

// Scalar settings the Preferences form offers; object and array keys stay in the Home editor.
export function formFields(): Field[] {
  const offer = (key: string[], m: Meta) => {
    const f = m.deprecated || m.managed || m.globalConfig ? null : field(key, m);
    return f && f.type !== "list" ? [f] : [];
  };
  const all = Object.entries(ALL).flatMap(([k, m]) => {
    if (k === "$schema") return [];
    if (k === "permissions") return Object.entries(m.properties ?? {}).flatMap(([n, q]) => offer([k, n], q));
    return offer([k], m);
  });
  const rank = (f: Field) => {
    const i = PINNED.indexOf(f.key.join("."));
    return i < 0 ? PINNED.length : i;
  };
  return all.sort((a, b) => rank(a) - rank(b) || (a.key.join(".") < b.key.join(".") ? -1 : 1));
}

export const showField = (v: unknown): string =>
  v === undefined ? "" : typeof v === "boolean" ? (v ? "on" : "off") : Array.isArray(v) ? v.join("\n") : String(v);

// An undefined value means "remove the key"; a string result is the error message.
export function parseField(f: Field, s: string): { value: unknown } | string {
  const t = s.trim();
  // An empty list stays: a missing allowlist means no restriction, an empty one blocks all.
  if (f.type === "list") return { value: t.split("\n").map((l) => l.trim()).filter(Boolean) };
  if (!t) return { value: undefined };
  if (f.type === "bool") return { value: t === "on" };
  if (f.type === "int" && !/^-?\d+$/.test(t)) return "Use a whole number";
  if (f.type !== "int" && f.type !== "number") return { value: t };
  if (!Number.isFinite(Number(t))) return "Use a number";
  const range = rangeError(metaAt(f.key), Number(t));
  return range ? `${f.key.join(".")} must be ${range}` : { value: Number(t) };
}

export type Part = { name: string; field: Field };

const oneLine = (v: unknown) => typeof v === "string" && !/[\r\n]/.test(v);

function fits(f: Field, v: unknown): boolean {
  if (v === undefined) return true;
  if (f.type === "bool") return typeof v === "boolean";
  if (f.type === "int" || f.type === "number") return typeof v === "number";
  if (f.type === "list") return Array.isArray(v) && v.every(oneLine);
  return oneLine(v);
}

// null means the value can only be edited as JSON.
export function formParts(keyPath: string[], value: unknown): Part[] | null {
  if (keyPath.length !== 1) return null;
  if (keyPath[0] !== "permissions") {
    const f = fieldAt(keyPath);
    return f && fits(f, value) ? [{ name: "", field: f }] : null;
  }
  if (value !== undefined && typeOf(value) !== "object") return null;
  const obj = (value ?? {}) as Record<string, unknown>;
  const parts: Part[] = [];
  for (const name of Object.keys(SETTINGS.permissions.properties ?? {})) {
    const f = fieldAt(["permissions", name]);
    if (Object.hasOwn(obj, name) && !(f && fits(f, obj[name]))) return null;
    if (f) parts.push({ name, field: f });
  }
  return parts;
}

// Only drafted parts change; everything else in base is kept as it was.
export function formValue(parts: Part[], base: unknown, drafts: Record<string, string>): { value: unknown } | string {
  let value = base;
  for (const { name, field } of parts) {
    if (!Object.hasOwn(drafts, name)) continue;
    const p = parseField(field, drafts[name]);
    if (typeof p === "string") return p;
    const had = name ? (value as Record<string, unknown> | undefined)?.[name] : value;
    if (had === undefined && Array.isArray(p.value) && !p.value.length) continue;
    if (!name) return p;
    const next = { ...(value as Record<string, unknown> | undefined) };
    if (p.value === undefined) delete next[name];
    else next[name] = p.value;
    value = next;
  }
  if (base === undefined && value && !Object.keys(value).length) return { value: undefined };
  return { value };
}
