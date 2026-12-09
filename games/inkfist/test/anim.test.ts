import { describe, expect, it } from "vitest";
import { ATTACK_DEFS, Blender, CLIPS, STRIKE_LIMB, attackTime, locoPose, sampleClip, sampleMove, type AnimFace, type Clip } from "../src/core/anim";
import { BONE, joints, type Joints, type Pose } from "../src/core/pose";
import { Sim, DT } from "../src/core/sim";
import { Bot } from "../src/core/bot";

const J = (p: Pose) => joints(p, 0, 0, 1, 1);
const POINTS: (keyof Joints)[] = ["hip", "mid", "neck", "head", "shoulder", "elbowF", "handF", "elbowB", "handB", "kneeF", "footF", "kneeB", "footB"];
/** The biggest distance any joint moved between two poses (metres). */
function moved(a: Pose, b: Pose): number {
  const ja = J(a), jb = J(b);
  let m = 0;
  for (const k of POINTS) {
    const p = ja[k] as { x: number; y: number }, q = jb[k] as { x: number; y: number };
    m = Math.max(m, Math.hypot(p.x - q.x, p.y - q.y));
  }
  return m;
}
const STANCE = sampleClip(CLIPS.stance, 0);
const samples = (c: Clip, n = 60) => Array.from({ length: n + 1 }, (_, i) => (c.dur * i) / n);
const AIRBORNE = new Set(["air", "airpunch", "divekick", "slamAir"]);

