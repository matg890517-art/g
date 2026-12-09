/**
 * Inkfist simulation: everything that decides what happens in a stage.
 * No Phaser here, so `npm test` can play stages headless. Physics: Planck.js, metres, y up.
 */
import * as pl from "planck";
import { Rng } from "./rng";
import { ABILITIES, ATTACKS, ENEMIES, HERO, PROPS, STAGES, TALENTS, WEAPONS, type AbilityDef, type AttackDef, type EnemyDef, type PropDef, type StageDef, type TalentLevels, type WeaponType } from "./data";
import { ATTACK_POSE, POSE, copyPose, HERO_ARM_SCALE, joints, unstretched, type Pose } from "./pose";
import { Blender, CLIPS, STRIDE, airPhase, attackTime, locoPose, runWeight, sampleClip, sampleMove, type AnimFace } from "./anim";

export const DT = 1 / 60;
const GRAVITY = -26;
const CAT_GROUND = 1, CAT_FIGHTER = 2, CAT_PROP = 4, CAT_RAG = 8, CAT_WALL = 16;
const HALF_H = 0.86;
const HALF_W = 0.26;

/** attack: punch (J / click / ✊) or the held weapon; kick: kick (K / 🦶), a dive kick in the air. */
export interface Input { left: boolean; right: boolean; up: boolean; down: boolean; attack: boolean; kick: boolean; grab: boolean }
export const NO_INPUT: Input = { left: false, right: false, up: false, down: false, attack: false, kick: false, grab: false };
/** Every button held: set after a popup so a press that closed it doesn't also act in the game. */
const ALL_HELD: Input = { ...NO_INPUT, attack: true, kick: true, grab: true, up: true };

export type FState = "idle" | "run" | "air" | "attack" | "hurt" | "down" | "getup" | "dead" | "draw" | "slam" | "toss";
export type Team = "hero" | "enemy";

export interface RagPart { body: pl.Body; hl: number; r: number; head: boolean }
export interface Ragdoll { parts: RagPart[]; torso: pl.Body }

export interface ActiveAttack { def: AttackDef; t: number; dur: number; hitDone: boolean; kind: string; hits: Set<number> }

export interface Fighter {
  id: number;
  team: Team;
  kind: string; // "hero" or enemy type
  def: EnemyDef | null;
  body: pl.Body;
  scale: number;
  hpMax: number;
  hp: number;
  atk: number;
  facing: number;
  state: FState;
  stateT: number;
  attack: ActiveAttack | null;
  comboStep: number;
  /** Which chain comboStep counts (punch, kick, sword…): switching chains starts the new one from its first move. */
  comboKind: string;
  sinceAttack: number;
  attackBuffer: number;
  /** The buffered press was K (kick), not J (punch). */
  bufKick: boolean;
  stun: number;
  invuln: number;
  held: Prop | null;
  weapon: WeaponType | null;
  grounded: boolean;
  ragdoll: Ragdoll | null;
  downT: number;
  deadT: number;
  pose: Pose;
  runPhase: number; // walk / run cycle, 0–1
  // animation (look only)
  blend: Blender;
  animAttack: ActiveAttack | null;
  animT: number;
  animFace: AnimFace | undefined;
  landT: number;
  alive: boolean;
  removed: boolean;
  cooldown: number;
  aiT: number;
  slamCd: number;
  slamPhase: number;
  wasAir: boolean;
  summoned: number;
  flash: number;
  waveIndex: number;
  dropT: number; // falling through one-way platforms
  act: { id: string; t: number } | null; // a one-off move over standing / moving: pick up, throw, block (look only)
  hurtZone: "high" | "mid" | "low";
  jumpCd: number;
  // toss finisher
  tossT: number;
  tossTarget: Fighter | null;
  heldBy: Fighter | null;
  flyT: number;
  flyHits: Set<number>;
  flyAtk: number;
}

export interface Prop {
  id: number;
  type: string;
  def: PropDef;
  body: pl.Body;
  hitsLeft: number;
  held: boolean;
  flying: boolean;
  flyTeam: Team | null;
  flyAtk: number;
  flyMul: number;
  flyHits: Set<number>;
  broken: boolean;
}

/** px: where the arrow was a step ago (hits are checked along the whole stretch it covered; a new arrow's starts at the archer's chest). */
export interface Arrow { x: number; y: number; vx: number; vy: number; g: number; team: Team; dmg: number; push: number[]; stuck: number; dead: boolean; px: number }
export interface Pickup { kind: "coin" | "kit"; x: number; y: number; vx: number; vy: number; t: number; value: number; done: boolean; rest: boolean }

export type SimEvent =
  /** sx, sy: where the blow landed (on the attacker's side, at the zone's height); dir: the way it was going. */
  | { t: "hit"; x: number; y: number; amount: number; team: Team; blocked: boolean; big: boolean; sx: number; sy: number; dir: number; kind: string; id: number }
  | { t: "swing"; x: number; y: number; kind: string }
  | { t: "break"; x: number; y: number; type: string }
  | { t: "coin"; x: number; y: number }
  | { t: "kit"; x: number; y: number; amount: number }
  | { t: "levelup" }
  | { t: "death"; x: number; y: number; team: Team; boss: boolean; id: number }
  | { t: "shoot"; x: number; y: number; team: Team }
  | { t: "throw"; x: number; y: number }
  | { t: "grab"; x: number; y: number; type: string }
  | { t: "slam"; x: number; y: number }
  | { t: "summon"; x: number; y: number }
  | { t: "wave"; index: number; lock: boolean }
  | { t: "unlock" }
  | { t: "portal" }
  | { t: "revive"; x: number; y: number }
  | { t: "jump"; x: number; y: number }
  | { t: "land"; x: number; y: number; big: boolean }
  | { t: "lift"; x: number; y: number }
  | { t: "toss"; x: number; y: number }
  | { t: "drop" };

export type Status = "play" | "cards" | "dying" | "dead" | "won" | "lost";

/** gear: what the worn gear adds (before the Fine Craft talent). */
export interface SimOptions { seed?: number; god?: boolean; talents?: TalentLevels; gear?: { hp: number; atk: number } }

interface Lock { wave: number; left: pl.Body; right: pl.Body; lx: number; rx: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

export class Sim {
  readonly stage: StageDef;
  readonly stageIndex: number;
  readonly rng: Rng;
  readonly world: pl.World;
  readonly god: boolean;
  time = 0;
  frame = 0;
  status: Status = "play";
  hero!: Fighter;
  fighters: Fighter[] = [];
  props: Prop[] = [];
  arrows: Arrow[] = [];
  pickups: Pickup[] = [];
  events: SimEvent[] = [];
  waveFired: boolean[] = [];
  waveCleared: boolean[] = [];
  locks: Lock[] = [];
  portalOpen = false;
  portalX: number;
  // run results
  xp = 0;
  level = 1;
  pendingLevels = 0;
  cards: AbilityDef[] = [];
  abilities: Record<string, number> = {};
  runCoins = 0;
  kills = 0;
  damageDealt = 0;
  damageTaken = 0;
  revivesUsed = 0;
  dyingT = 0;
  bossId = -1;
  /** An enemy is close to the hero (hero takes a fighting stance). */
  heroNear = false;
  /** Talent levels this run started with (bought in the menu). */
  readonly talents: TalentLevels;
  /** Kit healing multiplier and block chance from talents. */
  kitMul = 1;
  talentBlock = 0;
  /** Share of max health healed a second out of a fight (Calm Breath). */
  regen = 0;
  /** What the worn gear adds this run (after Fine Craft). */
  readonly gear: { hp: number; atk: number };
  /** The weapon the run started with (Weapon Rack), if any. */
  startWeapon: WeaponType | null = null;

  private nextId = 1;
  private prevInput: Input = { ...NO_INPUT };
  private queue: (() => void)[] = [];
  private ragGroup = 0;

  constructor(stageIndex: number, opts: SimOptions = {}) {
    this.stageIndex = stageIndex;
    this.stage = STAGES[stageIndex];
    this.rng = new Rng(opts.seed ?? 1);
    this.god = !!opts.god;
    this.world = new pl.World({ gravity: { x: 0, y: GRAVITY } });
    this.portalX = this.stage.length - 3;
    this.buildTerrain();
    this.hero = this.makeFighter("hero", 2, null);
    this.talents = { ...(opts.talents ?? {}) };
    this.gear = { hp: Math.max(0, opts.gear?.hp ?? 0), atk: Math.max(0, opts.gear?.atk ?? 0) };
    this.applyTalents();
    for (const p of this.stage.props) this.makeProp(p.type, p.x, (p.y ?? this.groundAt(p.x)) + PROPS[p.type].h / 2 + 0.01);
    // Weapon Rack: a chance to start holding a weapon (rolled only when the talent is bought, so other runs keep their seeds)
    const rack = this.talentLevel("stash");
    if (rack > 0 && this.rng.chance(rack)) {
      this.startWeapon = this.rng.pick(WEAPONS);
      this.hero.weapon = this.startWeapon;
    }
    this.waveFired = this.stage.waves.map(() => false);
    this.waveCleared = this.stage.waves.map(() => false);
    this.world.on("pre-solve", (c) => this.preSolve(c));
    this.world.on("begin-contact", (c) => this.beginContact(c));
  }

  // ---------------------------------------------------------------- setup

  /** A talent's total effect: its level (clamped to its max) × its value per level. */
  talentLevel(id: string): number {
    const t = TALENTS.find((x) => x.id === id);
    if (!t) return 0;
    const n = Math.floor(Number((this.talents as Record<string, number>)[id]) || 0);
    return Math.max(0, Math.min(t.costs.length, n)) * t.value;
  }

  /**
   * Talents and gear: base health and damage (Long Training), plus the gear (Fine Craft makes it stronger),
   * then Sturdy Paper / Heavy Ink on the total; stronger kits, block chance, healing out of a fight.
   */
  private applyTalents() {
    const lv = (id: string) => this.talentLevel(id);
    const h = this.hero;
    const base = 1 + lv("stature"), craft = 1 + lv("stuff");
    h.hpMax = Math.round((HERO.hp * base + this.gear.hp * craft) * (1 + lv("health")));
    h.hp = h.hpMax;
    h.atk = (HERO.atk * base + this.gear.atk * craft) * (1 + lv("power"));
    this.kitMul = 1 + lv("healing");
    this.talentBlock = lv("block");
    this.regen = lv("recovery");
  }

