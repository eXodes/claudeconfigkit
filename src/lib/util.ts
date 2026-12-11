export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const fileName = (p: string) => p.slice(p.lastIndexOf("/") + 1);
export const parentDir = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
