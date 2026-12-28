/**
 * One battle of Tumble Tanks as a pure simulation (no Phaser): physics, rules, enemies, XP and cards.
 * The Battle scene draws it and feeds input; `npm test` runs it headless with the autoplay bot.
 *
 * Modes
 * - "journey": one player against a level's enemy tanks (the campaign).
 *   States: pick (choosing a card, sim paused) → play → down (destroyed, revive popup) → play … → won / lost.
 * - "coop": 2–4 players against a level's enemy tanks. Nothing pauses: a card offer waits on the player's screen
 *   (their tank is shielded meanwhile) and a wrecked tank comes back after a few seconds while a team-mate still
 *   drives. Everyone wrecked at once = lost.
 * - "duel": two teams of players (1v1, 2v2) on an arena. A wrecked tank scores for the other team and comes back
 *   at its own end; first team to `duelTarget` wrecks, or the most when the time runs out, wins. No cards.
 *
 * Every player tank is a Hero. `player`, `input`, `stacks` … are the local player's (hero `me`).
 *
 * Online (see src/net/): the room host's Battle is the referee. Every other player runs the same Battle as a
 * "puppet": it moves tanks and shells so the screen is smooth, but decides nothing: damage, kills, pickups, cards
 * and the result arrive as `net` events and `snap()` states from the referee. A puppet becomes the referee by
 * setting `puppet = false` (the host left).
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
import { Bot } from "./bot";
import type { TankSpec } from "../data/tanks";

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
// co-op and duel
const COOP_RESPAWN = 6;
const DUEL_RESPAWN = 3;
const RESPAWN_SHIELD = 3;
/** Seconds a co-op card offer waits before the first card is taken for the player. */
export const OFFER_TIME = 12;
/** Duel: health of every player tank × this. Co-op: enemy health + this share per extra player. */
const DUEL_HP = 1.8;
const COOP_HP = 0.7;
export const DUEL_TIME = 150;
export const DUEL_TARGET = 5;

export type BattleState = "pick" | "play" | "down" | "won" | "lost";
export type BattleMode = "journey" | "coop" | "duel";

/** One player tank to put in a battle. */
export interface HeroOpt {
  id: string;
  name: string;
  tank: PlayerTankId;
  /** Duel side: "player" = left, facing right; "enemy" = right, facing left. Co-op: always "player". */
  team?: Team;
  /** Driven by the computer (on the referee's game). */
  bot?: boolean;
}

export interface Hero {
  index: number;
  id: string;
  name: string;
  team: Team;
  tank: Tank;
  input: BattleInput;
  tankId: PlayerTankId;
  baseSpec: TankSpec;
  boosterId: BoosterId;
  boosterCooldown: number;
  boosterLeft: number;
  /** Abilities taken this battle, in a map and in the order taken. */
  stacks: Stacks;
  taken: string[];
  offer: CardDef<AbilityCtx>[] | null;
  /** Co-op: seconds until the open offer's first card is taken for the player. */
  offerLeft: number;
  pendingPicks: number;
  secondWindUsed: boolean;
  /** Wrecked, waiting to come back (co-op, duel). */
  down: boolean;
  /** Seconds until it comes back; -1 = not coming back by itself. */
  respawn: number;
  /** Times wrecked, and enemy heroes wrecked (duel). */
  wrecks: number;
  kills: number;
  bot: Bot | null;
  /** The player left: the computer drives from now on. */
  gone: boolean;
}

/** What the referee's game tells the others (short keys: these travel through the room). */
export type NetEvent = { e: string; [k: string]: unknown };
/** State of the moving things, sent a few times a second. Rows of `k`: see Battle.snap(). */
export interface Snap {
  c: number;
  x: number;
  r: number;
  s: [number, number];
  l: number;
  k: (string | number)[][];
}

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
  | { t: "lost" }
  /** A player tank was wrecked (co-op, duel) / is back. */
  | { t: "wreck"; hero: number; by: Team }
  | { t: "back"; hero: number }
  /** Duel over: the winning team, or "draw". */
  | { t: "over"; winner: Team | "draw" };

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
  /** Puppet: the drive the referee's game last reported. */
  move: number;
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
  /** Mine Toss mines: only the other team sets them off and only it is hurt. Level traps have none. */
  team?: Team;
  dmg?: number;
}

export interface Crate {
  body: Body;
  taken: boolean;
}

export interface BattleOptions {
  level: LevelDef;
  /** Journey: the player's tank. */
  tank?: PlayerTankId;
  seed: number;
  /** Player takes no damage (?god). */
  god?: boolean;
  /** Ability forced into the first offer (?pick=id). */
  pick?: string | null;
  mode?: BattleMode;
  /** Co-op and duel: every player tank, in seat order. */
  heroes?: HeroOpt[];
  /** Id of the local player's hero (default: the first). */
  me?: string;
  /** Online, not the referee: see the header. */
  puppet?: boolean;
  /** Collect `net` events for the other players (online referee, or a puppet that may become it). */
  online?: boolean;
  duelTarget?: number;
  duelTime?: number;
}

export class Battle {
  readonly pw = new PhysicsWorld(GRAVITY);
  readonly rng: Rng;
  readonly level: LevelDef;
  readonly terrain: Terrain;
  readonly mode: BattleMode;
  readonly heroes: Hero[] = [];
  /** Index of the local player's hero. */
  readonly me: number;
  puppet: boolean;
  readonly online: boolean;
  /** Referee → others, and puppet → referee (card picks, booster presses). The net layer empties both. */
  readonly net: NetEvent[] = [];
  readonly toHost: NetEvent[] = [];
  /** Duel: wrecks scored by each team, time left, the result. */
  readonly score: Record<Team, number> = { player: 0, enemy: 0 };
  readonly duelTarget: number;
  timeLeft: number;
  winner: Team | "draw" | null = null;
  readonly enemies: Enemy[] = [];
  readonly shells: Shell[] = [];
  readonly debris: Debris[] = [];
  readonly crates: Crate[] = [];
  readonly mines: Mine[] = [];
  readonly events: BattleEvent[] = [];
  /** Airstrike bombs still to drop: game time, x, whose they are and their damage. */
  readonly strikes: { at: number; x: number; team: Team; dmg: number }[] = [];
  readonly god: boolean;

