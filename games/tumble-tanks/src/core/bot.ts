/**
 * Autoplay bot (?autoplay and npm test): drives to a good distance from the nearest enemy and fires
 * when a predicted shell path passes through it. Picks card 1 (or the ?pick card).
 */
import type { Battle, Enemy } from "./battle";
import { GRAVITY } from "./battle";

export class Bot {
  private noShot = 0;
  private stuckT = 0;
  private lastX = 0;
  private reverse = 0;
  private reverseMove = -1;
  private lastEnemyHp = -1;
  private noDamage = 0;
  private aggressive = 0;

  /** Sets battle.input for this step. Call once per fixed step while state is "play". */
  update(b: Battle, dt: number): void {
    const p = b.player;
    const inp = b.input;
    inp.fire = false;
    const target = this.target(b);
    if (!target) {
      inp.move = 1;
      return;
    }
    const t = target.tank;
    const dx = t.x - p.x;
    const big = t.spec.w > 4;
    // no damage dealt for 6 s → 5 s of point-blank attack
    const hpSum = b.enemies.reduce((s, e) => s + (e.tank.alive ? e.tank.hp : 0), 0);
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

    if (this.reverse > 0) {
      this.reverse -= dt;
      inp.move = this.reverseMove;
    } else if (dx < 0) inp.move = -1;
    else if (dx > far) inp.move = 1;
    else if (dx < near - 1.5) inp.move = -1;
    else inp.move = this.noShot > 1.2 ? (dx > near ? 1 : -1) : 0;

    const hit = this.predictHit(b, target);
    if ((hit || (this.aggressive > 0 && Math.abs(dx) < (big ? 8 : 5))) && p.reloadLeft <= 0) {
      inp.fire = true;
      this.noShot = 0;
    } else {
      this.noShot += dt;
      if (dx < far + 1 && this.noShot > 6) {
        inp.fire = true; // fire anyway now and then (hills are hard to read)
        this.noShot = 2.5;
      }
    }

    // booster: repair when hurt, shield when an enemy is close
    if (b.boosterLeft <= 0) {
      if (b.boosterId === "repair" && p.hp < p.maxHp * 0.6) inp.booster = true;
      if (b.boosterId === "shield" && Math.abs(dx) < 16) inp.booster = true;
      if (b.boosterId === "mine" && dx > 3 && dx < 16) inp.booster = true;
      if (b.boosterId === "airstrike" && dx > 0 && dx < 28) inp.booster = true;
    }

    // stuck (e.g. nose in a dip): back up for a moment
    if (inp.move !== 0 && Math.abs(p.x - this.lastX) < 0.01) this.stuckT += dt;
    else this.stuckT = 0;
    this.lastX = p.x;
    if (this.stuckT > 2.0) {
      this.stuckT = 0;
      this.reverse = 1.2;
      this.reverseMove = -inp.move || -1;
    }
  }

  /** Which card to take from an offer. */
  choose(b: Battle): number {
    return 0;
  }

  private target(b: Battle): Enemy | null {
    let best: Enemy | null = null;
    let bd = Infinity;
    for (const e of b.enemies) {
      if (!e.tank.alive) continue;
      const d = Math.abs(e.tank.x - b.player.x) - (e.awake ? 6 : 0);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /** Simulates the next shell (no drag) and checks it passes through the target hull. */
  private predictHit(b: Battle, e: Enemy): boolean {
    const p = b.player;
    const s = p.spec;
    const d = p.barrelDir();
    const piv = p.pivot();
    let x = piv.x + d.x * p.barrelLen;
    let y = piv.y + d.y * p.barrelLen;
    let vx = d.x * s.shellSpeed;
    let vy = d.y * s.shellSpeed;
    const g = GRAVITY * s.shellGravity;
    const tx = e.tank.x;
    const ty = e.tank.y;
    const rad = Math.max(e.tank.spec.h * 0.9, 0.7) + s.shellR;
    const dt = 1 / 60;
    for (let i = 0; i < 150; i++) {
      x += vx * dt;
      y += vy * dt;
      vy += g * dt;
      if (Math.hypot(x - tx, y - ty) < rad) return true;
      if (y > b.terrain.yAt(x) + 0.05) return false;
      if (x > tx + 3) return false;
    }
    return false;
  }
}
