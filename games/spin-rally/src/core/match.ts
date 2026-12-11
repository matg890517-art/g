import { aimShot, Ball, BallEvent, newBall, predict, stepBall, Vec3 } from './ball';
import * as C from './constants';
import { CpuProfile, rubberBand, withAdjust } from './cpu';
import { Rng } from './rng';

export type Side = 'you' | 'cpu';
export const other = (s: Side): Side => (s === 'you' ? 'cpu' : 'you');
const sideSign = (s: Side) => (s === 'you' ? 1 : -1);

export type Rules =
  | { kind: 'arcade'; targetStars: number }
  | { kind: 'classic'; points: number; bestOf: number }
  /** Target challenge: land each return in the ring; one miss ends the run. */
  | { kind: 'target' }
  /** Bug Squash: squash bugs with your returns until the time runs out. */
  | { kind: 'bugs'; seconds: number };

export type PointReason = 'missed' | 'double' | 'out' | 'net' | 'fault' | 'ownside';

export type MatchEvent =
  | { t: 'hit'; side: Side; power: number; x: number; y: number; z: number; serve: boolean }
  | { t: 'bounce'; side: Side; x: number; z: number }
  | { t: 'net' }
  | { t: 'floor' }
  | { t: 'serve'; server: Side }
  | { t: 'point'; winner: Side; reason: PointReason }
  | { t: 'stars'; stars: number; delta: number }
  | { t: 'score'; you: number; cpu: number; gamesYou: number; gamesCpu: number }
  | { t: 'game'; winner: Side }
  | { t: 'cheer'; hits: number }
  | { t: 'target'; score: number; x: number; z: number }
  | { t: 'targetMiss'; x: number; z: number }
  | { t: 'squash'; x: number; z: number; total: number }
  | { t: 'wave'; wave: number; bonus: number }
  | { t: 'over'; won: boolean };

export interface Ring { x: number; z: number; r: number }
export interface Bug { id: number; x: number; z: number; dir: number; alive: boolean }

export interface BatInput {
  x: number;
  z: number;
  /** Explicit swing velocity (autoplay). Humans leave these out; velocity comes from the bat's path. */
  vx?: number;
  vz?: number;
}

export interface Bat { x: number; y: number; z: number; vx: number; vz: number }

export type Phase = 'serve' | 'rally' | 'point' | 'over';

export interface MatchStats { longestRally: number; aces: number; mistakes: number }

interface Snapshot { stats: MatchStats; you: number; cpu: number; gamesYou: number; gamesCpu: number; stars: number; adj: number; pointsPlayed: number; server: Side; gameFirstServer: Side }

/** Sweep the ball and the blade over the same interval, in blade-relative coordinates. */
function bladeContact(ballStart: Vec3, ballEnd: Vec3, bladeStart: Vec3, bladeEnd: Vec3): boolean {
  const width = 0.104 + C.BALL_R;
  const height = 0.114 + C.BALL_R;
  // The thin blade pitches and leans as it moves. Allow a little depth for that tilt.
  const depth = 0.08 + C.BALL_R;
  const x = (ballStart.x - bladeStart.x) / width;
  const y = (ballStart.y - bladeStart.y - C.BAT_FACE_Y_OFFSET) / height;
  const z = (ballStart.z - bladeStart.z) / depth;
  const dx = (ballEnd.x - bladeEnd.x) / width - x;
  const dy = (ballEnd.y - bladeEnd.y - C.BAT_FACE_Y_OFFSET) / height - y;
  const dz = (ballEnd.z - bladeEnd.z) / depth - z;
  const travel = dx * dx + dy * dy + dz * dz;
  const t = travel > 0 ? Math.max(0, Math.min(1, -(x * dx + y * dy + z * dz) / travel)) : 0;
  return (x + dx * t) ** 2 + (y + dy * t) ** 2 + (z + dz * t) ** 2 <= 1;
}

/** Landing x from the ball's x and your sideways bat speed; past HALF_W it is out. */
export function sideTarget(ballX: number, batVx: number): number {
  const x = ballX * C.SIDE_FROM_BALL + batVx * C.SIDE_FROM_SWING;
  return Math.max(-C.SIDE_LIMIT, Math.min(C.SIDE_LIMIT, x));
}