  state: BattleState = "pick";
  runLevel = 1;
  xp = 0;
  revivesUsed = 0;
  kills = 0;
  /** Seconds of play (not counting picks and popups). */
  time = 0;
  stars = 0;
  private wonTimer = -1;
  private forcePick: string | null;

  // The local player's hero, under the names the journey code, the HUD and the tests use.
  get hero(): Hero {
    return this.heroes[this.me];
  }
  get player(): Tank {
    return this.heroes[this.me].tank;
  }
  get input(): BattleInput {
    return this.heroes[this.me].input;
  }
  get tankId(): PlayerTankId {
    return this.hero.tankId;
  }
  get boosterId(): BoosterId {
    return this.hero.boosterId;
  }
  get boosterCooldown(): number {
    return this.hero.boosterCooldown;
  }
  get boosterLeft(): number {
    return this.hero.boosterLeft;
  }
  set boosterLeft(v: number) {
    this.hero.boosterLeft = v;
  }
  /** Abilities taken this run. */
  get stacks(): Stacks {
    return this.hero.stacks;
  }
  set stacks(v: Stacks) {
    this.hero.stacks = v;
  }
  /** Picks in the order taken (for analytics and the HUD). */
  get taken(): string[] {
    return this.hero.taken;
  }
  get offer(): CardDef<AbilityCtx>[] | null {
    return this.hero.offer;
  }
  set offer(v: CardDef<AbilityCtx>[] | null) {
    this.hero.offer = v;
  }
  get pendingPicks(): number {
    return this.hero.pendingPicks;
  }
  set pendingPicks(v: number) {
    this.hero.pendingPicks = v;
  }
  /** Second Wind used this level. */
  get secondWindUsed(): boolean {
    return this.hero.secondWindUsed;
  }
  set secondWindUsed(v: boolean) {
    this.hero.secondWindUsed = v;
  }

  constructor(opt: BattleOptions) {
    this.level = opt.level;
    this.rng = new Rng(opt.seed);
    this.god = !!opt.god;
    this.forcePick = opt.pick ?? null;
    this.mode = opt.mode ?? "journey";
    this.puppet = !!opt.puppet;
    this.online = !!opt.online || this.puppet;
    this.duelTarget = opt.duelTarget ?? DUEL_TARGET;
    this.timeLeft = this.mode === "duel" ? (opt.duelTime ?? DUEL_TIME) : 0;
    const list: HeroOpt[] = opt.heroes?.length ? opt.heroes : [{ id: "me", name: "You", tank: opt.tank ?? "rookie" }];
    this.me = Math.max(0, list.findIndex((h) => h.id === (opt.me ?? list[0].id)));

    this.terrain = createTerrain(this.pw, groundPoints(opt.level), { baseY: BASE_Y, smooth: 4, tag: { tag: "ground" } });
    createWall(this.pw, -1, -40, BASE_Y + 10);
    createWall(this.pw, opt.level.length + 1, -40, BASE_Y + 10);

    const seats: Record<Team, number> = { player: 0, enemy: 0 };
    list.forEach((o, index) => {
      const def = PLAYER_TANKS.find((t) => t.id === o.tank) ?? PLAYER_TANKS[0];
      const team: Team = this.mode === "duel" ? (o.team ?? (index % 2 ? "enemy" : "player")) : "player";
      const x = this.baseX(team, seats[team]++);
      // duel: tougher tanks, so a fight is more than two or three shells
      const spec: TankSpec = this.mode === "duel" ? { ...def.spec, hp: Math.round(def.spec.hp * DUEL_HP) } : def.spec;
      const tank = new Tank(this.pw, applyAbilities(spec, {}), team === "player" ? 1 : -1, team, x, this.terrain.yAt(x), null, true);
      tank.shield = START_SHIELD;
      this.heroes.push({
        index, id: o.id, name: o.name, team, tank,
        input: { move: 0, fire: false, booster: false, aim: 0 },
        tankId: def.id, baseSpec: spec, boosterId: def.booster, boosterCooldown: BOOSTERS[def.booster].cooldown, boosterLeft: 0,
        stacks: {}, taken: [], offer: null, offerLeft: 0, pendingPicks: this.mode === "duel" ? 0 : 1, secondWindUsed: false,
        down: false, respawn: -1, wrecks: 0, kills: 0,
        bot: o.bot ? new Bot(true) : null, gone: false,
      });
    });

    for (const le of opt.level.enemies) this.addEnemy(le.kind, le.x, le.hp ?? 1, le.dmg ?? 1);
    for (const mx of opt.level.mines ?? []) this.mines.push({ x: mx, y: this.terrain.yAt(mx), angle: this.terrain.slopeAt(mx), live: true });

    this.pw.onContact<Shell, Tank>("shell", "tank", (e) => this.onShellTank(e.a.ref!, e.b.ref!, e.point));
    this.pw.onContact<Shell>("shell", "ground", (e) => this.onShellGround(e.a.ref!, e.point));
    this.pw.onContact<Shell>("shell", "wall", (e) => this.onShellGround(e.a.ref!, e.point));
    this.pw.onPreSolve((c) => this.preSolve(c));

    if (this.mode === "journey") this.makeOffer();
    else {
      this.state = "play";
      if (this.mode === "coop" && !this.puppet) for (const h of this.heroes) this.makeOffer(h);
    }
  }

