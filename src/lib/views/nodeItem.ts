import type { Item } from "../scan/model";

// The first item a graph node owns, using the same project filter the graph applies.
export function representative(items: Item[], nodeId: string, project?: string): Item | undefined {
  const sep = nodeId.indexOf(":");
  const type = nodeId.slice(0, sep);
  const name = nodeId.slice(sep + 1);
  const inView = (i: Item) => {
    if (i.layer === "managed") return false;
    const proj = i.layer === "project-shared" || i.layer === "project-local";
    return !proj || !project || i.project === project;
  };
  const pool = items.filter(inView);
  switch (type) {
    case "layer":
      return pool.find((i) => i.layer === name);
    case "project":
      return pool.find((i) => (i.layer === "project-shared" || i.layer === "project-local") && i.project === name);
    case "plugin":
      return pool.find((i) => i.kind === "plugin" && i.name === name) ?? pool.find((i) => i.fromPlugin === name);
    case "mcp": {
      // plugin servers are keyed mcp:plugin:<plugin id>:<server>
      if (name.startsWith("plugin:")) {
        const cut = name.lastIndexOf(":");
        const from = name.slice(7, cut);
        return pool.find((i) => i.kind === "mcp" && i.fromPlugin === from && i.name === name.slice(cut + 1));
      }
      return pool.find((i) => i.kind === "mcp" && i.name === name);
    }
    default:
      return undefined;
  }
}
