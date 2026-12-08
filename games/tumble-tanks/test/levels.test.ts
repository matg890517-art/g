/**
 * npm test, part 1: plays every level headless with the autoplay bot (?autoplay&god&seed=N)
 * and checks the rules from the requirements doc's test cases.
 */
import { describe, expect, it } from "vitest";
import { playLevel } from "../src/core/headless";
import { Battle } from "../src/core/battle";
import { LEVELS } from "../src/data/levels";
import { ABILITIES } from "../src/data/abilities";
import { Vec2 } from "planck";

const SEEDS = [1, 2, 3];

describe("every level can be finished (autoplay + god, 120 s game time)", () => {
  for (const L of LEVELS) {
    for (const seed of SEEDS) {
      it(`level ${L.n} (${L.name}) seed ${seed}`, () => {
        const r = playLevel(L.n, { seed, god: true, maxTime: 120 });
        expect(r.won, JSON.stringify(r)).toBe(true);
        expect(r.time).toBeLessThan(120);
        expect(r.kills).toBe(r.enemies);
      });
    }
  }
  it("both player tanks finish level 10 (boss)", () => {
    expect(playLevel(10, { seed: 1, god: true, tank: "bastion" }).won).toBe(true);
    expect(playLevel(10, { seed: 1, god: true, tank: "rookie" }).won).toBe(true);
  });
});

function battle(n = 1, extra: Partial<ConstructorParameters<typeof Battle>[0]> = {}): Battle {
  return new Battle({ level: LEVELS[n - 1], tank: "rookie", seed: 7, ...extra });
}
function run(b: Battle, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds * 60; i++) {
    each?.();
    b.step();
  }
}

