/*
 * parse.ts — level text format → Level.
 *
 * Map characters:
 *   . or space  empty sky          o  floor          @  start (floor; tower standing unless `start` says)
 *   G  goal hole                   ~  ice (breaks under a standing tower)
 *   1–9  switch (defined in `sw`)  a–h  bridge cells (letter = bridge; open at start if listed in `open`)
 *   *  split pad                   u v  where the two cubes appear (floor)
 * Switch definition: "soft toggle ab" / "heavy open c" / "soft close a".
 */
import { T, type Level, type Orient, type SwitchDef, type SwitchMode } from "./rules";

export interface LevelText {
  id: number;
  name: string;
  tip?: string;
  map: string[];
  sw?: Record<string, string>;
  open?: string;
  start?: Orient;
  best: number;
}

export function parseLevel(src: LevelText): Level {
  const h = src.map.length;
  const w = Math.max(...src.map.map((r) => r.length));
  const n = w * h;
  const tiles = new Uint8Array(n);
  const switchAt = new Int16Array(n).fill(-1);
  const bridgeAt = new Int16Array(n).fill(-1);
  const bridgeLetters: string[] = [];
  const switchKeys: string[] = [];
  const bridgeCells: number[][] = [];
  let start: [number, number] | null = null;
  let goal: [number, number] | null = null;
  let u: [number, number] | null = null, v: [number, number] | null = null;
  let hasSplit = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = src.map[y][x] ?? ".";
    const i = y * w + x;
    if (ch === "." || ch === " ") continue;
    if (ch === "o") tiles[i] = T.Floor;
    else if (ch === "@") { tiles[i] = T.Floor; start = [x, y]; }
    else if (ch === "G") { tiles[i] = T.Goal; goal = [x, y]; }
    else if (ch === "~") tiles[i] = T.Ice;
    else if (ch === "*") { tiles[i] = T.Split; hasSplit = true; }
    else if (ch === "u") { tiles[i] = T.Floor; u = [x, y]; }
    else if (ch === "v") { tiles[i] = T.Floor; v = [x, y]; }
    else if (/[1-9]/.test(ch)) {
      const def = src.sw?.[ch];
      if (!def) throw new Error(`level ${src.id}: switch ${ch} has no definition`);
      tiles[i] = def.startsWith("heavy") ? T.Heavy : T.Soft;
      if (!switchKeys.includes(ch)) switchKeys.push(ch);
      switchAt[i] = switchKeys.indexOf(ch);
    } else if (/[a-h]/.test(ch)) {
      tiles[i] = T.Bridge;
      if (!bridgeLetters.includes(ch)) { bridgeLetters.push(ch); bridgeCells.push([]); }
      const b = bridgeLetters.indexOf(ch);
      bridgeAt[i] = b;
      bridgeCells[b].push(i);
    } else throw new Error(`level ${src.id}: unknown map character "${ch}" at ${x},${y}`);
  }
  if (!start) throw new Error(`level ${src.id}: no start @`);
  if (!goal) throw new Error(`level ${src.id}: no goal G`);
  if (hasSplit && (!u || !v)) throw new Error(`level ${src.id}: split pad needs u and v`);
  const switches: SwitchDef[] = switchKeys.map((k) => {
    const [kind, mode, letters = ""] = src.sw![k].trim().split(/\s+/);
    if (kind !== "soft" && kind !== "heavy") throw new Error(`level ${src.id}: switch ${k}: kind must be soft or heavy`);
    if (!["toggle", "open", "close"].includes(mode)) throw new Error(`level ${src.id}: switch ${k}: mode must be toggle, open or close`);
    const bridges = [...letters].map((c) => {
      const b = bridgeLetters.indexOf(c);
      if (b < 0) throw new Error(`level ${src.id}: switch ${k} names bridge ${c}, which is not on the map`);
      return b;
    });
    return { kind, mode: mode as SwitchMode, bridges };
  });
  let open0 = 0;
  for (const c of src.open ?? "") { const b = bridgeLetters.indexOf(c); if (b >= 0) open0 |= 1 << b; }
  return {
    id: src.id, name: src.name, tip: src.tip ?? "", w, h, tiles, switchAt, bridgeAt, switches, bridgeCells,
    bridgesOpen0: open0, splitTo: hasSplit ? [u!, v!] : null,
    start: { x: start[0], y: start[1], o: src.start ?? "S" }, goal, best: src.best,
  };
}