/** Your shot from the swing: forward bat speed sets power, which sets depth and ball speed. */
export function yourShot(batVz: number, ballX: number, batVx: number, rallyMul = 1) {
  const power = Math.max(0, Math.min(1, -batVz / C.SWING_FULL_SPEED));
  return {
    power,
    tx: sideTarget(ballX, batVx),
    tz: -(C.SHOT_DEPTH_MIN + (C.SHOT_DEPTH_MAX - C.SHOT_DEPTH_MIN) * power),
    speed: (C.SHOT_SPEED_MIN + (C.SHOT_SPEED_MAX - C.SHOT_SPEED_MIN) * power) * rallyMul,
  };
}

export class Match {
  readonly rules: Rules;
  readonly rng: Rng;
  readonly base: CpuProfile;
  readonly events: MatchEvent[] = [];
  ball: Ball = newBall();
  phase: Phase = 'serve';
  server: Side = 'you';
  time = 0;

  // Score.
  you = 0;
  cpu = 0;
  gamesYou = 0;
  gamesCpu = 0;
  stars = 0;
  pointsPlayed = 0; // in the current game (classic) or level (arcade)
  gameFirstServer: Side = 'you';
  adj = 0; // rubber band
  won: boolean | null = null;
  lastPoint: { winner: Side; reason: PointReason } | null = null;

  // Rally.
  private hitter: Side = 'you';
  private serving = false; // the ball in play is a serve that has not bounced on the server's side yet
  private armedFor: Side | null = null; // who may hit the ball now
  private bouncesAtReceiver = 0;
  private netTouched = false;
  hits = 0;
  stats: MatchStats = { longestRally: 0, aces: 0, mistakes: 0 };
  /** Every hit and serve of the match, never reset (autoplay plans once per shot). */
  shots = 0;
  /** Tests: false makes the CPU never return the ball. */
  cpuEnabled = true;
  private phaseT = 0;
  private snapshot: Snapshot | null = null;

  // Bats.
  yourBat: Bat = { x: 0, y: C.TABLE_Y + 0.12, z: C.HALF_L + 0.45, vx: 0, vz: 0 };
  private prevBat = { x: 0, y: C.TABLE_Y + 0.12, z: C.HALF_L + 0.45 };
  cpuBat: Bat = { x: 0, y: C.TABLE_Y + 0.12, z: C.CPU_HIT_Z, vx: 0, vz: 0 };
  private batHist: { x: number; z: number; t: number }[] = [];
  private cpuPlan: { x: number; z: number; react: number; planned: boolean; missed: boolean } = { x: 0, z: C.CPU_HIT_Z, react: 0, planned: false, missed: false };
  private stepEv: BallEvent[] = [];

  // Drills.
  /** Target challenge: targets hit this run. */
  targetScore = 0;
  private ringBase = { z: -0.8, phase: 0, t0: 0, r: C.RING_R0, omega: 0 };
  /** Bug Squash. */
  bugs: Bug[] = [];
  wave = 0;
  squashed = 0;
  timeLeft = 0;
  private bugId = 0;

  constructor(rules: Rules, cpu: CpuProfile, seed: number) {
    this.rules = rules;
    this.base = cpu;
    this.rng = new Rng(seed);
    if (this.isDrill) this.server = 'cpu';
    if (rules.kind === 'target') this.newRing();
    if (rules.kind === 'bugs') {
      this.timeLeft = rules.seconds;
      this.spawnWave();
    }
    this.startServe();
  }

  get isDrill(): boolean {
    return this.rules.kind === 'target' || this.rules.kind === 'bugs';
  }

  // ---------- drills ----------
  /** The target ring at match time t (it sways side to side). */
  ringAt(t = this.time): Ring {
    const b = this.ringBase;
    return { x: C.RING_SWAY * Math.sin(b.phase + b.omega * (t - b.t0)), z: b.z, r: b.r };
  }

  private newRing() {
    const s = this.targetScore;
    const speed = Math.min(C.RING_SPEED0 + C.RING_SPEED_STEP * s, C.RING_SPEED_MAX);
    this.ringBase = {
      z: -this.rng.range(C.RING_DEPTH_MIN, C.RING_DEPTH_MAX),
      phase: this.rng.range(0, Math.PI * 2),
      t0: this.time,
      r: Math.max(C.RING_R_MIN, C.RING_R0 - C.RING_R_STEP * s),
      omega: speed / C.RING_SWAY,
    };
  }

