// Character animation: turns the game state (speed, ground, kick, push, riding, caught, won…) into
// poses for the SVG rigs every frame. All motion is our own design; no frames are stored.
import type { CharState, GuardState, WorldState } from "../sim/types";
import type { World } from "../sim/world";
import type { Pose } from "./rig";

const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/** A damped spring, for ears, antenna and lean. */
class Spring {
  v = 0; x: number;
  constructor(x = 0, private k = 140, private d = 11) { this.x = x; }
  step(target: number, dt: number) { const a = (target - this.x) * this.k - this.v * this.d; this.v += a * dt; this.x += this.v * dt; return this.x; }
  kick(v: number) { this.v += v; }
}

export interface Fx { dust?: { x: number; y: number; n: number; big?: boolean }[]; blink: number; flip: number; alpha?: number; asleep?: boolean; dy?: number }

/** What the animator needs to know about a toy's surroundings this frame. */
export interface CharCtx {
  c: CharState; other: CharState; s: WorldState; world: World; t: number; dt: number;
  loaded: boolean; // something stands on this toy's head
  rideMoving: boolean; // standing on the other toy, which is moving
  edge: number; // -1 / 1 = standing on a ledge edge on that side, 0 = no
}

/** Common bookkeeping for both toys. */
abstract class ToyAnim {
  protected phase = 0;
  protected idleT = 0;
  protected landT = 1;
  protected landHard = 0;
  protected wasGrounded = true;
  protected prevVx = 0;
  protected prevVy = 0;
  protected brakeT = 1;
  protected blinkT = 2 + Math.random() * 2;
  protected blink = 0;
  protected fidget = -1; // time inside a fidget, -1 = none
  protected fidgetKind = 0;
  protected shockT = 9;
  protected wasCaught = false;
  protected dust: Fx["dust"] = [];

  protected common(ctx: CharCtx, stride: number) {
    const { c, dt } = ctx;
    this.dust = [];
    const speed = Math.abs(c.vx);
    if (c.grounded && speed > 5) this.phase += (speed * dt) / stride * Math.PI * 2;
    // landing
    if (c.grounded && !this.wasGrounded && this.prevVy > 120) {
      this.landT = 0; this.landHard = clamp(this.prevVy / 600, 0.3, 1);
      this.dust.push({ x: c.x + c.w / 2, y: c.y + c.h, n: Math.round(4 + this.landHard * 6), big: c.who === 1 });
    }
    this.landT = Math.min(1, this.landT + dt / 0.22);
    // braking: fast and slowing down hard on the ground
    if (c.grounded && Math.abs(this.prevVx) > 100 && speed < Math.abs(this.prevVx) - 25 && speed > 10) {
      if (this.brakeT >= 1) this.dust.push({ x: c.x + c.w / 2 - Math.sign(c.vx) * 4, y: c.y + c.h, n: 3 });
      this.brakeT = 0;
    }
    this.brakeT = Math.min(1, this.brakeT + dt / 0.25);
    // blinking
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blink = 1; this.blinkT = 2.2 + Math.random() * 2.8; }
    this.blink = Math.max(0, this.blink - dt / 0.14);
    // idle time and fidgets
    const still = c.grounded && speed < 5 && c.kickT === 0 && !c.pushing;
    this.idleT = still ? this.idleT + dt : 0;
    if (this.fidget >= 0) { this.fidget += dt; if (!still || this.fidget > 1.8) { this.fidget = -1; this.idleT = 0; } }
    else if (this.idleT > 6) { this.fidget = 0; this.fidgetKind = (this.fidgetKind + 1) % 2; }
    // caught shock
    const caught = ctx.s.status === "caught" && ctx.s.caught?.who === c.who;
    if (caught && !this.wasCaught) this.shockT = 0;
    this.wasCaught = caught;
    this.shockT += dt;
    this.wasGrounded = c.grounded; this.prevVx = c.vx; this.prevVy = c.vy;
  }

  /** Squash and stretch from the air and from landing. */
  protected squash(c: CharState, amount: number): [number, number] {
    let sx = 1, sy = 1;
    if (!c.grounded) {
      const st = clamp(-c.vy / 520, -0.6, 1) * amount;
      sy = 1 + st * 0.12; sx = 1 - st * 0.08;
    }
    if (this.landT < 1) { const k = Math.sin(this.landT * Math.PI) * this.landHard * amount; sy -= k * 0.2; sx += k * 0.14; }
    return [sx, sy];
  }

  abstract pose(ctx: CharCtx): { pose: Pose; fx: Fx };
}

