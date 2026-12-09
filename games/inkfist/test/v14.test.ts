import { describe, expect, it } from "vitest";
import { Sim, NO_INPUT, HERO_MOD } from "../src/core/sim";
import { ATTACKS, HERO, ENEMIES, TALENTS, WEAPONS } from "../src/core/data";
import { BONE, HERO_ARM_SCALE, POSE, joints } from "../src/core/pose";
import { Rng } from "../src/core/rng";
import { GEAR, addGear, freshGear, gearTotals, itemStats, mergeGear, rarityWeights, rollGear, sanitizeGear, scrapValue, upgradeCost } from "../src/core/gear";
import { platform, freshSave, sanitize } from "../src/game/platform";

const step = (sim: Sim, n: number, inp = NO_INPUT) => { for (let i = 0; i < n; i++) sim.step(inp); };
/** An empty stage to try moves in: every enemy down, level-up cards taken. */
function emptyStage(seed = 1, opts: object = {}): Sim {
  const sim = new Sim(0, { seed, ...opts });
  sim.clearAll();
  for (let i = 0; i < 20 && sim.status === "cards"; i++) sim.chooseCard(0);
  step(sim, 30);
  for (let i = 0; i < 20 && sim.status === "cards"; i++) sim.chooseCard(0);
  step(sim, 2); // a card pick holds the buttons for a frame
  expect(sim.status).toBe("play");
  return sim;
}
const T = Object.fromEntries(TALENTS.map((x) => [x.id, x.value]));

/** Presses J (attack) or K (kick) once and runs until the move ends; returns the move's id. */
function press(sim: Sim, key: "attack" | "kick" = "attack", extra: Partial<typeof NO_INPUT> = {}): string {
  sim.step({ ...NO_INPUT, ...extra, [key]: true });
  const id = sim.hero.attack?.def.id ?? "";
  for (let i = 0; i < 90 && sim.hero.attack; i++) sim.step({ ...NO_INPUT, ...extra });
  return id;
}

