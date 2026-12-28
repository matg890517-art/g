/**
 * A tank in the physics world: a hull (with a turret) on spring wheels driven by motors.
 * Facing: dir = 1 faces right (player), dir = -1 faces left (enemies).
 * Aim: the barrel follows the hull line + a fixed elevation + `aim` (enemies turn it within aimConeDeg;
 * the player raises and lowers it with W / S).
 */
import { Box, Circle, Polygon, Vec2, WheelJoint, type Body } from "planck";
import { CAT, wrapAngle, type PhysicsWorld, type Tag } from "../shared/physics/world";
import type { TankSpec } from "../data/tanks";
import type { Effective } from "./stats";

export type Team = "player" | "enemy";

/** Barrel recoil (drawing only): seconds from a shot until the barrel is back in place. */
export const KICK_TIME = 0.32;

let groupCounter = 0;

export class Tank {
  hull!: Body;
  wheels: Body[] = [];
  joints: WheelJoint[] = [];
  hp: number;
  maxHp: number;
  reloadLeft = 0;
  alive = true;
  /** Extra barrel elevation (radians): set by the enemy aiming code, or by the player's W / S. */
  aim = 0;
  /** Seconds tipped over (for the auto-right). */
  tippedFor = 0;
  /** Seconds left of the auto-right push. */
  righting = 0;
  /** Seconds of shield left (start bubble, Force Shield, revive). */
  shield = 0;
  /** Flashes white when hit (renderer). */
  hitFlash = 0;
  /** Seconds left of the barrel's recoil slide after a shot (renderer). */
  kick = 0;
  /** Hot Shell: seconds of burning left, damage per pulse, seconds to the next pulse. */
  burn = 0;
  burnDmg = 0;
  burnTick = 0;
  readonly group: number;
  stats: Effective;

  constructor(
    private pw: PhysicsWorld,
    public spec: Effective,
    public readonly dir: 1 | -1,
    public readonly team: Team,
    x: number,
    groundY: number,
    public readonly ref: unknown,
    /** A player's tank on the right-hand team (duel): like the left team, it passes through its team-mates. */
    private readonly ghostMates = false,
  ) {
    this.stats = spec;
    this.hp = spec.hp;
    this.maxHp = spec.hp;
    this.group = -(++groupCounter % 30000) - 1;
    this.build(x, groundY);
  }

  get x(): number {
    return this.hull.getPosition().x;
  }
  get y(): number {
    return this.hull.getPosition().y;
  }
  get angle(): number {
    return this.hull.getAngle();
  }
  /** cos of the tilt: 1 upright, 0 on its side, -1 on its back. */
  get upright(): number {
    return Math.cos(this.hull.getAngle());
  }
  get mass(): number {
    return this.hull.getMass() + this.wheels.reduce((s, w) => s + w.getMass(), 0);
  }