// ================================ PIP ================================
export class PipAnim extends ToyAnim {
  private earF = new Spring(0, 160, 9);
  private earB = new Spring(0, 160, 9);
  private tail = new Spring(0, 60, 6);
  private lean = new Spring(0, 90, 13);
  private keyA = 0;

  pose(ctx: CharCtx) {
    const { c, s, t, dt } = ctx;
    this.common(ctx, 26);
    const speed = clamp(Math.abs(c.vx) / 150, 0, 1);
    const moving = c.grounded && Math.abs(c.vx) > 5;
    const won = s.status === "won";
    const caughtMe = s.status === "caught" && s.caught?.who === 0;
    const p: Pose = {};
    let rootY = 0, rootR = 0, headR = 0, headY = 0;
    let [sx, sy] = this.squash(c, 1);
    const ph = this.phase;

    // feet: diagonal pairs trot (near-back + far-front, near-front + far-back)
    const foot = (off: number, k = 1) => {
      if (!moving) return { x: 0, y: 0, r: 0 };
      const a = ph + off;
      return { x: Math.sin(a) * 66 * k * (0.5 + speed * 0.6), y: -Math.max(0, Math.cos(a)) * 58 * k, r: Math.sin(a) * 18 };
    };
    p.footFrontL = foot(0); p.footBackR = foot(0, 0.8);
    p.footFrontR = foot(Math.PI); p.footBackL = foot(Math.PI, 0.8);
    if (moving) rootY -= Math.abs(Math.cos(ph)) * 22 * (0.4 + speed);

    // air: tuck the feet while rising, dangle them while falling
    if (!c.grounded) {
      const up = clamp(-c.vy / 520, -1, 1);
      const tuck = up > 0 ? -38 * up : 18 * -up;
      for (const f of ["footFrontL", "footFrontR", "footBackL", "footBackR"]) p[f] = { x: (f.includes("Front") ? -10 : 10) * up, y: tuck, r: up * 18 };
      headR -= up * 6;
    }

    // lean: forward with speed, more when pushing, back when braking
    let leanT = speed * 9 + (c.pushing ? 14 : 0) - (this.brakeT < 1 ? 14 * (1 - this.brakeT) : 0);
    if (!c.grounded) leanT = clamp(c.vx / 150, -1, 1) * 6 * Math.sign(c.face) + (c.vy > 0 ? 6 : -4);
    // balancing on the other toy or on a ledge edge
    if (ctx.rideMoving) leanT += Math.sin(t * 11) * 9;
    if (ctx.edge && !moving && c.grounded) { leanT += ctx.edge * c.face * 12 + Math.sin(t * 14) * 7; }
    rootR = this.lean.step(leanT, dt);

    // breathing and idle
    if (!moving && c.grounded) { sy *= 1 + Math.sin(t * 3.2) * 0.018; headY += Math.sin(t * 3.2 + 0.6) * 4; }
    // something heavy on the head: squashed and trembling
    if (ctx.loaded) { sy *= 0.9; sx *= 1.05; rootY += 6; p.body = { x: Math.sin(t * 40) * 3 }; }

    // fidgets after standing still: 0 = winds its own key, 1 = looks around
    let keySpeed = moving ? 6 + speed * 14 : 1.2;
    let lookFlip = 1;
    if (this.fidget >= 0) {
      const f = this.fidget;
      if (this.fidgetKind === 0) { keySpeed = 18 * Math.sin(Math.min(1, f / 1.6) * Math.PI); rootY -= Math.abs(Math.sin(f * 14)) * 6; headR += Math.sin(f * 7) * 4; }
      else { lookFlip = f > 0.4 && f < 1.1 ? -1 : 1; headR += f < 0.4 ? -8 : 4; }
    }
    if (c.pushing) keySpeed = 16;
    this.keyA += keySpeed * dt;
    p.key = { sx: 0.45 + 0.55 * Math.abs(Math.cos(this.keyA)), r: Math.sin(this.keyA * 2) * 4 };

    // celebrate (in the exit / level won), shock (caught)
    if (won || (c.inExit && !moving)) {
      const hop = won ? 1 : 0.5;
      rootY -= Math.abs(Math.sin(t * (won ? 9 : 6))) * 40 * hop;
      headR += Math.sin(t * 9) * 6;
    }
    if (caughtMe || (s.status === "caught" && this.shockT < 0.5)) {
      const k = Math.max(0, 1 - this.shockT / 0.5);
      rootY -= Math.sin(Math.min(1, this.shockT / 0.35) * Math.PI) * 60;
      p.body = { x: Math.sin(t * 60) * 4 * (0.4 + k) };
    }
    if (s.status === "caught" && s.caught?.who === 0) sy *= 1.06;

    // ears: springs that lag behind the body
    let earT = -speed * 32 - (c.pushing ? 22 : 0);
    if (!c.grounded) earT = c.vy < 0 ? -26 : 22;
    if (caughtMe) earT = 18;
    if (this.landT < 0.1) { this.earF.kick(260 * this.landHard); this.earB.kick(220 * this.landHard); }
    if (this.fidget >= 0 && this.fidgetKind === 1) earT += Math.sin(this.fidget * 20) * 10;
    const eF = this.earF.step(earT, dt), eB = this.earB.step(earT * 0.8, dt);
    p.earFront = { r: eF + Math.sin(t * 2.1) * 2 };
    p.earBack = { r: eB + Math.sin(t * 2.1 + 1) * 2 };

    // tail: sways when idle, waves when running, wags when happy
    let tailT = Math.sin(t * 2.4) * 10;
    if (moving) tailT = -12 + Math.sin(ph * 2) * 16;
    if (!c.grounded) tailT = c.vy < 0 ? 22 : -18;
    if (won || c.inExit) tailT = Math.sin(t * 16) * 26;
    p.tail = { r: this.tail.step(tailT, dt) };

    p.head = { r: headR + (moving ? Math.sin(ph * 2) * 2 : 0), y: headY };
    p.body = { ...(p.body ?? {}), r: rootR, y: rootY, sx, sy };
    return { pose: p, fx: { dust: this.dust, blink: this.blink, flip: lookFlip } };
  }
}