describe("1.4: J punches, K kicks, high kick, axe, new abilities", () => {
  it("J only punches (jab, cross, uppercut); K only kicks (low kick, high kick, spin kick)", () => {
    const sim = emptyStage();
    expect([press(sim), press(sim), press(sim), press(sim)]).toEqual(["jab", "cross", "uppercut", "jab"]);
    expect([press(sim, "kick"), press(sim, "kick"), press(sim, "kick")]).toEqual(["lowkick", "highkick", "spin"]);
    // switching buttons starts the other chain from its first move
    press(sim);
    expect(press(sim, "kick")).toBe("lowkick");
    expect(press(sim)).toBe("jab");
    // S + K sweeps; S + J is still a punch
    expect(press(sim, "kick", { down: true })).toBe("sweep");
    expect(ATTACKS.fist.map((a) => a.id)).toEqual(["jab", "cross", "uppercut"]);
    expect(ATTACKS.kick.map((a) => a.id)).toEqual(["lowkick", "highkick", "spin"]);
  });

  it("K kicks even with a sword in hand; J uses the sword", () => {
    const sim = emptyStage();
    sim.hero.weapon = "sword";
    expect(press(sim)).toBe("slash1");
    expect(press(sim, "kick")).toBe("lowkick");
  });

  it("jump + J is an air punch; jump + K dives down and forward at 45° and ends on landing", () => {
    const sim = emptyStage();
    sim.step({ ...NO_INPUT, up: true });
    step(sim, 8);
    sim.step({ ...NO_INPUT, attack: true });
    expect(sim.hero.attack?.def.id).toBe("airpunch");
    for (let i = 0; i < 120 && !sim.hero.grounded; i++) sim.step(NO_INPUT);
    step(sim, 30);
    sim.step({ ...NO_INPUT, up: true });
    step(sim, 10);
    const y0 = sim.feet(sim.hero).y, x0 = sim.feet(sim.hero).x;
    sim.step({ ...NO_INPUT, kick: true });
    expect(sim.hero.attack?.def.id).toBe("divekick");
    step(sim, 3);
    const v = sim.hero.body.getLinearVelocity();
    expect(v.y).toBeLessThan(0);
    expect(Math.abs(Math.abs(v.x) - Math.abs(v.y))).toBeLessThan(0.01); // 45°
    expect(v.x * sim.hero.facing).toBeGreaterThan(0); // forward
    for (let i = 0; i < 120 && sim.hero.attack; i++) sim.step(NO_INPUT);
    expect(sim.hero.attack).toBeNull();
    expect(sim.hero.grounded).toBe(true);
    const dx = (sim.feet(sim.hero).x - x0) * sim.hero.facing, dy = y0 - sim.feet(sim.hero).y;
    expect(dx).toBeGreaterThan(dy * 0.7); // came down on a diagonal, not straight down
  });

  it("the dive kick knocks down every enemy its foot meets, each once", () => {
    const sim = emptyStage();
    sim.hero.facing = 1;
    const x = sim.feet(sim.hero).x;
    const a = (sim as any).makeFighter("brawler", x + 1.6, { ...ENEMIES.brawler, hp: 9999, speed: 0 });
    const b = (sim as any).makeFighter("brawler", x + 2.4, { ...ENEMIES.brawler, hp: 9999, speed: 0 });
    step(sim, 2);
    sim.hero.body.setTransform({ x, y: sim.hero.body.getPosition().y + 2.2 }, 0);
    sim.hero.grounded = false;
    sim.step({ ...NO_INPUT, kick: true });
    expect(sim.hero.attack?.kind).toBe("dive");
    const hits: number[] = [];
    for (let i = 0; i < 120 && sim.hero.attack; i++) sim.step(NO_INPUT);
    for (const e of [a, b]) hits.push(9999 - e.hp);
    expect(hits[0]).toBeGreaterThan(0);
    expect(hits[0]).toBeLessThan(HERO.atk * ATTACKS.dive.dmg * 1.2); // once, not every frame
    expect(a.ragdoll).not.toBeNull();
  });

  it("the high kick lands at head height", () => {
    const hk = ATTACKS.kick.find((a) => a.id === "highkick")!;
    expect((hk.height![0] + hk.height![1]) / 2).toBeGreaterThanOrEqual(1.35);
  });

  it("an axe chops twice: the 2nd knocks down and breaks guards, and one chop hits every enemy in reach", () => {
    const sim = emptyStage();
    sim.hero.weapon = "axe";
    expect([press(sim), press(sim), press(sim)]).toEqual(["axe1", "axe2", "axe1"]);
    expect(ATTACKS.axe[1].knockdown && ATTACKS.axe[1].guardBreak).toBe(true);
    const x = sim.feet(sim.hero).x;
    sim.hero.facing = 1;
    const a = (sim as any).makeFighter("brawler", x + 0.7, { ...ENEMIES.brawler, hp: 9999 });
    const b = (sim as any).makeFighter("brawler", x + 1.2, { ...ENEMIES.brawler, hp: 9999 });
    (sim as any).meleeHit(sim.hero, ATTACKS.axe[1], "axe");
    expect(a.hp).toBeLessThan(9999);
    expect(b.hp).toBeLessThan(9999);
    expect(a.ragdoll).not.toBeNull();
    // a Blot Guard can't block the axe from the front
    const g = (sim as any).makeFighter("guard", x + 1.0, { ...ENEMIES.guard, hp: 9999 });
    g.facing = -1;
    (sim as any).meleeHit(sim.hero, ATTACKS.axe[0], "axe");
    expect(9999 - g.hp).toBeGreaterThan(HERO.atk * ATTACKS.axe[0].dmg * 0.5);
  });

  it("axes lie in two stages and can be picked up and thrown like the sword", () => {
    expect(WEAPONS).toContain("axe");
    const sim = new Sim(2, { seed: 1 });
    const axe = sim.props.find((p) => p.type === "axe")!;
    expect(axe).toBeTruthy();
    sim.hero.body.setTransform({ x: axe.body.getPosition().x - 0.6, y: 0.9 }, 0);
    step(sim, 40);
    sim.step({ ...NO_INPUT, grab: true });
    expect(sim.hero.weapon).toBe("axe");
    sim.step(NO_INPUT);
    sim.step({ ...NO_INPUT, grab: true });
    expect(sim.hero.weapon).toBeNull();
    expect(sim.props.some((p) => p.type === "axe" && p.flying)).toBe(true);
  });

  it("Twin Arrows adds an arrow per stack", () => {
    for (const stacks of [0, 1, 2]) {
      const sim = new Sim(0, { seed: 1 });
      sim.clearAll();
      sim.abilities.twin = stacks;
      (sim as any).fireArrow(sim.hero, ATTACKS.bow);
      expect(sim.arrows.filter((a) => a.team === "hero").length).toBe(1 + stacks);
    }
  });

  it("Quick Study gives more XP per knockout", () => {
    const sim = new Sim(0, { seed: 3 });
    sim.abilities.scholar = 2;
    const e = (sim as any).makeFighter("brawler", 5, ENEMIES.brawler);
    (sim as any).kill(e, 0, 0);
    expect(sim.xp).toBe(Math.round(ENEMIES.brawler.xp * (1 + 2 * HERO_MOD.scholar)));
  });
});

