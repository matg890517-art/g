/*
 * rules.test.ts — the requirements doc's test cases 1–10 on small made-up boards, plus
 * "every level can be finished and best is right".
 */
import { describe, expect, it } from "vitest";
import { parseLevel } from "../src/core/parse";
import { LEVELS, LEVEL_TEXTS } from "../src/core/levels";
import { move, startState, starsFor, swap, type State } from "../src/core/rules";
import { replay, solve } from "../src/core/solver";

const L = (map: string[], extra: Partial<Parameters<typeof parseLevel>[0]> = {}) => parseLevel({ id: 0, name: "t", map, best: 0, ...extra });
const go = (l: ReturnType<typeof L>, s: State, ds: string) => {
  let r = { state: s, outcome: "ok" } as any;
  for (const ch of ds.split(" ")) { const [d, c] = [ch[0], ch[1]]; r = move(l, r.state, { d: d as any, cube: c === undefined ? undefined : (Number(c) as 0 | 1) }); if (r.outcome !== "ok") break; }
  return r;
};

describe("tower rolls (case 1)", () => {
  const l = L(["ooooooo", "ooooooo", "ooo@ooo", "ooooooo", "oooooooG"]);
  it("standing + right = lying on the 2 tiles to the right; lying + along = standing", () => {
    const r = move(l, startState(l), { d: "R" })!;
    expect(r.state.p).toEqual({ t: "block", x: 4, y: 2, o: "X" });
    expect(move(l, r.state, { d: "R" })!.state.p).toEqual({ t: "block", x: 6, y: 2, o: "S" });
    expect(move(l, r.state, { d: "D" })!.state.p).toEqual({ t: "block", x: 4, y: 3, o: "X" });
    const up = move(l, startState(l), { d: "U" })!;
    expect(up.state.p).toEqual({ t: "block", x: 3, y: 0, o: "Y" });
    expect(move(l, up.state, { d: "D" })!.state.p).toEqual({ t: "block", x: 3, y: 2, o: "S" });
    expect(move(l, startState(l), { d: "L" })!.state.p).toEqual({ t: "block", x: 1, y: 2, o: "X" });
  });
});

describe("falls, ice, goal (cases 2, 3, 7)", () => {
  it("any part over empty space falls", () => {
    const l = L(["o@o.", "oooG"]);
    expect(move(l, startState(l), { d: "U" })!.outcome).toBe("fall");
    expect(move(l, startState(l), { d: "L" })!.outcome).toBe("fall");          // one tile left of x=0
    expect(move(l, startState(l), { d: "R" })!.outcome).toBe("fall");          // (3,0) is sky
  });
  it("standing on ice breaks it; lying on it is safe", () => {
    const l = L(["@~~~G"]);
    const r1 = move(l, startState(l), { d: "R" })!;
    expect(r1.outcome).toBe("ok");
    const r2 = move(l, r1.state, { d: "R" })!;
    expect(r2.outcome).toBe("fall");
    expect(r2.breaks.length).toBe(1);
  });
  it("wins only standing on the goal; lying over it is fine", () => {
    const l = L(["@oGoo"]);
    const r1 = move(l, startState(l), { d: "R" })!;     // lying on (1,0)(2,0) = over the goal
    expect(r1.outcome).toBe("ok");
    const l2 = L(["@ooG"]);
    expect(go(l2, startState(l2), "R R").outcome).toBe("win");
    expect(go(L(["@oGo"]), startState(L(["@oGo"])), "R").outcome).toBe("ok");
  });
});

describe("switches and bridges (cases 4, 5)", () => {
  it("soft fires on any touch, heavy only standing", () => {
    const l = L(["@1oo2ooG", "aaaaaaaa"], { sw: { "1": "soft toggle a", "2": "heavy toggle a" } });
    const r1 = move(l, startState(l), { d: "R" })!;     // lying over the soft switch
    expect(r1.fired).toEqual([0]);
    expect(r1.state.bridges).toBe(1);
    const r2 = move(l, r1.state, { d: "R" })!;          // standing at x=3
    const r3 = move(l, r2.state, { d: "R" })!;          // lying over x=4,5 (heavy at 4) → no fire
    expect(r3.fired).toEqual([]);
    const l2 = L(["@oo2G", "aaaaa"], { sw: { "2": "heavy toggle a" } });
    const s = move(l2, move(l2, startState(l2), { d: "R" })!.state, { d: "R" })!; // standing on heavy at x=3
    expect(s.fired).toEqual([0]);
    expect(s.state.bridges).toBe(1);
  });
  it("toggle flips each time; open-only and close-only never reverse", () => {
    const mk = (mode: string, open = "") => L(["@1oo1oo1ooG", "aaaaaaaaaaa"], { sw: { "1": `soft ${mode} a` }, open });
    for (const [mode, open, want] of [["toggle", "", [1, 0, 1]], ["open", "", [1, 1, 1]], ["close", "a", [0, 0, 0]]] as const) {
      const l = mk(mode, open);
      let s = startState(l); const seen: number[] = [];
      for (let i = 0; i < 3; i++) { const a = move(l, s, { d: "R" })!; seen.push(a.state.bridges); s = move(l, a.state, { d: "R" })!.state; }
      expect(seen, mode).toEqual(want);
    }
  });
  it("a closed bridge doesn't hold; closing one under the tower drops it", () => {
    const l = L(["@aG"]);
    expect(move(l, startState(l), { d: "R" })!.outcome).toBe("fall");
    const l2 = L(["@1aG"], { sw: { "1": "soft close a" }, open: "a" });
    expect(move(l2, startState(l2), { d: "R" })!.outcome).toBe("fall");
  });
});

