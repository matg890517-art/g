/**
 * One battle (a round): turn loop, shells, blasts, damage, enemy aim, boss phase.
 * Plain TypeScript, no Three.js: runs in Node for tests and ?autoplay.
 */
import {
  ARMOR_PER_LEVEL,
  BARREL_BLAST,
  BOMBLET_CRATER,
  BOMBLET_DAMAGE,
  BOMBLET_SPREAD_SPEED,
  BOSS_DAMAGE,
  CLUSTER_BOMBLETS,
  COUNTDOWN_STEP,
  CRATE_BLAST,
  DAMAGE_PER_LEVEL,
  DRIVE_BACK,
  DRIVE_FORWARD,
  DRIVE_SPEED,
  DT,
  ELEV_MAX,
  ELEV_MIN,
  ENEMY_AIM_RATE,
  ENEMY_DAMAGE,
  ENEMY_MIN_THINK,
  enemyDamageBonus,
  FUEL_MAX,
  FUEL_PER_LEVEL,
  FUEL_PER_SEC,
  GRAVITY,
  HOLD_AFTER_IMPACT,
  MAX_FLIGHT_TIME,
  PLAYER_MAX_HP,
  PREVIEW_FRACTION,
  RESULT_DELAY,
  SHELLS,
  SPLASH_EXTRA,
  SPLASH_FACTOR,
  TANK_HALF_L,
  TANK_HALF_W,
  TANK_HEIGHT,
  WIND_MAX,
  YAW_MAX,
  type ShellKind,
} from "./constants";
import { muzzle, solveAim, tracePath, velocity, type Vec3 } from "./ballistics";
import { wallsFor, wallTierFor, type EnemySpec, type MissionSpec } from "./missions";
import { hashInts, Rng } from "./rng";
import { Terrain } from "./terrain";

export type Side = "player" | "enemy";

export interface Tank {
  id: number;
  side: Side;
  name: string;
  x: number;
  y: number;
  z: number;
  startZ: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  size: number;
  elev: number;
  yaw: number;
  alive: boolean;
  dummy: boolean;
  boss: boolean;
  /** Seconds left of the barrel kick after firing (for drawing). */
  recoil: number;
  /** Seconds left of the white hit flash (for drawing). */
  flash: number;
}

export interface Shell {
  id: number;
  kind: ShellKind | "bomblet";
  owner: Side;
  p: Vec3;
  v: Vec3;
  t: number;
  damage: number;
  crater: number;
  /** Cluster: splits at the top of the arc. */
  splits: boolean;
  alive: boolean;
}

export interface Prop {
  id: number;
  kind: "crate" | "barrel";
  x: number;
  y: number;
  z: number;
  alive: boolean;
  /** Seconds until it explodes (chain reaction), or -1. */
  fuse: number;
}

export type Phase =
  | "intro"
  | "aim"
  | "flight"
  | "hold"
  | "enemyAim"
  | "enemyFlight"
  | "enemyHold"
  | "guardDown"
  | "bossIn"
  | "revive"
  | "won"
  | "lost";

export type BattleEvent =
  | { type: "countdown"; n: number }
  | { type: "banner"; text: string; kind?: "turn" | "big" | "good" | "bad" }
  | { type: "fire"; side: Side; kind: ShellKind | "bomblet"; x: number; y: number; z: number }
  | { type: "split"; x: number; y: number; z: number }
  | { type: "blast"; x: number; y: number; z: number; r: number; big: boolean }
  /** x/y/z: above the tank (for the number); ax/ay/az: where the shot or blast hit. */
  | { type: "damage"; id: number; side: Side; amount: number; x: number; y: number; z: number; ax: number; ay: number; az: number; direct: boolean }
  | { type: "propBlast"; kind: "crate" | "barrel"; x: number; y: number; z: number; r: number }
  | { type: "destroyed"; id: number; side: Side; x: number; y: number; z: number; boss: boolean }
  | { type: "tankRemoved"; id: number }
  | { type: "tankAdded"; id: number }
  | { type: "turn"; side: Side }
  | { type: "result"; won: boolean };

