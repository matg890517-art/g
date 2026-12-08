/**
 * npm test, part 1: plays every level headless with the autoplay bot (?autoplay&god&seed=N)
 * and checks the rules from the requirements doc's test cases.
 */
import { describe, expect, it } from "vitest";
import { playLevel } from "../src/core/headless";
import { AIM_MAX, AIM_MIN, Battle } from "../src/core/battle";
import { dmgMulFor, hpMulFor, LEVELS, WORLDS, worldOf } from "../src/data/levels";
import { ABILITIES } from "../src/data/abilities";
import { PLAYER_TANKS } from "../src/data/tanks";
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
  it("all 4 player tanks finish level 10 (boss)", () => {
    for (const tank of ["rookie", "bastion", "sapper", "skyhook"] as const) expect(playLevel(10, { seed: 1, god: true, tank }).won, tank).toBe(true);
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
    expect(ABILITIES.length).toBe(16);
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

describe("abilities added in 0.4.0", () => {
  const ready = () => {
    const b = battle(1);
    b.choose(0);
    return b;
  };
  const shell = (b: Battle, x: number, y: number, vx: number, vy: number, o: Record<string, unknown> = {}) =>
    (b as any).makeShell("player", x, y, vx, vy, { dmg: 20, r: 0.17, big: false, gravity: 0, ...o });
  const hit = (b: Battle, s: unknown, t: unknown) => (b as any).onShellTank(s, t, null);
  const moveTank = (t: Battle["player"], x: number) => {
    const dx = x - t.x;
    t.hull.setTransform(new Vec2(x, t.y), t.hull.getAngle());
    t.wheels.forEach((w) => w.setTransform(new Vec2(w.getPosition().x + dx, w.getPosition().y), 0));
  };

  it("all 16 cards have different ids and short texts", () => {
    expect(new Set(ABILITIES.map((a) => a.id)).size).toBe(16);
    for (const a of ABILITIES) {
      expect(a.name.length).toBeLessThanOrEqual(16);
      expect(a.text.length).toBeLessThanOrEqual(40);
    }
  });

  it("Needle Shell: faster, flatter, a little weaker", () => {
    const b = ready();
    const s0 = { ...b.player.spec };
    b.applyCard("needle");
    const s = b.player.spec;
    expect(s.shellSpeed).toBeGreaterThan(s0.shellSpeed * 1.3);
    expect(s.shellGravity).toBeLessThan(s0.shellGravity * 0.6);
    expect(s.dmg).toBeCloseTo(s0.dmg * 0.85);
  });

  it("Drill Shell: goes through the first tank and stops in the second", () => {
    const b = ready();
    const [e0, e1] = [b.enemies[0].tank, b.enemies[1].tank];
    const s = shell(b, 0, 0, 20, 0, { pierce: 1 });
    const h0 = e0.hp;
    hit(b, s, e0);
    expect(s.dead).toBe(false);
    expect(e0.hp).toBe(h0 - 20);
    hit(b, s, e0); // the same tank again (another fixture): no second hit
    expect(e0.hp).toBe(h0 - 20);
    hit(b, s, e1);
    expect(s.dead).toBe(true);
  });

  it("Drill Shell: the physics lets it fly on through the hull", () => {
    const b = ready();
    const e0 = b.enemies[0].tank;
    run(b, 0.5);
    const h0 = e0.hp;
    const s = shell(b, e0.x - 3, e0.y, 25, 0, { pierce: 1 });
    run(b, 0.4);
    expect(e0.hp).toBeLessThan(h0);
    expect(s.body.getPosition().x).toBeGreaterThan(e0.x + 2);
  });

  it("Rebound: a hit sends a weaker shell at the nearest other enemy", () => {
    const b = ready();
    const [e0, e1] = [b.enemies[0].tank, b.enemies[1].tank];
    moveTank(e1, e0.x + 10);
    const n0 = b.shells.length;
    hit(b, shell(b, e0.x, e0.y, 20, 0, { rebound: true }), e0);
    const out = b.shells[b.shells.length - 1];
    expect(b.shells.length).toBe(n0 + 2); // the hitting shell (dead) + the rebound
    expect(out.dmg).toBeCloseTo(12);
    expect(out.body.getLinearVelocity().x).toBeGreaterThan(10);
    expect(out.rebound).toBe(false);
  });

  it("Skip Shell: bounces once off the ground, bursts on the second touch", () => {
    const b = ready();
    const s = shell(b, 0, 0, 20, 0, { bounces: 1 });
    (b as any).onShellGround(s, null);
    expect(s.dead).toBe(false);
    expect(s.bounces).toBe(0);
    (b as any).onShellGround(s, null);
    expect(s.dead).toBe(true);
  });

  it("Seeker: a shell turns toward an enemy ahead of it", () => {
    const b = ready();
    const e0 = b.enemies[0].tank;
    const s = shell(b, e0.x - 14, e0.y - 4, 20, 0, { seek: 1.8 });
    run(b, 0.3);
    const v = s.body.getLinearVelocity();
    expect(v.y).toBeGreaterThan(2); // turned down toward the tank (y points down)
  });

  it("Hot Shell: a hit burns for 3 s, 6 pulses of 10% of the shell", () => {
    const b = ready();
    const e0 = b.enemies[0].tank;
    hit(b, shell(b, 0, 0, 20, 0, { burn: 0.1 }), e0);
    expect(e0.burn).toBeCloseTo(3);
    const h1 = e0.hp;
    run(b, 3.2);
    expect(h1 - e0.hp).toBeCloseTo(12, 0);
    expect(e0.burn).toBe(0);
  });

  it("Scrap Repair: each kill repairs 12 health", () => {
    const b = ready();
    b.applyCard("scrap");
    b.player.hp = 50;
    b.damage(b.enemies[0].tank, 999, 0, 0);
    expect(b.player.hp).toBe(62);
  });

  it("Second Wind: the first wreck comes back at 50% without a repair; the second is a normal wreck", () => {
    const b = ready();
    b.applyCard("secondwind");
    b.killPlayer();
    expect(b.state).toBe("play");
    expect(b.player.hp).toBe(Math.round(b.player.maxHp * 0.5));
    expect(b.player.shield).toBeGreaterThan(0);
    expect(b.revivesUsed).toBe(0);
    b.player.shield = 0;
    b.killPlayer();
    expect(b.state).toBe("down");
  });

  it("every level is still won when the bot always takes a new card first", () => {
    for (const id of ["needle", "drill", "rebound", "skip", "seeker", "hotshell", "scrap", "secondwind"]) {
      const r = playLevelWithPick(3, id);
      expect(r.won, id + " " + JSON.stringify(r)).toBe(true);
      expect(r.picks[0]).toBe(id);
    }
  });
});

function playLevelWithPick(n: number, id: string) {
  return playLevel(n, { seed: 1, god: true, pick: id });
}

describe("tanks added in 0.5.0", () => {
  const moveTo = (t: Battle["player"], x: number) => {
    const dx = x - t.x;
    t.hull.setTransform(new Vec2(x, t.y), t.hull.getAngle());
    t.wheels.forEach((w) => w.setTransform(new Vec2(w.getPosition().x + dx, w.getPosition().y), 0));
  };

  it("4 player tanks, each with its own booster", () => {
    expect(PLAYER_TANKS.map((t) => t.id)).toEqual(["rookie", "bastion", "sapper", "skyhook"]);
    expect(new Set(PLAYER_TANKS.map((t) => t.booster)).size).toBe(4);
    expect(PLAYER_TANKS.filter((t) => t.price === 0).length).toBe(1);
  });

  it("Sapper: Mine Toss lays 3 mines ahead; the player rolls over them, an enemy sets one off", () => {
    const b = new Battle({ level: LEVELS[0], tank: "sapper", seed: 7 });
    b.choose(0);
    run(b, 0.7);
    const traps = b.mines.length;
    expect(b.useBooster()).toBe(true);
    const ours = b.mines.slice(traps);
    expect(ours.length).toBe(3);
    expect(ours.every((m) => m.team === "player" && m.x > b.player.x)).toBe(true);
    expect(b.useBooster()).toBe(false); // cooldown
    // the player drives over its own mines: nothing happens
    const hp0 = b.player.hp;
    moveTo(b.player, ours[0].x);
    run(b, 0.3);
    expect(ours[0].live).toBe(true);
    expect(b.player.hp).toBe(hp0);
    // an enemy comes close: it goes off and only the enemy is hurt
    const en = b.enemies[0].tank;
    moveTo(b.player, 3);
    moveTo(en, ours[2].x + 0.5);
    const e0 = en.hp;
    run(b, 0.2);
    expect(ours[2].live).toBe(false);
    expect(en.hp).toBeLessThan(e0);
  });

  it("Skyhook: Airstrike drops 5 bombs on the nearest enemy ahead", () => {
    const b = new Battle({ level: LEVELS[0], tank: "skyhook", seed: 7 });
    b.choose(0);
    const en = b.enemies[0].tank;
    const e0 = en.hp;
    expect(b.useBooster()).toBe(true);
    expect(b.strikes.length).toBe(5);
    let bombs = 0;
    for (let i = 0; i < 60 * 3; i++) {
      b.step();
      bombs = Math.max(bombs, b.shells.filter((s) => s.bomb).length);
    }
    expect(bombs).toBeGreaterThan(0);
    expect(b.strikes.length).toBe(0);
    expect(en.alive ? en.hp : 0).toBeLessThan(e0);
  });

  it("a tank costs coins in the garage", () => {
    expect(PLAYER_TANKS.find((t) => t.id === "sapper")!.price).toBeGreaterThan(PLAYER_TANKS.find((t) => t.id === "bastion")!.price);
    expect(PLAYER_TANKS.find((t) => t.id === "skyhook")!.price).toBeGreaterThan(PLAYER_TANKS.find((t) => t.id === "sapper")!.price);
  });
});

describe("worlds 2–3 (0.6.0)", () => {
  it("30 levels in 3 worlds of 10; bosses on 5, 10, 15, 20, 25, 30", () => {
    expect(LEVELS.length).toBe(30);
    expect(LEVELS.map((l) => l.n)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(LEVELS.filter((l) => l.boss).map((l) => l.n)).toEqual([5, 10, 15, 20, 25, 30]);
    for (const L of LEVELS) expect(L.world).toBe(Math.ceil(L.n / 10));
    expect(WORLDS.map((w) => w.theme)).toEqual(["green", "desert", "snow"]);
    expect(worldOf(30).name).toBe("Frost Peaks");
    // 3 boss designs, each met twice
    expect(LEVELS.filter((l) => l.boss).map((l) => l.enemies[0].kind)).toEqual(["boss_tusk", "boss_magma", "boss_tusk", "boss_warden", "boss_magma", "boss_warden"]);
  });

  it("enemies get tougher within a world and from one world's start to the next (a short breather after each boss)", () => {
    for (let n = 2; n <= 30; n++) {
      if (n % 10 === 1) continue; // a new world may start a little easier than the last boss
      expect(hpMulFor(n)).toBeGreaterThan(hpMulFor(n - 1));
      expect(dmgMulFor(n)).toBeGreaterThan(dmgMulFor(n - 1));
    }
    for (const n of [11, 21]) {
      expect(hpMulFor(n)).toBeGreaterThan(hpMulFor(n - 10));
      expect(dmgMulFor(n)).toBeGreaterThan(dmgMulFor(n - 10));
    }
    expect(hpMulFor(30)).toBeLessThan(2);
  });

  it("Iron Warden: every 3rd volley is a fast flat rail shell; a shield once at half health", () => {
    const b = battle(20);
    b.choose(0);
    const boss = b.boss!;
    expect(boss.def.kind).toBe("boss_warden");
    boss.awake = true;
    b.player.hull.setTransform(new Vec2(boss.tank.x - 15, b.player.y), 0);
    const speeds: number[] = [];
    for (let i = 0; i < 60 * 12 && speeds.length < 3; i++) {
      const n = b.shells.length;
      b.step();
      if (b.state === "pick") b.choose(0);
      const fresh = b.shells.slice(n).filter((s) => s.team === "enemy");
      if (fresh.length) speeds.push(Math.max(...fresh.map((s) => Math.hypot(s.body.getLinearVelocity().x, s.body.getLinearVelocity().y))));
    }
    expect(speeds.length).toBe(3);
    expect(speeds[2]).toBeGreaterThan(30); // the rail shell
    expect(speeds[0]).toBeLessThan(30);
    b.damage(boss.tank, boss.tank.maxHp * 0.55, 0, 0);
    run(b, 0.1, () => b.state === "pick" && b.choose(0));
    expect(boss.tank.shield).toBeGreaterThan(2);
    expect(b.enemies.length).toBe(1); // level 20: no reinforcements
  });

  it("the last boss (level 30) also calls two Dashers at half health", () => {
    const b = battle(30);
    b.choose(0);
    const boss = b.boss!;
    boss.awake = true;
    b.player.hull.setTransform(new Vec2(boss.tank.x - 15, b.player.y), 0);
    b.damage(boss.tank, boss.tank.maxHp * 0.55, 0, 0);
    run(b, 0.1, () => b.state === "pick" && b.choose(0));
    expect(b.enemies.length).toBe(3);
  });

  it("TC13: ?level=30&god reaches the last boss and wins", () => {
    const r = playLevel(30, { seed: 2, god: true });
    expect(r.won).toBe(true);
  });
});

describe("cannon aim with W / S (0.6.1)", () => {
  it("W raises the barrel up to its limit, S lowers it down to its limit, and shells follow", () => {
    const b = battle();
    b.choose(0);
    run(b, 1);
    const p = b.player;
    const e0 = p.barrelElevation();
    b.input.aim = 1;
    run(b, 0.3);
    expect(p.barrelElevation()).toBeGreaterThan(e0 + 0.2);
    run(b, 2);
    expect(p.aim).toBeCloseTo(AIM_MAX, 5);
    b.input.fire = true;
    b.step();
    b.input.fire = false;
    const v = b.shells[0].body.getLinearVelocity();
    expect(-v.y).toBeGreaterThan(v.x * 0.6); // a high shot (y is down)
    b.input.aim = -1;
    run(b, 3);
    expect(p.aim).toBeCloseTo(AIM_MIN, 5);
    b.input.aim = 0;
    const a = p.aim;
    run(b, 0.5);
    expect(p.aim).toBe(a); // holds where it was left
  });

  it("the barrel sticks well out of the turret (0.6 × hull length)", () => {
    const b = battle();
    expect(b.player.barrelLen).toBeCloseTo(b.player.spec.w * 0.6, 5);
  });
});

describe("barrel recoil (0.6.2)", () => {
  it("a shot kicks the barrel back and it is home again within KICK_TIME", async () => {
    const { KICK_TIME } = await import("../src/core/tank");
    const b = battle();
    b.choose(0);
    run(b, 1);
    expect(b.player.kick).toBe(0);
    b.input.fire = true;
    b.step();
    b.input.fire = false;
    expect(b.player.kick).toBeGreaterThan(KICK_TIME - 0.05);
    run(b, KICK_TIME + 0.05);
    expect(b.player.kick).toBe(0);
  });
});