// ================================ RUMBLE ================================
export class RumbleAnim extends ToyAnim {
  private antenna = new Spring(0, 70, 4);
  private lean = new Spring(0, 70, 12);
  private armF = new Spring(0, 120, 12);
  private armB = new Spring(0, 120, 12);
  private stepSide = 0;

  pose(ctx: CharCtx) {
    const { c, s, t, dt } = ctx;
    this.common(ctx, 40);
    const speed = clamp(Math.abs(c.vx) / 120, 0, 1);
    const moving = c.grounded && Math.abs(c.vx) > 5;
    const won = s.status === "won";
    const caughtMe = s.status === "caught" && s.caught?.who === 1;
    const p: Pose = {};
    let [sx, sy] = this.squash(c, 0.8);
    let rootY = 0, headR = 0;
    const ph = this.phase;

    // legs: heavy marching steps, a dust puff at each footfall
    let legL = { r: 0, y: 0 }, legR = { r: 0, y: 0 };
    if (moving) {
      legL = { r: Math.sin(ph) * 26, y: -Math.max(0, Math.sin(ph)) * 42 };
      legR = { r: -Math.sin(ph) * 26, y: -Math.max(0, -Math.sin(ph)) * 42 };
      rootY -= Math.abs(Math.cos(ph)) * 24 * (0.5 + speed);
      const side = Math.sin(ph) > 0 ? 1 : -1;
      if (side !== this.stepSide) { this.stepSide = side; if (speed > 0.4) this.dust!.push({ x: c.x + c.w / 2 - c.face * 10, y: c.y + c.h, n: 2 }); }
    }
    // arms swing against the legs
    let aF = moving ? -Math.sin(ph) * 16 : Math.sin(t * 2.2) * 2;
    let aB = moving ? Math.sin(ph) * 16 : Math.sin(t * 2.2 + 1) * 2;

    // air: arms up while rising, flailing while falling, legs tucked
    if (!c.grounded) {
      const up = clamp(-c.vy / 390, -1, 1);
      // arms up: the left arm (armFront) turns clockwise, the right arm (armBack) anticlockwise
      if (up > 0) { aF = 110 * up; aB = -100 * up; legL = { r: 14, y: -24 * up }; legR = { r: -14, y: -24 * up }; }
      else { aF = 75 + Math.sin(t * 22) * 22; aB = -70 + Math.sin(t * 22 + 2) * 22; legL = { r: 8, y: 10 }; legR = { r: -8, y: 10 }; }
    }
    let leanT = speed * 6 + (c.pushing ? 14 : 0) - (this.brakeT < 1 ? 12 * (1 - this.brakeT) : 0);
    // pushing: both arms forward, short fast steps
    if (c.pushing) { aF = -38 + Math.sin(t * 9) * 4; aB = -78 + Math.sin(t * 9 + 1) * 4; }
    // carrying Pip or a crate on the head: arms up to hold it steady
    if (ctx.loaded) { aF = 150 + Math.sin(t * 3) * 4; aB = -150 + Math.sin(t * 3 + 1) * 4; headR -= 3; }
    // wobbling on a ledge edge: arms windmill
    if (ctx.edge && !moving && c.grounded) { aF = 95 + Math.sin(t * 11) * 60; aB = -95 + Math.sin(t * 11) * 60; leanT += ctx.edge * c.face * 10 + Math.sin(t * 9) * 5; }

    // kick: wind-up, strike, recover (14 frames in the game rules)
    if (c.kickT > 0) {
      const k = (14 - c.kickT) / 14;
      if (k < 0.3) { const e = ease(k / 0.3); legR = { r: 28 * e, y: -10 * e }; leanT = -2 * e; aF = 25 * e; aB = -20 * e; }
      else if (k < 0.6) { const e = ease((k - 0.3) / 0.3); legR = { r: lerp(28, -82, e), y: -18 }; leanT = -12; aF = 35; aB = -35; }
      else { const e = ease((k - 0.6) / 0.4); legR = { r: lerp(-82, 0, e), y: lerp(-18, 0, e) }; leanT = lerp(-12, 0, e); aF = lerp(35, 0, e); aB = lerp(-35, 0, e); }
      legL = { r: 0, y: 0 };
    }

    // idle: breathing, and fidgets (0 = flexes, 1 = spins its antenna)
    let antennaT = -this.lean.x * 1.5 - c.vx * 0.06;
    if (!moving && c.grounded) sy *= 1 + Math.sin(t * 2.4) * 0.014;
    if (this.fidget >= 0) {
      const f = this.fidget;
      if (this.fidgetKind === 0) { const e = Math.sin(Math.min(1, f / 1.6) * Math.PI); aF = 135 * e + Math.sin(f * 18) * 10 * e; aB = -135 * e - Math.sin(f * 18) * 10 * e; sy *= 1 + 0.04 * e; }
      else antennaT = (f / 1.8) * 720;
    }
    // happy: arms pump and hops; caught: hands up and shaking
    if (won || (c.inExit && !moving)) { const h = won ? 1 : 0.5; aF = 150 + Math.sin(t * 10) * 22; aB = -150 - Math.sin(t * 10 + 1) * 22; rootY -= Math.abs(Math.sin(t * (won ? 7 : 5))) * 30 * h; }
    if (caughtMe) { aF = 165; aB = -160; p.torso = { x: Math.sin(t * 50) * 4 }; }
    if (s.status === "caught" && this.shockT < 0.5) rootY -= Math.sin(Math.min(1, this.shockT / 0.4) * Math.PI) * 40;

    if (this.landT < 0.1) this.antenna.kick(-500 * this.landHard);
    const lean = this.lean.step(leanT, dt);
    const ant = this.fidget >= 0 && this.fidgetKind === 1 ? antennaT : this.antenna.step(antennaT, dt);
    p.legL = legL; p.legR = legR;
    p.armFront = { r: this.armF.step(aF, dt) };
    p.armBack = { r: this.armB.step(aB, dt) };
    p.antenna = { r: ant };
    p.head = { r: headR - lean * 0.3 + (moving ? Math.sin(ph * 2) * 1.5 : 0) };
    p.torso = { ...(p.torso ?? {}), r: lean, y: rootY, sx, sy };
    return { pose: p, fx: { dust: this.dust, blink: this.blink, flip: 1 } };
  }
}