export interface Upgrades {
  armor: number;
  damage: number;
  fuel: number;
}

export interface BattleOptions {
  seed: number;
  upgrades: Upgrades;
  /** Highest mission the player has reached (unlocks special shells). */
  unlockedShells: ShellKind[];
  autoplay?: boolean;
  /** Balance tests: ?autoplay with a human-like aim error in degrees that shrinks each shot. */
  autoplayError?: number;
  /** Test switch &boss: skip the guard. */
  startAtBoss?: boolean;
}

export interface BattleStats {
  playerShots: number;
  playerHits: number;
  enemyShots: number;
  revives: number;
  turns: number;
}

let NEXT_ID = 1;

export class Battle {
  readonly terrain: Terrain;
  readonly rng: Rng;
  readonly player: Tank;
  enemy: Tank;
  readonly tanks: Tank[] = [];
  readonly shells: Shell[] = [];
  readonly props: Prop[] = [];
  readonly events: BattleEvent[] = [];
  phase: Phase = "intro";
  phaseTime = 0;
  /** Wind along the road (units/s², + pushes towards the enemy). */
  wind = 0;
  fuel: number;
  readonly fuelMax: number;
  /** -1, 0 or +1 while a drive button is held. */
  driveDir = 0;
  armed: ShellKind = "shell";
  /** Player turns until each special shell is ready again (0 = ready). */
  charge: Record<ShellKind, number> = { shell: 0, rocket: 1, cluster: 2 };
  readonly stats: BattleStats = { playerShots: 0, playerHits: 0, enemyShots: 0, revives: 0, turns: 0 };
  /** Points of the player's previous shot (for the white "last shot" line). */
  lastTrail: Vec3[] = [];
  private trail: Vec3[] = [];
  /** Enemy aim error in degrees; shrinks with each shot. */
  private errElev = 0;
  private errYaw = 0;
  private enemyGoal = { elev: 20, yaw: 0 };
  private enemyMoveTo: number | null = null;
  private playerZAtEnemyShot = 0;
  private bossPending: EnemySpec | null;
  private countdown = 3;
  private acc = 0;
  /** Set by the shell that hit an enemy tank this turn. */
  private hitThisShot = false;
  result: { won: boolean; stars: number; hpPct: number } | null = null;
  firedThisTurn = false;

  constructor(readonly mission: MissionSpec, readonly opts: BattleOptions) {
    this.rng = new Rng(hashInts(opts.seed, mission.n));
    this.terrain = new Terrain(
      {
        distance: mission.distance,
        playerRise: mission.playerRise,
        enemyRise: mission.enemyRise,
        mounds: mission.mounds,
        walls: wallsFor(mission),
        wallTier: wallTierFor(mission.n),
      },
      hashInts(opts.seed, mission.n, 7),
    );
    this.fuelMax = FUEL_MAX * (1 + FUEL_PER_LEVEL * opts.upgrades.fuel);
    this.fuel = this.fuelMax;
    this.player = this.makeTank("player", "You", 0, 1, PLAYER_MAX_HP, 1, false, false);
    this.player.elev = 22;
    const skipGuard = !!(opts.startAtBoss && mission.boss);
    this.enemy = this.spawnEnemy(skipGuard ? mission.boss! : mission.enemy, mission.distance);
    this.bossPending = skipGuard ? null : mission.boss ?? null;
    for (const p of mission.props) {
      const z = mission.distance - p.dz;
      this.props.push({ id: NEXT_ID++, kind: p.kind, x: p.x, z, y: this.terrain.groundAt(p.x, z), alive: true, fuse: -1 });
    }
    this.resetEnemyError();
    this.emit({ type: "countdown", n: 3 });
  }

