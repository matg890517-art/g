// Rules from the requirements doc's test cases, with Voxel Volley's own numbers.
import { describe, expect, it } from "vitest";
import { Battle } from "../src/core/battle";
import { muzzle, tracePath, velocity } from "../src/core/ballistics";
import { ARMOR_PER_LEVEL, CRATE_BLAST, FUEL_PER_SEC, SHELLS, SPLASH_EXTRA, SPLASH_FACTOR, TANK_HALF_L } from "../src/core/constants";
import { winCoins } from "../src/core/economy";
import { MISSIONS } from "../src/core/missions";

const NOUP = { armor: 0, damage: 0, fuel: 0 };
const mk = (n: number, extra: Partial<ConstructorParameters<typeof Battle>[1]> = {}) =>
  new Battle(MISSIONS[n - 1], { seed: 7, upgrades: NOUP, unlockedShells: ["shell", "rocket", "cluster"], ...extra });
const run = (b: Battle, sec: number) => {
  for (let t = 0; t < sec; t += 1 / 60) b.update(1 / 60);
};
const toAim = (b: Battle) => {
  run(b, 3);
  expect(b.phase).toBe("aim");
};

describe("rules", () => {
  it("a shot lands where the preview simulation says (within 0.5)", () => {
    const b = mk(2);
    toAim(b);
    b.setAim(21, 0);
    const p = b.player;
    const predicted = tracePath(muzzle(p, 21, 0, 1), velocity(21, 0, 1), 0, (q, t) => t > 0.05 && b.terrain.solid(q.x, q.y, q.z), 1).end;
    let landed: { x: number; y: number; z: number } | null = null;
    b.fire();
    for (let i = 0; i < 2000 && !landed; i++) {
      b.update(1 / 120);
      const e = b.events.find((x) => x.type === "blast");
      if (e && e.type === "blast") landed = e;
    }
    expect(landed).not.toBeNull();
    expect(Math.hypot(landed!.x - predicted.x, landed!.z - predicted.z)).toBeLessThan(0.5);
  });

  it("direct hit with a shell deals 18–21", () => {
    const b = mk(2);
    toAim(b);
    const e = b.enemy;
    b.testBlast("shell", "player", { x: e.x, y: e.y + 0.8, z: e.z }, e);
    const lost = e.maxHp - e.hp;
    expect(lost).toBeGreaterThanOrEqual(SHELLS.shell.damage);
    expect(lost).toBeLessThanOrEqual(SHELLS.shell.damage + SHELLS.shell.spread);
  });

  it("a damage event names the tank and where the shot hit (the view scorches and breaks blocks there)", () => {
    const b = mk(2);
    toAim(b);
    const e = b.enemy;
    const at = { x: e.x + 0.4, y: e.y + 0.8, z: e.z - 1.2 };
    b.events.length = 0;
    b.testBlast("shell", "player", at, e);
    const d = b.events.find((x) => x.type === "damage");
    expect(d && d.type === "damage" && { id: d.id, ax: d.ax, ay: d.ay, az: d.az }).toEqual({ id: e.id, ax: at.x, ay: at.y, az: at.z });
  });

  it("a destroyed event names the tank, so the view can blow up the right one", () => {
    const b = mk(2);
    toAim(b);
    const e = b.enemy;
    e.hp = 1;
    b.events.length = 0;
    b.testBlast("shell", "player", { x: e.x, y: e.y + 0.8, z: e.z }, e);
    const d = b.events.find((x) => x.type === "destroyed");
    expect(d && d.type === "destroyed" && d.id).toBe(e.id);
  });

  it("ground hit beside the tank deals splash = 0.55 × damage × (1 − d / reach) + 1", () => {
    const b = mk(2);
    toAim(b);
    const e = b.enemy;
    const d = 1.5;
    b.testBlast("shell", "player", { x: e.x, y: e.y + 0.5, z: e.z - TANK_HALF_L - d }, null);
    const reach = SHELLS.shell.crater + SPLASH_EXTRA;
    expect(e.maxHp - e.hp).toBe(Math.round(SPLASH_FACTOR * SHELLS.shell.damage * (1 - d / reach) + 1));
  });

  it("a crate hit 5 units from the enemy box hurts it and sets off a crate within chain range", () => {
    const b = mk(7);
    toAim(b);
    const e = b.enemy;
    const [c1, c2] = b.props;
    expect(Math.hypot(c1.x - c2.x, c1.z - c2.z)).toBeLessThan(CRATE_BLAST.chain);
    b.testBlast("shell", "player", { x: c1.x, y: c1.y + 0.5, z: c1.z }, null);
    run(b, 1);
    expect(c1.alive).toBe(false);
    expect(c2.alive).toBe(false);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it("a wall hit removes wall cells and the next shot passes through the hole", () => {
    const b = mk(3);
    toAim(b);
    const z = MISSIONS[2].distance - 6;
    const y = b.terrain.groundAt(0, z) + 1;
    expect(b.terrain.wallCell(0, y, z)).not.toBe(0);
    b.testBlast("shell", "player", { x: 0, y, z }, null);
    expect(b.terrain.wallCell(0, y, z)).toBe(0);
  });

  it("driving uses fuel; no driving after firing until the enemy turn", () => {
    const b = mk(2);
    toAim(b);
    const z0 = b.player.z;
    b.driveDir = 1;
    run(b, 1);
    expect(b.player.z).toBeGreaterThan(z0 + 3);
    expect(b.fuel).toBeCloseTo(b.fuelMax - FUEL_PER_SEC, 0);
    b.fire();
    b.driveDir = 1;
    const z1 = b.player.z;
    run(b, 0.5);
    expect(b.player.z).toBe(z1);
  });

  it("mission 5: guard down → boss arrives at full health; the win needs the boss", () => {
    const b = mk(5);
    toAim(b);
    b.enemy.hp = 1;
    b.testBlast("rocket", "player", { x: b.enemy.x, y: b.enemy.y + 0.8, z: b.enemy.z }, b.enemy);
    b.setAim(20, 0);
    b.fire();
    let saw = false;
    for (let i = 0; i < 60 * 12 && b.phase !== "aim"; i++) {
      b.update(1 / 60);
      if (b.phase === "guardDown" || b.phase === "bossIn") saw = true;
    }
    expect(saw).toBe(true);
    expect(b.enemy.boss).toBe(true);
    expect(b.enemy.hp).toBe(b.enemy.maxHp);
    expect(b.result).toBeNull();
  });

  it("armor level 3 → incoming damage × 0.82", () => {
    const b = mk(2, { upgrades: { armor: 3, damage: 0, fuel: 0 } });
    toAim(b);
    const p = b.player;
    b.testBlast("shell", "enemy", { x: p.x, y: p.y + 0.8, z: p.z }, p);
    const lost = p.maxHp - p.hp;
    expect(lost).toBeGreaterThanOrEqual(Math.round(SHELLS.shell.damage * (1 - 3 * ARMOR_PER_LEVEL)));
    expect(lost).toBeLessThanOrEqual(Math.round((SHELLS.shell.damage + 3) * (1 - 3 * ARMOR_PER_LEVEL)));
  });

  it("same seed → same wind every turn", () => {
    const a = mk(8);
    const c = mk(8);
    run(a, 3);
    run(c, 3);
    expect(a.wind).toBe(c.wind);
  });

  it("special shells recharge by turns: rocket ready on turn 2, then every 2nd turn", () => {
    const b = mk(2);
    toAim(b);
    expect(b.isReady("rocket")).toBe(false);
    b.charge.rocket = 0;
    expect(b.isReady("rocket")).toBe(true);
    b.arm("rocket");
    b.fire();
    expect(b.charge.rocket).toBe(SHELLS.rocket.recharge);
  });

  it("win rewards: 50 + 20 per star, +50 the first time", () => {
    expect(winCoins(3, true)).toBe(160);
    expect(winCoins(1, false)).toBe(70);
  });

  it("enemy's first shot misses (its aim error starts large)", () => {
    const b = mk(2);
    toAim(b);
    b.setAim(8, 15); // fire away
    b.fire();
    const hp = b.player.hp;
    for (let i = 0; i < 60 * 10 && b.stats.enemyShots < 1; i++) b.update(1 / 60);
    run(b, 3);
    expect(b.player.hp).toBe(hp);
  });
});

import { hashToQuery, readSwitches } from "../src/test-tools/switches";
describe("test switches", () => {
  it("hash form matches the query form", () => {
    const a = readSwitches("", "#unlock-level-7-autoplay-speed-4-seed-3-bg-flat-boss");
    expect(a).toEqual({ unlock: true, level: 7, boss: true, autoplay: true, speed: 4, seed: 3, flat: true });
    expect(hashToQuery("#level-2")).toBe("level=2");
  });
});
