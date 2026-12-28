/**
 * The computer driver. Two uses:
 * - Autoplay (?autoplay and npm test): drives the player's tank through a campaign level. It goes to a good
 *   distance from the nearest enemy and fires when a predicted shell path passes through it. Picks card 1.
 * - Computer players (co-op, duel; `versus`): the same, for any player tank on either side, and it also raises
 *   and lowers the cannon toward its target.
 */
import type { Battle, Hero } from "./battle";
import { AIM_MAX, AIM_MIN, GRAVITY } from "./battle";
import type { Tank } from "./tank";

interface Target {
  tank: Tank;
  awake: boolean;
}

export class Bot {
  private noShot = 0;
  private stuckT = 0;
  private lastX = 0;
  private reverse = 0;
  private reverseMove = -1;
  private lastEnemyHp = -1;
  private noDamage = 0;
  private aggressive = 0;
  private lineUp = 0;
  private shots = 0;

  constructor(private versus = false) {}

  /** Sets the hero's input for this step. Call once per fixed step while state is "play". */
  update(b: Battle, dt: number, h: Hero = b.hero): void {
    const p = h.tank;
    const inp = h.input;
    const dir = p.dir;
    inp.fire = false;
    inp.aim = 0;
    const foes = this.foes(b, h);
    const target = this.target(foes, p);
    if (!target) {
      // nobody to fight: roll forward (campaign), or hold the middle (duel)
      inp.move = this.versus ? Math.sign(b.level.length / 2 - dir * 4 - p.x) * (Math.abs(b.level.length / 2 - dir * 4 - p.x) > 2 ? 1 : 0) : 1;
      return;
    }
    const t = target.tank;
    // distance ahead of the barrel: positive = in front
    const dx = (t.x - p.x) * dir;
    const big = t.spec.w > 4;
    // no damage dealt for 6 s → 5 s of point-blank attack
    const hpSum = foes.reduce((s, e) => s + e.tank.hp, 0);
    if (hpSum < this.lastEnemyHp - 0.01 || this.lastEnemyHp < 0) this.noDamage = 0;
    else this.noDamage += dt;
    this.lastEnemyHp = hpSum;
    if (this.noDamage > 6) {
      this.aggressive = 5;
      this.noDamage = 0;
    }
    this.aggressive = Math.max(0, this.aggressive - dt);
    // no clear shot for a while → close in to point-blank, where the hill angle matters less
    const close = this.noShot > 2.5 || this.aggressive > 0;
    const near = close ? (big ? 5 : 2.5) : big ? 7 : 4.5;
    const far = close ? near + 2.5 : big ? 15 : 12;

    // `fwd`: 1 toward the target's side, -1 away from it
    let fwd: number;
    if (this.reverse > 0) {
      this.reverse -= dt;
      fwd = this.reverseMove;
    } else if (dx < 0) fwd = -1;
    else if (dx > far) fwd = 1;
    else if (dx < near - 1.5) fwd = -1;
    else fwd = this.noShot > 1.2 ? (dx > near ? 1 : -1) : 0;
    inp.move = fwd * dir;

    const miss = this.predict(b, p, t);
    if (this.versus && miss !== 0 && dx > 0) {
      // shell lands short → raise the cannon; flies over → lower it
      if (miss < 0 && p.aim < AIM_MAX - 0.02) inp.aim = 1;
      else if (miss > 0 && p.aim > AIM_MIN + 0.02) inp.aim = -1;
    }
    let hit = miss === 0;
    if (this.versus) {
      // a computer player takes a moment to line the shot up, like a person does
      if (hit && p.reloadLeft <= 0) this.lineUp += dt;
      else if (!hit) this.lineUp = 0;
      if (this.lineUp < 0.3 + (this.shots % 3) * 0.2) hit = false;
    }
    if ((hit || (this.aggressive > 0 && Math.abs(dx) < (big ? 8 : 5))) && p.reloadLeft <= 0) {
      inp.fire = true;
      this.noShot = 0;
      this.lineUp = 0;
      this.shots++;
    } else {
      this.noShot += dt;
      if (dx < far + 1 && this.noShot > 6) {
        inp.fire = true; // fire anyway now and then (hills are hard to read)
        this.noShot = 2.5;
      }
    }

    // booster: repair when hurt, shield when an enemy is close
    if (h.boosterLeft <= 0) {
      if (h.boosterId === "repair" && p.hp < p.maxHp * 0.6) inp.booster = true;
      if (h.boosterId === "shield" && Math.abs(dx) < 16) inp.booster = true;
      if (h.boosterId === "mine" && dx > 3 && dx < 16) inp.booster = true;
      if (h.boosterId === "airstrike" && dx > 0 && dx < 28) inp.booster = true;
    }

    // stuck (e.g. nose in a dip): back up for a moment
    if (inp.move !== 0 && Math.abs(p.x - this.lastX) < 0.01) this.stuckT += dt;
    else this.stuckT = 0;
    this.lastX = p.x;
    if (this.stuckT > 2.0) {
      this.stuckT = 0;
      this.reverse = 1.2;
      this.reverseMove = -fwd || -1;
    }
  }

  /** Which card to take from an offer. */
  choose(_b: Battle): number {
    return 0;
  }

  private foes(b: Battle, h: Hero): Target[] {
    const out: Target[] = [];
    if (h.team === "player") for (const e of b.enemies) if (e.tank.alive) out.push({ tank: e.tank, awake: e.awake });
    for (const q of b.heroes) if (q.team !== h.team && !q.down) out.push({ tank: q.tank, awake: true });
    return out;
  }

  private target(foes: Target[], p: Tank): Target | null {
    let best: Target | null = null;
    let bd = Infinity;
    for (const e of foes) {
      const d = Math.abs(e.tank.x - p.x) - (e.awake ? 6 : 0);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /**
   * Simulates the next shell (no drag). 0 = it passes through the target's hull; -1 = it lands short of the
   * target; 1 = it flies past it.
   */
  private predict(b: Battle, p: Tank, t: Tank): number {
    const s = p.spec;
    const d = p.barrelDir();
    const piv = p.pivot();
    let x = piv.x + d.x * p.barrelLen;
    let y = piv.y + d.y * p.barrelLen;
    const vx = d.x * s.shellSpeed;
    let vy = d.y * s.shellSpeed;
    const g = GRAVITY * s.shellGravity;
    const tx = t.x;
    const ty = t.y;
    const rad = Math.max(t.spec.h * 0.9, 0.7) + s.shellR;
    const dt = 1 / 60;
    for (let i = 0; i < 150; i++) {
      x += vx * dt;
      y += vy * dt;
      vy += g * dt;
      if (Math.hypot(x - tx, y - ty) < rad) return 0;
      if (y > b.terrain.yAt(x) + 0.05) return -1;
      if ((x - tx) * p.dir > 3) return 1;
    }
    return 1;
  }
}