  private build(x: number, groundY: number): void {
    const s = this.spec;
    const w = s.w;
    const h = s.h;
    const pw = this.pw;
    const isPlayer = this.team === "player";
    const cat = isPlayer ? CAT.PLAYER : CAT.ENEMY;
    const mask = CAT.GROUND | CAT.WALL | (isPlayer ? CAT.ENEMY | CAT.ENEMY_SHOT : CAT.PLAYER | CAT.PLAYER_SHOT | (this.ghostMates ? 0 : CAT.ENEMY));
    const wheelDrop = h / 2 + s.wheelR * 0.55;
    const hullY = groundY - wheelDrop - s.wheelR - 0.05;
    const tag: Tag = { tag: "tank", ref: this, color: s.color, line: s.trim };
    this.hull = pw.world.createBody({ type: "dynamic", position: new Vec2(x, hullY), angularDamping: 1.2, linearDamping: 0.05 });
    this.hull.setUserData(tag);
    // trapezoid hull (y down: +h/2 is the bottom)
    this.hull.createFixture({
      shape: new Polygon([new Vec2(-w / 2, h / 2), new Vec2(w / 2, h / 2), new Vec2(w * 0.4, -h / 2), new Vec2(-w * 0.4, -h / 2)]),
      density: s.density,
      friction: 0.4,
      filterCategoryBits: cat,
      filterMaskBits: mask,
      filterGroupIndex: this.group,
    });
    // turret
    const tp = this.turretLocal();
    this.hull.createFixture({
      shape: new Box(w * 0.17, h * 0.22, new Vec2(tp.x, tp.y - h * 0.05), 0),
      density: s.density * 0.4,
      friction: 0.4,
      filterCategoryBits: cat,
      filterMaskBits: mask,
      filterGroupIndex: this.group,
    });
    const perWheel = s.torque / s.wheelX.length;
    for (const wx of s.wheelX) {
      const wpos = new Vec2(x + wx, hullY + wheelDrop);
      const wheel = pw.world.createBody({ type: "dynamic", position: wpos, angularDamping: 0.2 });
      wheel.setUserData({ tag: "tank", ref: this, color: 0x2a2a2a, line: 0x111111 } as Tag);
      wheel.createFixture({
        shape: new Circle(s.wheelR),
        density: 1.0,
        friction: 1.1,
        filterCategoryBits: cat,
        filterMaskBits: mask,
        filterGroupIndex: this.group,
      });
      const j = pw.world.createJoint(
        new WheelJoint(
          { enableMotor: true, maxMotorTorque: perWheel, motorSpeed: 0, frequencyHz: 5.5, dampingRatio: 0.75 },
          this.hull,
          wheel,
          wpos,
          new Vec2(0, 1),
        ),
      ) as WheelJoint;
      this.wheels.push(wheel);
      this.joints.push(j);
    }
  }

  /** Turret centre in hull-local metres. */
  turretLocal(): { x: number; y: number } {
    return { x: -this.dir * this.spec.w * 0.04, y: -this.spec.h / 2 - this.spec.h * 0.1 };
  }
  /** Pivot to muzzle. 0.6 × hull length sticks well out of the turret art (0.42 left only a stub showing). */
  get barrelLen(): number {
    return this.spec.w * 0.6;
  }

  /** Barrel angle above the horizontal, in the facing direction (radians). */
  barrelElevation(): number {
    return -this.dir * wrapAngle(this.angle) + (this.spec.elevationDeg * Math.PI) / 180 + this.aim;
  }

  /** Hull line elevation (front up = positive). */
  hullElevation(): number {
    return -this.dir * wrapAngle(this.angle);
  }

  /** World unit vector the barrel points along. */
  barrelDir(extra = 0): { x: number; y: number } {
    const e = this.barrelElevation() + extra;
    return { x: this.dir * Math.cos(e), y: -Math.sin(e) };
  }

  /** World point of the turret pivot. */
  pivot(): { x: number; y: number } {
    const p = this.hull.getWorldPoint(new Vec2(this.turretLocal().x, this.turretLocal().y));
    return { x: p.x, y: p.y };
  }

  muzzle(): { x: number; y: number } {
    const p = this.pivot();
    const d = this.barrelDir();
    return { x: p.x + d.x * this.barrelLen, y: p.y + d.y * this.barrelLen };
  }

  /** Drive: move = -1 left, 0 brake, 1 right (world directions). */
  drive(move: number): void {
    const s = this.spec;
    const speed = (move * s.speed) / s.wheelR;
    const perWheel = s.torque / s.wheelX.length;
    for (const j of this.joints) {
      j.setMotorSpeed(speed);
      j.setMaxMotorTorque(move === 0 ? perWheel * 0.35 : perWheel);
    }
    // arcade brake assist: changing direction or letting go stops the tank quickly
    const vx = this.hull.getLinearVelocity().x;
    if (this.upright > 0.5) {
      if (move !== 0 && vx * move < -0.3) this.hull.applyForceToCenter(new Vec2(move * this.mass * 9, 0), true);
      else if (move === 0 && Math.abs(vx) > 0.3) this.hull.applyForceToCenter(new Vec2(-Math.sign(vx) * this.mass * 3, 0), true);
    }
  }

