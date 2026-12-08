import { describe, expect, it } from "vitest";
import { Sim, NO_INPUT, DT } from "../src/core/sim";
import { playStage } from "../src/core/bot";
import { ATTACKS, HERO, STAGES, PROPS, ENEMIES } from "../src/core/data";

const step = (sim: Sim, n: number, inp = NO_INPUT) => { for (let i = 0; i < n; i++) sim.step(inp); };

describe("npm test plays every stage (bot, ?god off)", () => {
  for (let s = 0; s < STAGES.length; s++) {
    for (const seed of [1, 2]) {
      it(`stage ${s + 1} "${STAGES[s].name}" seed ${seed} is cleared`, () => {
        const r = playStage(Sim as any, s, seed, { freeRevives: 1 });
        expect(r.status, JSON.stringify(r)).toBe("won");
      });
    }
  }
});

describe("rules (requirements test cases)", () => {
  it("1. each combo step deals its damage × attack and pushes", () => {
    const sim = new Sim(0, { seed: 5 });
    sim.clearAll();
    const h = sim.hero;
    const target = (sim as any).makeFighter("brawler", 3, { ...ENEMIES.brawler, hp: 9999 });
    const hp0 = target.hp;
    (sim as any).meleeHit(h, ATTACKS.fist[0], "fist");
    const dealt = hp0 - target.hp;
    const want = HERO.atk * ATTACKS.fist[0].dmg;
    expect(dealt).toBeGreaterThanOrEqual(Math.floor(want * 0.92));
    expect(dealt).toBeLessThanOrEqual(Math.ceil(want * 1.08));
    expect(target.body.getLinearVelocity().x).toBeGreaterThan(0);
  });

  it("2. a held prop changes the attack; a thrown prop flies and hurts", () => {
    const sim = new Sim(0, { seed: 3 });
    const crate = sim.props.find((p) => p.type === "crate")!;
    sim.hero.body.setTransform({ x: crate.body.getPosition().x - 0.8, y: 0.9 }, 0);
    step(sim, 30);
    sim.step({ ...NO_INPUT, grab: true });
    expect(sim.hero.held?.type).toBe("crate");
    sim.step(NO_INPUT);
    sim.step({ ...NO_INPUT, attack: true });
    expect(sim.hero.attack?.def.id).toBe("swing");
    step(sim, 40);
    // enemy in front, throw
    const e = (sim as any).makeFighter("brawler", sim.feet(sim.hero).x + 3, ENEMIES.brawler);
    sim.hero.facing = 1;
    sim.step({ ...NO_INPUT, grab: true });
    expect(sim.hero.held).toBeNull();
    step(sim, 40);
    expect(e.hp).toBeLessThan(e.hpMax);
  });

  it("3. props break after their hit count; a vase breaks at once", () => {
    const sim = new Sim(0, { seed: 3 });
    expect(PROPS.vase.hits).toBe(1);
    const vase = sim.props.find((p) => p.type === "vase")!;
    (sim as any).hurtProp(vase, 1);
    expect(vase.broken).toBe(true);
    const crate = sim.props.find((p) => p.type === "crate")!;
    for (let i = 0; i < PROPS.crate.hits - 1; i++) (sim as any).hurtProp(crate, 1);
    expect(crate.broken).toBe(false);
    (sim as any).hurtProp(crate, 1);
    expect(crate.broken).toBe(true);
  });

  it("4. enemies drop XP and Coins when they die", () => {
    const sim = new Sim(0, { seed: 3 });
    const e = (sim as any).makeFighter("brawler", 5, ENEMIES.brawler);
    (sim as any).kill(e, 0, 0);
    expect(sim.xp).toBe(22);
    expect(sim.pickups.filter((p) => p.kind === "coin").reduce((a, p) => a + p.value, 0)).toBe(3);
    step(sim, 180);
    expect(sim.runCoins).toBe(3);
  });

  it("5. each level-up pauses and offers 3 different abilities; the pick applies at once", () => {
    const sim = new Sim(0, { seed: 9 });
    sim.gainXp(HERO.xpLevels[0]);
    sim.step(NO_INPUT);
    expect(sim.status).toBe("cards");
    expect(new Set(sim.cards.map((c) => c.id)).size).toBe(3);
    const t = sim.time;
    sim.step(NO_INPUT);
    expect(sim.time).toBe(t); // paused
    const id = sim.cards[0].id;
    sim.chooseCard(0);
    expect(sim.abilities[id]).toBe(1);
    expect(sim.status).toBe("play");
  });

  it("5b. two levels at once give two offers in a row", () => {
    const sim = new Sim(0, { seed: 9 });
    sim.gainXp(HERO.xpLevels[1]);
    sim.step(NO_INPUT);
    expect(sim.status).toBe("cards");
    sim.chooseCard(0);
    expect(sim.status).toBe("cards");
    sim.chooseCard(0);
    expect(sim.status).toBe("play");
    expect(Object.values(sim.abilities).reduce((a, b) => a + b, 0)).toBe(2);
  });

  it("6. at 0 HP the run stops; revive brings the hero back at half health", () => {
    const sim = new Sim(0, { seed: 4 });
    sim.damage(sim.hero, 9999, { x: 0, dir: 1, push: [1, 1], knockdown: false, guardBreak: true, team: "enemy", kind: "test" });
    step(sim, 70);
    expect(sim.status).toBe("dead");
    sim.revive();
    expect(sim.status).toBe("play");
    expect(sim.hero.hp).toBe(Math.round(sim.hero.hpMax * HERO.reviveHp));
    expect(sim.revivesUsed).toBe(1);
  });

  it("7. the portal opens only when the stage's enemies are cleared", () => {
    const sim = new Sim(0, { seed: 4 });
    sim.hero.body.setTransform({ x: sim.portalX, y: 0.9 }, 0);
    step(sim, 10);
    expect(sim.status).toBe("play");
    expect(sim.portalOpen).toBe(false);
    sim.clearAll();
    for (let i = 0; i < 20; i++) { if (sim.status === "cards") sim.chooseCard(0); sim.step(NO_INPUT); }
    expect(sim.portalOpen).toBe(true);
    sim.hero.body.setTransform({ x: sim.portalX, y: 0.9 }, 0);
    for (let i = 0; i < 5; i++) { if (sim.status === "cards") sim.chooseCard(0); sim.step(NO_INPUT); }
    expect(sim.status).toBe("won");
  });

  it("8. same seed = same game", () => {
    const a = playStage(Sim as any, 1, 7, { maxSeconds: 30 });
    const b = playStage(Sim as any, 1, 7, { maxSeconds: 30 });
    expect(a).toEqual(b);
  });

  it("guards block punches from the front but not sweeps", () => {
    const sim = new Sim(2, { seed: 1 });
    const g = (sim as any).makeFighter("guard", 3.5, ENEMIES.guard);
    g.facing = -1;
    sim.hero.facing = 1;
    sim.hero.body.setTransform({ x: 2.6, y: 0.9 }, 0);
    step(sim, 2);
    g.cooldown = 99;
    const hp0 = g.hp;
    (sim as any).meleeHit(sim.hero, ATTACKS.fist[1], "fist");
    const blockedDmg = hp0 - g.hp;
    expect(blockedDmg).toBeLessThan(HERO.atk * ATTACKS.fist[1].dmg * 0.3);
    const hp1 = g.hp;
    (sim as any).meleeHit(sim.hero, ATTACKS.sweep, "fist");
    expect(hp1 - g.hp).toBeGreaterThan(HERO.atk * ATTACKS.sweep.dmg * 0.8);
  });

  it("a locked arena encloses every enemy of its wave", () => {
    for (let s = 0; s < STAGES.length; s++) {
      STAGES[s].waves.forEach((w, i) => {
        if (!w.lock) return;
        const sim = new Sim(s, { seed: 1 });
        for (let j = 0; j < i; j++) { sim.waveFired[j] = true; sim.waveCleared[j] = true; }
        sim.hero.body.setTransform({ x: w.at + 0.5, y: 3 }, 0);
        for (let k = 0; k < 3; k++) sim.step(NO_INPUT);
        const lock = sim.locks.find((l) => l.wave === i)!;
        expect(lock, `stage ${s + 1} wave ${i + 1} locked`).toBeTruthy();
        for (const sp of w.spawn) expect(sp.x > lock.lx && sp.x < lock.rx, `stage ${s + 1} wave ${i + 1} spawn ${sp.x}`).toBe(true);
      });
    }
  });

  it("the toss lifts a weakened enemy and throws it into another", () => {
    const sim = new Sim(0, { seed: 3 });
    sim.clearAll();
    for (let k = 0; k < 10; k++) { if (sim.status === "cards") sim.chooseCard(0); sim.step(NO_INPUT); }
    const hx = sim.feet(sim.hero).x;
    const a = (sim as any).makeFighter("brawler", hx + 0.9, ENEMIES.brawler);
    const b = (sim as any).makeFighter("brawler", hx + 3.2, ENEMIES.brawler);
    a.cooldown = b.cooldown = 99;
    sim.hero.facing = 1;
    a.hp = Math.floor(a.hpMax * 0.3);
    step(sim, 2);
    expect(sim.tossable(a)).toBe(true);
    sim.step({ ...NO_INPUT, grab: true });
    expect(sim.hero.state).toBe("toss");
    expect(a.heldBy).toBe(sim.hero);
    step(sim, 90);
    expect(a.alive).toBe(false);
    expect(b.hp).toBeLessThan(b.hpMax);
  });

  it("one-way platforms: jump up through, stand on top, S + jump drops down", () => {
    const sim = new Sim(1, { seed: 1 });
    sim.clearAll();
    for (let k = 0; k < 10; k++) { if (sim.status === "cards") sim.chooseCard(0); sim.step(NO_INPUT); }
    const pf = STAGES[1].platforms![0];
    sim.hero.body.setTransform({ x: pf.x + pf.w / 2, y: 0.9 }, 0);
    step(sim, 20);
    sim.step({ ...NO_INPUT, up: true });
    step(sim, 70);
    expect(sim.feet(sim.hero).y).toBeCloseTo(pf.y, 1);
    expect(sim.onPlatform(sim.hero)).toBe(true);
    sim.step({ ...NO_INPUT, down: true });
    sim.step({ ...NO_INPUT, down: true, up: true });
    step(sim, 60);
    expect(sim.feet(sim.hero).y).toBeLessThan(0.1);
  });

  it("runs at a fixed time step", () => {
    expect(DT).toBeCloseTo(1 / 60);
  });
});
