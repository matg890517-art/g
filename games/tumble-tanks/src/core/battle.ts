/**
 * One level of Tumble Tanks as a pure simulation (no Phaser): physics, rules, enemies, XP and cards.
 * The Battle scene draws it and feeds input; `npm test` runs it headless with the autoplay bot.
 *
 * States: pick (choosing a card, sim paused) → play → down (destroyed, revive popup) → play … → won / lost.
 */
import { Box, Circle, Vec2, type Body, type Contact } from "planck";
import { CAT, PhysicsWorld, STEP, tagOf, type Tag } from "../shared/physics/world";
import { createTerrain, createWall, type Terrain } from "../shared/physics/terrain";
import { Rng } from "../shared/rng";
import { offerCards, takeCard, xpForLevel, type CardDef, type Stacks } from "../shared/cards/offer";
import { ABILITIES, type AbilityCtx } from "../data/abilities";
import { BOOSTERS, ENEMIES, PLAYER_TANKS, type BoosterId, type EnemyDef, type EnemyKind, type PlayerTankId } from "../data/tanks";
import { groundPoints, LEVEL_COUNT, WAKE_DIST, type LevelDef } from "../data/levels";
import { applyAbilities } from "./stats";
import { KICK_TIME, Tank, type Team } from "./tank";

export const GRAVITY = 10;
const BASE_Y = 20;
const START_SHIELD = 2;
const REVIVE_SHIELD = 2.5;
/** Player cannon aim (W / S): turn speed (rad/s) and limits above / below the normal barrel line. */
export const AIM_SPEED = 1.0;
export const AIM_MIN = (-10 * Math.PI) / 180;
export const AIM_MAX = (45 * Math.PI) / 180;
const CRATE_CHANCE = 0.2;
const CRATE_HEAL = 20;
const SHELL_LIFE = 4;
const MINE_ARM = 0.6;
const MINE_TRIGGER = 0.5; // m from a wheel's rim
const MINE_RADIUS = 2.6; // blast reach (m)
const MINE_DMG = 18;
// ability numbers (see data/abilities.ts)
const BURN_TIME = 3;
const BURN_PULSE = 0.5;
const REBOUND_RANGE = 16;
const REBOUND_SPEED = 24;
const REBOUND_DMG = 0.6;
const SKIP_BOUNCE = 0.6; // restitution of a Skip Shell
const SEEK_RANGE = 22;
const SECOND_WIND_SHIELD = 2.5;
// booster numbers (see data/tanks.ts BOOSTERS)
const TOSS_AT = [5, 9, 13]; // Mine Toss: mines this far ahead (m)
const TOSS_MAX = 6; // live player mines at once (oldest goes)
const TOSS_RADIUS = 3;
const TOSS_DMG = 2; // × the tank's shell damage
const TOSS_SENSE = 2.4; // an enemy hull this close sets it off (m)
const STRIKE_RANGE = 32;
const STRIKE_AT = [-3, -1.5, 0, 1.5, 3]; // bomb x offsets around the target (m)
const STRIKE_GAP = 0.12; // s between bombs
const STRIKE_HEIGHT = 16; // m above the ground
const BOMB_DMG = 1.2; // × the tank's shell damage, direct hit
const BOMB_SPLASH = 2.4; // m
const BOMB_SPLASH_DMG = 0.8; // × shell damage at the centre
// Iron Warden
const RAIL_SPEED = 36;
const RAIL_GRAVITY = 0.12;
const RAIL_DMG = 2.2; // × its shell damage
const WARDEN_SHIELD = 3;

export type BattleState = "pick" | "play" | "down" | "won" | "lost";

export interface BattleInput {
  /** -1 left, 0 none, 1 right. */
  move: number;
  /** Fire held (fires whenever the reload is full). */
  fire: boolean;
  /** Booster pressed (edge; the battle clears it). */
  booster: boolean;
  /** 1 raises the cannon, -1 lowers it, 0 holds it (W / S). */
  aim: number;
}

export type BattleEvent =
  | { t: "shot"; x: number; y: number; dx: number; dy: number; team: Team; big: boolean }
  | { t: "hit"; x: number; y: number; dmg: number; team: Team }
  | { t: "blocked"; x: number; y: number }
  | { t: "boom"; x: number; y: number; size: number }
  | { t: "kill"; kind: EnemyKind; x: number; y: number; boss: boolean }
  | { t: "levelup"; runLevel: number }
  | { t: "pick"; id: string }
  | { t: "crate"; x: number; y: number }
  | { t: "booster"; id: string }
  | { t: "flip"; team: Team }
  | { t: "down" }
  | { t: "revive" }
  | { t: "summon" }
  | { t: "mine"; x: number; y: number }
  | { t: "skip"; x: number; y: number }
  | { t: "rebound"; x: number; y: number }
  | { t: "heal"; x: number; y: number; n: number }
  | { t: "secondwind" }
  | { t: "wardenshield" }
  | { t: "won"; stars: number }
  | { t: "lost" };