  /** Changes stats mid-run (abilities); keeps the HP ratio sensible. */
  setStats(e: Effective): void {
    const gain = e.hp - this.maxHp;
    this.spec = e;
    this.stats = e;
    this.maxHp = e.hp;
    if (gain > 0) this.hp += gain;
    this.hp = Math.min(this.hp, this.maxHp);
    this.hull.setGravityScale(e.bodyGravity);
    for (const w of this.wheels) w.setGravityScale(e.bodyGravity);
  }

  /**
   * Auto-right: tipped past ~75° and not spinning for 1.5 s → a short push back to upright.
   * @returns true on the step the push starts.
   */
  updateFlip(dt: number, gravity: number): boolean {
    let started = false;
    const a = wrapAngle(this.angle);
    // soft stabiliser: tanks still tip and bounce, but motor torque alone rarely rolls them over
    if (Math.abs(a) > 0.6 && this.righting <= 0) {
      this.hull.applyTorque(-Math.sin(a) * this.mass * gravity * this.spec.h * 0.35, true);
    }
    if (this.righting > 0) {
      this.righting -= dt;
      const m = this.mass;
      this.hull.applyForceToCenter(new Vec2(0, -m * gravity * this.spec.bodyGravity * 1.15), true);
      this.hull.setAngularVelocity(-a * 7);
      if (Math.abs(a) < 0.15) this.righting = 0;
    } else if (this.upright < 0.5 && Math.abs(this.hull.getAngularVelocity()) < 3 && this.hull.getLinearVelocity().length() < 4) {
      this.tippedFor += dt;
      if (this.tippedFor >= 1.5) {
        this.tippedFor = 0;
        this.righting = 0.9;
        this.hull.applyLinearImpulse(new Vec2(0, -this.mass * 3.2), this.hull.getWorldCenter(), true);
        started = true;
      }
    } else {
      this.tippedFor = 0;
    }
    return started;
  }

  /** Puts the tank upright at x on the ground (revive). */
  resetAt(x: number, groundY: number): void {
    const s = this.spec;
    const wheelDrop = s.h / 2 + s.wheelR * 0.55;
    const hullY = groundY - wheelDrop - s.wheelR - 0.3;
    this.hull.setTransform(new Vec2(x, hullY), 0);
    this.hull.setLinearVelocity(new Vec2(0, 0));
    this.hull.setAngularVelocity(0);
    s.wheelX.forEach((wx, i) => {
      const w = this.wheels[i];
      w.setTransform(new Vec2(x + wx, hullY + wheelDrop), 0);
      w.setLinearVelocity(new Vec2(0, 0));
      w.setAngularVelocity(0);
    });
    this.tippedFor = 0;
    this.righting = 0;
  }

  /**
   * Online play: pulls the tank toward where the referee's game has it. `k` is the share of the gap closed now
   * (1 = jump there); a gap over `snapDist` metres always jumps. Wheels move with the hull.
   */
  nudge(x: number, y: number, a: number, vx: number, vy: number, av: number, k: number, snapDist: number): void {
    const p = this.hull.getPosition();
    const dx = x - p.x;
    const dy = y - p.y;
    const jump = Math.hypot(dx, dy) > snapDist;
    const f = jump ? 1 : k;
    if (f <= 0) return;
    const da = wrapAngle(a - this.angle);
    this.hull.setTransform(new Vec2(p.x + dx * f, p.y + dy * f), this.angle + da * f);
    for (const w of this.wheels) {
      const wp = w.getPosition();
      w.setTransform(new Vec2(wp.x + dx * f, wp.y + dy * f), w.getAngle());
    }
    if (jump || k >= 0.25) {
      this.hull.setLinearVelocity(new Vec2(vx, vy));
      this.hull.setAngularVelocity(av);
      if (jump) for (const w of this.wheels) w.setLinearVelocity(new Vec2(vx, vy));
    }
  }

  destroy(): void {
    this.alive = false;
    for (const j of this.joints) this.pw.world.destroyJoint(j);
    this.joints = [];
    this.pw.remove(this.hull);
    for (const w of this.wheels) this.pw.remove(w);
  }
}

export type { TankSpec };