describe("rules", () => {
  it("TC1: a level opens with a pick of 3 different cards; picking starts play", () => {
    const b = battle();
    expect(b.state).toBe("pick");
    expect(b.offer!.length).toBe(3);
    expect(new Set(b.offer!.map((c) => c.id)).size).toBe(3);
    b.choose(1);
    expect(b.state).toBe("play");
    expect(b.taken.length).toBe(1);
  });

  it("?pick=id puts that card first", () => {
    const b = battle(1, { pick: "featherweight" });
    expect(b.offer![0].id).toBe("featherweight");
  });

  it("Patch Up is not offered at full health", () => {
    for (let s = 1; s < 30; s++) {
      const b = new Battle({ level: LEVELS[0], tank: "rookie", seed: s });
      expect(b.offer!.some((c) => c.id === "patchup")).toBe(false);
    }
  });

  it("TC2: the tank drives both ways", () => {
    const b = battle();
    b.choose(0);
    const x0 = b.player.x;
    b.input.move = 1;
    run(b, 2);
    expect(b.player.x).toBeGreaterThan(x0 + 5);
    const x1 = b.player.x;
    b.input.move = -1;
    run(b, 1.5);
    expect(b.player.x).toBeLessThan(x1 - 3);
  });

  it("TC3: a shot leaves along the barrel; reload blocks a second shot", () => {
    const b = battle();
    b.choose(0);
    run(b, 1);
    b.input.fire = true;
    b.step();
    expect(b.shells.length).toBe(b.player.spec.shots);
    const v = b.shells[0].body.getLinearVelocity();
    expect(v.x).toBeGreaterThan(15);
    const n = b.shells.length;
    b.step();
    expect(b.shells.length).toBe(n); // still reloading
    expect(b.player.reloadLeft).toBeGreaterThan(0);
  });

  it("TC4: a hit lowers enemy health; at 0 it breaks apart and gives XP", () => {
    const b = battle();
    b.choose(0);
    const en = b.enemies[0];
    const hp0 = en.tank.hp;
    b.damage(en.tank, 5, en.tank.x, en.tank.y);
    expect(en.tank.hp).toBe(hp0 - 5);
    b.damage(en.tank, 999, en.tank.x, en.tank.y);
    expect(en.tank.alive).toBe(false);
    expect(b.debris.length).toBeGreaterThan(3);
    expect(b.xp + (b.runLevel - 1) * 3).toBeGreaterThanOrEqual(1);
  });

  it("TC5: XP bar full → pick of 3 → abilities work", () => {
    const b = battle();
    b.choose(0);
    for (let i = 0; i < 3; i++) b.damage(b.enemies[i].tank, 999, 0, 0);
    run(b, 0.1);
    expect(b.state).toBe("pick");
    expect(b.runLevel).toBe(2);
    expect(b.offer!.length).toBe(3);
  });

  it("abilities: Twin Shot, Big Shell, Turbo, Featherweight change the tank", () => {
    const b = battle();
    const s0 = { ...b.player.spec };
    for (const id of ["multishot", "bigshell", "turbo", "featherweight", "thickarmor", "quickload", "hardhitter"]) b.applyCard(id);
    const s = b.player.spec;
    expect(s.shots).toBe(s0.shots + 1);
    expect(s.shellR).toBeGreaterThan(s0.shellR * 1.4);
    expect(s.speed).toBeGreaterThan(s0.speed * 1.2);
    expect(s.bodyGravity).toBeLessThan(1);
    expect(s.shellGravity).toBeLessThan(s0.shellGravity);
    expect(b.player.maxHp).toBe(s0.hp + 40);
    expect(s.reload).toBeLessThan(s0.reload);
    expect(s.dmg).toBeGreaterThan(s0.dmg * 1.6);
    expect(ABILITIES.length).toBe(8);
  });

  it("TC6: a tank on its back rights itself in under 3 s", () => {
    const b = battle();
    b.choose(0);
    run(b, 0.5);
    const p = b.player;
    p.hull.setTransform(new Vec2(p.x, p.y - 1.5), Math.PI);
    p.wheels.forEach((w) => w.setTransform(new Vec2(w.getPosition().x, p.y - 2.5), 0));
    let t = 0;
    while (t < 4 && !(p.upright > 0.9 && t > 1.6)) {
      b.step();
      t += 1 / 60;
    }
    expect(p.upright).toBeGreaterThan(0.9);
    expect(t).toBeLessThan(3.2);
  });

  it("TC7: booster works, then waits for its cooldown", () => {
    const b = battle();
    b.choose(0);
    b.player.hp = 30;
    expect(b.useBooster()).toBe(true);
    expect(b.player.hp).toBe(65);
    expect(b.useBooster()).toBe(false);
    run(b, 14.1);
    expect(b.useBooster()).toBe(true);
  });

  it("TC8: destroyed → revive → destroyed again → give up ends the level", () => {
    const b = battle();
    b.choose(0);
    b.killPlayer();
    expect(b.state).toBe("down");
    b.revive();
    expect(b.state).toBe("play");
    expect(b.player.hp).toBeGreaterThan(0);
    expect(b.player.shield).toBeGreaterThan(0);
    b.player.shield = 0;
    b.killPlayer();
    expect(b.state).toBe("down");
    b.giveUp();
    expect(b.state).toBe("lost");
  });

  it("TC9: last enemy destroyed → won with stars", () => {
    const b = battle();
    b.choose(0);
    b.killAll();
    run(b, 2, () => b.state === "pick" && b.choose(0));
    expect(b.state).toBe("won");
    expect(b.stars).toBe(3);
  });

  it("stars: a revive costs a star, low health costs a star", () => {
    const b = battle();
    b.choose(0);
    b.killPlayer();
    b.revive();
    b.player.hp = 10;
    b.killAll();
    run(b, 2, () => b.state === "pick" && b.choose(0));
    expect(b.stars).toBe(1);
  });

  it("TC10: boss levels hold only the boss; Magma King calls 2 Dashers at half health", () => {
    expect(LEVELS[4].enemies.map((e) => e.kind)).toEqual(["boss_tusk"]);
    expect(LEVELS[9].enemies.map((e) => e.kind)).toEqual(["boss_magma"]);
    const b = battle(10);
    b.choose(0);
    const boss = b.boss!;
    expect(boss).toBeTruthy();
    boss.awake = true;
    b.damage(boss.tank, boss.tank.maxHp * 0.55, 0, 0);
    // the boss thinks during a step
    b.player.hull.setTransform(new Vec2(boss.tank.x - 12, b.player.y), 0);
    run(b, 0.2);
    expect(b.enemies.length).toBe(3);
  });

  it("traps: a mine under a tank goes off, hurts it and throws it up; it is gone after", () => {
    const b = battle(1);
    b.choose(0);
    b.player.shield = 0;
    const m = b.mines[0];
    expect(m.live).toBe(true);
    const hp0 = b.player.hp;
    // park the tank on the mine
    const dx = m.x - b.player.x;
    b.player.hull.setTransform(new Vec2(m.x, b.player.y - 0.3), 0);
    b.player.wheels.forEach((w) => w.setTransform(new Vec2(w.getPosition().x + dx, w.getPosition().y - 0.3), 0));
    let vy = 0;
    for (let i = 0; i < 90 && m.live; i++) b.step(); // mines arm after 0.6 s
    vy = b.player.hull.getLinearVelocity().y;
    expect(m.live).toBe(false);
    expect(b.player.hp).toBeLessThan(hp0);
    expect(vy).toBeLessThan(-1); // thrown upward (y points down)
  });

  it("Big Shell trades fire rate for damage", () => {
    const b = battle();
    const s0 = { ...b.player.spec };
    b.applyCard("bigshell");
    expect(b.player.spec.dmg).toBeCloseTo(s0.dmg * 1.5);
    expect(b.player.spec.reload).toBeGreaterThan(s0.reload);
  });

  it("every normal level has at least one mine; boss levels have none", () => {
    for (const L of LEVELS) expect((L.mines ?? []).length > 0).toBe(!L.boss);
  });

  it("god mode blocks all damage from shells", () => {
    const b = battle(1, { god: true });
    b.choose(0);
    b.player.shield = 0;
    run(b, 40, () => {
      b.input.move = 1;
      if (b.state === "pick") b.choose(0);
    });
    expect(b.player.hp).toBe(b.player.maxHp);
  });

  it("same seed → same game", () => {
    const a = playLevel(3, { seed: 5, god: true });
    const c = playLevel(3, { seed: 5, god: true });
    expect(a).toEqual(c);
  });
});