export interface Shell {
  body: Body;
  team: Team;
  dmg: number;
  r: number;
  age: number;
  /** Seconds before it fizzles. */
  life: number;
  dead: boolean;
  big: boolean;
  /** Tanks it may still go through (Drill Shell). */
  pierce: number;
  /** Tanks it went through (contacts with them stay off). */
  passed: Tank[];
  /** Ground bounces left (Skip Shell). */
  bounces: number;
  /** A hit sends a shell on to another enemy (Rebound). */
  rebound: boolean;
  /** Turn rate toward enemies, rad/s (Seeker). */
  seek: number;
  /** Burn per pulse as a share of dmg (Hot Shell). */
  burn: number;
  /** Airstrike bombs: blast radius (m) and damage at its centre. */
  splash: number;
  splashDmg: number;
  bomb: boolean;
}

interface ShellOpts {
  dmg: number;
  r: number;
  big: boolean;
  gravity: number;
  life?: number;
  pierce?: number;
  bounces?: number;
  rebound?: boolean;
  seek?: number;
  burn?: number;
  splash?: number;
  splashDmg?: number;
  bomb?: boolean;
}

export interface Enemy {
  def: EnemyDef;
  tank: Tank;
  awake: boolean;
  /** AI: seconds until the next shot decision. */
  volleys: number;
  wiggle: number;
  summoned: boolean;
}

export interface Debris {
  body: Body;
  age: number;
  color: number;
  w: number;
  h: number;
}

export interface Mine {
  x: number;
  y: number;
  /** Slope angle at the mine (radians). */
  angle: number;
  live: boolean;
  /** Mine Toss mines: only enemies set them off and only enemies are hurt. Level traps have none. */
  team?: Team;
  dmg?: number;
}

export interface Crate {
  body: Body;
  taken: boolean;
}

export interface BattleOptions {
  level: LevelDef;
  tank: PlayerTankId;
  seed: number;
  /** Player takes no damage (?god). */
  god?: boolean;
  /** Ability forced into the first offer (?pick=id). */
  pick?: string | null;
}

export class Battle {
  readonly pw = new PhysicsWorld(GRAVITY);
  readonly rng: Rng;
  readonly level: LevelDef;
  readonly terrain: Terrain;
  readonly player: Tank;
  readonly enemies: Enemy[] = [];
  readonly shells: Shell[] = [];
  readonly debris: Debris[] = [];
  readonly crates: Crate[] = [];
  readonly mines: Mine[] = [];
  readonly events: BattleEvent[] = [];
  readonly input: BattleInput = { move: 0, fire: false, booster: false, aim: 0 };
  readonly boosterId: BoosterId;
  /** Airstrike bombs still to drop: game time and x. */
  readonly strikes: { at: number; x: number }[] = [];
  readonly boosterCooldown: number;
  readonly god: boolean;
  readonly tankId: PlayerTankId;

  state: BattleState = "pick";
  /** Abilities taken this run. */
  stacks: Stacks = {};
  /** Picks in the order taken (for analytics and the HUD). */
  taken: string[] = [];
  offer: CardDef<AbilityCtx>[] | null = null;
  runLevel = 1;
  xp = 0;
  pendingPicks = 1;
  boosterLeft = 0;
  revivesUsed = 0;
  kills = 0;
  /** Seconds of play (not counting picks and popups). */
  time = 0;
  stars = 0;
  /** Second Wind used this level. */
  secondWindUsed = false;
  private wonTimer = -1;
  private forcePick: string | null;
  private basePlayerSpec;

  constructor(opt: BattleOptions) {
    this.level = opt.level;
    this.rng = new Rng(opt.seed);
    this.god = !!opt.god;
    this.forcePick = opt.pick ?? null;
    const def = PLAYER_TANKS.find((t) => t.id === opt.tank) ?? PLAYER_TANKS[0];
    this.tankId = def.id;
    this.basePlayerSpec = def.spec;
    this.boosterId = def.booster;
    this.boosterCooldown = BOOSTERS[def.booster].cooldown;

    this.terrain = createTerrain(this.pw, groundPoints(opt.level), { baseY: BASE_Y, smooth: 4, tag: { tag: "ground" } });
    createWall(this.pw, -1, -40, BASE_Y + 10);
    createWall(this.pw, opt.level.length + 1, -40, BASE_Y + 10);

    const px = 6;
    this.player = new Tank(this.pw, applyAbilities(def.spec, {}), 1, "player", px, this.terrain.yAt(px), null);
    this.player.shield = START_SHIELD;

    for (const le of opt.level.enemies) this.addEnemy(le.kind, le.x, le.hp ?? 1, le.dmg ?? 1);
    for (const mx of opt.level.mines ?? []) this.mines.push({ x: mx, y: this.terrain.yAt(mx), angle: this.terrain.slopeAt(mx), live: true });

    this.pw.onContact<Shell, Tank>("shell", "tank", (e) => this.onShellTank(e.a.ref!, e.b.ref!, e.point));
    this.pw.onContact<Shell>("shell", "ground", (e) => this.onShellGround(e.a.ref!, e.point));
    this.pw.onContact<Shell>("shell", "wall", (e) => this.onShellGround(e.a.ref!, e.point));
    this.pw.onPreSolve((c) => this.preSolve(c));

    this.makeOffer();
  }

  // ───────────────────────────── setup helpers