  private spawnWave() {
    this.wave++;
    const n = Math.min(C.BUGS_FIRST + this.wave - 1, C.BUGS_MAX);
    const a = C.BUG_AREA;
    this.bugs = Array.from({ length: n }, () => ({
      id: ++this.bugId,
      x: this.rng.range(a.minX, a.maxX),
      z: this.rng.range(a.minZ, a.maxZ),
      dir: this.rng.range(0, Math.PI * 2),
      alive: true,
    }));
  }

  get bugSpeed(): number {
    return Math.min(C.BUG_SPEED0 + C.BUG_SPEED_STEP * (this.wave - 1), C.BUG_SPEED_MAX);
  }

  private stepBugs(dt: number) {
    const a = C.BUG_AREA;
    const sp = this.bugSpeed;
    for (const b of this.bugs) {
      if (!b.alive) continue;
      b.dir += this.rng.range(-1, 1) * 2.4 * dt;
      b.x += Math.cos(b.dir) * sp * dt;
      b.z += Math.sin(b.dir) * sp * dt;
      if (b.x < a.minX || b.x > a.maxX) { b.x = Math.max(a.minX, Math.min(a.maxX, b.x)); b.dir = Math.PI - b.dir; }
      if (b.z < a.minZ || b.z > a.maxZ) { b.z = Math.max(a.minZ, Math.min(a.maxZ, b.z)); b.dir = -b.dir; }
    }
  }

  /** Your return bounced on the far half. */
  private drillBounce(x: number, z: number) {
    if (this.rules.kind === 'target') {
      const ring = this.ringAt();
      if (Math.hypot(x - ring.x, z - ring.z) <= ring.r + C.BALL_R) {
        this.targetScore++;
        this.events.push({ t: 'target', score: this.targetScore, x, z });
        this.newRing();
        this.endBall();
      } else {
        this.events.push({ t: 'targetMiss', x, z });
        this.lastPoint = { winner: 'cpu', reason: 'out' };
        this.finish(true);
      }
      return;
    }
    // Bugs: every bounce of your return can squash; the ball plays on until it is dead.
    this.landed = true;
    for (const b of this.bugs) {
      if (b.alive && Math.hypot(b.x - x, b.z - z) <= C.SQUASH_R) {
        b.alive = false;
        this.squashed++;
        this.events.push({ t: 'squash', x: b.x, z: b.z, total: this.squashed });
      }
    }
    if (this.bugs.every((b) => !b.alive)) {
      this.timeLeft += C.BUG_WAVE_BONUS;
      this.spawnWave();
      this.events.push({ t: 'wave', wave: this.wave, bonus: C.BUG_WAVE_BONUS });
    }
  }

  /** The ball in a drill is done (not a failure): short pause, then the next feed. */
  private endBall() {
    this.phase = 'point';
    this.phaseT = 0;
    this.armedFor = null;
  }

  private feed() {
    const speed = Math.min(C.FEED_SPEED + C.FEED_SPEED_STEP * this.targetScore, C.FEED_SPEED_MAX);
    this.phase = 'rally';
    this.phaseT = 0;
    this.serving = false;
    this.hits = 0;
    this.landed = false;
    this.hit('cpu', this.rng.range(-0.45, 0.45), this.rng.range(0.55, 1.05), speed, 0, 0.3);
  }

  /** Bugs: your current return has bounced on the far half (so its end is not "out"). */
  private landed = false;

  get profile(): CpuProfile {
    return withAdjust(this.base, this.adj);
  }

  get rallyMul(): number {
    return 1 + Math.min(this.hits * C.RALLY_SPEEDUP, C.RALLY_SPEEDUP_MAX);
  }

  /** One fixed step. `input` is where your bat should be. */
  step(input: BatInput | null): void {
    const dt = C.STEP;
    this.time += dt;
    this.phaseT += dt;
    this.moveYourBat(input, dt);
    if (this.rules.kind === 'bugs' && this.phase !== 'over') {
      this.stepBugs(dt);
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.finish(true);
        return;
      }
    }