  private makeTank(side: Side, name: string, z: number, facing: 1 | -1, hp: number, size: number, dummy: boolean, boss: boolean): Tank {
    const t: Tank = {
      id: NEXT_ID++,
      side,
      name,
      x: 0,
      z,
      startZ: z,
      y: 0,
      facing,
      hp,
      maxHp: hp,
      size,
      elev: 20,
      yaw: 0,
      alive: true,
      dummy,
      boss,
      recoil: 0,
      flash: 0,
    };
    t.y = this.terrain.groundUnder(t.x, t.z, TANK_HALF_W * size, TANK_HALF_L * size);
    this.tanks.push(t);
    return t;
  }

  private spawnEnemy(spec: EnemySpec, z: number): Tank {
    return this.makeTank("enemy", spec.name, z, -1, spec.hp, spec.size ?? 1, !!spec.dummy, !!spec.boss);
  }

  get enemySpec(): EnemySpec {
    return this.enemy.boss && this.mission.boss ? this.mission.boss : this.mission.enemy;
  }

  private emit(e: BattleEvent) {
    this.events.push(e);
  }

  /** Advances by real time (scaled by ?speed); runs whole fixed steps. */
  update(dt: number) {
    this.acc += Math.min(dt, 0.25);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.tick();
    }
  }

  private setPhase(p: Phase) {
    this.phase = p;
    this.phaseTime = 0;
  }

  // ---------------- Player input ----------------

  canAim(): boolean {
    return this.phase === "aim" && !this.firedThisTurn;
  }

  canDrive(): boolean {
    return (this.phase === "aim" && !this.firedThisTurn) || this.phase === "enemyAim" || this.phase === "enemyFlight";
  }

  setAim(elev: number, yaw: number) {
    if (!this.canAim()) return;
    this.player.elev = Math.max(ELEV_MIN, Math.min(ELEV_MAX, elev));
    this.player.yaw = Math.max(-YAW_MAX, Math.min(YAW_MAX, yaw));
  }

  isUnlocked(kind: ShellKind) {
    return this.opts.unlockedShells.includes(kind);
  }

  isReady(kind: ShellKind) {
    return this.isUnlocked(kind) && this.charge[kind] === 0;
  }

  /** Arms a special shell for the next shot (tap again to disarm). */
  arm(kind: ShellKind) {
    if (!this.canAim()) return;
    if (kind === "shell" || this.armed === kind) this.armed = "shell";
    else if (this.isReady(kind)) this.armed = kind;
  }

  fire(): boolean {
    if (!this.canAim()) return false;
    const kind = this.armed;
    this.launch(this.player, kind);
    if (kind !== "shell") this.charge[kind] = SHELLS[kind].recharge;
    this.armed = "shell";
    this.firedThisTurn = true;
    this.driveDir = 0;
    this.stats.playerShots++;
    this.hitThisShot = false;
    this.trail = [];
    this.setPhase("flight");
    return true;
  }

  /** After the player tank is destroyed: continue with 40% health. */
  revive() {
    if (this.phase !== "revive") return;
    const p = this.player;
    p.alive = true;
    p.hp = Math.round(p.maxHp * 0.4);
    this.stats.revives++;
    this.emit({ type: "banner", text: "REPAIRED!", kind: "good" });
    if (!this.checkEnd()) this.startPlayerTurn();
  }

  giveUp() {
    if (this.phase !== "revive") return;
    this.finish(false);
  }

  /** Test helper: end the battle now. */
  forceResult(won: boolean) {
    if (this.phase === "won" || this.phase === "lost") return;
    if (won) {
      this.bossPending = null;
      if (this.enemy.alive) this.hurt(this.enemy, this.enemy.hp, this.enemy, true);
      this.finish(true);
    } else {
      if (this.player.alive) this.hurt(this.player, this.player.hp, this.player, true);
      this.finish(false);
    }
  }

  /** Path for the aim preview: the first part of the shot without wind, or the whole shot with wind (hint). */
  previewPath(full: boolean): Vec3[] {
    const p = this.player;
    const m = muzzle(p, p.elev, p.yaw, p.facing, p.size);
    const v = velocity(p.elev, p.yaw, p.facing);
    const res = tracePath(m, v, full ? this.wind : 0, (q, t) => t > 0.05 && this.hitsAnything(q, "player", t), 3);
    if (full) return res.points;
    const n = Math.max(2, Math.floor(res.points.length * PREVIEW_FRACTION));
    return res.points.slice(0, n);
  }

  // ---------------- Simulation ----------------

  private tick() {
    this.phaseTime += DT;
    for (const t of this.tanks) {
      t.recoil = Math.max(0, t.recoil - DT);
      t.flash = Math.max(0, t.flash - DT);
      // Settle on the ground when the earth under a tank is blasted away.
      const g = this.terrain.groundUnder(t.x, t.z, TANK_HALF_W * t.size, TANK_HALF_L * t.size);
      if (t.y > g) t.y = Math.max(g, t.y - 9 * DT);
      else t.y = g;
    }
    for (const pr of this.props) {
      if (!pr.alive) continue;
      const g = this.terrain.groundAt(pr.x, pr.z);
      if (pr.y > g) pr.y = Math.max(g, pr.y - 9 * DT);
      else pr.y = g;
      if (pr.fuse >= 0) {
        pr.fuse -= DT;
        if (pr.fuse < 0) this.explodeProp(pr);
      }
    }
    this.stepShells();
    this.stepDrive();

    switch (this.phase) {
      case "intro": {
        const n = 3 - Math.floor(this.phaseTime / COUNTDOWN_STEP);
        if (n !== this.countdown && n > 0) {
          this.countdown = n;
          this.emit({ type: "countdown", n });
        }
        if (this.phaseTime >= COUNTDOWN_STEP * 3) {
          this.emit({ type: "countdown", n: 0 });
          this.startPlayerTurn();
        }
        break;
      }
      case "aim":
        if (this.opts.autoplay && this.phaseTime > 0.35) this.autoFire();
        break;
      case "flight":
        if (!this.busy()) this.setPhase("hold");
        break;
      case "hold":
        if (this.phaseTime >= HOLD_AFTER_IMPACT) this.afterPlayerShot();
        break;
      case "enemyAim":
        this.enemyThink();
        break;
      case "enemyFlight":
        if (!this.busy()) this.setPhase("enemyHold");
        break;
      case "enemyHold":
        if (this.phaseTime >= HOLD_AFTER_IMPACT * 0.7) this.afterEnemyShot();
        break;
      case "guardDown":
        if (this.phaseTime >= 1.4) this.bringBoss();
        break;
      case "bossIn": {
        const e = this.enemy;
        e.z = Math.max(e.startZ, e.z - 9 * DT);
        if (e.z <= e.startZ && this.phaseTime > 1.5) {
          this.startPlayerTurn();
        }
        break;
      }
      case "won":
      case "lost":
        if (this.phaseTime >= RESULT_DELAY && this.result && !this.resultSent) {
          this.resultSent = true;
          this.emit({ type: "result", won: this.result.won });
        }
        break;
      case "revive":
        break;
    }
  }
  private resultSent = false;

  /** Something is still flying or about to explode. */
  private busy(): boolean {
    return this.shells.some((s) => s.alive) || this.props.some((p) => p.alive && p.fuse >= 0);
  }

  private startPlayerTurn() {
    this.stats.turns++;
    if (this.stats.turns > 1) for (const k of ["rocket", "cluster"] as ShellKind[]) this.charge[k] = Math.max(0, this.charge[k] - 1);
    if (this.mission.wind) this.wind = Math.round(this.rng.range(-WIND_MAX, WIND_MAX) * 2) / 2;
    this.firedThisTurn = false;
    this.armed = "shell";
    this.setPhase("aim");
    this.emit({ type: "turn", side: "player" });
    this.emit({ type: "banner", text: "YOUR TURN", kind: "turn" });
  }

  private afterPlayerShot() {
    if (this.hitThisShot) this.stats.playerHits++;
    this.lastTrail = this.trail;
    if (this.checkEnd()) return;
    if (this.enemy.dummy) {
      this.startPlayerTurn();
      return;
    }
    this.startEnemyTurn();
  }

  private afterEnemyShot() {
    if (this.checkEnd()) return;
    this.startPlayerTurn();
  }

  /** Handles deaths after the dust settles. Returns true if the turn loop stops here. */
  private checkEnd(): boolean {
    if (this.enemy.hp <= 0 && !this.bossPending) {
      this.finish(true);
      return true;
    }
    if (this.player.hp <= 0) {
      if (this.opts.autoplay) this.finish(false);
      else this.setPhase("revive");
      return true;
    }
    if (this.enemy.hp <= 0) {
      this.setPhase("guardDown");
      this.emit({ type: "banner", text: "GUARD DOWN!", kind: "good" });
      return true;
    }
    return false;
  }

  private finish(won: boolean) {
    const hpPct = Math.max(0, Math.round((this.player.hp / this.player.maxHp) * 100));
    const stars = won ? (hpPct >= 70 ? 3 : hpPct >= 40 ? 2 : 1) : 0;
    this.result = { won, stars, hpPct };
    this.setPhase(won ? "won" : "lost");
    this.emit({ type: "banner", text: won ? "VICTORY!" : "DEFEATED", kind: won ? "big" : "bad" });
  }

  private bringBoss() {
    const spec = this.bossPending!;
    this.bossPending = null;
    const old = this.enemy;
    const i = this.tanks.indexOf(old);
    if (i >= 0) this.tanks.splice(i, 1);
    this.emit({ type: "tankRemoved", id: old.id });
    const boss = this.spawnEnemy(spec, this.mission.distance);
    boss.z = boss.startZ + 18;
    this.enemy = boss;
    this.resetEnemyError();
    this.emit({ type: "tankAdded", id: boss.id });
    this.emit({ type: "banner", text: "BOSS INCOMING!", kind: "bad" });
    this.setPhase("bossIn");
  }

  private stepDrive() {
    if (!this.driveDir || !this.canDrive() || this.fuel <= 0 || !this.player.alive) return;
    const p = this.player;
    const nz = Math.max(p.startZ - DRIVE_BACK, Math.min(p.startZ + DRIVE_FORWARD, p.z + this.driveDir * DRIVE_SPEED * DT));
    if (nz === p.z) return;
    // Do not climb more than 1.6 units in one go (a wall or a cliff stops the tank).
    const g = this.terrain.groundUnder(p.x, nz, TANK_HALF_W, TANK_HALF_L);
    if (g - p.y > 1.6) return;
    p.z = nz;
    this.fuel = Math.max(0, this.fuel - FUEL_PER_SEC * DT);
  }

  // ---------------- Shots ----------------

  private launch(t: Tank, kind: ShellKind) {
    const m = muzzle(t, t.elev, t.yaw, t.facing, t.size);
    const v = velocity(t.elev, t.yaw, t.facing);
    const spec = SHELLS[kind];
    const enemyShot = t.side === "enemy";
    this.shells.push({
      id: NEXT_ID++,
      kind,
      owner: t.side,
      p: m,
      v,
      t: 0,
      // Enemy shells hit a little harder in later missions (same numbers as before up to mission 10).
      damage: enemyShot ? (t.boss ? BOSS_DAMAGE : ENEMY_DAMAGE) + enemyDamageBonus(this.mission.n) : spec.damage,
      crater: enemyShot ? (t.boss ? 2.8 : 2.3) : spec.crater,
      splits: kind === "cluster",
      alive: true,
    });
    t.recoil = 0.3;
    this.emit({ type: "fire", side: t.side, kind, ...m });
  }

  /** Point inside a tank (alive), a prop, or solid ground/wall. */
  private hitsAnything(p: Vec3, owner: Side, t: number): boolean {
    if (p.y < -2) return true;
    if (this.terrain.solid(p.x, p.y, p.z)) return true;
    for (const tk of this.tanks) {
      if (!tk.alive) continue;
      if (tk.side === owner && t < 0.25) continue;
      if (this.insideTank(p, tk)) return true;
    }
    for (const pr of this.props) if (pr.alive && this.insideProp(p, pr)) return true;
    return false;
  }

  private insideTank(p: Vec3, t: Tank) {
    return (
      Math.abs(p.x - t.x) <= TANK_HALF_W * t.size &&
      Math.abs(p.z - t.z) <= TANK_HALF_L * t.size &&
      p.y >= t.y - 0.2 &&
      p.y <= t.y + TANK_HEIGHT * t.size
    );
  }

  private insideProp(p: Vec3, pr: Prop) {
    return Math.abs(p.x - pr.x) <= 0.7 && Math.abs(p.z - pr.z) <= 0.7 && p.y >= pr.y - 0.1 && p.y <= pr.y + 1.4;
  }

  private stepShells() {
    for (const s of this.shells) {
      if (!s.alive) continue;
      const prevVy = s.v.y;
      s.v.y -= GRAVITY * DT;
      s.v.z += this.wind * DT;
      s.p.x += s.v.x * DT;
      s.p.y += s.v.y * DT;
      s.p.z += s.v.z * DT;
      s.t += DT;
      if (s.owner === "player" && s.kind !== "bomblet") {
        if (Math.round(s.t / DT) % 3 === 0) this.trail.push({ ...s.p });
      }
      if (s.splits && prevVy > 0 && s.v.y <= 0) this.split(s);
      if (s.t > MAX_FLIGHT_TIME) {
        s.alive = false;
        continue;
      }
      this.collide(s);
    }
    // Drop finished shells now and then.
    if (this.shells.length > 40) {
      const live = this.shells.filter((s) => s.alive);
      this.shells.length = 0;
      this.shells.push(...live);
    }
  }

  private split(s: Shell) {
    s.splits = false;
    this.emit({ type: "split", ...s.p });
    for (let i = 0; i < CLUSTER_BOMBLETS; i++) {
      const a = (i / CLUSTER_BOMBLETS) * Math.PI * 2 + Math.PI / 4;
      this.shells.push({
        id: NEXT_ID++,
        kind: "bomblet",
        owner: s.owner,
        p: { ...s.p },
        v: { x: s.v.x + Math.cos(a) * BOMBLET_SPREAD_SPEED, y: s.v.y, z: s.v.z + Math.sin(a) * BOMBLET_SPREAD_SPEED },
        t: 0.3,
        damage: BOMBLET_DAMAGE,
        crater: BOMBLET_CRATER,
        splits: false,
        alive: true,
      });
    }
  }

  private collide(s: Shell) {
    const p = s.p;
    for (const tk of this.tanks) {
      if (!tk.alive) continue;
      if (tk.side === s.owner && s.t < 0.25) continue;
      if (this.insideTank(p, tk)) {
        this.blast(s, tk);
        return;
      }
    }
    for (const pr of this.props) {
      if (pr.alive && this.insideProp(p, pr)) {
        s.alive = false;
        this.emit({ type: "blast", x: p.x, y: p.y, z: p.z, r: s.crater * 0.6, big: false });
        this.explodeProp(pr);
        return;
      }
    }
    if (p.y < -2 || this.terrain.solid(p.x, p.y, p.z)) this.blast(s, null);
  }

  private damageFactor(target: Tank, from: Side | "prop"): number {
    if (target.side === "enemy") return from === "player" ? 1 + DAMAGE_PER_LEVEL * this.opts.upgrades.damage : 1;
    return 1 - ARMOR_PER_LEVEL * this.opts.upgrades.armor;
  }

  /** Test hook: a shell of `kind` from `owner` explodes at p (direct = tank hit). */
  testBlast(kind: ShellKind, owner: Side, p: Vec3, direct: Tank | null) {
    const spec = SHELLS[kind];
    const s: Shell = { id: NEXT_ID++, kind, owner, p: { ...p }, v: { x: 0, y: 0, z: 0 }, t: 1, damage: spec.damage, crater: spec.crater, splits: false, alive: true };
    this.blast(s, direct);
  }

  private blast(s: Shell, direct: Tank | null) {
    s.alive = false;
    const p = s.p;
    this.terrain.carve(p.x, p.y, p.z, s.crater, s.kind === "rocket" ? 2 : 1);
    this.emit({ type: "blast", x: p.x, y: p.y, z: p.z, r: s.crater, big: s.kind === "rocket" });
    const reach = s.crater + SPLASH_EXTRA;
    for (const tk of this.tanks) {
      if (!tk.alive) continue;
      let dmg = 0;
      if (tk === direct) dmg = s.damage + this.rng.int(0, s.kind === "bomblet" ? 1 : s.owner === "enemy" ? 3 : SHELLS[s.kind].spread);
      else {
        const d = this.distToTank(p, tk);
        if (d < reach) dmg = SPLASH_FACTOR * s.damage * (1 - d / reach) + 1;
      }
      if (dmg > 0) {
        if (s.owner === "player" && tk.side === "enemy") this.hitThisShot = true;
        this.hurt(tk, dmg * this.damageFactor(tk, s.owner), p, tk === direct);
      }
    }
    for (const pr of this.props) {
      if (pr.alive && pr.fuse < 0 && Math.hypot(pr.x - p.x, pr.y + 0.6 - p.y, pr.z - p.z) < reach) pr.fuse = 0.12;
    }
  }

  private explodeProp(pr: Prop) {
    if (!pr.alive) return;
    pr.alive = false;
    pr.fuse = -1;
    const b = pr.kind === "crate" ? CRATE_BLAST : BARREL_BLAST;
    const c = { x: pr.x, y: pr.y + 0.6, z: pr.z };
    this.terrain.carve(c.x, c.y, c.z, b.crater, 2);
    this.emit({ type: "propBlast", kind: pr.kind, ...c, r: b.crater });
    for (const tk of this.tanks) {
      if (!tk.alive) continue;
      const d = this.distToTank(c, tk);
      if (d < b.radius) {
        this.hurt(tk, b.damage * (1 - d / b.radius) * this.damageFactor(tk, "prop"), c, false);
        if (tk.side === "enemy") this.hitThisShot = true;
      }
    }
    for (const o of this.props) {
      if (o.alive && o.fuse < 0 && Math.hypot(o.x - c.x, o.z - c.z) < b.chain) o.fuse = 0.18;
    }
  }

  /** Distance from a point to the nearest point of a tank's box. */
  private distToTank(p: Vec3, t: Tank) {
    const hw = TANK_HALF_W * t.size;
    const hl = TANK_HALF_L * t.size;
    const dx = Math.max(0, Math.abs(p.x - t.x) - hw);
    const dz = Math.max(0, Math.abs(p.z - t.z) - hl);
    const dy = p.y < t.y ? t.y - p.y : Math.max(0, p.y - (t.y + TANK_HEIGHT * t.size));
    return Math.hypot(dx, dy, dz);
  }

  private hurt(t: Tank, amount: number, at: Vec3, direct: boolean) {
    const a = Math.max(1, Math.round(amount));
    t.hp = Math.max(0, t.hp - a);
    t.flash = 0.25;
    this.emit({ type: "damage", id: t.id, side: t.side, amount: a, x: t.x, y: t.y + TANK_HEIGHT * t.size + 0.8, z: t.z, ax: at.x, ay: at.y, az: at.z, direct });
    if (t.hp <= 0 && t.alive) {
      t.alive = false;
      this.emit({ type: "destroyed", id: t.id, side: t.side, x: t.x, y: t.y, z: t.z, boss: t.boss });
    }
  }

  // ---------------- Enemy ----------------

  private resetEnemyError() {
    const d = this.enemySpec.difficulty;
    this.errElev = this.rng.sign() * ((1 - d) * 7 + 1.2) * this.rng.range(0.85, 1.15);
    this.errYaw = this.rng.sign() * (1 - d) * 1.6 * this.rng.next();
  }

  private startEnemyTurn() {
    this.setPhase("enemyAim");
    this.emit({ type: "turn", side: "enemy" });
    this.emit({ type: "banner", text: "ENEMY TURN", kind: "turn" });
    const e = this.enemy;
    const spec = this.enemySpec;
    this.enemyMoveTo = null;
    if (spec.moveChance > 0 && this.rng.chance(spec.moveChance)) {
      const step = this.rng.range(1.2, 2.4) * this.rng.sign();
      const z = Math.max(e.startZ - 3, Math.min(e.startZ + 3, e.z + step));
      const g = this.terrain.groundUnder(e.x, z, TANK_HALF_W * e.size, TANK_HALF_L * e.size);
      if (Math.abs(g - e.y) <= 1.6) this.enemyMoveTo = z;
    }
    // A player who drove far since the last enemy shot is harder to hit.
    if (Math.abs(this.player.z - this.playerZAtEnemyShot) > 3) this.errElev *= 1.5;
  }

  private enemyThink() {
    const e = this.enemy;
    if (!e.alive) {
      this.startPlayerTurn();
      return;
    }
    if (this.enemyMoveTo !== null) {
      const dz = this.enemyMoveTo - e.z;
      if (Math.abs(dz) < 0.05) this.enemyMoveTo = null;
      else e.z += Math.sign(dz) * Math.min(Math.abs(dz), DRIVE_SPEED * 0.6 * DT);
      return;
    }
    const target = { x: this.player.x, y: this.player.y + TANK_HEIGHT * 0.5, z: this.player.z };
    const sol = solveAim(e, target, -1, this.wind, e.size) ?? { elev: 45, yaw: 0 };
    this.enemyGoal = {
      elev: Math.max(ELEV_MIN, Math.min(ELEV_MAX, sol.elev + this.errElev)),
      yaw: Math.max(-YAW_MAX, Math.min(YAW_MAX, sol.yaw + this.errYaw)),
    };
    const step = ENEMY_AIM_RATE * DT;
    const de = this.enemyGoal.elev - e.elev;
    const dy = this.enemyGoal.yaw - e.yaw;
    e.elev += Math.sign(de) * Math.min(Math.abs(de), step);
    e.yaw += Math.sign(dy) * Math.min(Math.abs(dy), step);
    if (Math.abs(de) < 0.01 && Math.abs(dy) < 0.01 && this.phaseTime >= ENEMY_MIN_THINK) {
      this.launch(e, "shell");
      this.stats.enemyShots++;
      this.playerZAtEnemyShot = this.player.z;
      const d = this.enemySpec.difficulty;
      this.errElev = this.errElev * (0.62 - 0.3 * d) + this.rng.range(-1, 1) * ((1 - d) * 2.2 + 0.25);
      this.errYaw = this.rng.range(-1, 1) * (1 - d) * 1.4;
      this.setPhase("enemyFlight");
    }
  }

  // ---------------- Autoplay (perfect aim) ----------------

  /** Exact aim at the current enemy, as ?autoplay and the solver tests use it. */
  solvePlayerAim(): { elev: number; yaw: number } | null {
    const e = this.enemy;
    const target = { x: e.x, y: e.y + TANK_HEIGHT * e.size * 0.5, z: e.z };
    return solveAim(this.player, target, 1, this.wind, 1);
  }

  private autoFire() {
    const sol = this.solvePlayerAim();
    const E = this.opts.autoplayError ?? 0;
    if (sol && E > 0) {
      const k = Math.pow(0.6, this.stats.playerShots);
      sol.elev += this.rng.sign() * E * k + this.rng.range(-1, 1) * E * 0.25;
      sol.yaw += this.rng.range(-1, 1) * E * 0.3 * k;
    }
    if (sol) this.setAim(sol.elev, sol.yaw);
    if (this.isReady("rocket")) this.arm("rocket");
    else if (this.isReady("cluster")) this.arm("cluster");
    this.fire();
  }
}
