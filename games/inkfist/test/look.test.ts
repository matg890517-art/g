import { describe, expect, it } from "vitest";
import { ATTACK_POSE, POSE, joints, runPose, type Joints, type Pose } from "../src/core/pose";
import { ENEMIES } from "../src/core/data";
import { drawBow, drawStickman, heroLook, type Face, type Look, type Mark, type Pen } from "../src/game/stickman";

/** A pen that only counts triangles and checks every corner is a real number. */
function countingPen() {
  const out = { tris: 0, bad: 0 };
  const pen: Pen = {
    tri(...a: number[]) {
      out.tris++;
      for (let i = 0; i < 6; i++) if (!Number.isFinite(a[i])) out.bad++;
    },
  };
  return { pen, out };
}

const poses: [string, Pose][] = [
  ...Object.entries(POSE),
  ...Object.entries(ATTACK_POSE).flatMap(([id, [a, b]]) => [[`${id} wind`, a], [`${id} strike`, b]] as [string, Pose][]),
  ["run", runPose(1.3, false, false)],
  ["run fists", runPose(2.2, false, true)],
  ["run holding", runPose(0.4, true)],
];
const marks: Mark[] = ["hero", "band", "hat", "shield", "topknot", "crown", "none"];
const faces: Face[] = ["calm", "fight", "shout", "hurt", "ko"];
const view = { ox: 100, oy: 300, k: 48 };

describe("stickman look", () => {
  it("every pose, hat and face draws with real numbers and a small triangle budget", () => {
    for (const [name, p] of poses) {
      for (const facing of [1, -1]) {
        const J = joints(p, 0, 0, facing, 1.2);
        for (const mark of marks) for (const face of faces) {
          const { pen, out } = countingPen();
          drawStickman(pen, J, heroLook({ mark, face, facing, scale: 1.2, time: 1.7, wind: 5 }), view);
          expect(out.bad, `${name} ${mark} ${face}`).toBe(0);
          // a phone draws ~10 fighters a frame: keep each one cheap
          expect(out.tris, `${name} ${mark} ${face}`).toBeLessThan(900);
          expect(out.tris).toBeGreaterThan(150);
        }
      }
    }
  });

  it("a crumpled ragdoll (joints on top of each other) still draws", () => {
    const z = { x: 1, y: 0.2 };
    const J: Joints = { hip: z, mid: z, neck: z, shoulder: z, head: { x: 1, y: 0.4 }, headAng: 0, elbowF: z, handF: z, elbowB: z, handB: z, kneeF: z, footF: z, kneeB: z, footB: z };
    const { pen, out } = countingPen();
    drawStickman(pen, J, heroLook({ face: "ko" }), view);
    expect(out.bad).toBe(0);
  });

  it("a fading body draws nothing broken at zero width", () => {
    const { pen, out } = countingPen();
    drawStickman(pen, joints(POSE.idle, 0, 0, 1, 1), heroLook({ thin: 0 }), view);
    expect(out.bad).toBe(0);
  });

  it("every enemy type has a fill and an outline colour", () => {
    for (const [id, d] of Object.entries(ENEMIES)) {
      expect(d.color, id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(d.line, id).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("the bow draws at any pull", () => {
    for (const pull of [0, 0.5, 1]) {
      const { pen, out } = countingPen();
      drawBow(pen, view, { x: 0.4, y: 1.3 }, -1, pull, 1, 0);
      expect(out.bad).toBe(0);
      expect(out.tris).toBeGreaterThan(10);
    }
  });
});

void (0 as unknown as Look);