  private buildTerrain() {
    const ground = this.world.createBody({ type: "static" });
    ground.createFixture({ shape: new pl.Edge({ x: -5, y: 0 }, { x: this.stage.length + 5, y: 0 }), friction: 0.8, filterCategoryBits: CAT_GROUND });
    ground.createFixture({ shape: new pl.Box(0.5, 20, { x: -0.5, y: 20 }, 0), filterCategoryBits: CAT_GROUND });
    ground.createFixture({ shape: new pl.Box(0.5, 20, { x: this.stage.length + 0.5, y: 20 }, 0), filterCategoryBits: CAT_GROUND });
    for (const s of this.stage.steps) {
      ground.createFixture({ shape: new pl.Box(s.w / 2, s.h / 2, { x: s.x + s.w / 2, y: s.h / 2 }, 0), friction: 0.8, filterCategoryBits: CAT_GROUND });
    }
    // one-way platforms: jump up through them, stand on them, S + jump drops down
    for (const pf of this.stage.platforms ?? []) {
      const b = this.world.createBody({ type: "static" });
      b.createFixture({ shape: new pl.Box(pf.w / 2, 0.1, { x: pf.x + pf.w / 2, y: pf.y - 0.1 }, 0), friction: 0.8, filterCategoryBits: CAT_GROUND });
      b.setUserData({ plat: { top: pf.y } });
    }
  }

  private platOf(fx: pl.Fixture): { top: number } | null {
    return (fx.getBody().getUserData() as any)?.plat ?? null;
  }

  /** Top of the floor, step or platform under (x, y). */
  surfaceBelow(x: number, y: number): number {
    let best = this.groundAt(x);
    for (const pf of this.stage.platforms ?? []) if (x >= pf.x - 0.1 && x <= pf.x + pf.w + 0.1 && pf.y <= y + 0.3 && pf.y > best) best = pf.y;
    return best;
  }

  /** True if the fighter stands on a one-way platform. */
  onPlatform(f: Fighter): boolean {
    if (!f.grounded) return false;
    const fp = this.feet(f);
    return (this.stage.platforms ?? []).some((pf) => fp.x >= pf.x - 0.3 && fp.x <= pf.x + pf.w + 0.3 && Math.abs(fp.y - pf.y) < 0.2);
  }

  /** Is there floor just ahead (so a fighter on a platform doesn't walk off)? */
  groundAhead(f: Fighter, dir: number): boolean {
    const fp = this.feet(f);
    let hit = false;
    const x = fp.x + dir * (HALF_W * f.scale + 0.35);
    this.world.rayCast({ x, y: fp.y + 0.15 }, { x, y: fp.y - 0.4 }, (fx) => {
      if (fx.getFilterCategoryBits() & CAT_GROUND) { hit = true; return 0; }
      return -1;
    });
    return hit;
  }

  /** Height of the floor at x (top of the highest step covering x). */
  groundAt(x: number): number {
    let h = 0;
    for (const s of this.stage.steps) if (x >= s.x - 0.05 && x <= s.x + s.w + 0.05) h = Math.max(h, s.h);
    return h;
  }

  private makeFighter(kind: string, x: number, def: EnemyDef | null, waveIndex = -1, atY?: number): Fighter {
    const s = def ? def.scale : 1;
    const y = atY ?? this.groundAt(x);
    const body = this.world.createBody({ type: "dynamic", position: { x, y: y + HALF_H * s + 0.02 }, fixedRotation: true });
    const hw = HALF_W * s, hh = HALF_H * s, b = 0.12 * s;
    body.createFixture({
      shape: new pl.Polygon([
        { x: -hw, y: -hh + b }, { x: -hw + b, y: -hh }, { x: hw - b, y: -hh }, { x: hw, y: -hh + b }, { x: hw, y: hh }, { x: -hw, y: hh },
      ]),
      density: 3, friction: 0, filterCategoryBits: CAT_FIGHTER, filterMaskBits: CAT_GROUND | CAT_PROP | CAT_WALL,
    });
    const hpMax = def ? def.hp : HERO.hp;
    const f: Fighter = {
      id: this.nextId++, team: def ? "enemy" : "hero", kind, def, body, scale: s, hpMax, hp: hpMax, atk: def ? def.atk : HERO.atk,
      facing: def ? -1 : 1, state: "idle", stateT: 0, attack: null, comboStep: 0, comboKind: "", sinceAttack: 99, attackBuffer: 0, bufKick: false, stun: 0, invuln: 0,
      held: null, weapon: null, grounded: false, ragdoll: null, downT: 0, deadT: 0, pose: copyPose(POSE.idle), runPhase: 0,
      blend: new Blender(), animAttack: null, animT: 0, animFace: undefined, landT: 0,
      alive: true, removed: false, cooldown: def ? this.rng.range(0.4, 1.0) : 0, aiT: 0, slamCd: 3, slamPhase: 0, wasAir: false,
      summoned: 0, flash: 0, waveIndex, dropT: 0, act: null, hurtZone: "mid", jumpCd: 0,
      tossT: 0, tossTarget: null, heldBy: null, flyT: 0, flyHits: new Set(), flyAtk: 0,
    };
    body.setUserData({ fighter: f });
    this.fighters.push(f);
    return f;
  }

  private makeProp(type: string, x: number, y: number): Prop {
    const def = PROPS[type];
    const body = this.world.createBody({ type: "dynamic", position: { x, y }, angularDamping: 0.6, linearDamping: 0.05 });
    body.createFixture({
      shape: new pl.Box(def.w / 2, def.h / 2), density: def.density, friction: 0.7, restitution: 0.15,
      filterCategoryBits: CAT_PROP, filterMaskBits: CAT_GROUND | CAT_FIGHTER | CAT_PROP | CAT_RAG | CAT_WALL,
    });
    const p: Prop = { id: this.nextId++, type, def, body, hitsLeft: def.hits, held: false, flying: false, flyTeam: null, flyAtk: 0, flyMul: 1, flyHits: new Set(), broken: false };
    body.setUserData({ prop: p });
    this.props.push(p);
    return p;
  }

  // ---------------------------------------------------------------- helpers

  feet(f: Fighter): { x: number; y: number } {
    if (f.ragdoll) {
      const t = f.ragdoll.torso.getPosition();
      return { x: t.x, y: t.y - 0.5 };
    }
    const p = f.body.getPosition();
    return { x: p.x, y: p.y - HALF_H * f.scale };
  }

  stacks(id: string): number {
    return this.abilities[id] ?? 0;
  }

  private checkGrounded(f: Fighter): boolean {
    const p = f.body.getPosition();
    const fy = p.y - HALF_H * f.scale;
    if (f.body.getLinearVelocity().y > 0.5) return false;
    let hit = false;
    for (const ox of [-0.18, 0, 0.18]) {
      this.world.rayCast({ x: p.x + ox * f.scale, y: fy + 0.2 }, { x: p.x + ox * f.scale, y: fy - 0.08 }, (fx) => {
        if (!(fx.getFilterCategoryBits() & CAT_GROUND)) return -1;
        if (f.dropT > 0 && this.platOf(fx)) return -1;
        hit = true;
        return 0;
      });
      if (hit) break;
    }
    return hit;
  }

  /** True if a step or wall blocks the way ahead at knee height. */
  wallAhead(f: Fighter, dir: number, dist = 0.6): boolean {
    const p = f.body.getPosition();
    const fy = p.y - HALF_H * f.scale;
    let hit = false;
    this.world.rayCast({ x: p.x, y: fy + 0.3 }, { x: p.x + dir * (HALF_W * f.scale + dist), y: fy + 0.3 }, (fx) => {
      if (!(fx.getFilterCategoryBits() & (CAT_GROUND | CAT_WALL)) || this.platOf(fx)) return -1;
      hit = true;
      return 0;
    });
    return hit;
  }

  private bounds(): [number, number] {
    let l = 0.4, r = this.stage.length - 0.4;
    for (const k of this.locks) { l = Math.max(l, k.lx + 0.4); r = Math.min(r, k.rx - 0.4); }
    return [l, r];
  }

  // ---------------------------------------------------------------- contacts

  private propOf(fx: pl.Fixture): Prop | null {
    const d = fx.getBody().getUserData() as any;
    return d?.prop ?? null;
  }
  private fighterOf(fx: pl.Fixture): Fighter | null {
    const d = fx.getBody().getUserData() as any;
    return d?.fighter ?? d?.ragOf ?? null;
  }

  private preSolve(c: pl.Contact) {
    const a = c.getFixtureA(), b = c.getFixtureB();
    const pla = this.platOf(a), plb = this.platOf(b);
    if (pla || plb) {
      const other = pla ? b : a;
      const top = (pla ?? plb)!.top;
      const ob = other.getBody();
      const vy = ob.getLinearVelocity().y;
      const bottom = other.getAABB(0).lowerBound.y;
      const f = (ob.getUserData() as any)?.fighter as Fighter | undefined;
      const tol = Math.max(0.12, -vy * DT * 1.5 + 0.05);
      if (vy > 0.05 || bottom < top - tol || (f && f.dropT > 0)) c.setEnabled(false);
      return;
    }
    const pa = this.propOf(a), pb = this.propOf(b);
    const prop = pa ?? pb;
    if (!prop) return;
    const other = pa ? b : a;
    if (other.getFilterCategoryBits() & CAT_FIGHTER) {
      const f = this.fighterOf(other);
      if (!prop.flying || !f || prop.flyTeam === f.team || prop.flyHits.has(f.id)) c.setEnabled(false);
    }
  }

  private beginContact(c: pl.Contact) {
    const a = c.getFixtureA(), b = c.getFixtureB();
    const pa = this.propOf(a), pb = this.propOf(b);
    const prop = pa ?? pb;
    if (!prop || !prop.flying) return;
    const other = pa ? b : a;
    const cat = other.getFilterCategoryBits();
    if (!(cat & (CAT_FIGHTER | CAT_RAG))) return;
    const f = this.fighterOf(other);
    if (!f || !f.alive || f.team === prop.flyTeam || prop.flyHits.has(f.id)) return;
    prop.flyHits.add(f.id);
    this.queue.push(() => this.propHitsFighter(prop, f));
  }

