import Phaser from "phaser";
import { MAMA_RIG, MAMA_H, MAMA_FAR_EYE, PUFF_RIG, PUFF_H, RigPart } from "./rig-data";

/**
 * Mama and the pufflings built from separate parts (art/rig, cut by tools/prep-rig.ts), so wings flap,
 * eyes blink and heads turn. Each character is a container: the game moves and sizes the outer one,
 * the animations move an inner `rig` and the parts, so the two never fight.
 */

const TEX = (key: string) => `rig.${key}`;

/** Every texture the characters use: key -> file (loaded in BootScene). */
export const RIG_FILES: Record<string, string> = Object.fromEntries([
  ...[...MAMA_RIG, ...PUFF_RIG].map((p) => [TEX(p.key), `art/rig/${p.key}.png`]),
  [TEX("bubble"), "art/rig/bubble.png"],
]);

function find(rig: RigPart[], key: string): RigPart {
  const p = rig.find((q) => q.key === key);
  if (!p) throw new Error(`rig part ${key} missing`);
  return p;
}

/** A part image with its pivot at (ox, oy) of the texture, placed relative to `rel`. */
function part(scene: Phaser.Scene, p: RigPart, ox = 0.5, oy = 0.5, rel = { x: 0, y: 0 }): Phaser.GameObjects.Image {
  return scene.add.image(p.x + (ox - 0.5) * p.w - rel.x, p.y + (oy - 0.5) * p.h - rel.y, TEX(p.key)).setOrigin(ox, oy);
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Shared clean-up: timers and tweens die with the character. */
abstract class Character extends Phaser.GameObjects.Container {
  protected rig: Phaser.GameObjects.Container;
  private timers: Phaser.Time.TimerEvent[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.rig = scene.add.container(0, 0);
    this.add(this.rig);
    scene.add.existing(this);
  }

  protected later(ms: number, fn: () => void): void {
    const t = this.scene.time.delayedCall(ms, () => { this.timers = this.timers.filter((q) => q !== t); if (this.active) fn(); });
    this.timers.push(t);
  }

  /** Every game object the animations touch. */
  protected abstract animated(): Phaser.GameObjects.GameObject[];

  destroy(fromScene?: boolean): void {
    if (this.scene) {
      for (const t of this.timers) t.remove();
      this.scene.tweens.killTweensOf([this.rig, ...this.animated()]);
    }
    this.timers = [];
    super.destroy(fromScene);
  }
}

// ------------------------------------------------------------------ Mama
export type MamaMood = "idle" | "happy" | "sad";

export class Mama extends Character {
  private torso!: Phaser.GameObjects.Image;
  private head!: Phaser.GameObjects.Container;
  private wingL!: Phaser.GameObjects.Image;
  private wingR!: Phaser.GameObjects.Image;
  private feet: Phaser.GameObjects.Image[] = [];
  private face: Record<string, Phaser.GameObjects.Image> = {};
  private farLid!: Phaser.GameObjects.Graphics;
  private mood: MamaMood = "idle";
  private tilt = 0;
  private headY = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, heightPx: number) {
    super(scene, x, y);
    const P = (k: string) => find(MAMA_RIG, k);
    this.wingL = part(scene, P("mWingL"), 0.82, 0.12);
    this.feet = [part(scene, P("mFootL"), 0.5, 0.15), part(scene, P("mFootR"), 0.5, 0.15)];
    this.torso = part(scene, P("mBody"), 0.5, 1);
    // The head turns on its neck: a point low in the middle of the head part.
    const hp = P("mHead");
    const neck = { x: hp.x, y: hp.y + hp.h * 0.38 };
    this.headY = neck.y;
    this.head = scene.add.container(neck.x, neck.y);
    this.head.add(part(scene, hp, 0.5, 0.5, neck));
    const addFace = (k: string, visible = false) => {
      this.face[k] = part(scene, P(k), 0.5, 0.5, neck).setVisible(visible);
      this.head.add(this.face[k]);
    };
    for (const k of ["mEyeSad", "mEyeHappy", "mEyeClosed"]) addFace(k);
    // The far eye (behind the beak) blinks with a lid drawn here.
    const fe = MAMA_FAR_EYE;
    const fx = hp.x + fe.x - neck.x, fy = hp.y + fe.y - neck.y;
    this.farLid = scene.add.graphics().setVisible(false);
    this.farLid.fillStyle(0xf4e6ea, 1).fillEllipse(fx, fy, fe.w * 1.15, fe.h * 1.1);
    this.farLid.lineStyle(Math.max(2, fe.h * 0.1), 0x22161f, 1).beginPath();
    this.farLid.arc(fx, fy - fe.h * 0.15, fe.w * 0.45, Phaser.Math.DegToRad(20), Phaser.Math.DegToRad(160), false).strokePath();
    this.head.add(this.farLid);
    // Beaks go over the eye patches (a patch's skin would otherwise cover the beak's base).
    addFace("mBeakSmile", true);
    addFace("mBeakOpen");
    addFace("mBeakSad");
    this.wingR = part(scene, P("mWingR"), 0.18, 0.12);
    this.rig.add([this.wingL, ...this.feet, this.torso, this.head, this.wingR]);
    this.setScale(heightPx / MAMA_H);
    this.idle();
    this.blinkLoop();
  }

  protected animated(): Phaser.GameObjects.GameObject[] {
    return [this.torso, this.head, this.wingL, this.wingR, ...this.feet, ...Object.values(this.face), this.farLid];
  }

  /** Breathing and a slow wing sway, forever. */
  private idle(): void {
    const tw = this.scene.tweens;
    tw.add({ targets: this.torso, scaleY: 1.025, scaleX: 0.99, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    tw.add({ targets: this.head, y: this.headY - MAMA_H * 0.008, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    tw.add({ targets: this.wingL, angle: { from: -2, to: 3 }, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    tw.add({ targets: this.wingR, angle: { from: 2, to: -3 }, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  }

  private blinkLoop(): void {
    this.later(rnd(1800, 4500), () => {
      if (this.mood !== "happy") {
        this.face.mEyeClosed.setVisible(true);
        this.farLid.setVisible(true);
        this.later(120, () => { this.face.mEyeClosed.setVisible(false); this.farLid.setVisible(false); });
      }
      this.blinkLoop();
    });
  }

  setMood(m: MamaMood): this {
    this.mood = m;
    this.face.mEyeHappy.setVisible(m === "happy");
    this.face.mBeakOpen.setVisible(m === "happy");
    this.face.mEyeSad.setVisible(m === "sad");
    this.face.mBeakSad.setVisible(m === "sad");
    this.face.mBeakSmile.setVisible(m === "idle");
    this.face.mEyeClosed.setVisible(false);
    this.farLid.setVisible(m === "happy");
    this.turnHead();
    // Sad: wings hang a little lower and the whole body sinks.
    this.scene.tweens.add({ targets: this.rig, y: m === "sad" ? MAMA_H * 0.015 : 0, duration: 250 });
    return this;
  }

  /** Aim angle in degrees (90 = straight up): she looks up toward the shot. */
  look(angle: number): void {
    this.tilt = -3 - Phaser.Math.Clamp((angle - 20) / 140, 0, 1) * 12;
    this.turnHead();
  }

  private headTween?: Phaser.Tweens.Tween;
  private turnHead(): void {
    const a = this.mood === "sad" ? 12 : this.mood === "happy" ? -8 : this.tilt;
    this.headTween?.stop();
    this.headTween = this.scene.tweens.add({ targets: this.head, angle: a, duration: 180, ease: "Sine.Out" });
  }

  /** A little bob and a flick of the near wing as the shell fires. */
  shoot(): void {
    this.scene.tweens.add({ targets: this.rig, scaleY: 0.94, scaleX: 1.03, duration: 80, yoyo: true, ease: "Quad.Out" });
    this.scene.tweens.add({ targets: this.wingR, angle: -28, duration: 90, yoyo: true, ease: "Quad.Out" });
  }

  /** Hop and flap: a puffling is free. */
  cheer(): void {
    this.setMood("happy");
    const tw = this.scene.tweens;
    tw.add({ targets: this.rig, y: -MAMA_H * 0.08, duration: 160, yoyo: true, repeat: 1, ease: "Quad.Out" });
    tw.add({ targets: this.wingL, angle: 40, duration: 90, yoyo: true, repeat: 3, ease: "Sine.InOut" });
    tw.add({ targets: this.wingR, angle: -40, duration: 90, yoyo: true, repeat: 3, ease: "Sine.InOut" });
  }

  /** Big win: keeps dancing. */
  dance(): void {
    this.setMood("happy");
    const tw = this.scene.tweens;
    tw.add({ targets: this.rig, y: -MAMA_H * 0.07, duration: 220, yoyo: true, repeat: -1, ease: "Quad.Out" });
    tw.add({ targets: this.rig, angle: { from: -5, to: 5 }, duration: 440, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    tw.add({ targets: this.wingL, angle: 35, duration: 110, yoyo: true, repeat: -1 });
    tw.add({ targets: this.wingR, angle: -35, duration: 110, yoyo: true, repeat: -1 });
  }

  /** A puffling lands: a quick squeeze with both wings. */
  hug(): void {
    const tw = this.scene.tweens;
    tw.add({ targets: this.rig, scaleX: 1.06, scaleY: 0.97, duration: 120, yoyo: true });
    tw.add({ targets: this.wingR, angle: 25, duration: 140, yoyo: true });
  }

  /** Where a puffling flying home should land (outer-container local px, before this.scale). */
  get homePoint(): { x: number; y: number } {
    return { x: this.x + MAMA_H * 0.22 * this.scaleX, y: this.y - MAMA_H * 0.35 * this.scaleY };
  }
}

// ------------------------------------------------------------------ Puffling
export type PuffMood = "idle" | "scared" | "happy";

export class Puff extends Character {
  private parts: Record<string, Phaser.GameObjects.Image> = {};
  private mood: PuffMood = "idle";
  private bottom: number;

  constructor(scene: Phaser.Scene, x: number, y: number, heightPx: number) {
    super(scene, x, y);
    const P = (k: string) => find(PUFF_RIG, k);
    const body = P("pBody");
    // The rig sways on the bottom of the body.
    this.bottom = body.y + body.h / 2;
    this.rig.setPosition(0, this.bottom);
    const rel = { x: 0, y: this.bottom };
    const add = (k: string, ox = 0.5, oy = 0.5, visible = true) => {
      const im = part(scene, P(k), ox, oy, rel).setVisible(visible);
      this.parts[k] = im;
      this.rig.add(im);
    };
    add("pWingL", 0.88, 0.55);
    add("pWingR", 0.12, 0.55);
    add("pBody");
    add("pTuft", 0.5, 1);
    add("pFootL", 0.5, 0.2);
    add("pFootR", 0.5, 0.2);
    for (const k of ["pEyeScared", "pEyeHappy", "pEyeClosed"]) { add(k, 0.5, 0.5, false); add(`${k}L`, 0.5, 0.5, false); }
    add("pBeakOpen", 0.5, 0.5, false);
    add("pBeakScared", 0.5, 0.5, false);
    this.setScale(heightPx / PUFF_H);
    this.idle();
    this.blinkLoop();
  }

  protected animated(): Phaser.GameObjects.GameObject[] { return Object.values(this.parts); }

  private idle(): void {
    const tw = this.scene.tweens, d = rnd(700, 950);
    tw.add({ targets: this.rig, angle: { from: -4, to: 4 }, duration: d, yoyo: true, repeat: -1, ease: "Sine.InOut", delay: rnd(0, 400) });
    tw.add({ targets: this.parts.pTuft, scaleY: 1.12, duration: d / 2, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  }

  private blinkLoop(): void {
    this.later(rnd(1500, 4200), () => {
      if (this.mood === "idle") {
        this.eyes("pEyeClosed", true);
        this.later(110, () => { if (this.mood === "idle") this.eyes("pEyeClosed", false); });
      }
      this.blinkLoop();
    });
  }

  private eyes(k: string, on: boolean): void {
    this.parts[k].setVisible(on);
    this.parts[`${k}L`].setVisible(on);
  }

  setMood(m: PuffMood): this {
    this.mood = m;
    this.eyes("pEyeClosed", false);
    this.eyes("pEyeScared", m === "scared");
    this.eyes("pEyeHappy", m === "happy");
    this.parts.pBeakScared.setVisible(m === "scared");
    this.parts.pBeakOpen.setVisible(m === "happy");
    return this;
  }

  /** Wings beating; `fast` for flying. */
  flap(fast: boolean): void {
    const d = fast ? 70 : 160;
    this.scene.tweens.add({ targets: this.parts.pWingL, angle: { from: 25, to: -30 }, duration: d, yoyo: true, repeat: -1 });
    this.scene.tweens.add({ targets: this.parts.pWingR, angle: { from: -25, to: 30 }, duration: d, yoyo: true, repeat: -1 });
    if (fast) {
      // Feet dangle while flying.
      this.scene.tweens.add({ targets: [this.parts.pFootL, this.parts.pFootR], angle: { from: -12, to: 12 }, duration: 180, yoyo: true, repeat: -1 });
    }
  }

  /** A quick tremble (a bubble landed next to it). */
  fright(): void {
    if (this.mood !== "idle") return;
    this.setMood("scared");
    this.scene.tweens.add({ targets: this.parts.pBody, x: this.parts.pBody.x + 3, duration: 40, yoyo: true, repeat: 4 });
    this.later(800, () => { if (this.mood === "scared") this.setMood("idle"); });
  }

  /** Taps a wing on the bubble wall (the trapped idle). */
  knock(): void {
    this.scene.tweens.add({ targets: this.parts.pWingR, angle: -45, duration: 110, yoyo: true, repeat: 2 });
  }
}

// ------------------------------------------------------------------ Trapped puffling
/** A puffling in a clear bubble; `diameter` in local px. */
export class Trapped extends Character {
  readonly puff: Puff;
  private bubble: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, diameter: number) {
    super(scene, x, y);
    this.puff = new Puff(scene, 0, diameter * 0.04, diameter * 0.74);
    this.bubble = scene.add.image(0, 0, TEX("bubble"));
    this.bubble.setScale(diameter / this.bubble.width);
    this.rig.add([this.puff, this.bubble]);
    this.knockLoop();
  }

  protected animated(): Phaser.GameObjects.GameObject[] { return [this.bubble]; }

  private knockLoop(): void {
    this.later(rnd(3000, 8000), () => {
      if (Math.random() < 0.5) {
        this.puff.knock();
        const s = this.bubble.scale;
        this.scene.tweens.add({ targets: this.bubble, scaleX: s * 1.05, scaleY: s * 0.97, duration: 110, yoyo: true, repeat: 2 });
      }
      this.knockLoop();
    });
  }

  fright(): void { this.puff.fright(); }

  destroy(fromScene?: boolean): void {
    // The inner puffling cleans its own timers.
    super.destroy(fromScene);
  }
}