  private addEnemy(kind: EnemyKind, x: number, hpMul: number, dmgMul: number): Enemy {
    const def = ENEMIES[kind];
    const lv = this.level;
    const spec = { ...def.spec, hp: Math.round(def.spec.hp * lv.hpMul * hpMul), dmg: def.spec.dmg * lv.dmgMul * dmgMul, bodyGravity: 1 };
    const en: Enemy = { def, tank: null as unknown as Tank, awake: false, volleys: 0, wiggle: this.rng.range(0, 6), summoned: false };
    en.tank = new Tank(this.pw, spec, -1, "enemy", x, this.terrain.yAt(x), en);
    en.tank.reloadLeft = this.rng.range(0.7, 1.4);
    this.enemies.push(en);
    return en;
  }

  get boss(): Enemy | null {
    return this.enemies.find((e) => e.def.boss && e.tank.alive) ?? null;
  }
  get enemiesLeft(): number {
    return this.enemies.filter((e) => e.tank.alive).length;
  }
  get xpNeed(): number {
    return xpForLevel(this.runLevel);
  }
  get boosterName(): string {
    return BOOSTERS[this.boosterId].name;
  }

  // ───────────────────────────── cards

  private makeOffer(): void {
    const ctx: AbilityCtx = { hpRatio: this.player.hp / this.player.maxHp };
    this.offer = offerCards(ABILITIES, this.stacks, this.rng, ctx, 3, this.forcePick);
    this.forcePick = null;
    if (!this.offer.length) {
      this.offer = null;
      this.pendingPicks = 0;
      this.state = "play";
      return;
    }
    this.state = "pick";
  }

  /** Takes card `i` of the current offer. */
  choose(i: number): void {
    if (this.state !== "pick" || !this.offer) return;
    const card = this.offer[Math.max(0, Math.min(this.offer.length - 1, i))];
    this.applyCard(card.id);
    this.offer = null;
    this.pendingPicks--;
    if (this.pendingPicks > 0) this.makeOffer();
    else this.state = "play";
  }