  private propHitsFighter(prop: Prop, f: Fighter) {
    if (prop.broken || !f.alive) return;
    const v = prop.body.getLinearVelocity();
    const dir = Math.sign(v.x) || 1;
    const isHeroThrow = prop.flyTeam === "hero";
    let mul = prop.def.dmgMul * prop.flyMul;
    if (isHeroThrow) mul *= 1 + HERO_MOD.thrower * this.stacks("thrower");
    const dmg = prop.flyAtk * HERO.throwDamage * mul;
    const fp = this.feet(f);
    this.damage(f, dmg, { x: fp.x - dir, dir, push: [6 * dir, 4], knockdown: true, guardBreak: true, team: prop.flyTeam ?? "hero", kind: "prop" });
    prop.body.setLinearVelocity({ x: -v.x * 0.25, y: Math.abs(v.y) * 0.3 + 2 });
    this.hurtProp(prop, 1);
  }

  // ---------------------------------------------------------------- step

  step(input: Input) {
    if (this.status !== "play" && this.status !== "dying") {
      this.prevInput = { ...input };
      return;
    }
    this.time += DT;
    this.frame++;
    if (this.status === "play") this.stepHero(input);
    else this.stepHero(NO_INPUT);
    for (const f of this.fighters) if (f.team === "enemy") this.stepEnemy(f);
    for (const f of this.fighters) this.stepFighterCommon(f);
    this.world.step(DT, 8, 3);
    const q = this.queue;
    this.queue = [];
    for (const fn of q) fn();
    this.stepFlyingBodies();
    this.stepProps();
    this.stepArrows();
    this.stepPickups();
    this.stepWaves();
    const hp0 = this.feet(this.hero);
    this.heroNear = this.fighters.some((f) => f.team === "enemy" && f.alive && Math.abs(this.feet(f).x - hp0.x) < 9);
    // Calm Breath: heal slowly while no enemy is near
    const h = this.hero;
    if (this.regen > 0 && this.status === "play" && h.alive && !this.heroNear) h.hp = Math.min(h.hpMax, h.hp + h.hpMax * this.regen * DT);
    for (const f of this.fighters) this.updatePose(f);
    this.fighters = this.fighters.filter((f) => !f.removed);
    this.props = this.props.filter((p) => !p.broken);
    this.arrows = this.arrows.filter((a) => !a.dead);
    this.pickups = this.pickups.filter((p) => !p.done);
    if (this.status === "dying") {
      this.dyingT += DT;
      if (this.dyingT > 1.0) this.status = "dead";
    } else if (this.pendingLevels > 0 && this.hero.alive && this.hero.state !== "down") {
      this.offerCards();
    } else this.checkPortal();
    this.prevInput = { ...input };
  }

  // ---------------------------------------------------------------- hero

  private stepHero(inp: Input) {
    const h = this.hero;
    const pressed = (k: keyof Input) => inp[k] && !this.prevInput[k];
    if (pressed("attack")) { h.attackBuffer = 0.28; h.bufKick = false; }
    else if (pressed("kick")) { h.attackBuffer = 0.28; h.bufKick = true; }
    else h.attackBuffer = Math.max(0, h.attackBuffer - DT);
    if (!h.alive || h.state === "down" || h.state === "getup") return;
    if (h.state === "toss") { this.stepToss(h); return; }
    // safety: never leave a lifted enemy frozen in the air if the toss was cut short
    const lifted = h.tossTarget;
    if (lifted && lifted.heldBy === h) {
      lifted.heldBy = null;
      lifted.ragdoll?.torso.setDynamic();
      lifted.ragdoll?.torso.resetMassData();
      h.tossTarget = null;
    }
    const v = h.body.getLinearVelocity();
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const canAct = h.stun <= 0 && !h.attack;

    if (pressed("grab") && h.stun <= 0 && (!h.attack || h.attack.kind !== "swing")) {
      if (h.attack && h.attack.t < h.attack.dur * 0.5) { /* finish first */ } else this.heroGrab();
      // a toss that starts this frame owns the hero: a buffered attack must not cut it short
      if ((h.state as string) === "toss") { h.attackBuffer = 0; return; }
    }

    if (canAct && h.attackBuffer > 0) {
      h.attackBuffer = 0;
      this.heroAttack(inp, h.bufKick);
    }

    if (h.stun <= 0) {
      const quick = this.attackSpeedMul();
      if (h.attack && h.attack.kind === "bow") {
        // the bow fires on the move: slower, facing kept
        const target = dir * HERO.runSpeed * 0.55;
        h.body.setLinearVelocity({ x: approach(v.x, target, 40 * DT), y: v.y });
      } else if (h.attack) {
        // rooted while attacking on the ground, drift in the air
        if (h.grounded) h.body.setLinearVelocity({ x: approach(v.x, 0, 40 * DT), y: v.y });
        void quick;
      } else {
        if (dir !== 0) h.facing = dir;
        const target = dir * (h.grounded ? HERO.runSpeed : HERO.airSpeed);
        const acc = (h.grounded ? 60 : 30) * DT;
        h.body.setLinearVelocity({ x: approach(v.x, target, acc), y: v.y });
        if (pressed("up") && inp.down && this.onPlatform(h)) {
          h.dropT = 0.35;
          h.grounded = false;
          this.events.push({ t: "drop" });
        } else if (pressed("up") && h.grounded) {
          h.body.setLinearVelocity({ x: h.body.getLinearVelocity().x, y: HERO.jumpSpeed });
          h.grounded = false;
          const fp = this.feet(h);
          this.events.push({ t: "jump", x: fp.x, y: fp.y });
        }
      }
    }
    // keep inside the arena
    const [l, r] = this.bounds();
    const p = h.body.getPosition();
    if (p.x < l || p.x > r) {
      h.body.setTransform({ x: clamp(p.x, l, r), y: p.y }, 0);
      h.body.setLinearVelocity({ x: 0, y: h.body.getLinearVelocity().y });
    }
  }

  attackSpeedMul(): number {
    return 1 + HERO_MOD.quick * this.stacks("quick");
  }

  /**
   * J (punch) and K (kick) are separate: J punches, or uses what the hands hold (prop, sword, axe, bow);
   * K always kicks (S + K sweeps), and in the air K is the 45° dive kick. Each button keeps its own combo.
   */
  private heroAttack(inp: Input, kick = false) {
    const h = this.hero;
    if (h.sinceAttack > HERO.comboWindow) h.comboStep = 0;
    const chain = (kind: string, list: AttackDef[]): AttackDef => {
      if (h.comboKind !== kind) { h.comboKind = kind; h.comboStep = 0; }
      return list[h.comboStep++ % list.length];
    };
    let def: AttackDef;
    let kind: string;
    if (kick) {
      if (!h.grounded) { def = ATTACKS.dive; kind = "dive"; h.comboKind = ""; }
      else if (inp.down) { def = ATTACKS.sweep; kind = "fist"; h.comboKind = ""; }
      else { def = chain("kick", ATTACKS.kick); kind = "fist"; }
    }
    else if (h.held) { def = ATTACKS.prop; kind = "swing"; }
    else if (h.weapon === "bow") { def = ATTACKS.bow; kind = "bow"; }
    else if (!h.grounded) { def = ATTACKS.air; kind = "air"; }
    else if (h.weapon === "sword") { def = chain("sword", ATTACKS.sword); kind = "sword"; }
    else if (h.weapon === "axe") { def = chain("axe", ATTACKS.axe); kind = "axe"; }
    else { def = chain("punch", ATTACKS.fist); kind = "fist"; }
    if (inp.left && !inp.right) h.facing = -1;
    if (inp.right && !inp.left) h.facing = 1;
    this.startAttack(h, def, kind, this.attackSpeedMul());
  }

  /** An enemy the hero can toss right now (weakened, close, in front, not the boss). */
  tossable(f: Fighter, range: number = HERO.toss.range): boolean {
    const h = this.hero;
    if (f.team !== "enemy" || !f.alive || f.ragdoll || f.def?.boss || f.heldBy || f.hp > f.hpMax * HERO.toss.hpFrac) return false;
    if (!h.alive || h.ragdoll || h.held) return false;
    const hp = this.feet(h), fp = this.feet(f);
    const dx = fp.x - hp.x;
    return Math.abs(dx) <= range && Math.abs(fp.y - hp.y) < 1.0 && (Math.sign(dx) === h.facing || Math.abs(dx) < 0.35);
  }

  private heroGrab() {
    const h = this.hero;
    const hp = this.feet(h);
    if (!h.held) {
      const target = this.fighters.filter((f) => this.tossable(f)).sort((a, b) => Math.abs(this.feet(a).x - hp.x) - Math.abs(this.feet(b).x - hp.x))[0];
      if (target) { this.startToss(h, target); return; }
    }
    if (h.held) {
      this.throwProp(h, h.held);
      return;
    }
    if (h.weapon) {
      const type = h.weapon;
      h.weapon = null;
      const p = this.makeProp(type, hp.x + h.facing * 0.5, hp.y + 1.5);
      p.flying = true; p.flyTeam = "hero"; p.flyAtk = h.atk; p.flyMul = 1; p.flyHits.clear();
      p.body.setLinearVelocity({ x: h.facing * 15, y: 2 });
      p.body.setAngularVelocity(-h.facing * 14);
      this.events.push({ t: "throw", x: hp.x, y: hp.y + 1.5 });
      h.act = { id: "throw", t: 0 };
      return;
    }
    let best: Prop | null = null;
    let bd = 99;
    for (const p of this.props) {
      if (p.held || p.broken) continue;
      const pp = p.body.getPosition();
      const dx = Math.abs(pp.x - hp.x);
      const dy = pp.y - hp.y;
      if (dx <= HERO.grabRange && dy > -0.5 && dy < 1.6 && dx < bd && p.body.getLinearVelocity().length() < 6) { best = p; bd = dx; }
    }
    if (!best) return;
    h.act = { id: "pickup", t: 0 };
    this.events.push({ t: "grab", x: hp.x, y: hp.y, type: best.type });
    if (best.def.weapon) {
      h.weapon = best.type as WeaponType;
      this.removeProp(best);
      h.comboStep = 0;
      return;
    }
    best.held = true;
    best.flying = false;
    best.body.setActive(false);
    h.held = best;
    h.comboStep = 0;
  }

  // ---------------------------------------------------------------- toss finisher

