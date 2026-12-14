// Saved progress: best gem count per room and the rooms cleared. Saves merge (union, best count), so
// two tabs or a stale host copy never lose a clear.
import { order } from "../levels/campaign";

export interface Progress { schema: 5; cleared: string[]; gems: Record<string, number> }
export const progressKey = "milo-toto.rooms.v5";
export const emptyProgress = (): Progress => ({ schema: 5, cleared: [], gems: {} });

function clean(v: unknown): Progress {
  const out = emptyProgress();
  if (!v || typeof v !== "object") return out;
  const o = v as Partial<Progress>;
  if (Array.isArray(o.cleared)) for (const id of o.cleared) if (typeof id === "string" && !out.cleared.includes(id)) out.cleared.push(id);
  if (o.gems && typeof o.gems === "object") for (const [id, n] of Object.entries(o.gems)) {
    if (typeof n === "number" && Number.isFinite(n)) out.gems[id] = Math.max(0, Math.min(3, Math.round(n)));
  }
  return out;
}

export function mergeProgress(a: unknown, b?: unknown): Progress {
  const x = clean(a), y = clean(b);
  for (const id of y.cleared) if (!x.cleared.includes(id)) x.cleared.push(id);
  for (const [id, n] of Object.entries(y.gems)) x.gems[id] = Math.max(x.gems[id] ?? 0, n);
  return x;
}

/** ZOOM-BE order: the first room is open, every other room opens when the one before it is cleared. */
export function isOpen(p: Progress, id: string, unlockAll = false): boolean {
  const i = order.indexOf(id);
  if (i < 0) return false;
  return unlockAll || i === 0 || p.cleared.includes(id) || p.cleared.includes(order[i - 1]);
}

export const totalGems = (p: Progress) => order.reduce((n, id) => n + (p.gems[id] ?? 0), 0);