    if (this.phase === 'serve') {
      this.stepServe(dt);
      return;
    }
    if (this.phase === 'over') {
      this.stepLooseBall(dt);
      return;
    }
    if (this.phase === 'point') {
      this.stepLooseBall(dt);
      if (this.phaseT >= (this.isDrill ? C.DRILL_PAUSE : C.POINT_PAUSE)) this.afterPoint();
      return;
    }
    // A bounce arms the receiver at the end of this integration step.
    const armedBefore = this.armedFor;
    const ballStart = { ...this.ball.p };
    const cpuStart = { ...this.cpuBat };
    // Rally.
    if (this.isDrill) this.stepCpuIdle(dt); else this.stepCpu(dt);
    this.stepEv.length = 0;
    stepBall(this.ball, dt, this.stepEv);
    for (const e of this.stepEv) {
      if (this.phase !== 'rally') break;
      this.onBallEvent(e);
    }
    if (this.phase !== 'rally') return;
    const wasArmed = armedBefore !== null && armedBefore === this.armedFor && this.stepEv.length === 0;
    this.tryYourHit(wasArmed ? ballStart : this.ball.p, wasArmed ? this.prevBat : this.yourBat);
    if (this.phase !== 'rally') return;
    this.tryCpuHit(wasArmed ? ballStart : this.ball.p, wasArmed ? cpuStart : this.cpuBat);
    // Dead ball.
    const b = this.ball;
    const below = b.p.y < C.DEAD_Y && !(Math.abs(b.p.x) <= C.HALF_W && Math.abs(b.p.z) <= C.HALF_L);
    if (b.dead || below || Math.abs(b.p.z) > 6 || Math.abs(b.p.x) > 5) {
      if (this.armedFor) this.point(other(this.armedFor), 'missed');
      else this.point(other(this.hitter), this.netTouched ? 'net' : 'out');
    }
  }

  // ---------- your bat ----------
  private moveYourBat(input: BatInput | null, dt: number) {
    const bat = this.yourBat;
    this.prevBat.x = bat.x;
    this.prevBat.y = bat.y;
    this.prevBat.z = bat.z;
    if (input) {
      bat.x = Math.max(C.BAT_MIN_X, Math.min(C.BAT_MAX_X, input.x));
      bat.z = Math.max(C.BAT_MIN_Z, Math.min(C.BAT_MAX_Z, input.z));
    }
    this.batHist.push({ x: bat.x, z: bat.z, t: this.time });
    while (this.batHist.length > 2 && this.time - this.batHist[0].t > 0.07) this.batHist.shift();
    if (input && input.vx !== undefined && input.vz !== undefined) {
      bat.vx = input.vx;
      bat.vz = input.vz;
    } else {
      const h0 = this.batHist[0];
      const span = this.time - h0.t;
      if (span > dt * 0.5) {
        bat.vx = (bat.x - h0.x) / span;
        bat.vz = (bat.z - h0.z) / span;
      } else {
        bat.vx = 0;
        bat.vz = 0;
      }
    }
    // Bat height follows the ball when it is near, so a hit always looks right.
    const b = this.ball;
    const near = Math.hypot(b.p.x - bat.x, b.p.z - bat.z) < 0.8;
    const want = near ? Math.max(C.TABLE_Y - 0.15, Math.min(C.TABLE_Y + 0.6, b.p.y)) : C.TABLE_Y + 0.12;
    bat.y += (want - bat.y) * Math.min(1, dt * 14);
  }

  // ---------- serve ----------
  private startServe() {
    this.phase = 'serve';
    this.phaseT = 0;
    this.hits = 0;
    this.armedFor = null;
    this.serving = false;
    this.bouncesAtReceiver = 0;
    const s = sideSign(this.server);
    this.ball = newBall();
    this.ball.p = { x: this.server === 'you' ? 0 : this.cpuBat.x * 0.5, y: C.SERVE_Y, z: s * C.SERVE_Z };
    this.cpuPlan = { x: 0, z: C.CPU_HIT_Z, react: 0, planned: false, missed: false };
    this.events.push({ t: 'serve', server: this.server });
  }

  /** Where the ball waits before your serve. */
  serveSpot() {
    return { x: 0, y: C.SERVE_Y + Math.sin(this.phaseT * 3) * 0.04, z: C.SERVE_Z };
  }

  private stepServe(dt: number) {
    this.stepCpuIdle(dt);
    if (this.server === 'you') {
      const sp = this.serveSpot();
      this.ball.p = { ...sp };
      const bat = this.yourBat;
      if (this.phaseT > 0.25 && bat.vz < -0.6 && bladeContact(sp, sp, this.prevBat, bat)) {
        const power = Math.max(0, Math.min(1, -bat.vz / C.SWING_FULL_SPEED));
        this.serve('you', power, bat.vx);
      }
    } else {
      this.ball.p = { x: this.cpuBat.x * 0.5, y: C.SERVE_Y + Math.sin(this.phaseT * 3) * 0.04, z: -C.SERVE_Z };
      if (this.isDrill) {
        if (this.phaseT >= C.FEED_DELAY) this.feed();
      } else if (this.phaseT >= C.CPU_SERVE_DELAY) {
        const p = this.profile;
        this.serve('cpu', this.rng.range(0.2, 0.6 + p.power * 0.4), 0);
      }
    }
  }

  private serve(by: Side, power: number, sideSpeed: number) {
    const s = sideSign(by);
    const b = this.ball;
    const firstZ = s * (C.HALF_L - C.SERVE_FIRST_BOUNCE);
    const firstX = b.p.x * 0.6;
    let tx: number;
    let tz: number;
    let speed: number;
    if (by === 'you') {
      tx = this.sideTarget(b.p.x, sideSpeed);
      tz = -(C.SHOT_DEPTH_MIN + (C.SHOT_DEPTH_MAX - C.SHOT_DEPTH_MIN) * power);
      speed = (C.SHOT_SPEED_MIN + (C.SHOT_SPEED_MAX - C.SHOT_SPEED_MIN) * power) * 0.8;
    } else {
      const p = this.profile;
      const w = C.CPU_WIDTH_MIN + p.skill * C.CPU_WIDTH_SKILL;
      tx = this.rng.range(-w, w);
      tz = this.rng.range(0.5, 1.15);
      speed = (C.CPU_SHOT_SPEED_MIN + C.CPU_SHOT_SPEED_POWER * p.power) * 0.75;
    }
    const v = aimShot(b.p, firstX, firstZ, 3.0);
    b.v = v;
    b.steer = { x: tx, z: tz, speed };
    this.hitter = by;
    this.netTouched = false;
    this.serving = true;
    this.armedFor = null;
    this.bouncesAtReceiver = 0;
    this.phase = 'rally';
    this.phaseT = 0;
    this.hits = 1;
    this.shots++;
    this.events.push({ t: 'hit', side: by, power, x: b.p.x, y: b.p.y, z: b.p.z, serve: true });
    if (by === 'you') this.planCpu();
  }

  private sideTarget(ballX: number, batVx: number) {
    return sideTarget(ballX, batVx);
  }

  // ---------- rally ----------
  private onBallEvent(e: BallEvent) {
    if (e.kind === 'net') {
      this.netTouched = true;
      this.events.push({ t: 'net' });
      return;
    }
    if (e.kind === 'floor') {
      this.events.push({ t: 'floor' });
      return;
    }
    const side: Side = e.side === 1 ? 'you' : 'cpu';
    this.events.push({ t: 'bounce', side, x: e.x, z: e.z });
    if (this.isDrill && this.hitter === 'you') {
      if (side === 'you') this.point('cpu', this.netTouched ? 'net' : 'ownside');
      else this.drillBounce(e.x, e.z);
      return;
    }
    const receiver = other(this.hitter);
    if (this.serving) {
      this.serving = false;
      if (side !== this.hitter) this.point(receiver, 'fault');
      return;
    }
    if (side === this.hitter) {
      this.point(receiver, this.netTouched ? 'net' : 'ownside');
      return;
    }
    this.bouncesAtReceiver++;
    if (this.bouncesAtReceiver === 1) this.armedFor = receiver;
    else this.point(this.hitter, 'double');
  }

  private tryYourHit(ballStart: Vec3, bladeStart: Vec3) {
    if (this.armedFor !== 'you') return;
    const b = this.ball;
    const bat = this.yourBat;
    if (b.p.y > C.TABLE_Y + C.BAT_HIT_MAX_HEIGHT || b.p.y < C.DEAD_Y) return;
    if (b.v.z < -0.5) return; // ball moving away (net bounce-back)
    if (!bladeContact(ballStart, b.p, bladeStart, bat)) return;
    const s = yourShot(bat.vz, b.p.x, bat.vx, this.rallyMul);
    this.hit('you', s.tx, s.tz, s.speed, 0, s.power);
  }

  /** Sends the ball from where it is (also used by tests and the console helper). */
  hit(by: Side, tx: number, tz: number, speed: number, kick: number, power: number) {
    const b = this.ball;
    b.v = aimShot(b.p, tx, tz, speed);
    b.kick = kick;
    b.steer = null;
    this.hitter = by;
    this.armedFor = null;
    this.bouncesAtReceiver = 0;
    this.netTouched = false;
    this.hits++;
    this.shots++;
    this.events.push({ t: 'hit', side: by, power, x: b.p.x, y: b.p.y, z: b.p.z, serve: false });
    if (this.hits === 9) this.events.push({ t: 'cheer', hits: this.hits });
    if (by === 'you') this.planCpu();
  }

  // ---------- CPU ----------
  private planCpu() {
    const p = this.profile;
    const hesitation = this.rng.range(0, 0.14) * (1 - p.skill);
    this.cpuPlan = {
      x: this.cpuBat.x,
      z: this.cpuBat.z,
      react: C.CPU_REACTION_BASE + (1 - p.skill) * C.CPU_REACTION_SLOW + hesitation,
      planned: false,
      missed: false,
    };
  }

  /** Where the CPU will meet the ball: after one bounce on its side, at its hitting depth or before a second bounce. */
  cpuIntercept(): { x: number; z: number; t: number } | null {
    if (this.armedFor && this.armedFor !== 'cpu') return null;
    let serveBouncePending = this.serving;
    let bounced = this.armedFor === 'cpu';
    let ok = true;
    const r = predict(this.ball, (c, _t, ev) => {
      for (const e of ev) {
        if (e.kind === 'bounce') {
          if (serveBouncePending && e.side === 1) {
            serveBouncePending = false;
            continue;
          }
          if (!serveBouncePending && e.side === -1 && !bounced) bounced = true;
          else { ok = false; return true; }
        }
      }
      if (!bounced) return false;
      if (c.p.z <= C.CPU_HIT_Z) return true;
      if (c.v.y < 0 && c.p.y <= C.TABLE_Y + 0.09) return true;
      return false;
    }, C.STEP);
    if (!r.hit || !ok || !bounced) return null;
    return { x: r.ball.p.x, z: r.ball.p.z, t: r.t };
  }

  private stepCpu(dt: number) {
    const plan = this.cpuPlan;
    const bat = this.cpuBat;
    const p = this.profile;
    const speed = C.CPU_SPEED_BASE + C.CPU_SPEED_SKILL * p.skill;
    let tx = 0;
    let tz = C.CPU_HIT_Z;
    if (this.hitter === 'you') {
      if (plan.react > 0) {
        plan.react -= dt;
        tx = bat.x;
        tz = bat.z;
      } else {
        if (!plan.planned) {
          plan.planned = true;
          const i = this.cpuIntercept();
          if (i) {
            const aimError = 0.025 + (1 - p.skill) * 0.13;
            plan.x = i.x + this.rng.range(-aimError, aimError);
            plan.z = i.z;
          } else { plan.x = bat.x * 0.55; plan.z = C.CPU_HIT_Z; }
        }
        tx = plan.x;
        tz = plan.z;
      }
    } else {
      tx = bat.x * 0.4; // drift back toward the middle
    }
    const ox = bat.x;
    const oz = bat.z;
    const distance = Math.hypot(tx - ox, tz - oz);
    const travel = distance > 0 ? Math.min(1, speed * dt / distance) : 0;
    bat.x += (tx - ox) * travel;
    bat.z += (tz - oz) * travel;
    bat.vx = (bat.x - ox) / dt;
    bat.vz = (bat.z - oz) / dt;
    const b = this.ball;
    const near = Math.hypot(b.p.x - bat.x, b.p.z - bat.z) < 0.8;
    const want = near ? Math.max(C.TABLE_Y - 0.15, Math.min(C.TABLE_Y + 0.6, b.p.y)) : C.TABLE_Y + 0.12;
    bat.y += (want - bat.y) * Math.min(1, dt * 14);
  }

  private stepCpuIdle(dt: number) {
    const bat = this.cpuBat;
    const tz = C.CPU_HIT_Z;
    bat.x += (0 - bat.x) * Math.min(1, dt * 3);
    bat.z += (tz - bat.z) * Math.min(1, dt * 3);
    bat.y += (C.TABLE_Y + 0.12 - bat.y) * Math.min(1, dt * 6);
  }

  private tryCpuHit(ballStart: Vec3, bladeStart: Vec3) {
    if (this.isDrill || !this.cpuEnabled || this.armedFor !== 'cpu' || this.cpuPlan.missed) return;
    const b = this.ball;
    const bat = this.cpuBat;
    const atDepth = b.p.z <= this.cpuPlan.z + 0.02 || (b.v.y < 0 && b.p.y <= C.TABLE_Y + 0.09 && b.p.z < 0);
    if (!atDepth) return;
    if (!bladeContact(ballStart, b.p, bladeStart, bat)) return;
    const p = this.profile;
    const w = C.CPU_WIDTH_MIN + p.skill * C.CPU_WIDTH_SKILL;
    let tx: number;
    let tz = this.rng.range(0.45, 1.2);
    // A skilled CPU aims away from your bat more often.
    if (this.rng.chance(p.skill * 0.55)) {
      const away = this.yourBat.x > 0 ? -1 : 1;
      tx = away * this.rng.range(w * 0.45, w);
    } else {
      tx = this.rng.range(-w, w);
    }
    const errChance = C.CPU_ERROR_BASE * (1 - p.skill) + Math.max(0, this.hits - 10) * 0.01;
    if (this.rng.chance(errChance)) {
      if (this.rng.chance(0.5)) tz = C.HALF_L + this.rng.range(0.08, 0.3); // long
      else tx = (this.rng.chance(0.5) ? 1 : -1) * (C.HALF_W + this.rng.range(0.05, 0.2)); // wide
    }
    const speed = (C.CPU_SHOT_SPEED_MIN + C.CPU_SHOT_SPEED_POWER * p.power * this.rng.range(0.6, 1)) * this.rallyMul;
    const width = Math.min(1, Math.abs(tx) / C.HALF_W);
    const kick = -Math.sign(tx) * width * this.rng.range(0.45, 1) * p.spin * C.CPU_SIDESPIN;
    this.hit('cpu', tx, tz, speed, kick, p.power);
  }

  // ---------- points ----------
  private stepLooseBall(dt: number) {
    this.stepEv.length = 0;
    if (!(this.ball.dead && Math.abs(this.ball.v.y) < 0.05 && this.ball.p.y < 0.03)) stepBall(this.ball, dt, this.stepEv);
    this.stepCpuIdle(dt);
  }

  private takeSnapshot(): Snapshot {
    return { stats: { ...this.stats }, you: this.you, cpu: this.cpu, gamesYou: this.gamesYou, gamesCpu: this.gamesCpu, stars: this.stars, adj: this.adj, pointsPlayed: this.pointsPlayed, server: this.server, gameFirstServer: this.gameFirstServer };
  }

  /** Ends the rally. Public so tests and the console helper can award points. */
  point(winner: Side, reason: PointReason) {
    if (this.phase === 'over') return;
    if (this.isDrill) {
      // Drills have no score: a ball you miss or hit out ends a target run; anything else just brings the next ball.
      this.lastPoint = { winner, reason };
      if (!this.landed) this.events.push({ t: 'point', winner, reason });
      if (this.rules.kind === 'target' && winner === 'cpu') this.finish(true);
      else this.endBall();
      return;
    }
    this.snapshot = this.takeSnapshot();
    this.stats.longestRally = Math.max(this.stats.longestRally, this.hits);
    const unreturnedServe = this.hits === 1 && winner === this.server && (reason === 'missed' || reason === 'double');
    if (winner === 'you' && unreturnedServe) this.stats.aces++;
    if (winner === 'cpu' && !unreturnedServe) this.stats.mistakes++;
    this.lastPoint = { winner, reason };
    this.events.push({ t: 'point', winner, reason });
    this.adj = rubberBand(this.adj, winner === 'you');
    this.pointsPlayed++;
    this.phase = 'point';
    this.phaseT = 0;
    this.armedFor = null;
    const r = this.rules;
    if (r.kind === 'arcade') {
      const before = this.stars;
      this.stars = winner === 'you' ? this.stars + 1 : Math.max(0, this.stars - 1);
      this.events.push({ t: 'stars', stars: this.stars, delta: this.stars - before });
      if (this.stars >= r.targetStars) this.finish(true);
      return;
    }
    if (r.kind !== 'classic') return;
    if (winner === 'you') this.you++; else this.cpu++;
    const lead = this.you - this.cpu;
    if ((this.you >= r.points || this.cpu >= r.points) && Math.abs(lead) >= 2) {
      const gw: Side = lead > 0 ? 'you' : 'cpu';
      if (gw === 'you') this.gamesYou++; else this.gamesCpu++;
      this.events.push({ t: 'score', you: this.you, cpu: this.cpu, gamesYou: this.gamesYou, gamesCpu: this.gamesCpu });
      this.events.push({ t: 'game', winner: gw });
      const need = Math.floor(r.bestOf / 2) + 1;
      if (this.gamesYou >= need || this.gamesCpu >= need) this.finish(this.gamesYou >= need);
      else this.pendingNewGame = true;
      return;
    }
    this.events.push({ t: 'score', you: this.you, cpu: this.cpu, gamesYou: this.gamesYou, gamesCpu: this.gamesCpu });
  }

  private pendingNewGame = false;

  private finish(won: boolean) {
    this.won = won;
    this.phase = 'over';
    this.events.push({ t: 'over', won });
  }

  /** Who serves next: alternate every 2 points; from deuce (both at points-1 or more) every point. */
  serverFor(pointsPlayed: number, first: Side, deuce: boolean, deucePoint: number): Side {
    if (deuce) {
      const k = pointsPlayed - deucePoint;
      const base = Math.floor(deucePoint / 2) % 2 === 0 ? first : other(first);
      return k % 2 === 0 ? base : other(base);
    }
    return Math.floor(pointsPlayed / 2) % 2 === 0 ? first : other(first);
  }

  private afterPoint() {
    if (this.pendingNewGame) {
      this.pendingNewGame = false;
      this.you = 0;
      this.cpu = 0;
      this.pointsPlayed = 0;
      this.gameFirstServer = other(this.gameFirstServer);
      this.events.push({ t: 'score', you: 0, cpu: 0, gamesYou: this.gamesYou, gamesCpu: this.gamesCpu });
    }
    this.server = this.nextServer();
    this.startServe();
  }

  nextServer(): Side {
    const r = this.rules;
    if (this.isDrill) return 'cpu';
    if (r.kind === 'classic') {
      const d = r.points - 1;
      const deuce = this.you >= d && this.cpu >= d;
      return this.serverFor(this.pointsPlayed, this.gameFirstServer, deuce, 2 * d);
    }
    return this.serverFor(this.pointsPlayed, this.gameFirstServer, false, 0);
  }

  /** Second chance (classic): take back the point that lost the match; you serve. */
  secondChance(): boolean {
    if (this.phase !== 'over' || this.won !== false || !this.snapshot) return false;
    const s = this.snapshot;
    this.stats = s.stats;
    this.you = s.you; this.cpu = s.cpu; this.gamesYou = s.gamesYou; this.gamesCpu = s.gamesCpu;
    this.stars = s.stars; this.adj = s.adj; this.pointsPlayed = s.pointsPlayed; this.gameFirstServer = s.gameFirstServer;
    this.won = null;
    this.pendingNewGame = false;
    this.server = 'you';
    this.events.push({ t: 'score', you: this.you, cpu: this.cpu, gamesYou: this.gamesYou, gamesCpu: this.gamesCpu });
    this.startServe();
    return true;
  }
}
