import { predict } from './ball';
import * as C from './constants';
import { BatInput, Match } from './match';
import { Rng } from './rng';

/**
 * Plays your side. Perfect mode (default, for ?autoplay and npm test) puts the bat where the ball will be.
 * Human mode limits bat speed and adds a reaction delay, to estimate how hard a level feels.
 */
export class Autoplay {
  private rng: Rng;
  private human: boolean;
  private x = 0;
  private z = C.HALF_L + 0.5;
  private plan: { x: number; z: number; vx: number; vz: number } | null = null;
  private planFor = -1; // match.hits value the plan was made for
  private react = 0;
  private serveWait = 0;

  constructor(seed: number, human = false) {
    this.rng = new Rng(seed);
    this.human = human;
  }

  input(m: Match, dt = C.STEP): BatInput {
    if (m.phase === 'serve' && m.server === 'you') {
      this.serveWait += dt;
      const sp = m.serveSpot();
      if (this.serveWait < 0.5) return this.moveTo(sp.x, sp.z + 0.4, 0, 0, dt);
      this.serveWait = 0;
      const power = this.rng.range(0.4, 1);
      return { x: sp.x, z: sp.z + 0.02, vx: this.rng.range(-1.5, 1.5), vz: -power * C.SWING_FULL_SPEED };
    }
    if (m.phase !== 'rally') {
      this.plan = null;
      return this.moveTo(0, C.HALF_L + 0.5, 0, 0, dt);
    }
    // Ball coming to you: plan once per CPU shot.
    const coming = m.ball.v.z > 0 && m.hits !== this.planFor && !this.isYourShot(m);
    if (coming) {
      this.planFor = m.hits;
      this.react = this.human ? 0.2 + this.rng.range(0, 0.1) : 0;
      this.plan = null;
    }
    if (this.react > 0) {
      this.react -= dt;
      if (this.react > 0) return this.moveTo(this.x, this.z, 0, 0, dt);
    }
    if (!this.plan && m.hits === this.planFor && !this.isYourShot(m)) this.plan = this.makePlan(m);
    if (this.plan) {
      const p = this.plan;
      const r = this.moveTo(p.x, p.z, p.vx, p.vz, dt);
      return r;
    }
    return this.moveTo(this.x * 0.6, C.HALF_L + 0.5, 0, 0, dt);
  }

  private isYourShot(m: Match) {
    return m.ball.v.z < 0;
  }

  private makePlan(m: Match) {
    let bounced = false;
    const r = predict(m.ball, (c, _t, ev) => {
      for (const e of ev) if (e.kind === 'bounce') { if (e.side === 1 && !bounced) bounced = true; else return true; }
      if (!bounced) return false;
      if (c.p.y > C.TABLE_Y + C.BAT_HIT_MAX_HEIGHT) return false;
      if (c.p.z >= C.HALF_L + 0.35) return true;
      if (c.v.y < 0 && c.p.y <= C.TABLE_Y + 0.1) return true;
      return false;
    }, C.STEP);
    if (!r.hit || !bounced) return null; // going out: let it go
    const power = this.rng.range(0.35, 1);
    // Aim inside the table: pick a landing x, then the sideways speed that gives it.
    let aimX = this.rng.range(-0.55, 0.55);
    if (this.human && this.rng.chance(0.06)) aimX = (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(0.8, 0.95);
    const vx = (aimX - r.ball.p.x * C.SIDE_FROM_BALL) / C.SIDE_FROM_SWING;
    return { x: r.ball.p.x, z: r.ball.p.z + 0.04, vx, vz: -power * C.SWING_FULL_SPEED };
  }

  private moveTo(x: number, z: number, vx: number, vz: number, dt: number): BatInput {
    if (this.human) {
      const max = 3.2 * dt;
      this.x += Math.max(-max, Math.min(max, x - this.x));
      this.z += Math.max(-max, Math.min(max, z - this.z));
    } else {
      this.x = x;
      this.z = z;
    }
    return { x: this.x, z: this.z, vx, vz };
  }
}