  private startToss(h: Fighter, t: Fighter) {
    h.state = "toss";
    h.stateT = 0;
    h.tossT = 0;
    h.tossTarget = t;
    h.attack = null;
    h.body.setLinearVelocity({ x: 0, y: h.body.getLinearVelocity().y });
    t.attack = null;
    t.stun = 0;
    t.ragdoll = this.buildRagdoll(t, 0, 0);
    t.ragdoll.torso.setKinematic(); // held rigidly; the limbs still dangle on their joints
    t.body.setActive(false);
    t.state = "down";
    t.downT = 0;
    t.heldBy = h;
    const fp = this.feet(h);
    this.events.push({ t: "lift", x: fp.x, y: fp.y });
  }

  private stepToss(h: Fighter) {
    h.tossT += DT;
    const v = h.body.getLinearVelocity();
    h.body.setLinearVelocity({ x: approach(v.x, 0, 40 * DT), y: v.y });
    const t = h.tossTarget;
    const T = HERO.toss;
    if (t && t.heldBy === h && t.ragdoll) {
      const fp = this.feet(h);
      if (h.tossT < T.lift) {
        // hold the enemy overhead; its limbs dangle from the torso
        const k = Math.min(1, h.tossT / (T.lift * 0.6));
        // torso axis runs hip → neck: upright is π/2; flat overhead with the head forward is 0 (facing right) or π (left)
        const flat = h.facing > 0 ? 0 : Math.PI;
        t.ragdoll.torso.setTransform({ x: fp.x + h.facing * (0.3 - 0.35 * k), y: fp.y + 1.45 + 0.95 * k }, Math.PI / 2 + (flat - Math.PI / 2) * k);
        t.ragdoll.torso.setLinearVelocity({ x: 0, y: 0 });
        t.ragdoll.torso.setAngularVelocity(0);
        t.downT = 0;
      } else {
        // release
        t.heldBy = null;
        t.ragdoll.torso.setDynamic();
        t.ragdoll.torso.resetMassData();
        const thr = 1 + HERO_MOD.thrower * this.stacks("thrower");
        const sp = T.speed;
        // damage first (its push would slow the throw), then launch
        this.damage(t, h.atk * T.damage * thr, { x: fp.x, dir: h.facing, push: [0, 0], knockdown: true, guardBreak: true, team: "hero", kind: "toss", zone: "high" });
        if (t.ragdoll) {
          for (const p of t.ragdoll.parts) p.body.setLinearVelocity({ x: h.facing * sp[0] * (0.9 + 0.1 * thr), y: sp[1] });
          t.ragdoll.torso.setAngularVelocity(-h.facing * 11);
        }
        t.flyT = T.flyTime;
        t.flyHits = new Set([t.id]);
        t.flyAtk = h.atk * thr;
        t.downT = 0;
        this.events.push({ t: "toss", x: fp.x, y: fp.y + 2 });
        h.tossTarget = null;
      }
    }
    if (h.tossT >= T.dur) {
      h.invuln = Math.max(h.invuln, 0.25);
      h.state = "idle";
      h.stateT = 0;
      h.tossTarget = null;
      if (t && t.heldBy === h) { t.heldBy = null; t.ragdoll?.torso.setDynamic(); }
    }
  }

  /** Tossed bodies bowl over other enemies while they fly. */
  private stepFlyingBodies() {
    for (const f of this.fighters) {
      if (f.flyT <= 0 || !f.ragdoll) continue;
      f.flyT -= DT;
      const tp = f.ragdoll.torso.getPosition();
      const tv = f.ragdoll.torso.getLinearVelocity();
      if (tv.length() < 4) continue;
      const dir = Math.sign(tv.x) || 1;
      for (const o of this.fighters) {
        if (o === f || o.team !== "enemy" || !o.alive || f.flyHits.has(o.id)) continue;
        const op = this.feet(o);
        const hw = HALF_W * o.scale + 0.45;
        if (Math.abs(op.x - tp.x) < hw && tp.y > op.y - 0.3 && tp.y < op.y + 2.6 * o.scale) {
          f.flyHits.add(o.id);
          this.damage(o, f.flyAtk * HERO.toss.bowlDamage, { x: tp.x - dir, dir, push: [7 * dir, 5], knockdown: true, guardBreak: true, team: "hero", kind: "prop", zone: "mid" });
        }
      }
    }
  }

  private throwProp(f: Fighter, p: Prop) {
    const fp = this.feet(f);
    f.held = null;
    p.held = false;
    p.body.setActive(true);
    p.body.setTransform({ x: fp.x + f.facing * 0.55, y: fp.y + 1.75 * f.scale }, 0);
    const spd = 1 + 0.1 * this.stacks("thrower");
    p.body.setLinearVelocity({ x: f.facing * HERO.throwSpeed[0] * spd, y: HERO.throwSpeed[1] });
    p.body.setAngularVelocity(-f.facing * 6);
    p.flying = true; p.flyTeam = f.team; p.flyAtk = f.atk; p.flyMul = 1; p.flyHits.clear();
    this.events.push({ t: "throw", x: fp.x, y: fp.y + 1.6 });
    f.act = { id: "throw", t: 0 };
  }

  private dropHeld(f: Fighter) {
    if (!f.held) return;
    const p = f.held;
    const fp = this.feet(f);
    f.held = null;
    p.held = false;
    p.body.setActive(true);
    p.body.setTransform({ x: fp.x, y: fp.y + 1.9 }, 0);
    p.body.setLinearVelocity({ x: -f.facing * 2, y: 3 });
    p.flying = false;
  }

  // ---------------------------------------------------------------- attacks

  private startAttack(f: Fighter, def: AttackDef, kind: string, speedMul = 1) {
    f.attack = { def, t: 0, dur: def.dur / speedMul, hitDone: false, kind, hits: new Set() };
    f.state = "attack";
    f.stateT = 0;
    const fp = this.feet(f);
    this.events.push({ t: "swing", x: fp.x, y: fp.y + 1.2, kind: def.id });
  }

  private stepAttack(f: Fighter) {
    const a = f.attack!;
    a.t += DT;
    if (a.kind === "dive") { this.stepDive(f, a); return; }
    if (!a.hitDone && a.t >= a.def.hit * a.dur) {
      a.hitDone = true;
      if (a.kind === "bow" || a.def.id === "e_shot") this.fireArrow(f, a.def);
      else if (a.def.id !== "b_slam") this.meleeHit(f, a.def, a.kind);
      if (f.grounded && a.kind !== "bow" && a.def.id !== "e_shot") {
        const v = f.body.getLinearVelocity();
        f.body.setLinearVelocity({ x: v.x + f.facing * (a.def.lunge ?? 1.2), y: v.y });
      }
    }
    if (a.t >= a.dur) {
      f.attack = null;
      f.state = "idle";
      f.sinceAttack = 0;
    }
  }

  /**
   * Dive kick (K in the air): the hero shoots down and forward at 45°, foot first, until he lands.
   * Every enemy the foot meets on the way is hit once (knocked down, guard broken).
   */
  private stepDive(f: Fighter, a: ActiveAttack) {
    const end = () => { f.attack = null; f.state = "idle"; f.stateT = 0; f.sinceAttack = 0; };
    if ((f.grounded && a.t > 2 * DT) || a.t >= a.dur || !f.alive) {
      const v = f.body.getLinearVelocity();
      f.body.setLinearVelocity({ x: v.x * 0.3, y: v.y });
      end();
      return;
    }
    const s = (a.def.speed ?? 11) * Math.SQRT1_2;
    // the physics step adds one frame of gravity after this: take it off here so the path is exactly 45°
    f.body.setLinearVelocity({ x: f.facing * s, y: -s - GRAVITY * DT });
    if (a.t < a.def.hit * a.dur) return; // the leg is still coming out
    if (!a.hitDone) a.hitDone = true;
    const fp = this.feet(f);
    const def = a.def;
    const x0 = fp.x - f.facing * 0.1, x1 = fp.x + f.facing * (def.reach ?? 0.9);
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const h = def.height ?? [-0.4, 1.0];
    const minY = fp.y + h[0], maxY = fp.y + h[1];
    for (const t of this.fighters) {
      if (!t.alive || t.team === f.team || a.hits.has(t.id)) continue;
      const tp = this.feet(t);
      const hw = HALF_W * t.scale + (t.ragdoll ? 0.35 : 0);
      const top = tp.y + (t.ragdoll ? 0.9 : 1.75 * t.scale);
      const bot = tp.y + (t.ragdoll ? -0.2 : 0);
      if (tp.x + hw < minX || tp.x - hw > maxX || top < minY || bot > maxY) continue;
      a.hits.add(t.id);
      this.damage(t, f.atk * def.dmg * this.attackMul(f, "dive"), {
        x: fp.x, dir: f.facing, push: [def.push[0] * f.facing, def.push[1]], knockdown: !!def.knockdown, guardBreak: !!def.guardBreak, team: f.team, kind: "dive", zone: "high",
      });
    }
  }

  private attackMul(f: Fighter, kind: string): number {
    if (f.team !== "hero") return 1;
    if (kind === "fist" || kind === "air" || kind === "dive") return 1 + HERO_MOD.ironfists * this.stacks("ironfists");
    if (kind === "sword" || kind === "axe" || kind === "bow" || kind === "swing") return 1 + HERO_MOD.weapons * this.stacks("weapons");
    return 1;
  }