describe("animation clips", () => {
  it("every attack has a clip whose hit key lands exactly on the attack's hit moment", () => {
    for (const [id, def] of Object.entries(ATTACK_DEFS)) {
      const c = CLIPS[id];
      expect(c, id).toBeTruthy();
      expect(c.dur, id).toBeCloseTo(def.dur, 9);
      expect(c.hit!, id).toBeCloseTo(def.hit * def.dur, 9);
      expect(c.keys.some((k) => Math.abs(k.t - c.hit!) < 1e-9), `${id} has a key at its hit`).toBe(true);
      // the player maps attack progress onto the clip: hit → hit, start → 0, end → end, also when sped up
      expect(attackTime(c, def.hit, def.hit)).toBeCloseTo(c.hit!, 9);
      expect(attackTime(c, 0, def.hit)).toBe(0);
      expect(attackTime(c, 1, def.hit)).toBeCloseTo(c.dur, 9);
      // the face shouts from the hit on
      const out: { face?: AnimFace } = {};
      sampleClip(c, c.hit! + 1e-6, STANCE, out);
      expect(out.face, id).toBe("shout");
    }
  });

  it("keys are in order, start at 0 and fit inside the clip", () => {
    for (const c of Object.values(CLIPS)) {
      expect(c.keys[0].t, c.id).toBe(0);
      for (let i = 1; i < c.keys.length; i++) expect(c.keys[i].t, c.id).toBeGreaterThanOrEqual(c.keys[i - 1].t);
      expect(c.keys[c.keys.length - 1].t, c.id).toBeLessThanOrEqual(c.dur + 1e-9);
    }
  });

  it("no pose comes out broken: real numbers, head above hips, hands in reach, feet not in the floor", () => {
    for (const c of Object.values(CLIPS)) {
      for (const t of samples(c)) {
        const p = sampleClip(c, t, STANCE);
        const j = J(p);
        for (const k of POINTS) {
          const q = j[k] as { x: number; y: number };
          expect(Number.isFinite(q.x) && Number.isFinite(q.y), `${c.id} ${k} at ${t}`).toBe(true);
        }
        expect(j.head.y, `${c.id} head at ${t}`).toBeGreaterThan(j.hip.y);
        const arm = (BONE.upperArm + BONE.foreArm) * 1.25;
        expect(Math.hypot(j.handF.x - j.shoulder.x, j.handF.y - j.shoulder.y), `${c.id} front hand`).toBeLessThanOrEqual(arm);
        expect(Math.hypot(j.handB.x - j.shoulder.x, j.handB.y - j.shoulder.y), `${c.id} back hand`).toBeLessThanOrEqual(arm);
        if (!AIRBORNE.has(c.id)) {
          expect(Math.min(j.footF.y, j.footB.y), `${c.id} feet at ${t}`).toBeGreaterThan(-0.06);
        }
      }
    }
  });

  it("feet stay planted in the stances, the punches, the cuts, the reactions and the landing", () => {
    const both = ["stance", "calm", "swordIdle", "block", "holdIdle", "jab", "land", "slash1", "b_slash", "swing", "e_punch", "shot", "e_shot",
      "bowDraw", "bowRelease", "throw", "pickup", "blockHit", "hurt"];
    const front = ["cross", "uppercut", "slash2", "e_bash", "hurtHigh"];
    for (const id of [...both, ...front]) {
      const c = CLIPS[id];
      const j0 = J(sampleClip(c, 0, STANCE));
      for (const t of samples(c)) {
        const j = J(sampleClip(c, t, STANCE));
        expect(Math.abs(j.footF.x - j0.footF.x), `${id} front foot slides at ${t}`).toBeLessThan(0.02);
        expect(Math.abs(j.footF.y), `${id} front foot lifts at ${t}`).toBeLessThan(0.02);
        if (both.includes(id)) {
          expect(Math.abs(j.footB.x - j0.footB.x), `${id} back foot slides at ${t}`).toBeLessThan(0.02);
          expect(Math.abs(j.footB.y), `${id} back foot lifts at ${t}`).toBeLessThan(0.02);
        }
      }
    }
  });

  it("moves made while walking (bow shot, throw, block) keep the walking legs and change only the upper body", () => {
    const uppers = Object.values(CLIPS).filter((c) => c.upper);
    expect(uppers.map((c) => c.id).sort()).toEqual(["blockHit", "shot", "throw"]);
    for (const c of uppers) {
      for (const t of samples(c, 20)) {
        const walk = locoPose(0.3 + t, 2.6, "fight");
        const p = sampleMove(c, t, walk);
        expect(p.lF, c.id).toEqual(walk.lF);
        expect(p.lB, c.id).toEqual(walk.lB);
        expect(p.crouch, c.id).toBe(walk.crouch);
        // the arms are the clip's, not the walk's
        expect(p.aF, c.id).toEqual(sampleClip(c, t, walk).aF);
      }
    }
  });

  it("every blow has a limb that leaves the swoosh trail", () => {
    for (const id of Object.keys(ATTACK_DEFS)) {
      if (id === "shot" || id === "e_shot") continue; // arrows fly instead
      expect(STRIKE_LIMB[id], id).toBeTruthy();
    }
  });

  it("loops join up without a jump", () => {
    for (const c of Object.values(CLIPS).filter((c) => c.loop)) {
      expect(moved(sampleClip(c, c.dur - 1e-4), sampleClip(c, 0)), c.id).toBeLessThan(0.01);
    }
  });

  it("walking keeps a foot on the ground; running has a moment with both feet up", () => {
    let runFlight = 0;
    for (let i = 0; i <= 100; i++) {
      const ph = i / 100;
      const w = J(locoPose(ph, 1.5, "plain"));
      expect(Math.min(w.footF.y, w.footB.y), `walk at ${ph}`).toBeLessThan(0.06);
      expect(Math.min(w.footF.y, w.footB.y), `walk at ${ph}`).toBeGreaterThan(-0.06);
      const r = J(locoPose(ph, 5.2, "plain"));
      expect(Math.min(r.footF.y, r.footB.y), `run at ${ph}`).toBeGreaterThan(-0.06);
      runFlight = Math.max(runFlight, Math.min(r.footF.y, r.footB.y));
    }
    expect(runFlight).toBeGreaterThan(0.04);
  });

  it("switching motions blends instead of popping", () => {
    // stance → every attack and one-off move, then its end → stance; first blended frame moves little
    for (const id of [...Object.keys(ATTACK_DEFS), "pickup", "blockHit", "toss", "bowDraw"]) {
      const b = new Blender();
      let shown = b.step("stand", STANCE, DT, 0.1, STANCE);
      const c = CLIPS[id];
      const first = b.step("attack", sampleClip(c, 0, STANCE), DT, 0.05, shown);
      expect(moved(shown, first), `into ${id}`).toBeLessThan(0.12);
      shown = sampleClip(c, c.hit ?? c.dur / 2, STANCE);
      b.step("attack", shown, DT, 0.05, shown);
      const back = b.step("stand", STANCE, DT, 0.12, shown);
      expect(moved(shown, back), `out of ${id}`).toBeLessThan(0.12);
    }
    // a throw starts from carrying (arms overhead) and whips forward from there
    const hold = sampleClip(CLIPS.holdIdle, 0);
    const b = new Blender();
    const shown = b.step("stand", hold, DT, 0.1, hold);
    expect(moved(shown, b.step("act:throw", sampleMove(CLIPS.throw, 0, hold), DT, 0.04, shown)), "into throw").toBeLessThan(0.12);
  });

  it("in a real stage every fighter's pose stays sound and the attacker shouts on the hit frame", () => {
    const sim = new Sim(0, { seed: 1 });
    const bot = new Bot();
    let hits = 0;
    const seen = new WeakSet<object>();
    for (let i = 0; i < 60 * 40 && sim.status !== "won"; i++) {
      if (sim.status === "cards") sim.chooseCard(bot.pickCard(sim));
      if (sim.status === "dead") sim.revive();
      sim.step(bot.input(sim));
      for (const f of sim.fighters) {
        if (f.removed || f.ragdoll) continue;
        const j = J(f.pose);
        expect(Number.isFinite(j.head.x + j.head.y + j.handF.x + j.footB.y), `fighter ${f.id} pose`).toBe(true);
        const a = f.attack;
        if (a && a.hitDone && !seen.has(a)) {
          seen.add(a);
          if (a.t - DT < a.def.hit * a.dur) { hits++; expect(f.animFace, a.def.id).toBe("shout"); }
        }
      }
    }
    expect(hits).toBeGreaterThan(10);
  });
});
