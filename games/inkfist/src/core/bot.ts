/** Autoplay: a simple computer player for ?autoplay and npm test. It only sends the same inputs a player can. */
import type { Fighter, Input, Sim } from "./sim";
import { HERO, type TalentLevels } from "./data";

const CARD_ORDER = ["toughskin", "lifesteal", "ironfists", "weapons", "guardup", "quick", "thrower", "twin", "scholar", "lucky"];

export class Bot {
  private tick = 0;
  private grabCd = 0;
  private stuckT = 0;
  private lastX = 0;
  private grabTries = new Map<number, number>();
  private unreachable = new Set<number>();

  input(sim: Sim): Input {
    this.tick++;
    this.grabCd = Math.max(0, this.grabCd - 1);
    const inp: Input = { left: false, right: false, up: false, down: false, attack: false, kick: false, grab: false };
    const h = sim.hero;
    if (!h.alive || h.ragdoll || sim.status !== "play") return inp;
    const hp = sim.feet(h);
    const press = this.tick % 2 === 0;

    const move = (dir: number) => {
      if (dir > 0) inp.right = true;
      else if (dir < 0) inp.left = true;
      if (dir !== 0 && h.grounded && sim.wallAhead(h, dir, 0.5) && press) inp.up = true;
    };

    // stuck detection: walking but not moving → jump
    if (Math.abs(hp.x - this.lastX) < 0.002) this.stuckT++;
    else this.stuckT = 0;
    this.lastX = hp.x;

    const enemies = sim.fighters.filter((f) => f.team === "enemy" && f.alive);
    // boss slam: jump when he leaps at us
    const boss = enemies.find((e) => e.def?.boss);
    if (boss && boss.state === "slam" && boss.slamPhase === 1) {
      const bp = sim.feet(boss);
      if (Math.abs(bp.x - hp.x) < 4 && boss.body.getLinearVelocity().y < 1 && h.grounded && press) inp.up = true;
    }

    // heal when low
    if (h.hp < h.hpMax * 0.55) {
      const kit = sim.pickups.filter((p) => p.kind === "kit").sort((a, b) => Math.abs(a.x - hp.x) - Math.abs(b.x - hp.x))[0];
      if (kit && Math.abs(kit.x - hp.x) < 10 && !this.blockedByLock(sim, kit.x)) {
        if (Math.abs(kit.x - hp.x) < 1.2 && kit.y < hp.y - 0.5 && sim.onPlatform(h)) {
          // the kit lies under the platform we stand on: drop down to it
          inp.down = true;
          if (press) inp.up = true;
        } else move(Math.sign(kit.x - hp.x));
        return inp;
      }
    }

    let target: Fighter | null = null;
    let best = 1e9;
    for (const e of enemies) {
      const ep = sim.feet(e);
      const d = Math.abs(ep.x - hp.x) + (ep.x < hp.x - 1 ? 2 : 0) + (e.ragdoll ? 1.5 : 0);
      if (d < best) { best = d; target = e; }
    }

    if (!target || (best > 16 && sim.locks.length === 0)) {
      // pick up a weapon on the way if hands are free
      if (!h.weapon && !h.held) {
        const w = sim.props.find((p) => p.def.weapon && !p.held && !this.unreachable.has(p.id) && Math.abs(p.body.getPosition().x - hp.x) < 5);
        if (w) {
          const wx = w.body.getPosition().x;
          if (Math.abs(wx - hp.x) < HERO.grabRange * 0.8 && w.body.getPosition().y < hp.y - 0.3 && sim.onPlatform(h)) {
            // the weapon lies below the platform we stand on: drop down first
            inp.down = true;
            if (press) inp.up = true;
          } else if (Math.abs(wx - hp.x) < HERO.grabRange * 0.8) {
            if (this.grabCd === 0) {
              inp.grab = true;
              this.grabCd = 20;
              // a weapon wedged out of reach (e.g. beside the step we stand on): give up on it and walk on
              const n = (this.grabTries.get(w.id) ?? 0) + 1;
              this.grabTries.set(w.id, n);
              if (n > 6) this.unreachable.add(w.id);
            }
          } else move(Math.sign(wx - hp.x));
          return inp;
        }
      }
      if (h.held && this.grabCd === 0) { inp.grab = true; this.grabCd = 20; }
      const goal = sim.portalOpen ? sim.portalX : sim.stage.length;
      move(Math.sign(goal - hp.x) || 1);
      if (this.stuckT > 20 && press && h.grounded) inp.up = true;
      return inp;
    }

    const tp = sim.feet(target);
    const dx = tp.x - hp.x;
    const dist = Math.abs(dx);
    const dir = Math.sign(dx) || 1;
    const dy = tp.y - hp.y;

    // toss a weakened enemy when one is in reach (keeps the finisher covered by npm test)
    if (!h.held && this.grabCd === 0 && sim.tossable(target)) {
      inp.grab = true;
      this.grabCd = 20;
      return inp;
    }
    // platforms: jump up to an enemy above, drop down to one below
    if (dy > 0.9 && dist < 3.2) {
      move(dir);
      if (h.grounded && press) inp.up = true;
      return inp;
    }
    if (dy < -0.9 && dist < 1.3 && sim.onPlatform(h)) {
      inp.down = true;
      if (press) inp.up = true;
      return inp;
    }

    // against the boss or a guard, a prop within a few steps is worth fetching
    if (!h.held && !h.weapon && (target.def?.boss || (target.def?.ai === "guard" && !target.ragdoll)) && dist > 1.6) {
      const prop = sim.props
        .filter((p) => !p.def.weapon && !p.held && p.body.getLinearVelocity().length() < 2)
        .map((p) => ({ p, x: p.body.getPosition().x }))
        .filter((o) => Math.abs(o.x - hp.x) < 3 && !this.blockedByLock(sim, o.x) && Math.abs(o.x - tp.x) > 1.5)
        .sort((a, b) => Math.abs(a.x - hp.x) - Math.abs(b.x - hp.x))[0];
      if (prop) {
        if (Math.abs(prop.x - hp.x) < HERO.grabRange * 0.8) {
          if (this.grabCd === 0) { inp.grab = true; this.grabCd = 20; }
        } else move(Math.sign(prop.x - hp.x));
        return inp;
      }
    }

    if (h.held) {
      if (dist < 8 && Math.abs(dy) < 1.5) {
        if (h.facing !== dir) move(dir);
        else if (this.grabCd === 0) { inp.grab = true; this.grabCd = 20; }
      } else move(dir);
      return inp;
    }

    if (h.weapon === "bow" && target.def?.ai === "guard" && !target.ragdoll) {
      if (h.facing !== dir) move(dir);
      else if (dist < 8 && this.grabCd === 0) { inp.grab = true; this.grabCd = 20; }
      else move(dir);
      return inp;
    }
    if (h.weapon === "bow") {
      // arrows fly flat: an enemy up on a platform has to be reached (the platform rule above jumps up)
      if (dist > 7 || Math.abs(dy) >= 1.4) move(dir);
      else if (h.facing !== dir) move(dir);
      else if (press && Math.abs(dy) < 1.4) inp.attack = true;
      if (dist < 1.5 && !h.attack && press) inp.attack = true;
      return inp;
    }

    const reach = h.weapon === "sword" ? 1.25 : h.weapon === "axe" ? 1.3 : 0.85;
    const isGuard = target.def?.ai === "guard" && !target.ragdoll;
    if (dist > reach) {
      move(dir);
      if (dy > 0.6 && h.grounded && press) inp.up = true;
      if (this.stuckT > 20 && press && h.grounded) inp.up = true;
      return inp;
    }
    if (h.facing !== dir) {
      move(dir);
      return inp;
    }
    if (press) {
      if (isGuard && target.facing === -dir && !h.weapon) { inp.kick = true; inp.down = true; } // S + K sweeps under the shield
      else if (!h.weapon && !h.held && (target.def?.armor || this.tick % 12 >= 8)) inp.kick = true; // kicks knock Brutes down; mix them in
      else inp.attack = true;
    }
    return inp;
  }