describe("1.4: the 4 new talents", () => {
  it("Long Training raises base health and damage; Fine Craft raises what gear gives", () => {
    const gear = { hp: 100, atk: 10 };
    const plain = new Sim(0, { seed: 1, gear });
    expect(plain.hero.hpMax).toBe(HERO.hp + 100);
    expect(plain.hero.atk).toBeCloseTo(HERO.atk + 10);
    const t = new Sim(0, { seed: 1, gear, talents: { stature: 4, stuff: 5, health: 2, power: 1 } });
    expect(t.hero.hpMax).toBe(Math.round((HERO.hp * (1 + 4 * T.stature) + 100 * (1 + 5 * T.stuff)) * (1 + 2 * T.health)));
    expect(t.hero.atk).toBeCloseTo((HERO.atk * (1 + 4 * T.stature) + 10 * (1 + 5 * T.stuff)) * (1 + 1 * T.power));
  });

  it("Calm Breath heals out of a fight only", () => {
    const sim = emptyStage(1, { talents: { recovery: 8 } });
    sim.hero.hp = 100;
    step(sim, 60);
    expect(sim.hero.hp).toBeCloseTo(100 + sim.hero.hpMax * 8 * T.recovery, 0);
    const fight = new Sim(0, { seed: 1, talents: { recovery: 8 } });
    (fight as any).makeFighter("brawler", fight.feet(fight.hero).x + 3, { ...ENEMIES.brawler, speed: 0, cooldown: [99, 99] });
    step(fight, 2);
    fight.hero.hp = 100;
    step(fight, 60);
    expect(fight.hero.hp).toBeLessThanOrEqual(100);
  });

  it("Weapon Rack at its top level always starts the stage holding a weapon; none without it", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(WEAPONS).toContain(new Sim(0, { seed, talents: { stash: 8 } }).hero.weapon);
      expect(new Sim(0, { seed }).hero.weapon).toBeNull();
    }
  });
});