  /** Where seat `k` of a team starts and comes back: the left end, or (duel, right team) the right end. */
  private baseX(team: Team, k: number): number {
    return team === "player" ? 6 + k * 3.4 : this.level.length - 6 - k * 3.4;
  }
  heroOf(t: Tank): Hero | null {
    return t.ref ? null : (this.heroes.find((h) => h.tank === t) ?? null);
  }
  /** Tanks a team can hurt: alive, not wrecked. */
  foes(team: Team): Tank[] {
    const out: Tank[] = [];
    if (team === "player") for (const e of this.enemies) if (e.tank.alive) out.push(e.tank);
    for (const h of this.heroes) if (h.team !== team && !h.down) out.push(h.tank);
    return out;
  }
  /** Every tank that can be hit right now. */
  private liveTanks(): Tank[] {
    return [...this.heroes.filter((h) => !h.down).map((h) => h.tank), ...this.enemies.filter((e) => e.tank.alive).map((e) => e.tank)];
  }
  /** Stable name of a tank for the net: h<hero index> or e<enemy index>. */
  keyOf(t: Tank): string {
    const h = this.heroOf(t);
    return h ? "h" + h.index : "e" + this.enemies.findIndex((e) => e.tank === t);
  }
  tankOf(key: string): Tank | null {
    const i = Number(key.slice(1));
    return (key[0] === "h" ? this.heroes[i]?.tank : this.enemies[i]?.tank) ?? null;
  }
  private tell(ev: NetEvent): void {
    if (this.online && !this.puppet) this.net.push(ev);
  }
  /** Takes no damage right now: shield, ?god, or (co-op) choosing a card. */
  private blocked(t: Tank): boolean {
    if (t.shield > 0) return true;
    const h = this.heroOf(t);
    return !!h && ((this.god && h.index === this.me && this.mode === "journey") || (this.mode === "coop" && !!h.offer));
  }

  // ───────────────────────────── setup helpers

  private addEnemy(kind: EnemyKind, x: number, hpMul: number, dmgMul: number): Enemy {
    const def = ENEMIES[kind];
    const lv = this.level;
    // co-op: each extra player makes every enemy tank tougher
    const team = this.mode === "coop" ? 1 + COOP_HP * (this.heroes.length - 1) : 1;
    const spec = { ...def.spec, hp: Math.round(def.spec.hp * lv.hpMul * hpMul * team), dmg: def.spec.dmg * lv.dmgMul * dmgMul, bodyGravity: 1 };
    const en: Enemy = { def, tank: null as unknown as Tank, awake: false, volleys: 0, wiggle: this.rng.range(0, 6), summoned: false, move: 0 };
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

  private makeOffer(h: Hero = this.hero): void {
    const ctx: AbilityCtx = { hpRatio: h.tank.hp / h.tank.maxHp };
    h.offer = offerCards(ABILITIES, h.stacks, this.rng, ctx, 3, h.index === this.me ? this.forcePick : null);
    if (h.index === this.me) this.forcePick = null;
    if (!h.offer.length) {
      h.offer = null;
      h.pendingPicks = 0;
      if (this.mode === "journey") this.state = "play";
      return;
    }
    if (this.mode === "journey") this.state = "pick";
    else {
      h.offerLeft = OFFER_TIME;
      this.tell({ e: "offer", h: h.index, ids: h.offer.map((c) => c.id), n: h.pendingPicks });
    }
  }

  /** Takes card `i` of the current offer (of the local player, or of hero `h`). */
  choose(i: number, h: Hero = this.hero): void {
    if (!h.offer || (this.mode === "journey" && this.state !== "pick")) return;
    if (this.puppet) {
      // ask the referee; the popup closes now and the card arrives as a "pick" event
      if (h.index === this.me) this.toHost.push({ e: "pick", i });
      h.offer = null;
      return;
    }
    const card = h.offer[Math.max(0, Math.min(h.offer.length - 1, i))];
    h.offer = null;
    h.pendingPicks--;
    this.applyCard(card.id, h);
    if (h.pendingPicks > 0) this.makeOffer(h);
    else if (this.mode === "journey") this.state = "play";
  }

  /** Gives an ability directly (console helper pick(name)). */
  applyCard(id: string, h: Hero = this.hero): void {
    takeCard(h.stacks, id);
    h.taken.push(id);
    if (id === "patchup" && !this.puppet) h.tank.hp = Math.min(h.tank.maxHp, h.tank.hp + h.tank.maxHp * 0.5);
    h.tank.setStats(applyAbilities(h.baseSpec, h.stacks));
    if (h.index === this.me) this.events.push({ t: "pick", id });
    this.tell({ e: "pick", h: h.index, id });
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
    for (const h of this.heroes) this.heroStep(h, dt);
    this.dropBombs();
    if (this.mode === "duel" && this.state === "play") {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0 && !this.puppet) {
        const a = this.score.player;
        const b = this.score.enemy;
        this.finishDuel(a > b ? "player" : b > a ? "enemy" : "draw");
      }
    }

    // enemies
    for (const en of this.enemies) if (en.tank.alive) this.think(en, dt);
    for (const t of this.liveTanks()) if (t.burn > 0 && (t.ref || this.mode === "duel")) this.burnStep(t, dt);

    // shells
    for (const s of this.shells) {
      s.age += dt;
      const pos = s.body.getPosition();
      if (s.age > s.life || pos.y > BASE_Y + 30) s.dead = true;
      else if (s.seek > 0) this.steer(s, dt);
    }
    this.sweepShells();

    // crates
    if (!this.puppet)
      for (let i = 0; i < this.crates.length; i++) {
        const c = this.crates[i];
        if (c.taken) continue;
        const cp = c.body.getPosition();
        const h = this.heroes.find((q) => !q.down && Math.hypot(cp.x - q.tank.x, cp.y - q.tank.y) < 2.0);
        if (h) {
          h.tank.hp = Math.min(h.tank.maxHp, h.tank.hp + CRATE_HEAL);
          this.takeCrate(i);
          this.tell({ e: "took", i });
        }
      }
    this.ageDebris(dt);
    if (this.time > MINE_ARM && !this.puppet) this.checkMines();

    // XP picks wait until play is calm (state change happens between steps)
    if (this.mode === "journey" && this.pendingPicks > 0 && this.state === "play" && this.wonTimer < 0) this.makeOffer();
  }