  private blockedByLock(sim: Sim, x: number): boolean {
    return sim.locks.some((k) => x < k.lx || x > k.rx);
  }

  pickCard(sim: Sim): number {
    let bi = 0, bs = 99;
    sim.cards.forEach((c, i) => {
      const s = CARD_ORDER.indexOf(c.id);
      if (s >= 0 && s < bs) { bs = s; bi = i; }
    });
    return bi;
  }
}

/** Plays one stage headless. Returns the result. Used by npm test. */
export function playStage(
  SimClass: new (i: number, o: { seed: number; god?: boolean; talents?: TalentLevels }) => Sim,
  stageIndex: number,
  seed: number,
  opts: { maxSeconds?: number; freeRevives?: number; log?: boolean; talents?: TalentLevels } = {},
) {
  const sim = new SimClass(stageIndex, { seed, talents: opts.talents });
  const bot = new Bot();
  const maxFrames = (opts.maxSeconds ?? 360) * 60;
  let revives = 0;
  for (let i = 0; i < maxFrames; i++) {
    if (sim.status === "cards") sim.chooseCard(bot.pickCard(sim));
    if (sim.status === "dead") {
      if (revives < (opts.freeRevives ?? 1)) { revives++; sim.revive(); }
      else { sim.giveUp(); break; }
    }
    if (sim.status === "won" || sim.status === "lost") break;
    sim.step(bot.input(sim));
    if (opts.log && i % 600 === 0) {
      const p = sim.feet(sim.hero);
      console.log(`t=${sim.time.toFixed(0)} x=${p.x.toFixed(1)} hp=${Math.round(sim.hero.hp)} lvl=${sim.level} kills=${sim.kills} alive=${sim.enemiesAlive()} coins=${sim.runCoins}`);
    }
  }
  return {
    status: sim.status, time: sim.time, kills: sim.kills, level: sim.level, coins: sim.runCoins, revives,
    taken: sim.damageTaken, hp: Math.round(sim.hero.hp), hpMax: sim.hero.hpMax, abilities: { ...sim.abilities }, x: sim.feet(sim.hero).x,
  };
}