  private meleeHit(f: Fighter, def: AttackDef, kind: string) {
    const fp = this.feet(f);
    const s = f.scale;
    const isHeroPunch = f.team === "hero" && (def === ATTACKS.air || ATTACKS.fist.includes(def));
    const reach = (def.reach ?? 1) * (isHeroPunch ? HERO_ARM_SCALE : 1);
    const x0 = fp.x + f.facing * 0.05, x1 = fp.x + f.facing * reach * s;
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const h = def.height ?? [0.5, 1.8];
    const minY = fp.y + h[0] * s, maxY = fp.y + h[1] * s;
    const mul = this.attackMul(f, kind);
    let any = false;
    for (const t of this.fighters) {
      if (!t.alive || t.team === f.team) continue;
      const tp = this.feet(t);
      const hw = HALF_W * t.scale + (t.ragdoll ? 0.35 : 0);
      const top = tp.y + (t.ragdoll ? 0.9 : 1.75 * t.scale);
      const bot = tp.y + (t.ragdoll ? -0.2 : 0);
      if (tp.x + hw < minX || tp.x - hw > maxX || top < minY || bot > maxY) continue;
      any = true;
      const mid = (h[0] + h[1]) / 2;
      this.damage(t, f.atk * def.dmg * mul, {
        x: fp.x, dir: f.facing, push: [def.push[0] * f.facing, def.push[1]], knockdown: !!def.knockdown, guardBreak: !!def.guardBreak, team: f.team, kind,
        zone: mid >= 1.35 ? "high" : mid <= 0.7 ? "low" : "mid",
      });
    }
    // props in reach get knocked around
    for (const p of this.props) {
      if (p.held || p.broken) continue;
      const pp = p.body.getPosition();
      const hw = p.def.w / 2, hh = p.def.h / 2;
      if (pp.x + hw < minX || pp.x - hw > maxX || pp.y + hh < minY - 0.6 || pp.y - hh > maxY) continue;
      any = true;
      const m = Math.max(0.6, p.body.getMass());
      const k = clamp(2.2 / m, 0.45, 1.6);
      p.body.setLinearVelocity({ x: f.facing * (def.push[0] * 1.4 + 3) * k, y: (Math.max(def.push[1], 2) + 2) * k });
      p.body.setAngularVelocity(-f.facing * 8 * k);
      p.flying = true; p.flyTeam = f.team; p.flyAtk = f.atk; p.flyMul = 0.7; p.flyHits.clear();
      this.hurtProp(p, 1);
    }
    if (any && f.held && kind === "swing") this.hurtProp(f.held, 1);
  }

  private fireArrow(f: Fighter, def: AttackDef) {
    const fp = this.feet(f);
    const sx = fp.x + f.facing * 0.45, sy = fp.y + 1.45 * f.scale;
    const px = fp.x + f.facing * 0.1; // point blank still hits: the first stretch starts at the chest
    if (f.team === "hero") {
      const sp = def.arrowSpeed ?? 20;
      // Twin Arrows: each stack adds an arrow, fanned a little upward
      const n = 1 + Math.round(HERO_MOD.twin * this.stacks("twin"));
      for (let i = 0; i < n; i++) {
        this.arrows.push({ x: sx, y: sy + 0.04 * i, vx: f.facing * sp, vy: 0.6 + 1.1 * i, g: 4, team: "hero", dmg: f.atk * def.dmg * this.attackMul(f, "bow"), push: [def.push[0] * f.facing, def.push[1]], stuck: 0, dead: false, px });
      }
    } else {
      const ed = f.def!;
      const sp = ed.arrowSpeed ?? 15;
      const h = this.feet(this.hero);
      const dx = h.x - sx, dy = h.y + 1.2 - sy;
      const g = 9;
      const ax = Math.abs(dx);
      const disc = sp ** 4 - g * (g * ax * ax + 2 * dy * sp * sp);
      let ang = Math.PI / 4;
      if (disc >= 0) ang = Math.atan((sp * sp - Math.sqrt(disc)) / (g * ax));
      // small seeded aim error so not every arrow is perfect
      ang += this.rng.range(-0.03, 0.03);
      const d = Math.sign(dx) || f.facing;
      this.arrows.push({ x: sx, y: sy, vx: d * sp * Math.cos(ang), vy: sp * Math.sin(ang), g, team: "enemy", dmg: f.atk * def.dmg, push: [def.push[0] * d, def.push[1]], stuck: 0, dead: false, px });
    }
    this.events.push({ t: "shoot", x: sx, y: sy, team: f.team });
  }

  // ---------------------------------------------------------------- damage

  damage(t: Fighter, amount: number, src: { x: number; dir: number; push: number[]; knockdown: boolean; guardBreak: boolean; team: Team; kind: string; zone?: "high" | "mid" | "low" }) {
    if (!t.alive) return;
    t.hurtZone = src.zone ?? "mid";
    const tp = this.feet(t);
    const dir = Math.sign(src.dir) || Math.sign(tp.x - src.x) || 1;
    const sy = tp.y + (t.hurtZone === "high" ? 1.75 : t.hurtZone === "low" ? 0.45 : 1.25) * t.scale;
    const sx = tp.x - dir * 0.14 * t.scale;
    let blocked = false;
    if (t.team === "hero") {
      if (t.invuln > 0 || t.state === "toss") return;
      const chance = Math.min(0.45, HERO_MOD.guardup * this.stacks("guardup") + this.talentBlock);
      if (chance > 0 && this.rng.chance(chance)) {
        this.events.push({ t: "hit", x: tp.x, y: tp.y + 1.5, amount: 0, team: "hero", blocked: true, big: false, sx, sy, dir, kind: src.kind, id: t.id });
        t.invuln = 0.2;
        if (!t.ragdoll) t.act = { id: "blockHit", t: 0 };
        return;
      }
    } else if (t.def?.ai === "guard" && !src.guardBreak && !t.ragdoll && t.stun <= 0 && !t.attack) {
      const fromFront = Math.sign(src.x - tp.x) === t.facing || Math.abs(src.x - tp.x) < 0.05;
      if (fromFront) {
        blocked = true;
        amount *= t.def.blockMul ?? 0.15;
        t.act = { id: "blockHit", t: 0 };
      }
    }
    amount = Math.max(1, Math.round(amount * this.rng.range(0.92, 1.08)));
    t.hp -= amount;
    if (t.team === "hero") this.damageTaken += amount;
    if (t.team === "hero" && this.god) t.hp = Math.max(1, t.hp);
    t.flash = 0.12;
    if (src.team === "hero" && t.team === "enemy") {
      this.damageDealt += amount;
      const ls = HERO_MOD.lifesteal * this.stacks("lifesteal");
      if (ls > 0 && this.hero.alive) this.hero.hp = Math.min(this.hero.hpMax, this.hero.hp + amount * ls);
    }
    this.events.push({ t: "hit", x: tp.x, y: tp.y + 1.5 * t.scale, amount, team: t.team, blocked, big: src.knockdown && !blocked, sx, sy, dir, kind: src.kind, id: t.id });
    const boss = !!t.def?.boss;
    if (blocked) {
      const v = t.body.getLinearVelocity();
      t.body.setLinearVelocity({ x: v.x + src.dir * 1.5, y: v.y });
    } else if (t.ragdoll) {
      this.pushRagdoll(t.ragdoll, src.push[0], src.push[1] + 1);
    } else if (boss) {
      if (src.kind === "prop" || src.kind === "swing" || (src.kind === "axe" && src.knockdown)) {
        t.stun = Math.max(t.stun, 0.25);
        if (t.attack && t.attack.def.id !== "b_slam") { t.attack = null; t.state = "hurt"; }
      }
      const v = t.body.getLinearVelocity();
      t.body.setLinearVelocity({ x: v.x + src.push[0] * 0.2, y: v.y });
    } else if (src.knockdown && t.hp > 0) {
      this.knockDown(t, src.push[0], src.push[1]);
    } else if (t.team === "enemy" && t.def?.armor) {
      // armored: ordinary hits don't flinch it, they only nudge it
      const v = t.body.getLinearVelocity();
      t.body.setLinearVelocity({ x: v.x + src.push[0] * 0.25, y: v.y });
    } else if (t.team === "enemy" && t.attack && t.attack.t > t.attack.dur * t.attack.def.hit * 0.45) {
      // committed: the enemy finishes its swing (trade hits)
      const v = t.body.getLinearVelocity();
      t.body.setLinearVelocity({ x: v.x + src.push[0] * 0.3, y: v.y });
    } else {
      t.stun = t.team === "hero" ? 0.22 : 0.26;
      if (t.attack) t.attack = null;
      t.state = "hurt";
      t.stateT = 0;
      t.body.setLinearVelocity({ x: src.push[0], y: Math.max(t.body.getLinearVelocity().y, src.push[1]) });
    }
    if (t.team === "hero") t.invuln = Math.max(t.invuln, HERO.invulnAfterHit);
    if (t.hp <= 0) this.kill(t, src.push[0], src.push[1]);
  }

  private knockDown(t: Fighter, vx: number, vy: number) {
    if (t.ragdoll) return;
    if (t === this.hero) this.dropHeld(t);
    t.attack = null;
    t.ragdoll = this.buildRagdoll(t, vx, vy + 1.5);
    t.body.setActive(false);
    t.state = "down";
    t.downT = 0;
    t.stun = 0;
  }

  private kill(t: Fighter, vx: number, vy: number) {
    t.alive = false;
    t.hp = 0;
    t.attack = null;
    if (t === this.hero) this.dropHeld(t);
    if (!t.ragdoll) {
      t.ragdoll = this.buildRagdoll(t, vx * (t.def?.boss ? 0.5 : 1), vy + 2.5);
      t.body.setActive(false);
    }
    t.state = "dead";
    t.deadT = 0;
    const fp = this.feet(t);
    this.events.push({ t: "death", x: fp.x, y: fp.y, team: t.team, boss: !!t.def?.boss, id: t.id });
    if (t === this.hero) {
      this.status = "dying";
      this.dyingT = 0;
      return;
    }
    const d = t.def!;
    this.kills++;
    this.gainXp(Math.round(d.xp * (1 + HERO_MOD.scholar * this.stacks("scholar"))));
    const lucky = this.stacks("lucky");
    const coins = Math.round(d.coins * (1 + HERO_MOD.lucky * lucky));
    this.spawnCoins(fp.x, fp.y + 1.0, coins);
    if (this.rng.chance(Math.min(1, d.kitChance * (1 + 0.5 * lucky)))) this.spawnKit(fp.x, fp.y + 1.0);
  }

  gainXp(n: number) {
    this.xp += n;
    const levels = HERO.xpLevels;
    while (this.level - 1 < levels.length && this.xp >= levels[this.level - 1]) {
      this.level++;
      this.pendingLevels++;
    }
  }

  xpProgress(): number {
    const levels = HERO.xpLevels;
    const i = this.level - 1;
    if (i >= levels.length) return 1;
    const lo = i === 0 ? 0 : levels[i - 1];
    return clamp((this.xp - lo) / (levels[i] - lo), 0, 1);
  }

  private spawnCoins(x: number, y: number, n: number) {
    // coins come in pieces worth 1 so they spray nicely; cap the pieces for big drops
    const pieces = Math.min(n, 12);
    let left = n;
    for (let i = 0; i < pieces; i++) {
      const v = i === pieces - 1 ? left : Math.floor(n / pieces);
      left -= v;
      this.pickups.push({ kind: "coin", x, y, vx: this.rng.range(-2.5, 2.5), vy: this.rng.range(4, 7.5), t: 0, value: v, done: false, rest: false });
    }
  }