// ================================ WATCHMAN ================================
export class GuardAnim {
  private phase = 0;
  private dispFace = 1;
  private turnT = 1;
  private lastFace = 0;
  private koT = -1;
  private yawnT = -1;
  private waitT = 0;
  private blinkT = 1.5 + Math.random() * 3;
  private blink = 0;
  private lastX = 0;
  private spotT = 9;

  pose(g: GuardState, spotted: boolean, t: number, dt: number): { pose: Pose; fx: Fx } {
    if (this.lastFace === 0) { this.lastFace = g.face; this.dispFace = g.face; this.lastX = g.x; }
    // turning around: squash through the middle
    if (g.face !== this.lastFace) { this.turnT = 0; this.lastFace = g.face; }
    this.turnT = Math.min(1, this.turnT + dt / 0.28);
    const flip = this.turnT < 1 ? Math.abs(Math.cos(this.turnT * Math.PI)) * (this.turnT < 0.5 ? -1 : 1) : 1;
    const running = g.mode === "run";
    const walking = (g.mode === "walk" && g.x1 !== g.x2) || running;
    const moved = Math.abs(g.x - this.lastX); this.lastX = g.x;
    if (walking) this.phase += (moved / (running ? 46 : 34)) * Math.PI * 2;
    this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 1; this.blinkT = 2.5 + Math.random() * 3; }
    this.blink = Math.max(0, this.blink - dt / 0.16);
    const p: Pose = {};
    const ph = this.phase;

