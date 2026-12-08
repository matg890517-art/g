import { aimShot, predict, Vec3 } from './ball';
import * as C from './constants';
import { BatInput, Match } from './match';
import { Rng } from './rng';

/**
 * Plays your side. Perfect mode (default, for ?autoplay and npm test) puts the bat where the ball will be.
 * Human mode limits bat speed, adds a reaction delay and aim errors, to estimate how hard a level feels.
 * In the drills it aims: at the ring where it will be when the ball lands, or at a bug.
 */
export class Autoplay {
  private rng: Rng;
  private human: boolean;
  private x = 0;
  private z = C.HALF_L + 0.5;
  private plan: { x: number; z: number; vx: number; vz: number } | null = null;
  private planFor = -1; // match.shots value the plan was made for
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
    const coming = m.ball.v.z > 0 && m.shots !== this.planFor && !this.isYourShot(m);
    if (coming) {
      this.planFor = m.shots;
      this.react = this.human ? 0.2 + this.rng.range(0, 0.1) : 0;
      this.plan = null;
    }
    if (this.react > 0) {
      this.react -= dt;
      if (this.react > 0) return this.moveTo(this.x, this.z, 0, 0, dt);
    }
    if (!this.plan && m.shots === this.planFor && !this.isYourShot(m)) this.plan = this.makePlan(m);
    if (this.plan) {
      const p = this.plan;
      return this.moveTo(p.x, p.z, p.vx, p.vz, dt);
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
    const at = r.ball.p;
    const aim = m.rules.kind === 'target' || m.rules.kind === 'bugs' ? this.drillAim(m, at, r.t) : this.rallyAim();
    let { tx, power } = aim;
    if (this.human && m.isDrill) {
      tx += this.rng.range(-0.15, 0.15);
      power = Math.max(0, Math.min(1, power + this.rng.range(-0.1, 0.1)));
    }
    const vx = (tx - at.x * C.SIDE_FROM_BALL) / C.SIDE_FROM_SWING;
    return { x: at.x, z: at.z + 0.04, vx, vz: -power * C.SWING_FULL_SPEED };
  }

  /** A rally return: somewhere safe inside the table (human mode sometimes too wide). */
  private rallyAim() {
    const power = this.rng.range(0.35, 1);
    let tx = this.rng.range(-0.55, 0.55);
    if (this.human && this.rng.chance(0.06)) tx = (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(0.8, 0.95);
    return { tx, power };
  }

  /** Drill: the landing spot that meets the ring (or a bug) when the ball gets there. */
  private drillAim(m: Match, at: Vec3, tHit: number) {
    const speedFor = (power: number) => (C.SHOT_SPEED_MIN + (C.SHOT_SPEED_MAX - C.SHOT_SPEED_MIN) * power) * m.rallyMul;
    const powerFor = (tz: number) => Math.max(0, Math.min(1, (-tz - C.SHOT_DEPTH_MIN) / (C.SHOT_DEPTH_MAX - C.SHOT_DEPTH_MIN)));
    const target = (t: number): { x: number; z: number } => {
      if (m.rules.kind === 'target') return m.ringAt(t);
      const alive = m.bugs.filter((b) => b.alive);
      if (!alive.length) return { x: 0, z: -0.8 };
      const b = alive.reduce((best, x) => (Math.abs(x.x) + Math.abs(x.z + 0.8) < Math.abs(best.x) + Math.abs(best.z + 0.8) ? x : best));
      const dt = t - m.time;
      return { x: b.x + Math.cos(b.dir) * m.bugSpeed * dt * 0.6, z: b.z + Math.sin(b.dir) * m.bugSpeed * dt * 0.6 };
    };
    let flight = 0.5;
    let p = target(m.time + tHit + flight);
    for (let i = 0; i < 4; i++) {
      const power = powerFor(p.z);
      const v = aimShot(at, p.x, p.z, speedFor(power));
      flight = Math.abs((p.z - at.z) / v.z);
      p = target(m.time + tHit + flight);
    }
    return { tx: Math.max(-C.SIDE_LIMIT, Math.min(C.SIDE_LIMIT, p.x)), power: powerFor(p.z) };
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