  private spawnKit(x: number, y: number) {
    this.pickups.push({ kind: "kit", x, y, vx: this.rng.range(-1.5, 1.5), vy: 5, t: 0, value: HERO.kitHeal, done: false, rest: false });
  }

  private hurtProp(p: Prop, n: number) {
    if (p.broken || p.def.weapon) return;
    p.hitsLeft -= n;
    if (p.hitsLeft > 0) return;
    const pos = p.body.getPosition();
    this.events.push({ t: "break", x: pos.x, y: pos.y, type: p.type });
    if (p.def.loot) {
      const lucky = this.stacks("lucky");
      const c = this.rng.int(p.def.loot.coins[0], p.def.loot.coins[1]);
      if (c > 0) this.spawnCoins(pos.x, pos.y, Math.round(c * (1 + HERO_MOD.lucky * lucky)));
      if (this.rng.chance(p.def.loot.kitChance * (1 + 0.5 * lucky))) this.spawnKit(pos.x, pos.y);
    }
    if (p.held && this.hero.held === p) this.hero.held = null;
    this.removeProp(p);
  }

  private removeProp(p: Prop) {
    p.broken = true;
    this.world.destroyBody(p.body);
  }

  // ---------------------------------------------------------------- ragdolls

  private buildRagdoll(f: Fighter, vx: number, vy: number): Ragdoll {
    const fp = this.feet(f);
    const s = f.scale;
    const J = joints(unstretched(f.pose), fp.x, fp.y, f.facing, s, f.team === "hero" ? HERO_ARM_SCALE : 1);
    const group = -(++this.ragGroup % 30000) - 1;
    const parts: RagPart[] = [];
    const filt = { filterCategoryBits: CAT_RAG, filterMaskBits: CAT_GROUND | CAT_PROP | CAT_WALL, filterGroupIndex: group };
    const seg = (a: { x: number; y: number }, b: { x: number; y: number }, th: number): pl.Body => {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const len = Math.max(0.12, Math.hypot(b.x - a.x, b.y - a.y));
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const body = this.world.createBody({ type: "dynamic", position: { x: mx, y: my }, angle: ang, angularDamping: 1.2, linearDamping: 0.15 });
      body.createFixture({ shape: new pl.Box(len / 2, th / 2), density: 2, friction: 0.9, restitution: 0.05, ...filt });
      body.setUserData({ ragOf: f });
      parts.push({ body, hl: len / 2, r: 0, head: false });
      return body;
    };
    const torso = seg(J.hip, J.neck, 0.14 * s);
    const head = this.world.createBody({ type: "dynamic", position: J.head, angularDamping: 1.5 });
    // The drawn head is bigger (0.215 m); the physics head keeps the 1.0 size so knockdowns and balance stay the same.
    head.createFixture({ shape: new pl.Circle(0.15 * s), density: 1.5, friction: 0.9, ...filt });
    head.setUserData({ ragOf: f });
    parts.push({ body: head, hl: 0, r: 0.15 * s, head: true });
    const uaF = seg(J.shoulder, J.elbowF, 0.08 * s), faF = seg(J.elbowF, J.handF, 0.07 * s);
    const uaB = seg(J.shoulder, J.elbowB, 0.08 * s), faB = seg(J.elbowB, J.handB, 0.07 * s);
    const thF = seg(J.hip, J.kneeF, 0.1 * s), shF = seg(J.kneeF, J.footF, 0.09 * s);
    const thB = seg(J.hip, J.kneeB, 0.1 * s), shB = seg(J.kneeB, J.footB, 0.09 * s);
    const joint = (a: pl.Body, b: pl.Body, at: { x: number; y: number }, lim: number) => {
      this.world.createJoint(new pl.RevoluteJoint({ enableLimit: lim > 0, lowerAngle: -lim, upperAngle: lim }, a, b, at));
    };
    joint(torso, head, J.neck, 0.6);
    joint(torso, uaF, J.shoulder, 0); joint(uaF, faF, J.elbowF, 1.7);
    joint(torso, uaB, J.shoulder, 0); joint(uaB, faB, J.elbowB, 1.7);
    joint(torso, thF, J.hip, 1.8); joint(thF, shF, J.kneeF, 1.6);
    joint(torso, thB, J.hip, 1.8); joint(thB, shB, J.kneeB, 1.6);
    const r: Ragdoll = { parts, torso };
    this.pushRagdoll(r, vx, vy, true);
    return r;
  }

  private pushRagdoll(r: Ragdoll, vx: number, vy: number, set = false) {
    for (const p of r.parts) {
      const v = p.body.getLinearVelocity();
      p.body.setLinearVelocity(set ? { x: vx, y: vy } : { x: v.x * 0.3 + vx, y: v.y * 0.3 + vy });
    }
    r.torso.setAngularVelocity(-Math.sign(vx || 1) * 5);
  }

  private destroyRagdoll(f: Fighter) {
    if (!f.ragdoll) return;
    for (const p of f.ragdoll.parts) this.world.destroyBody(p.body);
    f.ragdoll = null;
  }

  // ---------------------------------------------------------------- per-fighter

  private stepFighterCommon(f: Fighter) {
    f.stateT += DT;
    f.flash = Math.max(0, f.flash - DT);
    f.invuln = Math.max(0, f.invuln - DT);
    f.sinceAttack += DT;
    f.dropT = Math.max(0, f.dropT - DT);
    f.landT = Math.max(0, f.landT - DT);
    f.jumpCd = Math.max(0, f.jumpCd - DT);
    if (f.state === "dead") {
      f.deadT += DT;
      if (f !== this.hero && f.deadT > 4) {
        this.destroyRagdoll(f);
        this.world.destroyBody(f.body);
        f.removed = true;
      }
      return;
    }
    if (f.state === "down") {
      if (f.heldBy) return;
      f.downT += DT;
      const tv = f.ragdoll!.torso.getLinearVelocity().length();
      if ((f.downT > 1.0 && tv < 2) || f.downT > 2.2) this.getUp(f);
      return;
    }
    if (f.state === "getup") {
      if (f.stateT > 0.42) { f.state = "idle"; f.stateT = 0; }
      return;
    }
    if (f.state === "toss") return;
    const wasGround = f.grounded;
    f.grounded = this.checkGrounded(f);
    if (!wasGround && f.grounded && f.wasAir) {
      const fp = this.feet(f);
      this.events.push({ t: "land", x: fp.x, y: fp.y, big: f.scale > 1.2 });
      f.landT = CLIPS.land.dur;
    }
    f.wasAir = !f.grounded;
    if (f.stun > 0) {
      f.stun -= DT;
      if (f.grounded) {
        const v = f.body.getLinearVelocity();
        f.body.setLinearVelocity({ x: approach(v.x, 0, 14 * DT), y: v.y });
      }
      if (f.stun <= 0 && f.state === "hurt") { f.state = "idle"; f.stateT = 0; }
      return;
    }
    if (f.attack) this.stepAttack(f);
    else if (f.state !== "draw" && f.state !== "slam") {
      const v = f.body.getLinearVelocity();
      const ns: FState = !f.grounded ? "air" : Math.abs(v.x) > 0.6 ? "run" : "idle";
      if (ns !== f.state) { f.state = ns; f.stateT = 0; }
    }
    // world bottom safety
    const p = f.body.getPosition();
    if (p.y < -5) f.body.setTransform({ x: p.x, y: this.groundAt(p.x) + 2 }, 0);
  }

  private getUp(f: Fighter) {
    const t = f.ragdoll!.torso.getPosition();
    const [l, r] = f === this.hero ? this.bounds() : [0.4, this.stage.length - 0.4];
    const x = clamp(t.x, l, r);
    this.destroyRagdoll(f);
    f.body.setActive(true);
    f.body.setTransform({ x, y: this.surfaceBelow(x, t.y) + HALF_H * f.scale + 0.05 }, 0);
    f.body.setLinearVelocity({ x: 0, y: 0 });
    f.state = "getup";
    f.stateT = 0;
    f.pose = copyPose(POSE.getup);
    if (f === this.hero) f.invuln = Math.max(f.invuln, 0.7);
    else f.cooldown = Math.max(f.cooldown, 0.5);
  }

  // ---------------------------------------------------------------- enemies