describe("split pad (case 6)", () => {
  const l = L(["@oo*o", "ooooo", "u.o.v", "o.o.o", "ooooG"], { sw: {} });
  const split = () => go(l, startState(l), "R R");
  it("standing on the pad makes 2 cubes at u and v", () => {
    const r = split();
    expect(r.state.p).toEqual({ t: "cubes", c: [[0, 2], [4, 2]], active: 0 });
    expect(r.split).toBe(true);
  });
  it("swap changes the active cube; cubes don't win; side by side they join", () => {
    let s = swap(split().state);
    expect(s.p.t === "cubes" && s.p.active).toBe(1);
    const toGoal = go(l, s, "D1 D1");                 // cube 1 onto the goal: no win
    expect(toGoal.outcome).toBe("ok");
    expect(toGoal.state.p.t).toBe("cubes");
    const join = go(l, split().state, "D0 D0 R0 R0 R0");   // cube 0 walks to (3,4); cube 1 at (4,2)… not adjacent
    expect(join.state.p.t).toBe("cubes");
    const join2 = go(l, join.state, "D1");            // cube 1 to (4,3): next to (3,4)? no (diagonal)
    expect(join2.state.p.t).toBe("cubes");
    const join3 = go(l, join2.state, "D1");           // cube 1 to (4,4): side by side with (3,4) → tower lying X
    expect(join3.state.p).toEqual({ t: "block", x: 3, y: 4, o: "X" });
  });
  it("cubes press soft switches but not heavy ones", () => {
    const l2 = L(["@oo*", "oooo", "u1.v", "o2.o", "aaaG"], { sw: { "1": "soft open a", "2": "heavy open a" } });
    const s = go(l2, startState(l2), "R R").state;
    expect(move(l2, s, { d: "R", cube: 0 })!.fired).toEqual([0]);
    expect(move(l2, s, { d: "D", cube: 0 })!.fired).toEqual([]);    // onto (0,3), plain floor
    const onHeavy = go(l2, s, "D0 R0");
    expect(onHeavy.state.bridges).toBe(0);
  });
});

describe("stars (case 9)", () => {
  it("≤ best = 3, ≤ best + 30% = 2, else 1", () => {
    expect([10, 13, 14].map((m) => starsFor(10, m))).toEqual([3, 2, 1]);
  });
});


describe("campaign", () => {
  it("contains 80 sequential levels", () => {
    expect(LEVELS).toHaveLength(80);
    expect(LEVELS.map((l) => l.id)).toEqual(Array.from({ length: 80 }, (_, i) => i + 1));
  });
});


describe("new campaign mechanics", () => {
  it("every placed mechanic in levels 25–80 changes the shortest route", () => {
    const shortest = (src: (typeof LEVEL_TEXTS)[number]) => solve(parseLevel(src))?.length ?? null;
    for (const src of LEVEL_TEXTS.filter((l) => l.id >= 25)) {
      const base = src.best;
      for (const key of Object.keys(src.sw ?? {})) {
        const without = { ...src, map: src.map.map((row) => row.split(key).join("o")), sw: { ...(src.sw ?? {}) } };
        delete without.sw[key];
        expect(shortest(without), `level ${src.id}: switch ${key}`).not.toBe(base);
      }
      const bridges = [...new Set(src.map.join("").split("").filter((ch) => /[a-h]/.test(ch)))];
      for (const bridge of bridges) {
        const sw = Object.fromEntries(Object.entries(src.sw ?? {}).map(([key, value]) => {
          const parts = value.split(/\s+/);
          if (parts[2]) parts[2] = parts[2].split(bridge).join("");
          return [key, parts.slice(0, 2).concat(parts[2] ? [parts[2]] : []).join(" ")];
        }));
        const without = {
          ...src,
          map: src.map.map((row) => row.split(bridge).join(".")),
          sw,
          open: (src.open ?? "").split(bridge).join(""),
        };
        expect(shortest(without), `level ${src.id}: bridge ${bridge}`).not.toBe(base);
      }
      if (src.map.join("").includes("~")) {
        const without = { ...src, map: src.map.map((row) => row.split("~").join("o")) };
        expect(shortest(without), `level ${src.id}: ice`).not.toBe(base);
      }
      if (src.map.join("").includes("*")) {
        const without = { ...src, map: src.map.map((row) => row.replace(/[ *uv]/g, (ch) => ch === " " ? " " : ".")) };
        expect(shortest(without), `level ${src.id}: split pad`).not.toBe(base);
      }
    }
  });
});

describe("every level can be finished, and best is the shortest route", () => {
  for (const l of LEVELS) {
    it(`level ${l.id} ${l.name}`, () => {
      const path = solve(l);
      expect(path, `level ${l.id} has no route`).not.toBeNull();
      expect(replay(l, path!).outcome).toBe("win");
      expect(path!.length, `level ${l.id}: best should be ${path!.length}`).toBe(l.best);
    });
  }
});
