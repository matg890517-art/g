/**
 * Planck.js setup shared by DareHop 2D physics games (Tumble Tanks, Stickman Archero, …).
 *
 * Conventions
 * - Units are metres, seconds, kilograms. PPM pixels = 1 metre when drawn.
 * - y points DOWN (same as the screen), so gravity is +y and a positive angle turns clockwise.
 *   Phaser positions and rotations can then be copied straight from the bodies (× PPM).
 * - Fixed time step of 1/60 s. advance() runs as many steps as the frame time needs
 *   (times the game speed, for ?speed=N), never more than MAX_STEPS per frame.
 * - Contacts are queued during the step and handed to your handlers after it,
 *   so handlers may create and destroy bodies safely.
 *
 * No Phaser import here: the same code runs in Node for `npm test`.
 */
import { World, Vec2, type Body, type Contact, type Fixture } from "planck";

/** Pixels per metre when drawing. */
export const PPM = 32;
/** One physics step. */
export const STEP = 1 / 60;
/** Most steps run in one frame (stops the "spiral of death" on slow phones and at ?speed=8). */
export const MAX_STEPS = 10;

/** What we hang on every body and fixture as userData. */
export interface Tag<T = unknown> {
  /** Kind of thing, e.g. "ground", "tank", "bullet". Contact handlers match on it. */
  tag: string;
  /** Your game object (a Tank, a Bullet …). */
  ref?: T;
  /** Fill colour for the plain-shape renderer (0xRRGGBB). */
  color?: number;
  /** Outline colour for the plain-shape renderer. */
  line?: number;
  /** Skip in the plain-shape renderer (the game draws it itself). */
  hidden?: boolean;
}

/** Collision categories (bits). Games may define their own; these are the ones Tumble Tanks uses. */
export const CAT = {
  GROUND: 0x0001,
  PLAYER: 0x0002,
  ENEMY: 0x0004,
  PLAYER_SHOT: 0x0008,
  ENEMY_SHOT: 0x0010,
  DEBRIS: 0x0020,
  PICKUP: 0x0040,
  WALL: 0x0080,
} as const;

export interface ContactEvent<A = unknown, B = unknown> {
  a: Tag<A>;
  b: Tag<B>;
  fa: Fixture;
  fb: Fixture;
  /** World point of the first contact point (metres), when Planck gives one. */
  point: { x: number; y: number } | null;
  /** Speed along the contact normal when it began (m/s); use it for "hard hit" sounds and damage. */
  approachSpeed: number;
}

type Handler = (e: ContactEvent<any, any>) => void;

/**
 * A Planck world with a fixed step, tag-based contact handlers and safe body removal.
 */
export class PhysicsWorld {
  readonly world: World;
  /** Steps run since the start (one step = STEP seconds). */
  steps = 0;
  private acc = 0;
  private handlers = new Map<string, Handler[]>();
  private queue: ContactEvent[] = [];
  private toRemove = new Set<Body>();

  constructor(gravityY = 10) {
    this.world = new World({ gravity: new Vec2(0, gravityY) });
    this.world.on("begin-contact", (c: Contact) => this.onBegin(c));
  }

  /** Seconds of simulated time so far. */
  get time(): number {
    return this.steps * STEP;
  }

  /**
   * Calls `fn` after each step for every new contact between a fixture tagged `tagA` and one
   * tagged `tagB` (either order; the event's `a` is always the `tagA` side).
   * The tag is read from the fixture's userData, then from its body's.
   */
  onContact<A = unknown, B = unknown>(tagA: string, tagB: string, fn: (e: ContactEvent<A, B>) => void): void {
    const key = tagA + "|" + tagB;
    const list = this.handlers.get(key) ?? [];
    list.push(fn as Handler);
    this.handlers.set(key, list);
  }

  /**
   * Runs `fn` inside the step for every touching contact before it is solved.
   * `contact.setEnabled(false)` there lets the two bodies pass through each other for that step.
   */
  onPreSolve(fn: (c: Contact) => void): void {
    this.world.on("pre-solve", fn);
  }

  /** Removes the body after the current step (safe inside handlers). */
  remove(body: Body | null | undefined): void {
    if (body) this.toRemove.add(body);
  }

  /**
   * Runs one fixed step, then the contact handlers, then pending removals.
   * Call your own game logic (`beforeStep`) here so it also runs at the fixed rate.
   */
  step(beforeStep?: (dt: number) => void): void {
    beforeStep?.(STEP);
    this.world.step(STEP, 8, 3);
    this.steps++;
    this.flush();
  }

  /**
   * Advances by `frameSeconds × speed` of game time in fixed steps.
   * @returns how many steps ran.
   */
  advance(frameSeconds: number, speed = 1, beforeStep?: (dt: number) => void): number {
    this.acc += Math.min(frameSeconds, 0.1) * speed;
    let n = 0;
    while (this.acc >= STEP && n < MAX_STEPS) {
      this.step(beforeStep);
      this.acc -= STEP;
      n++;
    }
    if (n === MAX_STEPS) this.acc = 0;
    return n;
  }

  /** Destroys every body (call when a level ends). */
  clear(): void {
    for (let b = this.world.getBodyList(); b; ) {
      const next = b.getNext();
      this.world.destroyBody(b);
      b = next;
    }
    this.queue.length = 0;
    this.toRemove.clear();
  }

  private onBegin(c: Contact): void {
    const fa = c.getFixtureA();
    const fb = c.getFixtureB();
    const ta = tagOf(fa);
    const tb = tagOf(fb);
    if (!ta || !tb) return;
    const wm = c.getWorldManifold(null);
    const p = wm && wm.points.length ? { x: wm.points[0].x, y: wm.points[0].y } : null;
    let approach = 0;
    if (wm) {
      const va = fa.getBody().getLinearVelocity();
      const vb = fb.getBody().getLinearVelocity();
      approach = Math.abs((va.x - vb.x) * wm.normal.x + (va.y - vb.y) * wm.normal.y);
    }
    this.queue.push({ a: ta, b: tb, fa, fb, point: p, approachSpeed: approach });
  }

  private flush(): void {
    const q = this.queue;
    this.queue = [];
    for (const e of q) {
      const direct = this.handlers.get(e.a.tag + "|" + e.b.tag);
      if (direct) for (const h of direct) h(e);
      if (e.a.tag !== e.b.tag) {
        const swapped = this.handlers.get(e.b.tag + "|" + e.a.tag);
        if (swapped) {
          const s: ContactEvent = { a: e.b, b: e.a, fa: e.fb, fb: e.fa, point: e.point, approachSpeed: e.approachSpeed };
          for (const h of swapped) h(s);
        }
      }
    }
    if (this.toRemove.size) {
      for (const b of this.toRemove) this.world.destroyBody(b);
      this.toRemove.clear();
    }
  }
}

/** The Tag on a fixture, or on its body. */
export function tagOf(f: Fixture): Tag | null {
  return (f.getUserData() as Tag) ?? (f.getBody().getUserData() as Tag) ?? null;
}

/** Shortest signed difference between two angles (radians), in (-π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Angle wrapped to (-π, π]. */
export function wrapAngle(a: number): number {
  return angleDiff(a, 0);
}