    // knocked out: stagger, then sit down asleep
    if (g.mode === "ko") {
      if (this.koT < 0) this.koT = 0;
      this.koT += dt;
      if (this.koT < 0.55) {
        const k = this.koT / 0.55;
        p.torso = { r: Math.sin(k * 18) * 14 * (1 - k), y: k * 40, sy: 1 - k * 0.1 };
        p.head = { r: Math.sin(k * 25) * 12 };
        p.armFist = { r: -60 * Math.sin(k * Math.PI) }; p.armLamp = { r: 40 * k };
        return { pose: p, fx: { blink: 1, flip, alpha: 1 - Math.max(0, k - 0.7) / 0.3 } };
      }
      const br = Math.sin(t * 1.8) * 0.03;
      return { pose: { all: { sy: 1 + br, sx: 1 - br * 0.5 } }, fx: { blink: 1, flip: 1, asleep: true, alpha: Math.min(1, (this.koT - 0.55) / 0.2) } };
    }
    this.koT = -1;

    let legL = { r: 0, y: 0 }, legR = { r: 0, y: 0 }, torsoY = 0, torsoR = 0, headR = 0, fist = 0, lamp = 0;
    if (walking) {
      legL = { r: Math.sin(ph) * 16, y: -Math.max(0, Math.sin(ph)) * 30 };
      legR = { r: -Math.sin(ph) * 16, y: -Math.max(0, -Math.sin(ph)) * 30 };
      torsoY = -Math.abs(Math.cos(ph)) * 14;
      fist = -Math.sin(ph) * 18;
      lamp = Math.sin(ph) * 3;
      headR = Math.sin(ph * 2) * 1.5;
      this.waitT = 0;
      if (running) {
        // running for the bell: long strides, leaning in, free arm waving
        legL = { r: Math.sin(ph) * 28, y: -Math.max(0, Math.sin(ph)) * 44 };
        legR = { r: -Math.sin(ph) * 28, y: -Math.max(0, -Math.sin(ph)) * 44 };
        torsoY = -Math.abs(Math.cos(ph)) * 22; torsoR = 9;
        fist = 150 + Math.sin(ph * 2) * 25; lamp = Math.sin(ph) * 10;
        this.yawnT = -1;
      }
    } else {
      // standing: breathing, glancing, now and then a big yawn
      this.waitT += dt;
      const br = Math.sin(t * 2) * 0.015;
      p.torso = { sy: 1 + br };
      headR = Math.sin(t * 0.9) * 3;
      if (this.yawnT < 0 && this.waitT > 2.5 && Math.random() < dt * 0.25) this.yawnT = 0;
    }
    if (this.yawnT >= 0) {
      this.yawnT += dt;
      const e = Math.sin(Math.min(1, this.yawnT / 1.4) * Math.PI);
      headR -= 10 * e; fist = -120 * e; torsoY -= 6 * e;
      if (this.yawnT > 1.4) this.yawnT = -1;
    }
    // spotted a toy: jumps, legs apart, lamp up
    if (spotted) {
      if (this.spotT > 5) this.spotT = 0;
      this.spotT += dt;
      torsoY -= Math.sin(Math.min(1, this.spotT / 0.4) * Math.PI) * 50;
      legL = { r: 12, y: 0 }; legR = { r: -12, y: 0 }; torsoR = -6; fist = 140; lamp = -10;
      this.yawnT = -1;
    } else this.spotT = 9;
    if (this.turnT < 1) torsoY -= Math.sin(this.turnT * Math.PI) * 16;

    p.legL = legL; p.legR = legR;
    p.torso = { ...(p.torso ?? {}), y: torsoY, r: torsoR };
    p.head = { r: headR };
    p.armFist = { r: fist };
    p.armLamp = { r: lamp };
    return { pose: p, fx: { blink: this.blink, flip } };
  }
}