  private stepEnemy(f: Fighter) {
    if (!f.alive || f.ragdoll || f.state === "getup") return;
    f.cooldown -= DT;
    f.slamCd -= DT;
    if (f.stun > 0 || f.attack) return;
    const d = f.def!;
    const h = this.hero;
    const hp = this.feet(h);
    const fp = this.feet(f);
    const dx = hp.x - fp.x;
    const dist = Math.abs(dx);
    const v = f.body.getLinearVelocity();
    const heroUp = h.alive && this.status === "play";
    let want = 0;

    if (f.state === "draw") {
      if (f.stateT >= (d.draw ?? 0.7)) {
        f.state = "idle";
        f.stateT = 0;
        if (Math.abs(this.feet(this.hero).x - this.feet(f).x) > 0.4) f.facing = Math.sign(this.feet(this.hero).x - this.feet(f).x);
        this.fireArrow(f, d.attack);
        f.act = { id: "bowRelease", t: 0 };
      }
      f.body.setLinearVelocity({ x: approach(v.x, 0, 30 * DT), y: v.y });
      return;
    }
    if (f.state === "slam") {
      this.stepSlam(f);
      return;
    }
    if (!heroUp) {
      f.body.setLinearVelocity({ x: approach(v.x, 0, 30 * DT), y: v.y });
      return;
    }
    f.facing = Math.sign(dx) || f.facing;

    if (d.ai === "rush" || d.ai === "guard") {
      const range = (d.range ?? 1) * f.scale;
      const up = hp.y - fp.y;
      // hero on a platform above: jump up to it; hero below: drop down
      if (up > 0.9 && dist < 2.6 && f.grounded && f.jumpCd <= 0) {
        f.body.setLinearVelocity({ x: Math.sign(dx) * d.speed * 0.8, y: 10.2 });
        f.jumpCd = 1.4;
        f.grounded = false;
        return;
      }
      if (up < -0.9 && dist < 1.4 && this.onPlatform(f)) f.dropT = 0.35;
      if (dist > range * 0.85) {
        want = Math.sign(dx) * d.speed;
        // don't stack on an ally that is closer to the hero
        for (const o of this.fighters) {
          if (o === f || o.team !== "enemy" || !o.alive || o.ragdoll) continue;
          const op = this.feet(o);
          const odx = op.x - fp.x;
          if (Math.sign(odx) === Math.sign(dx) && Math.abs(odx) < 0.75 && Math.abs(op.x - hp.x) < dist) { want *= 0.15; break; }
        }
        if (d.ai === "guard") want *= dist < 3 ? 0.6 : 1;
      } else if (f.cooldown <= 0 && h.state !== "down" && Math.abs(hp.y - fp.y) < 1.2) {
        f.cooldown = this.rng.range(d.cooldown[0], d.cooldown[1]);
        this.startAttack(f, d.attack, "enemy");
        return;
      }
    } else if (d.ai === "ranged") {
      const [near, far] = d.prefer ?? [5, 8];
      if (dist < near) {
        want = -Math.sign(dx) * d.speed;
        if (this.wallAhead(f, -Math.sign(dx), 0.8) || fp.x < 1.2 || fp.x > this.stage.length - 1.2) want = 0;
        for (const k of this.locks) if (fp.x < k.lx + 1.2 || fp.x > k.rx - 1.2) want = 0;
      } else if (dist > far) want = Math.sign(dx) * d.speed;
      if (f.cooldown <= 0 && dist < 13 && Math.abs(hp.y - fp.y) < 3) {
        f.cooldown = this.rng.range(d.cooldown[0], d.cooldown[1]);
        f.state = "draw";
        f.stateT = 0;
        f.body.setLinearVelocity({ x: 0, y: v.y });
        return;
      }
    } else if (d.ai === "boss") {
      this.bossThink(f, dx, dist);
      if (f.attack || (f.state as FState) === "slam") return;
      const range = (d.range ?? 1.6) * f.scale * 0.8;
      if (dist > range) want = Math.sign(dx) * d.speed;
      else if (f.cooldown <= 0) {
        f.cooldown = this.rng.range(d.cooldown[0], d.cooldown[1]);
        this.startAttack(f, d.attack, "enemy");
        return;
      }
    }

    // archers on a platform stay on it
    if (d.ai === "ranged" && want !== 0 && this.onPlatform(f) && !this.groundAhead(f, Math.sign(want))) want = 0;
    if (want !== 0 && f.grounded && this.wallAhead(f, Math.sign(want))) {
      f.body.setLinearVelocity({ x: v.x, y: 9.5 });
      f.grounded = false;
      return;
    }
    f.body.setLinearVelocity({ x: approach(v.x, want, (f.grounded ? 40 : 15) * DT), y: v.y });
  }

  private bossThink(f: Fighter, dx: number, dist: number) {
    const d = f.def!;
    const frac = f.hp / f.hpMax;
    const at = d.summonAt ?? [];
    if (f.summoned < at.length && frac <= at[f.summoned]) {
      f.summoned++;
      const fp = this.feet(f);
      const [l, r] = this.bounds();
      for (const [i, type] of (d.summon ?? []).entries()) {
        const x = clamp(fp.x + (i % 2 === 0 ? -5 : 5), l + 0.6, r - 0.6);
        const e = this.makeFighter(type, x, ENEMIES[type], f.waveIndex);
        e.cooldown = 1.2;
      }
      this.events.push({ t: "summon", x: fp.x, y: fp.y });
    }
    if (f.slamCd <= 0 && dist > 2.4 && dist < 9 && f.grounded && d.slam) {
      f.slamCd = this.rng.range(4.5, 6.5) * (frac < 0.5 ? 0.75 : 1);
      f.state = "slam";
      f.stateT = 0;
      f.slamPhase = 0;
      f.facing = Math.sign(dx) || f.facing;
    }
  }

  private stepSlam(f: Fighter) {
    const d = f.def!;
    const v = f.body.getLinearVelocity();
    if (f.slamPhase === 0) {
      f.body.setLinearVelocity({ x: approach(v.x, 0, 40 * DT), y: v.y });
      if (f.stateT > 0.45) {
        const hp = this.feet(this.hero), fp = this.feet(f);
        f.slamPhase = 1;
        f.stateT = 0;
        f.body.setLinearVelocity({ x: clamp((hp.x - fp.x) / 0.8, -9, 9), y: 10.5 });
        f.grounded = false;
      }
    } else if (f.slamPhase === 1) {
      if (f.stateT > 0.2 && f.grounded) {
        f.slamPhase = 2;
        f.stateT = 0;
        f.body.setLinearVelocity({ x: 0, y: 0 });
        const fp = this.feet(f);
        this.events.push({ t: "slam", x: fp.x, y: fp.y });
        const slam = d.slam!;
        const h = this.hero;
        const hp = this.feet(h);
        const heroOnGround = h.ragdoll ? true : h.grounded;
        if (h.alive && heroOnGround && Math.abs(hp.x - fp.x) <= (slam.radius ?? 2.5) && hp.y - fp.y < 0.9) {
          const dir = Math.sign(hp.x - fp.x) || 1;
          this.damage(h, f.atk * slam.dmg, { x: fp.x, dir, push: [slam.push[0] * dir, slam.push[1]], knockdown: true, guardBreak: true, team: "enemy", kind: "slam" });
        }
        for (const p of this.props) {
          if (p.held || p.broken) continue;
          const pp = p.body.getPosition();
          if (Math.abs(pp.x - fp.x) < 3.5) p.body.setLinearVelocity({ x: Math.sign(pp.x - fp.x) * 2, y: 5 });
        }
      }
      if (f.stateT > 2) { f.slamPhase = 2; f.stateT = 0; }
    } else if (f.stateT > 0.6) {
      f.state = "idle";
      f.stateT = 0;
      f.cooldown = 0.4;
    }
  }

  // ---------------------------------------------------------------- world objects

  private stepProps() {
    for (const p of this.props) {
      if (p.held || p.broken) continue;
      if (p.flying && p.body.getLinearVelocity().length() < 3.5) { p.flying = false; p.flyHits.clear(); }
      const pos = p.body.getPosition();
      if (pos.y < -5) p.body.setTransform({ x: clamp(pos.x, 1, this.stage.length - 1), y: 3 }, 0);
    }
  }

  private solidAt(x: number, y: number): boolean {
    if (y <= 0) return true;
    if (x <= 0 || x >= this.stage.length) return true;
    for (const s of this.stage.steps) if (x >= s.x && x <= s.x + s.w && y <= s.h) return true;
    for (const k of this.locks) if (Math.abs(x - k.lx) < 0.15 || Math.abs(x - k.rx) < 0.15) return true;
    return false;
  }

  private stepArrows() {
    for (const a of this.arrows) {
      if (a.stuck > 0) {
        a.stuck += DT;
        if (a.stuck > 2.5) a.dead = true;
        continue;
      }
      const x0 = a.px;
      a.vy -= a.g * DT;
      a.x += a.vx * DT;
      a.y += a.vy * DT;
      a.px = a.x;
      if (this.solidAt(a.x, a.y)) { a.stuck = 0.001; continue; }
      if (a.y < -2 || a.x < -2 || a.x > this.stage.length + 2) { a.dead = true; continue; }
      for (const t of this.fighters) {
        if (!t.alive || t.team === a.team) continue;
        const tp = this.feet(t);
        const hw = HALF_W * t.scale + (t.ragdoll ? 0.3 : 0.05);
        const top = tp.y + (t.ragdoll ? 0.8 : 1.8 * t.scale);
        if (Math.max(x0, a.x) > tp.x - hw && Math.min(x0, a.x) < tp.x + hw && a.y > tp.y - 0.1 && a.y < top) {
          if (t.team === "hero" && t.invuln > 0) continue;
          const dir = Math.sign(a.vx) || 1;
          this.damage(t, a.dmg, { x: a.x - dir, dir, push: a.push, knockdown: false, guardBreak: false, team: a.team, kind: "arrow" });
          a.dead = true;
          break;
        }
      }
    }
  }

  private stepPickups() {
    const h = this.hero;
    const hp = this.feet(h);
    for (const p of this.pickups) {
      p.t += DT;
      if (p.kind === "coin" && p.t > 0.55 && h.alive) {
        // fly to the hero
        const tx = hp.x - p.x, ty = hp.y + 1.1 - p.y;
        const d = Math.hypot(tx, ty);
        const sp = Math.min(22, 6 + p.t * 14);
        p.x += (tx / (d || 1)) * sp * DT;
        p.y += (ty / (d || 1)) * sp * DT;
        if (d < 0.45) {
          p.done = true;
          this.runCoins += p.value;
          this.events.push({ t: "coin", x: p.x, y: p.y });
        }
        continue;
      }
      if (!p.rest) {
        p.vy -= 20 * DT;
        p.x += p.vx * DT;
        p.y += p.vy * DT;
        p.x = clamp(p.x, 0.5, this.stage.length - 0.5);
        const gy = this.groundAt(p.x) + 0.15;
        if (p.y < gy) {
          p.y = gy;
          if (Math.abs(p.vy) < 2) { p.rest = true; p.vx = 0; p.vy = 0; }
          else { p.vy = -p.vy * 0.35; p.vx *= 0.6; }
        }
      }
      if (p.kind === "kit" && h.alive && !h.ragdoll && Math.abs(hp.x - p.x) < 0.75 && p.y - hp.y < 1.8 && p.y - hp.y > -0.5 && p.t > 0.3) {
        p.done = true;
        const amount = Math.round(h.hpMax * p.value * this.kitMul);
        h.hp = Math.min(h.hpMax, h.hp + amount);
        this.events.push({ t: "kit", x: p.x, y: p.y, amount });
      }
    }
  }