describe("1.4: gear", () => {
  it("a piece's stats grow with rarity and level; worn pieces add up", () => {
    const a = itemStats({ u: 1, id: "strawhat", r: 0, lv: 1 });
    const b = itemStats({ u: 2, id: "strawhat", r: 4, lv: 1 });
    const c = itemStats({ u: 3, id: "strawhat", r: 4, lv: 10 });
    expect(a.hp).toBe(45);
    expect(b.hp).toBeGreaterThan(a.hp);
    expect(c.hp).toBeGreaterThan(b.hp);
    const g = freshGear();
    addGear(g, { id: "strawhat", r: 0, lv: 1 });
    addGear(g, { id: "knuckles", r: 0, lv: 1 });
    expect(g.head).toBe(1); // an empty slot wears the new piece
    expect(g.hands).toBe(2);
    expect(gearTotals(g)).toEqual({ hp: 45, atk: 3.5 });
  });

  it("upgrades cost more each level and stop at the rarity's max; breaking down gives Coins", () => {
    const it = { u: 1, id: "wraps", r: 1, lv: 1 };
    const c1 = upgradeCost(it)!;
    expect(upgradeCost({ ...it, lv: 2 })!).toBeGreaterThan(c1);
    expect(upgradeCost({ ...it, lv: GEAR.rarities[1].max })).toBeNull();
    expect(scrapValue(it)).toBeGreaterThan(0);
  });

  it("a first clear and the boss always give a piece; a repeat clear sometimes; later stages roll better rarities", () => {
    const rng = new Rng(7);
    for (let i = 0; i < 20; i++) expect(rollGear(rng, 0, true, false)).not.toBeNull();
    for (let i = 0; i < 20; i++) expect(rollGear(rng, 6, false, true)).not.toBeNull();
    let found = 0;
    for (let i = 0; i < 400; i++) if (rollGear(rng, 0, false, false)) found++;
    expect(found).toBeGreaterThan(400 * GEAR.repeatChance * 0.75);
    expect(found).toBeLessThan(400 * GEAR.repeatChance * 1.25);
    const w0 = rarityWeights(0), w6 = rarityWeights(6);
    expect(w6[4] / w6[0]).toBeGreaterThan(w0[4] / w0[0]);
    // same seed, same piece
    expect(rollGear(new Rng(3), 2, true, false)).toEqual(rollGear(new Rng(3), 2, true, false));
  });

  it("a full bag turns a find into Coins", () => {
    const g = freshGear();
    for (let i = 0; i < GEAR.slots; i++) expect(addGear(g, { id: "wraps", r: 0, lv: 1 }).item).not.toBeNull();
    const r = addGear(g, { id: "kabuto", r: 2, lv: 1 });
    expect(r.item).toBeNull();
    expect(r.scrap).toBeGreaterThan(0);
    expect(g.items.length).toBe(GEAR.slots);
  });

  it("the save keeps gear; bad entries are dropped; a 1.3 save gets an empty bag", () => {
    const s = freshSave();
    addGear(s.gear, { id: "kabuto", r: 3, lv: 1 });
    s.gear.items[0].lv = 7;
    const back = sanitize(JSON.parse(JSON.stringify(s)));
    expect(back.gear.items).toEqual([{ u: 1, id: "kabuto", r: 3, lv: 7 }]);
    expect(back.gear.head).toBe(1);
    const bad = sanitizeGear({ items: [{ u: 1, id: "nope", r: 0, lv: 1 }, { u: 2, id: "wraps", r: 9, lv: 99 }, { u: 2, id: "wraps", r: 0, lv: 1 }], head: 2, hands: 2, next: 0 });
    expect(bad.items).toEqual([{ u: 2, id: "wraps", r: 4, lv: GEAR.rarities[4].max }]);
    expect(bad.head).toBe(0); // wraps don't go on the head
    expect(bad.hands).toBe(2);
    expect(bad.next).toBe(3);
    const v2 = sanitize({ v: 2, coins: 5, best: 2, cleared: [1, 2], skipped: [], fails: {}, talents: { health: 1 }, muted: false, saveId: "" });
    expect(v2.best).toBe(2); // v2 stage numbers are kept
    expect(v2.gear.items).toEqual([]);
    // merge after a save conflict keeps every piece and the higher level
    const a = { items: [{ u: 1, id: "wraps", r: 0, lv: 3 }], head: 0, hands: 1, next: 2 };
    const b = { items: [{ u: 1, id: "wraps", r: 0, lv: 4 }, { u: 2, id: "kabuto", r: 0, lv: 1 }], head: 2, hands: 1, next: 3 };
    const m = mergeGear(a, b);
    expect(m.items.map((x) => [x.u, x.lv])).toEqual([[1, 4], [2, 1]]);
    expect(m.next).toBe(3);
  });

  it("the menu's wear, upgrade and break down use Coins and never go below 0", () => {
    platform.save = freshSave();
    platform.addCoins(40);
    platform.findGear({ id: "wraps", r: 0, lv: 1 });
    platform.findGear({ id: "bracers", r: 0, lv: 1 });
    expect(platform.save.gear.hands).toBe(1);
    expect(platform.equipGear(2)).toBe(true);
    expect(platform.save.gear.hands).toBe(2);
    const it = platform.save.gear.items[1];
    const cost = upgradeCost(it)!;
    expect(platform.upgradeGear(2)).toBe(true);
    expect(it.lv).toBe(2);
    expect(platform.coins()).toBe(40 - cost);
    platform.save.coins = 0;
    expect(platform.upgradeGear(2)).toBe(false);
    const v = platform.scrapGear(2);
    expect(v).toBeGreaterThan(0);
    expect(platform.save.gear.hands).toBe(0); // the worn piece came off
    expect(platform.coins()).toBe(v);
  });
});

describe("1.5: hero reach and jump height", () => {
  it("lengthens both arm segments and lets a jab hit beyond its former reach", () => {
    const j = joints(POSE.idle, 0, 0, 1, HERO_ARM_SCALE);
    const distance = (a: typeof j.handF, b: typeof j.handF) => Math.hypot(a.x - b.x, a.y - b.y);
    expect(distance(j.shoulder, j.elbowF)).toBeCloseTo(BONE.upperArm * 1.25);
    expect(distance(j.elbowF, j.handF)).toBeCloseTo(BONE.foreArm * 1.25);
    expect(distance(j.shoulder, j.elbowB)).toBeCloseTo(BONE.upperArm * 1.25);
    expect(distance(j.elbowB, j.handB)).toBeCloseTo(BONE.foreArm * 1.25);

    const sim = emptyStage();
    sim.hero.facing = 1;
    const enemy = (sim as any).makeFighter("brawler", sim.feet(sim.hero).x + 1.35, ENEMIES.brawler);
    const startingHp = enemy.hp;
    (sim as any).meleeHit(sim.hero, ATTACKS.fist[0], "fist");
    expect(enemy.hp).toBeLessThan(startingHp);
  });

  it("rises more than two metres above the takeoff point and lands again", () => {
    const sim = emptyStage();
    const takeoff = sim.feet(sim.hero).y;
    sim.step({ ...NO_INPUT, up: true });
    let apex = takeoff;
    for (let i = 0; i < 90 && !sim.hero.grounded; i++) {
      apex = Math.max(apex, sim.feet(sim.hero).y);
      sim.step(NO_INPUT);
    }
    expect(apex - takeoff).toBeGreaterThan(2);
    expect(sim.hero.grounded).toBe(true);
  });
});