  /** Gives an ability directly (console helper pick(name)). */
  applyCard(id: string): void {
    takeCard(this.stacks, id);
    this.taken.push(id);
    if (id === "patchup") this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.5);
    this.player.setStats(applyAbilities(this.basePlayerSpec, this.stacks));
    this.events.push({ t: "pick", id });
  }

  // ───────────────────────────── main step

  /** Runs one fixed step (1/60 s) when in play. Returns false if paused by state. */
  step(): boolean {
    if (this.state === "pick" || this.state === "down" || this.state === "lost") return false;
    if (this.state === "won") {
      // let the debris settle a moment; nothing else runs
      this.pw.step((dt) => this.ageDebris(dt));
      return true;
    }
    this.pw.step((dt) => this.tick(dt));
    if (this.wonTimer >= 0) {
      this.wonTimer -= STEP;
      if (this.wonTimer < 0) this.finishWin();
    }
    return true;
  }

  private tick(dt: number): void {
    this.time += dt;
    const p = this.player;
    // player
    p.drive(this.input.move);
    if (this.input.aim) p.aim = Math.max(AIM_MIN, Math.min(AIM_MAX, p.aim + Math.sign(this.input.aim) * AIM_SPEED * dt));
    p.reloadLeft = Math.max(0, p.reloadLeft - dt);
    p.shield = Math.max(0, p.shield - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.kick = Math.max(0, p.kick - dt);
    if (this.input.fire && p.reloadLeft <= 0) this.fire(p, false);
    this.boosterLeft = Math.max(0, this.boosterLeft - dt);
    if (this.input.booster) {
      this.input.booster = false;
      this.useBooster();
    }
    if (p.updateFlip(dt, GRAVITY)) this.events.push({ t: "flip", team: "player" });
    this.dropBombs();

    // enemies
    for (const en of this.enemies) if (en.tank.alive) this.think(en, dt);
    for (const en of this.enemies) if (en.tank.alive && en.tank.burn > 0) this.burnStep(en.tank, dt);

    // shells
    for (const s of this.shells) {
      s.age += dt;
      const pos = s.body.getPosition();
      if (s.age > s.life || pos.y > BASE_Y + 30) s.dead = true;
      else if (s.seek > 0) this.steer(s, dt);
    }
    this.sweepShells();

    // crates
    for (const c of this.crates) {
      if (c.taken) continue;
      const cp = c.body.getPosition();
      if (Math.hypot(cp.x - p.x, cp.y - p.y) < 2.0) {
        c.taken = true;
        p.hp = Math.min(p.maxHp, p.hp + CRATE_HEAL);
        this.events.push({ t: "crate", x: cp.x, y: cp.y });
        this.pw.remove(c.body);
      }
    }
    this.ageDebris(dt);
    if (this.time > MINE_ARM) this.checkMines();

    // XP picks wait until play is calm (state change happens between steps)
    if (this.pendingPicks > 0 && this.state === "play" && this.wonTimer < 0) this.makeOffer();
  }

  // ───────────────────────────── mines

  private checkMines(): void {
    for (const m of this.mines) {
      if (!m.live) continue;
      const mine = m.team === "player";
      const tanks = mine ? this.enemies.filter((e) => e.tank.alive).map((e) => e.tank) : [this.player, ...this.enemies.filter((e) => e.tank.alive).map((e) => e.tank)];
      const hit = tanks.some(
        (t) =>
          t.alive &&
          (t.wheels.some((w) => Math.hypot(w.getPosition().x - m.x, w.getPosition().y - m.y) < t.spec.wheelR + MINE_TRIGGER) ||
            (mine && Math.hypot(t.x - m.x, t.y - m.y) < TOSS_SENSE + t.spec.w * 0.3)),
      );
      if (hit) this.blowMine(m);
    }
  }

  /** Sets a mine off: hurts and throws every tank within MINE_RADIUS (shields stop the damage, not the push). */
  blowMine(m: Mine): void {
    if (!m.live) return;
    m.live = false;
    const mine = m.team === "player";
    const radius = mine ? TOSS_RADIUS : MINE_RADIUS;
    this.events.push({ t: "mine", x: m.x, y: m.y });
    this.events.push({ t: "boom", x: m.x, y: m.y - 0.3, size: 0.75 });
    const tanks = mine ? this.enemies.filter((e) => e.tank.alive).map((e) => e.tank) : [this.player, ...this.enemies.filter((e) => e.tank.alive).map((e) => e.tank)];
    for (const t of tanks) {
      if (!t.alive) continue;
      const c = t.hull.getWorldCenter();
      const d = Math.hypot(c.x - m.x, c.y - m.y);
      if (d > radius) continue;
      const k = 1 - d / radius;
      const side = Math.sign(c.x - m.x) || 1;
      t.hull.applyLinearImpulse(new Vec2(side * t.mass * 2.2 * k, -t.mass * 7.5 * k), new Vec2(c.x - side * 0.6, c.y), true);
      const blocked = t.shield > 0 || (t === this.player && this.god);
      if (blocked) this.events.push({ t: "blocked", x: c.x, y: c.y });
      else if (this.state === "play") this.damage(t, (m.dmg ?? MINE_DMG) * (0.5 + 0.5 * k), c.x, c.y);
    }
  }

  private ageDebris(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.age += dt;
      if (d.age > 2.6) {
        this.pw.remove(d.body);
        this.debris.splice(i, 1);
      }
    }
  }

  // ───────────────────────────── shooting

  fire(t: Tank, big: boolean, lobSpread = false): void {
    const s = t.spec;
    const n = s.shots;
    const spread = (s.spreadDeg * Math.PI) / 180;
    const piv = t.pivot();
    for (let k = 0; k < n; k++) {
      const off = n === 1 ? 0 : (k - (n - 1) / 2) * spread * (lobSpread ? 1.6 : 1);
      const d = t.barrelDir(off);
      const mx = piv.x + d.x * t.barrelLen;
      const my = piv.y + d.y * t.barrelLen;
      const r = s.shellR * (big ? 1.6 : 1);
      const hv = t.hull.getLinearVelocity();
      this.makeShell(t.team, mx, my, d.x * s.shellSpeed + hv.x * 0.3, d.y * s.shellSpeed + hv.y * 0.3, {
        dmg: s.dmg * (big ? 2 : 1),
        r,
        big: big || r > 0.24,
        gravity: s.shellGravity,
        pierce: s.pierce,
        bounces: s.bounces,
        rebound: s.rebound,
        seek: s.seek,
        burn: s.burn,
      });
    }
    const d0 = t.barrelDir();
    t.hull.applyLinearImpulse(new Vec2(-d0.x * s.recoil, -d0.y * s.recoil), new Vec2(piv.x, piv.y), true);
    t.reloadLeft = s.reload;
    t.kick = KICK_TIME;
    this.events.push({ t: "shot", x: piv.x + d0.x * t.barrelLen, y: piv.y + d0.y * t.barrelLen, dx: d0.x, dy: d0.y, team: t.team, big });
  }

  private makeShell(team: Team, x: number, y: number, vx: number, vy: number, o: ShellOpts): Shell {
    const body = this.pw.world.createBody({ type: "dynamic", position: new Vec2(x, y), bullet: true, gravityScale: o.gravity });
    const shell: Shell = {
      body,
      team,
      dmg: o.dmg,
      r: o.r,
      age: 0,
      life: o.life ?? SHELL_LIFE,
      dead: false,
      big: o.big,
      pierce: o.pierce ?? 0,
      passed: [],
      bounces: o.bounces ?? 0,
      rebound: !!o.rebound,
      seek: o.seek ?? 0,
      burn: o.burn ?? 0,
      splash: o.splash ?? 0,
      splashDmg: o.splashDmg ?? 0,
      bomb: !!o.bomb,
    };
    body.setUserData({ tag: "shell", ref: shell, color: team === "player" ? 0xffd34d : 0xff7a3d, line: 0x332200 } as Tag);
    const isP = team === "player";
    body.createFixture({
      shape: new Circle(o.r),
      density: 2,
      restitution: shell.bounces > 0 ? SKIP_BOUNCE : 0,
      filterCategoryBits: isP ? CAT.PLAYER_SHOT : CAT.ENEMY_SHOT,
      filterMaskBits: CAT.GROUND | CAT.WALL | (isP ? CAT.ENEMY : CAT.PLAYER),
    });
    body.setLinearVelocity(new Vec2(vx, vy));
    this.shells.push(shell);
    return shell;
  }

  /** Drill Shells pass through tanks: their contacts are switched off inside the step. */
  private preSolve(c: Contact): void {
    const ta = tagOf(c.getFixtureA());
    const tb = tagOf(c.getFixtureB());
    if (!ta || !tb) return;
    let shell: Shell | null = null;
    let tank: Tank | null = null;
    if (ta.tag === "shell" && tb.tag === "tank") {
      shell = ta.ref as Shell;
      tank = tb.ref as Tank;
    } else if (tb.tag === "shell" && ta.tag === "tank") {
      shell = tb.ref as Shell;
      tank = ta.ref as Tank;
    }
    if (!shell || !tank) return;
    if (shell.pierce > 0 || shell.passed.includes(tank)) c.setEnabled(false);
  }

  private onShellTank(shell: Shell, tank: Tank, point: { x: number; y: number } | null): void {
    if (shell.dead || !tank.alive || tank.team === shell.team || shell.passed.includes(tank)) return;
    const pos = point ?? shell.body.getPosition();
    const blocked = tank.shield > 0 || (tank === this.player && this.god);
    if (shell.pierce > 0 && !blocked) {
      shell.pierce--;
      shell.passed.push(tank);
    } else shell.dead = true;
    if (blocked) {
      this.events.push({ t: "blocked", x: pos.x, y: pos.y });
      return;
    }
    const v = shell.body.getLinearVelocity();
    const sp = Math.hypot(v.x, v.y) || 1;
    tank.hull.applyLinearImpulse(new Vec2((v.x / sp) * 2.5, (v.y / sp) * 2.5 - 1), new Vec2(pos.x, pos.y), true);
    if (shell.burn > 0) {
      // a fresh hit restarts the burn; a stronger shell raises it
      tank.burnDmg = Math.max(tank.burn > 0 ? tank.burnDmg : 0, shell.dmg * shell.burn);
      tank.burn = BURN_TIME;
      if (tank.burnTick <= 0) tank.burnTick = BURN_PULSE;
    }
    if (shell.rebound) this.reboundFrom(shell, tank, pos.x, pos.y);
    this.damage(tank, shell.dmg, pos.x, pos.y);
    if (shell.splash > 0) this.blast(shell, pos.x, pos.y, tank);
  }

  /** Airstrike bomb burst: hurts every enemy within the splash radius (not `skip`, already hit). */
  private blast(shell: Shell, x: number, y: number, skip: Tank | null): void {
    this.events.push({ t: "boom", x, y, size: 0.6 });
    for (const en of this.enemies) {
      const t = en.tank;
      if (!t.alive || t === skip) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d > shell.splash + t.spec.w * 0.3) continue;
      const k = Math.max(0.3, 1 - d / (shell.splash + t.spec.w * 0.3));
      if (t.shield > 0) this.events.push({ t: "blocked", x: t.x, y: t.y });
      else this.damage(t, shell.splashDmg * k, t.x, t.y - t.spec.h * 0.5);
    }
  }

  private onShellGround(shell: Shell, point: { x: number; y: number } | null): void {
    if (shell.dead) return;
    const pos = point ?? shell.body.getPosition();
    if (shell.bounces > 0) {
      // Skip Shell: the restitution already bounced it; keep it flying
      shell.bounces--;
      this.events.push({ t: "skip", x: pos.x, y: pos.y });
      return;
    }
    shell.dead = true;
    if (shell.splash > 0) this.blast(shell, pos.x, pos.y, null);
    else this.events.push({ t: "boom", x: pos.x, y: pos.y, size: shell.r });
  }

  /** Rebound: a second, weaker shell flies straight at the nearest other enemy. */
  private reboundFrom(shell: Shell, hit: Tank, x: number, y: number): void {
    let best: Tank | null = null;
    let bd = REBOUND_RANGE;
    for (const en of this.enemies) {
      const t = en.tank;
      if (!t.alive || t === hit) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    if (!best) return;
    const sx = x;
    const sy = y - 0.6;
    const dx = best.x - sx;
    const dy = best.y - 0.2 - sy;
    const d = Math.hypot(dx, dy) || 1;
    const s = this.makeShell(shell.team, sx, sy, (dx / d) * REBOUND_SPEED, (dy / d) * REBOUND_SPEED, {
      dmg: shell.dmg * REBOUND_DMG,
      r: Math.max(0.12, shell.r * 0.8),
      big: false,
      gravity: 0,
      life: (d / REBOUND_SPEED) * 1.6 + 0.3,
      burn: shell.burn,
    });
    // it starts inside the tank it bounced off: let it through
    s.passed.push(hit);
    this.events.push({ t: "rebound", x, y });
  }

  /** Seeker: turns the shell's velocity toward the nearest enemy ahead of it. */
  private steer(s: Shell, dt: number): void {
    const p = s.body.getPosition();
    const v = s.body.getLinearVelocity();
    const sp = Math.hypot(v.x, v.y);
    if (sp < 1) return;
    let best: Tank | null = null;
    let bd = SEEK_RANGE;
    for (const en of this.enemies) {
      const t = en.tank;
      if (!t.alive || s.passed.includes(t)) continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      // only enemies ahead of the shell (within ~80 degrees of its heading)
      if (d < bd && (dx * v.x + dy * v.y) / (d * sp + 1e-6) > 0.17) {
        bd = d;
        best = t;
      }
    }
    if (!best) return;
    const want = Math.atan2(best.y - p.y, best.x - p.x);
    const cur = Math.atan2(v.y, v.x);
    let diff = want - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = Math.max(-s.seek * dt, Math.min(s.seek * dt, diff));
    const a = cur + turn;
    s.body.setLinearVelocity(new Vec2(Math.cos(a) * sp, Math.sin(a) * sp));
  }

  /** Hot Shell burn on an enemy: one pulse of damage every BURN_PULSE seconds. */
  private burnStep(t: Tank, dt: number): void {
    t.burn = Math.max(0, t.burn - dt);
    t.burnTick -= dt;
    if (t.burnTick <= 0) {
      t.burnTick += BURN_PULSE;
      this.damage(t, t.burnDmg, t.x, t.y - t.spec.h);
    }
    if (t.burn <= 0) {
      t.burnDmg = 0;
      t.burnTick = 0;
    }
  }

  private sweepShells(): void {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      if (this.shells[i].dead) {
        this.pw.remove(this.shells[i].body);
        this.shells.splice(i, 1);
      }
    }
  }

  damage(tank: Tank, dmg: number, x: number, y: number): void {
    if (!tank.alive) return;
    tank.hp -= dmg;
    tank.hitFlash = 0.12;
    this.events.push({ t: "hit", x, y, dmg: Math.round(dmg), team: tank.team });
    if (tank.ref) {
      const en = tank.ref as Enemy;
      en.awake = true;
    }
    if (tank.hp <= 0) {
      tank.hp = 0;
      if (tank === this.player && tank.spec.secondWind && !this.secondWindUsed) {
        // Second Wind: back at once at half health with a short shield; no repair used
        this.secondWindUsed = true;
        tank.hp = Math.round(tank.maxHp * 0.5);
        tank.shield = SECOND_WIND_SHIELD;
        this.events.push({ t: "secondwind" });
        this.events.push({ t: "boom", x: tank.x, y: tank.y, size: 0.5 });
        return;
      }
      if (tank === this.player) this.playerDown();
      else this.killEnemy(tank.ref as Enemy);
    }
  }

  // ───────────────────────────── enemies

  private think(en: Enemy, dt: number): void {
    const t = en.tank;
    const p = this.player;
    t.reloadLeft = Math.max(0, t.reloadLeft - dt);
    t.hitFlash = Math.max(0, t.hitFlash - dt);
    t.kick = Math.max(0, t.kick - dt);
    t.updateFlip(dt, GRAVITY);
    const dx = p.x - t.x;
    const dist = Math.abs(dx);
    if (!en.awake) {
      if (dist < WAKE_DIST) en.awake = true;
      t.drive(0);
      return;
    }
    if (this.state !== "play") {
      t.drive(0);
      return;
    }
    // keep inside the range band; the enemy faces left, so "toward the player" is usually -1
    en.wiggle += dt;
    let move = 0;
    if (dist > en.def.rangeMax) move = Math.sign(dx);
    else if (dist < en.def.rangeMin) move = -Math.sign(dx);
    else move = Math.sin(en.wiggle * 0.9) > 0.6 ? Math.sign(dx) * 0.5 : 0;
    if (t.x > this.level.length - 2 && move > 0) move = 0;
    t.drive(move);

    // boss: Magma King calls two Dashers once at half health
    if (en.def.kind === "boss_magma" && !en.summoned && t.hp < t.maxHp * 0.5) {
      en.summoned = true;
      this.addEnemy("dasher", Math.min(this.level.length - 4, t.x + 10), 1, 1).awake = true;
      this.addEnemy("dasher", Math.min(this.level.length - 3, t.x + 14), 1, 1).awake = true;
      this.events.push({ t: "summon" });
    }
    // boss: Iron Warden raises a shield once at half health; in the last level it also calls two Dashers
    if (en.def.kind === "boss_warden" && !en.summoned && t.hp < t.maxHp * 0.5) {
      en.summoned = true;
      t.shield = WARDEN_SHIELD;
      this.events.push({ t: "wardenshield" });
      if (this.level.n === LEVEL_COUNT) {
        this.addEnemy("dasher", Math.min(this.level.length - 4, t.x + 10), 1, 1).awake = true;
        this.addEnemy("dasher", Math.min(this.level.length - 3, t.x + 14), 1, 1).awake = true;
        this.events.push({ t: "summon" });
      }
    }
    t.shield = Math.max(0, t.shield - dt);

    // aim + fire
    const inFront = Math.sign(dx) === t.dir;
    if (t.reloadLeft > 0 || !inFront || dist > en.def.rangeMax + 12 || p.hp <= 0) return;
    const warden = en.def.kind === "boss_warden";
    const rail = warden && en.volleys % 3 === 2;
    const lob = !!en.def.lob || (en.def.kind === "boss_magma" && en.volleys % 2 === 1) || (warden && !rail);
    const piv = t.pivot();
    const X = Math.abs(p.x - piv.x);
    const Y = piv.y - (p.y - 0.2); // up is positive
    const v = rail ? RAIL_SPEED : t.spec.shellSpeed;
    const g = GRAVITY * (rail ? RAIL_GRAVITY : t.spec.shellGravity);
    const disc = v ** 4 - g * (g * X * X + 2 * Y * v * v);
    let theta: number;
    if (disc < 0) theta = Math.PI / 4;
    else theta = Math.atan((v * v + (lob ? 1 : -1) * Math.sqrt(disc)) / (g * X));
    const errDeg = en.def.boss ? 2.5 : 4;
    theta += (this.rng.range(-errDeg, errDeg) * Math.PI) / 180;
    const base = t.hullElevation() + (t.spec.elevationDeg * Math.PI) / 180;
    const cone = (t.spec.aimConeDeg * Math.PI) / 180;
    t.aim = Math.max(-cone, Math.min(cone, theta - base));
    // only fire when the clamped aim is close enough to useful
    if (Math.abs(theta - base - t.aim) > 0.35 && !en.def.boss) {
      t.reloadLeft = 0.4;
      return;
    }
    const big = en.def.kind === "boss_tusk" && en.volleys % 3 === 2;
    if (rail) this.railShot(t);
    else this.fire(t, big, lob);
    en.volleys++;
    t.reloadLeft = t.spec.reload * this.rng.range(0.9, 1.25);
  }

  /** Iron Warden's rail shell: one fast, nearly flat, heavy shell along the barrel. */
  private railShot(t: Tank): void {
    const piv = t.pivot();
    const d = t.barrelDir();
    const mx = piv.x + d.x * t.barrelLen;
    const my = piv.y + d.y * t.barrelLen;
    this.makeShell(t.team, mx, my, d.x * RAIL_SPEED, d.y * RAIL_SPEED, { dmg: t.spec.dmg * RAIL_DMG, r: 0.2, big: true, gravity: RAIL_GRAVITY });
    t.hull.applyLinearImpulse(new Vec2(-d.x * t.spec.recoil * 1.5, -d.y * t.spec.recoil * 1.5), new Vec2(piv.x, piv.y), true);
    t.reloadLeft = t.spec.reload;
    t.kick = KICK_TIME;
    this.events.push({ t: "shot", x: mx, y: my, dx: d.x, dy: d.y, team: t.team, big: true });
  }

  private killEnemy(en: Enemy): void {
    const t = en.tank;
    const x = t.x;
    const y = t.y;
    this.kills++;
    this.events.push({ t: "kill", kind: en.def.kind, x, y, boss: !!en.def.boss });
    this.events.push({ t: "boom", x, y, size: en.def.boss ? 1.4 : 0.7 });
    this.spawnDebris(t);
    t.destroy();
    if (!en.def.boss && this.rng.chance(CRATE_CHANCE)) this.spawnCrate(x, y - 0.5);
    // Scrap Repair
    const p = this.player;
    const scrap = p.spec.scrap ?? 0;
    if (scrap > 0 && p.alive && p.hp > 0 && p.hp < p.maxHp && this.state === "play") {
      const n = Math.min(scrap, p.maxHp - p.hp);
      p.hp += n;
      this.events.push({ t: "heal", x: p.x, y: p.y - 1.5, n: Math.round(n) });
    }
    this.gainXp(en.def.xp);
    if (this.enemiesLeft === 0) this.wonTimer = 1.2;
  }

  private gainXp(n: number): void {
    this.xp += n;
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.runLevel++;
      this.pendingPicks++;
      this.events.push({ t: "levelup", runLevel: this.runLevel });
    }
  }

  private spawnDebris(t: Tank): void {
    const s = t.spec;
    const pieces = s.w > 4 ? 12 : 8;
    for (let i = 0; i < pieces; i++) {
      const w = this.rng.range(0.25, 0.7) * (s.w / 3);
      const h = this.rng.range(0.2, 0.45) * (s.w / 3);
      const body = this.pw.world.createBody({
        type: "dynamic",
        position: new Vec2(t.x + this.rng.range(-s.w / 3, s.w / 3), t.y + this.rng.range(-0.4, 0.2)),
        angle: this.rng.range(0, 6.28),
      });
      const color = i % 3 === 0 ? s.trim : s.color;
      body.setUserData({ tag: "debris", color, line: s.trim } as Tag);
      body.createFixture({ shape: new Box(w / 2, h / 2), density: 1, friction: 0.6, filterCategoryBits: CAT.DEBRIS, filterMaskBits: CAT.GROUND });
      body.setLinearVelocity(new Vec2(this.rng.range(-6, 6), this.rng.range(-9, -4)));
      body.setAngularVelocity(this.rng.range(-10, 10));
      this.debris.push({ body, age: 0, color, w, h });
    }
  }

  private spawnCrate(x: number, y: number): void {
    const body = this.pw.world.createBody({ type: "dynamic", position: new Vec2(x, y) });
    body.setUserData({ tag: "crate", color: 0xe8c068, line: 0x6a4a10 } as Tag);
    body.createFixture({ shape: new Box(0.4, 0.4), density: 1, friction: 0.8, filterCategoryBits: CAT.PICKUP, filterMaskBits: CAT.GROUND | CAT.WALL });
    body.setLinearVelocity(new Vec2(0, -5));
    this.crates.push({ body, taken: false });
  }

  // ───────────────────────────── player

  useBooster(): boolean {
    if (this.boosterLeft > 0 || this.state !== "play") return false;
    const p = this.player;
    switch (this.boosterId) {
      case "repair":
        p.hp = Math.min(p.maxHp, p.hp + 35);
        break;
      case "shield":
        p.shield = Math.max(p.shield, 4);
        break;
      case "mine":
        this.tossMines();
        break;
      case "airstrike":
        this.callStrike();
        break;
    }
    this.boosterLeft = this.boosterCooldown;
    this.events.push({ t: "booster", id: this.boosterId });
    return true;
  }

  /** Mine Toss: 3 mines on the ground ahead of the tank that only enemies set off. */
  private tossMines(): void {
    const p = this.player;
    for (const ahead of TOSS_AT) {
      const x = Math.min(this.level.length - 2, p.x + ahead);
      if (this.mines.some((m) => m.live && Math.abs(m.x - x) < 1.5)) continue;
      this.mines.push({ x, y: this.terrain.yAt(x), angle: this.terrain.slopeAt(x), live: true, team: "player", dmg: p.spec.dmg * TOSS_DMG });
    }
    const mine = this.mines.filter((m) => m.live && m.team === "player");
    for (let i = 0; i < mine.length - TOSS_MAX; i++) mine[i].live = false;
  }

  /** Airstrike: bombs fall around the nearest enemy ahead (or 15 m ahead when none is near). */
  private callStrike(): void {
    const p = this.player;
    let tx = Math.min(this.level.length - 3, p.x + 15);
    let bd = STRIKE_RANGE;
    for (const en of this.enemies) {
      const d = en.tank.x - p.x;
      if (en.tank.alive && d > -2 && d < bd) {
        bd = d;
        tx = en.tank.x;
      }
    }
    STRIKE_AT.forEach((dx, i) => this.strikes.push({ at: this.time + 0.35 + i * STRIKE_GAP, x: Math.max(1, Math.min(this.level.length - 1, tx + dx)) }));
  }

  private dropBombs(): void {
    const p = this.player;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const st = this.strikes[i];
      if (st.at > this.time) continue;
      this.strikes.splice(i, 1);
      const y = this.terrain.yAt(st.x) - STRIKE_HEIGHT;
      this.makeShell("player", st.x, y, 0.4, 9, {
        dmg: p.spec.dmg * BOMB_DMG,
        r: 0.24,
        big: true,
        gravity: 1,
        splash: BOMB_SPLASH,
        splashDmg: p.spec.dmg * BOMB_SPLASH_DMG,
        bomb: true,
      });
    }
  }

  private playerDown(): void {
    this.state = "down";
    this.input.move = 0;
    this.input.fire = false;
    this.input.aim = 0;
    this.events.push({ t: "down" });
    this.events.push({ t: "boom", x: this.player.x, y: this.player.y, size: 0.8 });
  }

  /** Repairs the player and continues (the caller handles the price). */
  revive(): void {
    if (this.state !== "down") return;
    const p = this.player;
    this.revivesUsed++;
    p.hp = Math.round(p.maxHp * 0.6);
    p.shield = REVIVE_SHIELD;
    const x = Math.max(3, p.x - 1);
    p.resetAt(x, this.terrain.yAt(x));
    // shells in the air would hit the repaired tank at once: clear them
    for (const s of this.shells) s.dead = true;
    this.sweepShells();
    this.state = "play";
    this.events.push({ t: "revive" });
  }

  giveUp(): void {
    if (this.state !== "down" && this.state !== "play") return;
    this.state = "lost";
    this.events.push({ t: "lost" });
  }

  private finishWin(): void {
    if (this.state === "won") return;
    const p = this.player;
    this.stars = 1 + (this.revivesUsed === 0 ? 1 : 0) + (p.hp / p.maxHp >= 0.5 ? 1 : 0);
    this.state = "won";
    this.offer = null;
    this.pendingPicks = 0;
    this.events.push({ t: "won", stars: this.stars });
  }

  // ───────────────────────────── test helpers (console, tests)

  /** Destroys every enemy now (console win()). */
  killAll(): void {
    for (const en of this.enemies) if (en.tank.alive) this.killEnemy(en);
  }
  /** Player destroyed now (console lose()). */
  killPlayer(): void {
    if (this.state === "play") this.damage(this.player, 1e9, this.player.x, this.player.y);
  }
  spawn(kind: EnemyKind): void {
    const x = Math.min(this.level.length - 4, this.player.x + 18);
    this.addEnemy(kind, x, 1, 1).awake = true;
  }

  /** Removes everything from the physics world. */
  dispose(): void {
    this.pw.clear();
  }
}