  private stepWaves() {
    const hx = this.feet(this.hero).x;
    this.stage.waves.forEach((w, i) => {
      if (!this.waveFired[i] && hx >= w.at && this.hero.alive) {
        // waves fire in order: a later trigger waits for the earlier locked wave
        for (let j = 0; j < i; j++) if (!this.waveFired[j]) return;
        // ...and a fence still up holds back every later wave (Rice Terraces' last wave triggers just inside its fence)
        for (const k of this.locks) if (k.wave < i) return;
        this.waveFired[i] = true;
        for (const sp of w.spawn) this.makeFighter(sp.type, sp.x, ENEMIES[sp.type], i, sp.y);
        if (w.lock) {
          const maxX = Math.max(...w.spawn.map((s) => s.x));
          const minX = Math.min(...w.spawn.map((s) => s.x));
          // the fence always encloses the wave's own spawns (an ambush from behind included)
          const lx = Math.max(0.3, Math.min(w.lockLeft ?? w.at - 2.5, minX - 1.5));
          const rx = Math.min(this.stage.length - 0.3, w.lockRight ?? maxX + 4);
          this.locks.push({ wave: i, left: this.makeWall(lx), right: this.makeWall(rx), lx, rx });
        }
        const boss = this.fighters.find((f) => f.def?.boss && f.waveIndex === i);
        if (boss) this.bossId = boss.id;
        this.events.push({ t: "wave", index: i, lock: !!w.lock });
      }
    });
    this.stage.waves.forEach((_, i) => {
      if (!this.waveFired[i] || this.waveCleared[i]) return;
      if (this.fighters.some((f) => f.waveIndex === i && f.alive)) return;
      this.waveCleared[i] = true;
      const k = this.locks.find((l) => l.wave === i);
      if (k) {
        this.world.destroyBody(k.left);
        this.world.destroyBody(k.right);
        this.locks = this.locks.filter((l) => l !== k);
        this.events.push({ t: "unlock" });
      }
    });
    const open = !this.stage.clearToExit || (this.waveCleared.every(Boolean) && !this.fighters.some((f) => f.team === "enemy" && f.alive));
    if (open && !this.portalOpen) {
      this.portalOpen = true;
      this.events.push({ t: "portal" });
    }
  }

  private makeWall(x: number): pl.Body {
    const b = this.world.createBody({ type: "static", position: { x, y: 10 } });
    b.createFixture({ shape: new pl.Box(0.1, 10), filterCategoryBits: CAT_WALL });
    return b;
  }

  private checkPortal() {
    if (!this.portalOpen || !this.hero.alive || this.hero.ragdoll) return;
    if (Math.abs(this.feet(this.hero).x - this.portalX) < 0.9) {
      this.status = "won";
      this.dropHeld(this.hero);
    }
  }

  // ---------------------------------------------------------------- level-up cards

  private offerCards() {
    const pool = ABILITIES.filter((a) => this.stacks(a.id) < a.max);
    const picks: AbilityDef[] = [];
    while (picks.length < 3 && pool.length > 0) {
      const i = Math.floor(this.rng.next() * pool.length);
      picks.push(pool.splice(i, 1)[0]);
    }
    if (picks.length === 0) { this.pendingLevels = 0; return; }
    this.cards = picks;
    this.status = "cards";
    this.events.push({ t: "levelup" });
  }

  chooseCard(i: number) {
    if (this.status !== "cards") return;
    const a = this.cards[clamp(i, 0, this.cards.length - 1)];
    this.abilities[a.id] = this.stacks(a.id) + 1;
    if (a.id === "toughskin") {
      const add = Math.round(HERO.hp * a.value);
      this.hero.hpMax += add;
      this.hero.hp += add;
    }
    this.pendingLevels--;
    this.cards = [];
    this.status = "play";
    if (this.pendingLevels > 0) {
      // more than one level at once: the next offer follows straight away
      this.offerCards();
      if ((this.status as Status) === "cards") return;
    }
    this.hero.invuln = Math.max(this.hero.invuln, 0.6);
    this.prevInput = { ...ALL_HELD };
  }

  // ---------------------------------------------------------------- revive / end

  revive() {
    if (this.status !== "dead" && this.status !== "dying") return;
    const h = this.hero;
    this.revivesUsed++;
    h.alive = true;
    h.hp = Math.round(h.hpMax * HERO.reviveHp);
    if (h.ragdoll) this.getUp(h);
    h.state = "getup";
    h.stateT = 0;
    h.invuln = HERO.reviveInvuln;
    h.stun = 0;
    const hp = this.feet(h);
    for (const f of this.fighters) {
      if (f.team !== "enemy" || !f.alive) continue;
      const fp = this.feet(f);
      const dx = fp.x - hp.x;
      if (Math.abs(dx) < 4.5) {
        const dir = Math.sign(dx) || 1;
        if (f.def?.boss) f.body.setLinearVelocity({ x: dir * 6, y: 3 });
        else if (!f.ragdoll) this.knockDown(f, dir * 7, 4);
      }
    }
    for (const a of this.arrows) if (a.team === "enemy") a.dead = true;
    this.events.push({ t: "revive", x: hp.x, y: hp.y });
    this.status = "play";
    this.prevInput = { ...ALL_HELD };
  }

  giveUp() {
    if (this.status === "dead" || this.status === "dying" || this.status === "play" || this.status === "cards") this.status = "lost";
  }

  /** Cheat used by tests and the console helper: kill every enemy and open the portal. */
  clearAll() {
    this.stage.waves.forEach((w, i) => {
      if (!this.waveFired[i]) {
        this.waveFired[i] = true;
        for (const sp of w.spawn) this.makeFighter(sp.type, sp.x, ENEMIES[sp.type], i, sp.y);
      }
    });
    for (const f of this.fighters) if (f.team === "enemy" && f.alive) this.kill(f, 0, 0);
    this.stepWaves();
  }

  score(): number {
    const won = this.status === "won";
    return this.kills * 100 + (won ? 1000 + Math.round(Math.max(0, this.hero.hp)) : 0);
  }

  enemiesAlive(): number {
    return this.fighters.filter((f) => f.team === "enemy" && f.alive).length;
  }

  boss(): Fighter | null {
    return this.fighters.find((f) => f.id === this.bossId) ?? null;
  }

  // ---------------------------------------------------------------- poses

  /** Picks the motion (clip) for what the fighter is doing and cross-fades into it. Look only. */
  private updatePose(f: Fighter) {
    if (f.ragdoll) return;
    const v = f.body.getLinearVelocity();
    let id: string;
    let target: Pose;
    let fade = 0.1;
    let restart = false;
    f.animFace = undefined;
    if (f.grounded && Math.abs(v.x) > 0.6) {
      const sp = Math.abs(v.x);
      f.runPhase = (f.runPhase + (sp * DT) / (STRIDE.walk + (STRIDE.run - STRIDE.walk) * runWeight(sp))) % 1;
    }
    if (f.state === "attack" && f.attack) {
      const a = f.attack;
      const c = CLIPS[a.def.id] ?? CLIPS.jab;
      restart = a !== f.animAttack;
      f.animAttack = a;
      const out: { face?: AnimFace } = {};
      target = sampleMove(c, attackTime(c, a.t / a.dur, a.def.hit), this.restPose(f, v), out);
      f.animFace = out.face;
      id = "attack";
      fade = 0.05;
    } else if (f.state === "hurt") {
      id = f.hurtZone === "high" ? "hurtHigh" : f.hurtZone === "low" ? "hurtLow" : "hurt";
      restart = id === f.blend.id && f.stateT < f.animT;
      target = sampleClip(CLIPS[id], f.stateT);
      fade = 0.04;
    } else if (f.state === "getup") {
      id = "getup";
      target = sampleClip(CLIPS.getup, f.stateT, this.restPose(f, v));
      fade = 0.05;
    } else if (f.state === "draw") {
      // the Quill's draw lasts its own time: stretch the clip over it
      id = "draw";
      const out: { face?: AnimFace } = {};
      target = sampleClip(CLIPS.bowDraw, (f.stateT * CLIPS.bowDraw.dur) / (f.def?.draw ?? 0.7), this.restPose(f, v), out);
      f.animFace = out.face;
      fade = 0.06;
    } else if (f.state === "slam") {
      id = "slam" + f.slamPhase;
      const c = f.slamPhase === 0 ? CLIPS.slamWind : f.slamPhase === 1 ? CLIPS.slamAir : CLIPS.slamHit;
      const out: { face?: AnimFace } = {};
      target = sampleClip(c, f.stateT, this.restPose(f, v), out);
      f.animFace = out.face;
      fade = f.slamPhase === 2 ? 0.03 : 0.08;
    } else if (f.state === "toss") {
      id = "toss";
      const out: { face?: AnimFace } = {};
      target = sampleClip(CLIPS.toss, f.tossT, this.restPose(f, v), out);
      f.animFace = out.face;
      fade = 0.06;
    } else {
      target = this.restPose(f, v);
      id = this.restId(f, v);
      fade = id === "land" ? 0.04 : id === "air" ? 0.06 : 0.12;
    }
    // a one-off move (pick up, throw, block) plays over standing, moving or jumping
    if (f.act) {
      const c = CLIPS[f.act.id];
      if (!c || f.act.t >= c.dur || (f.state !== "idle" && f.state !== "run" && f.state !== "air")) f.act = null;
      else {
        const out: { face?: AnimFace } = {};
        restart = f.blend.id === "act:" + f.act.id && f.act.t === 0;
        target = sampleMove(c, f.act.t, target, out);
        f.animFace = out.face;
        id = "act:" + f.act.id;
        fade = 0.04;
        f.act.t += DT;
      }
    }
    f.animT = f.stateT;
    f.pose = f.blend.step(id, target, DT, fade, f.pose, restart);
  }

  /** Which standing loop a fighter uses. */
  private standClip(f: Fighter): string {
    if (f.held) return "holdIdle";
    if (f.weapon === "axe") return "axeIdle";
    if (f.weapon === "sword" || f.def?.boss) return "swordIdle";
    if (f.def?.ai === "guard") return "block";
    if (f.team === "hero" && !this.heroNear) return "calm";
    return "stance";
  }

  private restId(f: Fighter, v: { x: number; y: number }): string {
    if (!f.grounded) return "air";
    if (f.landT > 0) return "land";
    if (Math.abs(v.x) > 0.6) return "move";
    return "stand:" + this.standClip(f);
  }

  /** What the fighter shows when not attacking: standing loop, walk / run, in the air, landing. */
  private restPose(f: Fighter, v: { x: number; y: number }): Pose {
    if (!f.grounded) return f.held ? POSE.holdIdle : sampleClip(CLIPS.air, airPhase(v.y, HERO.jumpSpeed));
    const sp = Math.abs(v.x);
    const base = sp > 0.6
      ? locoPose(f.runPhase, sp, f.held ? "hold" : f.team === "enemy" || this.heroNear ? "fight" : "plain")
      : sampleClip(CLIPS[this.standClip(f)], this.time + f.id * 0.37);
    return f.landT > 0 ? sampleClip(CLIPS.land, CLIPS.land.dur - f.landT, base) : base;
  }
}

export const HERO_MOD: Record<string, number> = Object.fromEntries(ABILITIES.map((a) => [a.id, a.value]));
