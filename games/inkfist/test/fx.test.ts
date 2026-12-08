import { describe, expect, it } from "vitest";
import { Fx, swooshTip } from "../src/game/fx";
import { CLIPS, sampleClip } from "../src/core/anim";
import { joints } from "../src/core/pose";
import type { Pen } from "../src/game/stickman";

/** A pen that only counts triangles and checks they are real numbers. */
function counter() {
  let n = 0, bad = 0;
  const pen: Pen = { tri: (...a: number[]) => { n++; if (a.slice(0, 6).some((x) => !Number.isFinite(x))) bad++; } };
  return { pen, get n() { return n; }, get bad() { return bad; } };
}
const VIEW = { ox: 0, oy: 0, k: 48 };

describe("hit effects", () => {
  it("a finisher splash, a death burst and landing dust draw sound triangles on a phone budget, then clear", () => {
    const fx = new Fx();
    fx.splash(1, 1.2, 1, 0x1d1b22, 1.6);
    fx.burst(2, 0, 0x2f6b4f, 1.5);
    fx.dust(0, 0, 8, 0.9);
    fx.spark(0, 1, -1);
    const c = counter();
    fx.draw(c.pen, VIEW);
    expect(c.bad).toBe(0);
    expect(c.n).toBeGreaterThan(50);
    expect(c.n).toBeLessThan(6000);
    for (let i = 0; i < 120; i++) fx.update(1 / 60, () => 0);
    expect(fx.bits.length).toBe(0);
  });

  it("ink drops land on the floor and stay there as dots", () => {
    const fx = new Fx();
    fx.splash(0, 1.2, 1, 0x1d1b22, 1);
    for (let i = 0; i < 15; i++) fx.update(1 / 60, () => 0.5);
    for (const b of fx.bits) if (b.kind === "drop") expect(b.y).toBeGreaterThan(0.5);
  });

  it("the swoosh follows the strike only from mid wind-up to just after the hit, then fades", () => {
    const c = CLIPS.jab;
    const J = (t: number) => joints(sampleClip(c, t, sampleClip(CLIPS.stance, 0)), 0, 0, 1, 1);
    expect(swooshTip("jab", 0, J(0))).toBeNull();
    expect(swooshTip("jab", c.hit!, J(c.hit!))).not.toBeNull();
    expect(swooshTip("jab", c.dur, J(c.dur))).toBeNull();
    expect(swooshTip("shot", CLIPS.shot.hit!, J(0))).toBeNull(); // arrows fly instead
    const fx = new Fx();
    for (let t = 0; t <= c.dur; t += 1 / 60) {
      const tip = swooshTip("jab", t, J(t));
      if (tip) fx.trailTo(1, tip, 0x1d1b22, 0.12);
      fx.update(1 / 60);
    }
    for (let i = 0; i < 20; i++) fx.update(1 / 60);
    expect(fx.trails.size).toBe(0);
  });
});
