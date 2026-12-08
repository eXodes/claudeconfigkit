import type { Item } from "./model";
import { isManaged, managedEntry } from "./plugins";

export type SkillMode = "on" | "name-only" | "user-invocable-only" | "off";
export type SkillState = { mode: SkillMode; locked?: string };

export const SKILL_MODES: Record<Exclude<SkillMode, "on">, string> = { off: "disabled", "name-only": "name only", "user-invocable-only": "user only" };

export const skillSettings = (items: Item[]) => items.filter((i) => i.kind === "setting" && i.name === "skillOverrides" && !i.error);
// only files that name the skill, since managed files merge
const naming = (settings: Item[], name: string) => settings.filter((s) => Object.hasOwn(Object(s.value), name));

// The closest settings file that names a skill decides: managed, local, shared, then user. Plugin skills ignore these.
export function skillMode(items: Item[], name: string, project?: string): SkillMode {
  const set = naming(skillSettings(items), name);
  const val = (s?: Item) => (s?.value as Record<string, unknown> | undefined)?.[name];
  const at = (f: (s: Item) => boolean) => val(set.filter(f).at(-1));
  const mode = String(
    val(managedEntry(set)) ??
      (project && (at((s) => s.layer === "project-local" && s.project === project) ?? at((s) => s.layer === "project-shared" && s.project === project))) ??
      at((s) => s.layer === "global" && s.file.endsWith("/settings.json")),
  );
  return Object.hasOwn(SKILL_MODES, mode) ? (mode as SkillMode) : "on";
}

// How each skill a project loads is visible there. A toggle is written to the project's local settings.
export function skillStateItems(items: Item[], projects: string[], home: string): Item[] {
  // as a JSON key, __proto__ would be dropped on write
  const skills = items.filter((i) => i.kind === "skill" && !i.fromPlugin && i.name !== "__proto__");
  const inherited = skills.filter((i) => i.layer === "global" || i.layer === "managed").map((i) => i.name);
  const own = new Map<string, string[]>();
  for (const i of skills) if (i.project) (own.get(i.project) ?? own.set(i.project, []).get(i.project)!).push(i.name);
  // filtered once: there is one state per skill per project
  const settings = skillSettings(items);
  const managed = settings.filter(isManaged);
  return projects.flatMap((p) => {
    const file = `${p}/.claude/settings.local.json`;
    return [...new Set([...inherited, ...(own.get(p) ?? [])])].map((name): Item => {
      const mode = skillMode(settings, name, p);
      const locked = naming(managed, name).length ? "Set by your organization" : p === home ? "The home folder's local settings are not a per-project override" : undefined;
      return {
        id: `project-local:${p}:${file}#skillOverrides.${name}:skill-state:${name}`,
        kind: "skill-state", name, layer: "project-local", project: p, file,
        value: { mode, ...(locked ? { locked } : {}) } satisfies SkillState,
        readonly: false, ...(mode === "off" ? { disabled: true } : {}),
      };
    });
  });
}