  private takeCrate(i: number): void {
    const c = this.crates[i];
    if (!c || c.taken) return;
    c.taken = true;
    const cp = c.body.getPosition();
    this.events.push({ t: "crate", x: cp.x, y: cp.y });
    this.pw.remove(c.body);
  }

  /** One step of one player tank: timers, the computer's or the player's controls, coming back after a wreck. */
  private heroStep(h: Hero, dt: number): void {
    const p = h.tank;
    const mine = h.index === this.me;
    p.reloadLeft = Math.max(0, p.reloadLeft - dt);
    p.shield = Math.max(0, p.shield - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.kick = Math.max(0, p.kick - dt);
    h.boosterLeft = Math.max(0, h.boosterLeft - dt);
    if (h.down) {
      p.drive(0);
      if (!this.puppet && h.respawn >= 0 && this.state === "play") {
        h.respawn -= dt;
        if (h.respawn <= 0) this.bringBack(h);
      }
      return;
    }
    const inp = h.input;
    if (!this.puppet) {
      if (h.bot && this.state === "play") h.bot.update(this, dt, h);
      if (this.mode === "coop" && h.offer) {
        h.offerLeft -= dt;
        if (h.bot || h.offerLeft <= 0) this.choose(0, h);
      }
    }
    p.drive(this.state === "play" ? inp.move : 0);
    if (inp.aim && (!this.puppet || mine)) p.aim = Math.max(AIM_MIN, Math.min(AIM_MAX, p.aim + Math.sign(inp.aim) * AIM_SPEED * dt));
    // a puppet fires its own player's shots at once (the referee does the same from the controls it is sent);
    // everyone else's shots arrive as "shot" events
    if (inp.fire && p.reloadLeft <= 0 && this.state === "play" && (!this.puppet || mine)) this.fire(p, false);
    if (inp.booster) {
      inp.booster = false;
      if (!this.puppet) this.useBooster(h);
      else if (mine && h.boosterLeft <= 0) this.toHost.push({ e: "boost" });
    }
    if (p.updateFlip(dt, GRAVITY) && mine) this.events.push({ t: "flip", team: "player" });
  }

  // ───────────────────────────── mines

  private checkMines(): void {
    for (const m of this.mines) {
      if (!m.live) continue;
      const mine = !!m.team;
      const tanks = m.team ? this.foes(m.team) : this.liveTanks();
      const hit = tanks.some(
        (t) =>
          t.alive &&
          (t.wheels.some((w) => Math.hypot(w.getPosition().x - m.x, w.getPosition().y - m.y) < t.spec.wheelR + MINE_TRIGGER) ||
            (mine && Math.hypot(t.x - m.x, t.y - m.y) < TOSS_SENSE + t.spec.w * 0.3)),
      );
      if (hit) {
        this.tell({ e: "mine", i: this.mines.indexOf(m) });
        this.blowMine(m);
      }
    }
  }

  /** Sets a mine off: hurts and throws every tank within MINE_RADIUS (shields stop the damage, not the push). */
  blowMine(m: Mine): void {
    if (!m.live) return;
    m.live = false;
    const mine = !!m.team;
    const radius = mine ? TOSS_RADIUS : MINE_RADIUS;
    this.events.push({ t: "mine", x: m.x, y: m.y });
    this.events.push({ t: "boom", x: m.x, y: m.y - 0.3, size: 0.75 });
    const tanks = m.team ? this.foes(m.team) : this.liveTanks();
    for (const t of tanks) {
      if (!t.alive) continue;
      const c = t.hull.getWorldCenter();
      const d = Math.hypot(c.x - m.x, c.y - m.y);
      if (d > radius) continue;
      const k = 1 - d / radius;
      const side = Math.sign(c.x - m.x) || 1;
      t.hull.applyLinearImpulse(new Vec2(side * t.mass * 2.2 * k, -t.mass * 7.5 * k), new Vec2(c.x - side * 0.6, c.y), true);
      if (this.blocked(t)) this.events.push({ t: "blocked", x: c.x, y: c.y });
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
    this.tell({ e: "shot", k: this.keyOf(t), b: big ? 1 : 0, l: lobSpread ? 1 : 0, a: Math.round(t.aim * 1000) / 1000 });
  }

  private makeShell(team: Team, x: number, y: number, vx: number, vy: number, o: ShellOpts): Shell {
    // a duel's right-hand team fires "enemy" shells; in the campaign those are the enemy tanks' shells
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
    if (shell.pierce > 0 || shell.passed.includes(tank) || this.heroOf(tank)?.down) c.setEnabled(false);
  }

  private onShellTank(shell: Shell, tank: Tank, point: { x: number; y: number } | null): void {
    if (shell.dead || !tank.alive || tank.team === shell.team || shell.passed.includes(tank) || this.heroOf(tank)?.down) return;
    const pos = point ?? shell.body.getPosition();
    const blocked = this.blocked(tank);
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
    if (shell.burn > 0 && !this.puppet) {
      // a fresh hit restarts the burn; a stronger shell raises it
      tank.burnDmg = Math.max(tank.burn > 0 ? tank.burnDmg : 0, shell.dmg * shell.burn);
      tank.burn = BURN_TIME;
      if (tank.burnTick <= 0) tank.burnTick = BURN_PULSE;
    }
    if (shell.rebound && !this.puppet) this.reboundFrom(shell, tank, pos.x, pos.y);
    this.damage(tank, shell.dmg, pos.x, pos.y);
    if (shell.splash > 0) this.blast(shell, pos.x, pos.y, tank);
  }

  /** Airstrike bomb burst: hurts every enemy within the splash radius (not `skip`, already hit). */
  private blast(shell: Shell, x: number, y: number, skip: Tank | null): void {
    this.events.push({ t: "boom", x, y, size: 0.6 });
    for (const t of this.foes(shell.team)) {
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
    for (const t of this.foes(shell.team)) {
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
    this.tell({ e: "rebound", x: r2(sx), y: r2(sy), vx: r2((dx / d) * REBOUND_SPEED), vy: r2((dy / d) * REBOUND_SPEED), tm: shell.team, r: r2(Math.max(0.12, shell.r * 0.8)), life: r2((d / REBOUND_SPEED) * 1.6 + 0.3) });
  }

  /** Seeker: turns the shell's velocity toward the nearest enemy ahead of it. */
  private steer(s: Shell, dt: number): void {
    const p = s.body.getPosition();
    const v = s.body.getLinearVelocity();
    const sp = Math.hypot(v.x, v.y);
    if (sp < 1) return;
    let best: Tank | null = null;
    let bd = SEEK_RANGE;
    for (const t of this.foes(s.team)) {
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
    // a puppet decides no damage: hits, health and wrecks come from the referee
    if (!tank.alive || this.puppet) return;
    const h = this.heroOf(tank);
    if (h?.down) return;
    // co-op and duel: nothing counts after the result (a shell still in the air must not change the score)
    if (this.mode !== "journey" && this.state !== "play") return;
    tank.hp -= dmg;
    tank.hitFlash = 0.12;
    // "player" hits are the red numbers on the local player's side of the fight
    const side: Team = this.mode === "duel" ? (tank.team === this.hero.team ? "player" : "enemy") : tank.team;
    this.events.push({ t: "hit", x, y, dmg: Math.round(dmg), team: side });
    this.tell({ e: "hit", x: r2(x), y: r2(y), d: Math.round(dmg), k: this.keyOf(tank) });
    if (tank.ref) {
      const en = tank.ref as Enemy;
      en.awake = true;
    }
    if (tank.hp <= 0) {
      tank.hp = 0;
      if (h && tank.spec.secondWind && !h.secondWindUsed) {
        // Second Wind: back at once at half health with a short shield; no repair used
        h.secondWindUsed = true;
        tank.hp = Math.round(tank.maxHp * 0.5);
        tank.shield = SECOND_WIND_SHIELD;
        if (h.index === this.me) this.events.push({ t: "secondwind" });
        this.events.push({ t: "boom", x: tank.x, y: tank.y, size: 0.5 });
        this.tell({ e: "wind", h: h.index });
        return;
      }
      if (h) this.heroDown(h);
      else this.killEnemy(tank.ref as Enemy);
    }
  }

  // ───────────────────────────── enemies

  private think(en: Enemy, dt: number): void {
    const t = en.tank;
    t.reloadLeft = Math.max(0, t.reloadLeft - dt);
    t.hitFlash = Math.max(0, t.hitFlash - dt);
    t.kick = Math.max(0, t.kick - dt);
    t.updateFlip(dt, GRAVITY);
    if (this.puppet) {
      // the referee's game thinks for the enemies; here they only keep driving as last reported
      t.drive(en.awake ? en.move : 0);
      t.shield = Math.max(0, t.shield - dt);
      return;
    }
    // the nearest player tank still driving (the campaign has one)
    let p: Tank | null = null;
    for (const h of this.heroes) if (!h.down && (!p || Math.abs(h.tank.x - t.x) < Math.abs(p.x - t.x))) p = h.tank;
    if (!p) p = this.player;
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
    en.move = move;
    t.drive(move);

    // boss: Magma King calls two Dashers once at half health
    if (en.def.kind === "boss_magma" && !en.summoned && t.hp < t.maxHp * 0.5) {
      en.summoned = true;
      this.summon(t.x);
    }
    // boss: Iron Warden raises a shield once at half health; in the last level it also calls two Dashers
    if (en.def.kind === "boss_warden" && !en.summoned && t.hp < t.maxHp * 0.5) {
      en.summoned = true;
      t.shield = WARDEN_SHIELD;
      this.events.push({ t: "wardenshield" });
      this.tell({ e: "wshield" });
      if (this.level.n === LEVEL_COUNT) this.summon(t.x);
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

  /** Two Dashers arrive behind a boss. */
  private summon(x: number): void {
    const xs = [Math.min(this.level.length - 4, x + 10), Math.min(this.level.length - 3, x + 14)];
    for (const sx of xs) this.addEnemy("dasher", sx, 1, 1).awake = true;
    this.events.push({ t: "summon" });
    this.tell({ e: "summon", xs });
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
    this.tell({ e: "shot", k: this.keyOf(t), r: 1, a: Math.round(t.aim * 1000) / 1000 });
  }

  private killEnemy(en: Enemy): void {
    const t = en.tank;
    if (!t.alive) return;
    const x = t.x;
    const y = t.y;
    this.kills++;
    this.events.push({ t: "kill", kind: en.def.kind, x, y, boss: !!en.def.boss });
    this.events.push({ t: "boom", x, y, size: en.def.boss ? 1.4 : 0.7 });
    this.spawnDebris(t);
    t.destroy();
    if (this.puppet) return;
    this.tell({ e: "kill", i: this.enemies.indexOf(en) });
    if (!en.def.boss && this.rng.chance(CRATE_CHANCE)) {
      this.spawnCrate(x, y - 0.5);
      this.tell({ e: "crate", x: r2(x), y: r2(y - 0.5) });
    }
    // Scrap Repair
    for (const h of this.heroes) {
      const p = h.tank;
      const scrap = p.spec.scrap ?? 0;
      if (scrap > 0 && !h.down && p.hp > 0 && p.hp < p.maxHp && this.state === "play") {
        const n = Math.min(scrap, p.maxHp - p.hp);
        p.hp += n;
        this.events.push({ t: "heal", x: p.x, y: p.y - 1.5, n: Math.round(n) });
        this.tell({ e: "heal", x: r2(p.x), y: r2(p.y - 1.5), n: Math.round(n) });
      }
    }
    this.gainXp(en.def.xp);
    if (this.enemiesLeft === 0) this.wonTimer = 1.2;
  }

  private gainXp(n: number): void {
    this.xp += n;
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.runLevel++;
      for (const h of this.heroes) {
        h.pendingPicks++;
        // co-op: the card offer opens at once, the fight goes on
        if (this.mode === "coop" && !h.offer) this.makeOffer(h);
      }
      this.events.push({ t: "levelup", runLevel: this.runLevel });
      this.tell({ e: "lvl", n: this.runLevel });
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

  useBooster(h: Hero = this.hero): boolean {
    if (h.boosterLeft > 0 || this.state !== "play" || h.down) return false;
    if (this.puppet) {
      if (h.index === this.me) this.toHost.push({ e: "boost" });
      return false;
    }
    const p = h.tank;
    let xs: number[] = [];
    switch (h.boosterId) {
      case "repair":
        p.hp = Math.min(p.maxHp, p.hp + 35);
        break;
      case "shield":
        p.shield = Math.max(p.shield, 4);
        break;
      case "mine":
        xs = this.tossMines(h);
        break;
      case "airstrike":
        xs = this.callStrike(h);
        break;
    }
    h.boosterLeft = h.boosterCooldown;
    if (h.index === this.me) this.events.push({ t: "booster", id: h.boosterId });
    this.tell({ e: "boost", h: h.index, id: h.boosterId, xs: xs.map(r2), d: r2(p.spec.dmg) });
    return true;
  }

  /** Mine Toss: 3 mines on the ground ahead of the tank that only enemies set off. */
  private tossMines(h: Hero): number[] {
    const p = h.tank;
    const xs: number[] = [];
    for (const ahead of TOSS_AT) {
      const x = Math.max(2, Math.min(this.level.length - 2, p.x + p.dir * ahead));
      if (this.mines.some((m) => m.live && Math.abs(m.x - x) < 1.5)) continue;
      xs.push(x);
    }
    this.layMines(xs, h.team, p.spec.dmg * TOSS_DMG);
    return xs;
  }
  private layMines(xs: number[], team: Team, dmg: number): void {
    for (const x of xs) this.mines.push({ x, y: this.terrain.yAt(x), angle: this.terrain.slopeAt(x), live: true, team, dmg });
    const mine = this.mines.filter((m) => m.live && m.team === team);
    for (let i = 0; i < mine.length - TOSS_MAX; i++) mine[i].live = false;
  }

  /** Airstrike: bombs fall around the nearest enemy ahead (or 15 m ahead when none is near). */
  private callStrike(h: Hero): number[] {
    const p = h.tank;
    let tx = Math.max(3, Math.min(this.level.length - 3, p.x + p.dir * 15));
    let bd = STRIKE_RANGE;
    for (const t of this.foes(h.team)) {
      const d = (t.x - p.x) * p.dir;
      if (t.alive && d > -2 && d < bd) {
        bd = d;
        tx = t.x;
      }
    }
    this.planStrike(tx, h.team, p.spec.dmg);
    return [tx];
  }
  private planStrike(tx: number, team: Team, dmg: number): void {
    STRIKE_AT.forEach((dx, i) => this.strikes.push({ at: this.time + 0.35 + i * STRIKE_GAP, x: Math.max(1, Math.min(this.level.length - 1, tx + dx)), team, dmg }));
  }

  private dropBombs(): void {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const st = this.strikes[i];
      if (st.at > this.time) continue;
      this.strikes.splice(i, 1);
      const y = this.terrain.yAt(st.x) - STRIKE_HEIGHT;
      this.makeShell(st.team, st.x, y, 0.4, 9, {
        dmg: st.dmg * BOMB_DMG,
        r: 0.24,
        big: true,
        gravity: 1,
        splash: BOMB_SPLASH,
        splashDmg: st.dmg * BOMB_SPLASH_DMG,
        bomb: true,
      });
    }
  }

  /** A player tank is destroyed: the campaign's revive popup, or a wreck that comes back (co-op, duel). */
  private heroDown(h: Hero): void {
    if (this.mode === "journey") {
      this.playerDown();
      return;
    }
    const by: Team = h.team === "player" ? "enemy" : "player";
    this.wreck(h, by);
    this.tell({ e: "down", h: h.index, by });
    if (this.mode === "duel") {
      this.score[by]++;
      h.respawn = DUEL_RESPAWN;
      if (this.score[by] >= this.duelTarget) this.finishDuel(by);
    } else if (this.heroes.every((q) => q.down)) {
      for (const q of this.heroes) q.respawn = -1;
      this.state = "lost";
      this.events.push({ t: "lost" });
      this.tell({ e: "end", s: "lost" });
    } else h.respawn = COOP_RESPAWN;
  }
  private wreck(h: Hero, by: Team): void {
    if (h.down) return;
    h.down = true;
    h.wrecks++;
    h.offer = null;
    h.input.move = 0;
    h.input.fire = false;
    h.input.aim = 0;
    h.tank.hp = 0;
    h.tank.burn = 0;
    if (h.index === this.me) this.events.push({ t: "down" });
    this.events.push({ t: "wreck", hero: h.index, by });
    this.events.push({ t: "boom", x: h.tank.x, y: h.tank.y, size: 0.8 });
  }
  /** The wreck is whole again: at its own end (duel) or a little behind where it fell (co-op). */
  private bringBack(h: Hero, at?: number): void {
    const p = h.tank;
    let x = at ?? (this.mode === "duel" ? this.baseX(h.team, this.heroes.filter((q) => q.team === h.team).indexOf(h)) : Math.max(3, p.x - 2));
    x = Math.max(2, Math.min(this.level.length - 2, x));
    h.down = false;
    h.respawn = -1;
    p.hp = this.mode === "duel" ? p.maxHp : Math.round(p.maxHp * 0.6);
    p.shield = RESPAWN_SHIELD;
    p.aim = 0;
    p.resetAt(x, this.terrain.yAt(x));
    this.events.push({ t: "back", hero: h.index });
    if (h.index === this.me) this.events.push({ t: "revive" });
    this.tell({ e: "up", h: h.index, x: r2(x) });
    if (this.mode === "coop" && !this.puppet && h.pendingPicks > 0 && !h.offer) this.makeOffer(h);
  }
  private finishDuel(winner: Team | "draw"): void {
    if (this.winner) return;
    this.winner = winner;
    this.state = winner === this.hero.team ? "won" : "lost";
    for (const h of this.heroes) {
      h.respawn = -1;
      h.input.move = 0;
      h.input.fire = false;
    }
    this.events.push({ t: "over", winner });
    this.events.push(this.state === "won" ? { t: "won", stars: 0 } : { t: "lost" });
    this.tell({ e: "end", w: winner });
  }

  /** The player behind a hero left the room: the computer drives it from now on. */
  setGone(id: string): void {
    const h = this.heroes.find((q) => q.id === id);
    if (!h || h.gone) return;
    h.gone = true;
    if (!h.bot) h.bot = new Bot(true);
    h.input.aim = 0;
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
    for (const h of this.heroes) {
      h.offer = null;
      h.pendingPicks = 0;
    }
    this.events.push({ t: "won", stars: this.stars });
    this.tell({ e: "end", s: "won" });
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

  // ───────────────────────────── online: what the referee sends, what a puppet does with it

  /**
   * The moving things right now. One row per player tank and per awake enemy tank:
   * [key, x, y, angle, vx, vy, spin, aim, health, shield, drive, flags (1 wrecked, 2 fire held), booster wait].
   */
  snap(): Snap {
    const k: (string | number)[][] = [];
    const row = (t: Tank, key: string, move: number, flags: number, boost: number) => {
      const v = t.hull.getLinearVelocity();
      k.push([key, r2(t.x), r2(t.y), r3(t.angle), r2(v.x), r2(v.y), r2(t.hull.getAngularVelocity()), r3(t.aim), Math.round(t.hp * 10) / 10, r2(t.shield), move, flags, r2(boost)]);
    };
    for (const h of this.heroes) row(h.tank, "h" + h.index, h.input.move, (h.down ? 1 : 0) | (h.input.fire ? 2 : 0), h.boosterLeft);
    this.enemies.forEach((en, i) => {
      if (en.tank.alive && en.awake) row(en.tank, "e" + i, en.move, 0, 0);
    });
    return { c: r2(this.time), x: this.xp, r: this.runLevel, s: [this.score.player, this.score.enemy], l: r2(this.timeLeft), k };
  }

  /** Puppet: takes the referee's state. Its own tank is only pulled gently (it is ahead of the referee's news). */
  applySnap(s: Snap): void {
    if (!this.puppet) return;
    this.xp = s.x;
    this.runLevel = s.r;
    this.score.player = s.s[0];
    this.score.enemy = s.s[1];
    if (Math.abs(this.timeLeft - s.l) > 0.5) this.timeLeft = s.l;
    for (const r of s.k) {
      const key = r[0] as string;
      const t = this.tankOf(key);
      if (!t || !t.alive) continue;
      const n = r as number[];
      const mine = key === "h" + this.me;
      t.hp = n[8];
      t.shield = n[9];
      if (key[0] === "h") {
        const h = this.heroes[Number(key.slice(1))];
        h.boosterLeft = n[12];
        if (!mine) {
          h.input.move = n[10];
          h.input.fire = !!(n[11] & 2);
          t.aim = n[7];
        }
      } else {
        const en = this.enemies[Number(key.slice(1))];
        en.awake = true;
        en.move = n[10];
        t.aim = n[7];
      }
      if (mine) t.nudge(n[1], n[2], n[3], n[4], n[5], n[6], 0.08, 3);
      else t.nudge(n[1], n[2], n[3], n[4], n[5], n[6], 0.35, 1.5);
    }
  }

  /** Puppet: one thing the referee's game decided. */
  applyNet(ev: NetEvent): void {
    if (!this.puppet) return;
    const hero = (i: unknown) => this.heroes[i as number];
    switch (ev.e) {
      case "shot": {
        const t = this.tankOf(ev.k as string);
        // the local player's own shots were fired here already
        if (!t || !t.alive || ev.k === "h" + this.me) break;
        t.aim = ev.a as number;
        if (ev.r) this.railShot(t);
        else this.fire(t, !!ev.b, !!ev.l);
        break;
      }
      case "rebound": {
        const s = this.makeShell(ev.tm as Team, ev.x as number, ev.y as number, ev.vx as number, ev.vy as number, { dmg: 0, r: ev.r as number, big: false, gravity: 0, life: ev.life as number });
        for (const t of this.liveTanks()) if (Math.hypot(t.x - s.body.getPosition().x, t.y - s.body.getPosition().y) < 2.5) s.passed.push(t);
        this.events.push({ t: "rebound", x: ev.x as number, y: ev.y as number });
        break;
      }
      case "hit": {
        const t = this.tankOf(ev.k as string);
        if (t) t.hitFlash = 0.12;
        const side: Team = this.mode === "duel" ? (t && t.team === this.hero.team ? "player" : "enemy") : (t?.team ?? "enemy");
        this.events.push({ t: "hit", x: ev.x as number, y: ev.y as number, dmg: ev.d as number, team: side });
        break;
      }
      case "kill": {
        const en = this.enemies[ev.i as number];
        if (en) this.killEnemy(en);
        break;
      }
      case "crate":
        this.spawnCrate(ev.x as number, ev.y as number);
        break;
      case "took":
        this.takeCrate(ev.i as number);
        break;
      case "mine": {
        const m = this.mines[ev.i as number];
        if (m) this.blowMine(m);
        break;
      }
      case "lvl":
        this.runLevel = ev.n as number;
        this.events.push({ t: "levelup", runLevel: this.runLevel });
        break;
      case "offer": {
        const h = hero(ev.h);
        if (!h) break;
        h.pendingPicks = ev.n as number;
        h.offer = (ev.ids as string[]).map((id) => ABILITIES.find((a) => a.id === id)!).filter(Boolean);
        h.offerLeft = OFFER_TIME;
        break;
      }
      case "pick": {
        const h = hero(ev.h);
        if (!h) break;
        h.offer = null;
        h.pendingPicks = Math.max(0, h.pendingPicks - 1);
        this.applyCard(ev.id as string, h);
        break;
      }
      case "boost": {
        const h = hero(ev.h);
        if (!h) break;
        h.boosterLeft = h.boosterCooldown;
        if (ev.id === "mine") this.layMines(ev.xs as number[], h.team, ev.d as number);
        if (ev.id === "airstrike") this.planStrike((ev.xs as number[])[0], h.team, ev.d as number);
        if (h.index === this.me) this.events.push({ t: "booster", id: ev.id as string });
        break;
      }
      case "summon":
        for (const x of ev.xs as number[]) this.addEnemy("dasher", x, 1, 1).awake = true;
        this.events.push({ t: "summon" });
        break;
      case "wshield":
        this.events.push({ t: "wardenshield" });
        break;
      case "wind": {
        const h = hero(ev.h);
        if (!h) break;
        h.secondWindUsed = true;
        if (h.index === this.me) this.events.push({ t: "secondwind" });
        this.events.push({ t: "boom", x: h.tank.x, y: h.tank.y, size: 0.5 });
        break;
      }
      case "heal":
        this.events.push({ t: "heal", x: ev.x as number, y: ev.y as number, n: ev.n as number });
        break;
      case "down": {
        const h = hero(ev.h);
        if (h) this.wreck(h, ev.by as Team);
        break;
      }
      case "up": {
        const h = hero(ev.h);
        if (h) this.bringBack(h, ev.x as number);
        break;
      }
      case "end":
        if (this.state !== "play") break;
        if (ev.w) {
          this.winner = ev.w as Team | "draw";
          this.state = this.winner === this.hero.team ? "won" : "lost";
          this.events.push({ t: "over", winner: this.winner });
          this.events.push(this.state === "won" ? { t: "won", stars: 0 } : { t: "lost" });
        } else {
          this.state = ev.s as BattleState;
          this.events.push(this.state === "won" ? { t: "won", stars: 0 } : { t: "lost" });
        }
        for (const h of this.heroes) h.offer = null;
        break;
    }
  }

  /**
   * This game is the referee from now on (the host left): wrecks get their timers, waiting card offers open,
   * and the computer keeps driving for players who left.
   */
  promote(): void {
    if (!this.puppet) return;
    this.puppet = false;
    for (const h of this.heroes) {
      if (h.down && this.state === "play") h.respawn = this.mode === "duel" ? DUEL_RESPAWN : COOP_RESPAWN;
      if (this.mode === "coop" && !h.down && h.pendingPicks > 0 && !h.offer) this.makeOffer(h);
      else if (h.offer) h.offerLeft = OFFER_TIME;
    }
    if (this.mode === "coop" && this.state === "play") {
      if (this.heroes.every((q) => q.down)) {
        this.state = "lost";
        this.events.push({ t: "lost" });
        this.tell({ e: "end", s: "lost" });
      } else if (this.enemiesLeft === 0 && this.wonTimer < 0) this.wonTimer = 1.2;
    }
  }

  /** Referee: a puppet's request (a card pick, a booster press) for the hero of player `id`. */
  request(id: string, ev: NetEvent): void {
    const h = this.heroes.find((q) => q.id === id);
    if (!h || this.puppet || h.gone) return;
    if (ev.e === "pick") this.choose(ev.i as number, h);
    else if (ev.e === "boost") this.useBooster(h);
  }

  /** Referee: the controls a player's game sent for their hero. */
  setInput(id: string, move: number, fire: boolean, aim: number, tankAim: number): void {
    const h = this.heroes.find((q) => q.id === id);
    if (!h || this.puppet || h.gone || h.bot) return;
    h.input.move = Math.max(-1, Math.min(1, Math.sign(move)));
    h.input.fire = !!fire;
    h.input.aim = Math.sign(aim);
    // the barrel is the player's own: take its angle as they see it (within the limits)
    if (Number.isFinite(tankAim)) h.tank.aim = Math.max(AIM_MIN, Math.min(AIM_MAX, tankAim));
  }

  /** Removes everything from the physics world. */
  dispose(): void {
    this.pw.clear();
  }
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
