/**
 * Extra-strong, colourful effects drawn as SVG for this build (public/art/svg/*.svg), layered over the
 * pack's own effect animations. Particle shapes come from the six candy silhouettes (petal, star, drop,
 * berry, crescent, heart), tinted in each candy's colour; glows, rays, rings and beams use additive
 * light. Everything is short (under 0.7 s) and capped in count so the board stays readable and phones
 * keep 60 fps (doc: effects attractive but controlled).
 */
import Phaser from "phaser";

export const SVG_FX = ["flare", "glow", "ring", "burst", "beam", "petal", "star", "drop", "heart", "berry", "crescent", "sprinkle", "rainbow-ring"] as const;
const SVG_SIZE: Record<string, [number, number]> = { flare: [128, 128], glow: [256, 256], ring: [256, 256], burst: [256, 256], beam: [512, 96], sprinkle: [24, 64], "rainbow-ring": [256, 256] };

/** Booster icons drawn for this build (texture key = "bst-" + icon name). */
export const BOOSTER_ICONS = ["in1-trowel", "in2-rake", "in3-watering-can", "in4-breeze", "pre1-extra-moves", "pre2-striped-seed", "pre3-bomb-bulb"];

/** Loads the SVG effect textures and booster icons (rasterised once at load time). */
export function preloadSvgFx(scene: Phaser.Scene) {
  // Booster icons and badges: drawn as SVG (art-src/boosters), pre-rendered to PNG by tools/render_svg.mjs.
  for (const n of [...BOOSTER_ICONS, "badge-count", "badge-plus"]) scene.load.image(`bst-${n}`, `boosters/${n}.png`);
  for (const n of SVG_FX) {
    const [w, h] = SVG_SIZE[n] ?? [64, 64];
    scene.load.svg(`svg-${n}`, `svg/${n}.svg`, { width: w, height: h });
  }
}

/** Candy colours (red flower, yellow star, blue drop, purple berry, orange crescent, pink heart). */
export const CANDY_TINT = [0xff4f63, 0xffd23f, 0x4fb8f5, 0xa86be6, 0xff9a2e, 0xff7eb6];
const CANDY_SHAPE = ["svg-petal", "svg-star", "svg-drop", "svg-berry", "svg-crescent", "svg-heart"];
const PALETTE = [0xf47b91, 0x8edb9d, 0xffd66e, 0xa98ae5, 0x70c9f0, 0xf6b18c, 0xffffff];
const SPECTRUM = [0xff4f63, 0xff9a2e, 0xffd23f, 0x8edb9d, 0x4fb8f5, 0xa86be6];
const ADD = Phaser.BlendModes.ADD;

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

export class FxKit {
  private shapes: Emitter[] = [];
  private flares: Emitter;
  private chunks: Emitter;
  private layer: Phaser.GameObjects.Container;

  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
    this.layer = layer;
    for (const key of CANDY_SHAPE) {
      const e = scene.add.particles(0, 0, key, {
        emitting: false, speed: { min: 260, max: 720 }, angle: { min: 0, max: 360 }, lifespan: { min: 420, max: 720 },
        scale: { start: 1.05, end: 0.15 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 }, gravityY: 1300, maxAliveParticles: 140,
      });
      layer.add(e);
      this.shapes.push(e);
    }
    this.flares = scene.add.particles(0, 0, "svg-flare", {
      emitting: false, speed: { min: 60, max: 360 }, angle: { min: 0, max: 360 }, lifespan: { min: 260, max: 520 },
      scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 90 }, blendMode: ADD, maxAliveParticles: 160,
    });
    this.chunks = scene.add.particles(0, 0, "svg-berry", {
      emitting: false, speed: { min: 300, max: 900 }, angle: { min: 0, max: 360 }, lifespan: { min: 500, max: 800 },
      scale: { start: 0.8, end: 0.1 }, alpha: { start: 1, end: 0 }, gravityY: 1600, maxAliveParticles: 120,
    });
    layer.add([this.flares, this.chunks]);
  }

  private img(key: string, x: number, y: number, tint = 0xffffff, add = true) {
    const i = this.scene.add.image(x, y, key).setTint(tint);
    if (add) i.setBlendMode(ADD);
    this.layer.add(i);
    return i;
  }

  private fade(i: Phaser.GameObjects.Image, cfg: Omit<Phaser.Types.Tweens.TweenBuilderConfig, "targets">) {
    this.scene.tweens.add({ ...cfg, targets: i, onComplete: () => i.destroy() });
  }

  /** A soft coloured light flash. */
  flash(x: number, y: number, tint: number, size = 1.2, ms = 260, alpha = 0.85) {
    const g = this.img("svg-glow", x, y, tint).setScale(size * 0.35).setAlpha(alpha);
    this.fade(g, { scale: size, alpha: 0, duration: ms, ease: "Cubic.easeOut" });
  }

  /** Expanding shockwave ring. */
  ring(x: number, y: number, tint: number, to = 1.6, ms = 380, key = "svg-ring") {
    const r = this.img(key, x, y, tint).setScale(0.15).setAlpha(1);
    this.fade(r, { scale: to, alpha: 0, angle: key === "svg-rainbow-ring" ? 120 : 0, duration: ms, ease: "Cubic.easeOut" });
  }

  /** Spinning ray burst. */
  rays(x: number, y: number, tint: number, size = 1.4, ms = 420) {
    const b = this.img("svg-burst", x, y, tint).setScale(0.3).setAlpha(0.95);
    this.fade(b, { scale: size, alpha: 0, angle: 60, duration: ms, ease: "Quad.easeOut" });
  }

  sparks(x: number, y: number, tint: number, n = 4) {
    this.flares.setParticleTint(tint);
    this.flares.explode(n, x, y);
  }

  /** Burst of candy-shaped confetti in the candy's own colour. */
  candyBurst(x: number, y: number, color: number, n = 7) {
    const e = this.shapes[color] ?? this.shapes[0];
    e.setParticleTint(CANDY_TINT[color] ?? 0xffffff);
    e.explode(n, x, y);
  }

  /** One cleared candy. `power` grows with cascades. */
  match(x: number, y: number, color: number, power = 1) {
    this.candyBurst(x, y, color, Math.round(5 + power * 2));
    this.sparks(x, y, CANDY_TINT[color] ?? 0xffffff, 2 + power);
    this.flash(x, y, CANDY_TINT[color] ?? 0xffffff, 0.9 + power * 0.15, 240, 0.7);
  }

  /** Striped Candy: a bright beam along the row or column with sparks running along it. */
  beam(x: number, y: number, horizontal: boolean, len: number, tint = 0xfff3a0) {
    const core = this.img("svg-beam", x, y, 0xffffff).setAlpha(1);
    const halo = this.img("svg-beam", x, y, tint).setAlpha(0.9);
    const sx = len / 512;
    for (const [b, h] of [[core, 0.9], [halo, 2.6]] as const) {
      b.setScale(sx, 0.1 * h);
      if (!horizontal) b.setAngle(90);
      this.fade(b, { scaleY: 1.1 * h, alpha: 0, duration: 420, ease: "Cubic.easeOut" });
    }
    for (let i = 0; i < 10; i++) {
      const t = (i + 0.5) / 10 - 0.5;
      const px = horizontal ? x + t * len : x, py = horizontal ? y : y + t * len;
      this.scene.time.delayedCall(Math.abs(t) * 160, () => this.sparks(px, py, i % 2 ? tint : 0xffffff, 3));
    }
    this.ring(x, y, tint, 1.4, 320);
  }

  /** Garden Bomb: double shockwave, rays, multicolour confetti, flash, screen punch. */
  bomb(x: number, y: number) {
    this.flash(x, y, 0xfff0d4, 3.2, 320, 1);
    this.ring(x, y, 0x8edb9d, 3.2, 440);
    this.scene.time.delayedCall(90, () => this.ring(x, y, 0xffd66e, 4.2, 480));
    this.rays(x, y, 0xffd66e, 3, 460);
    CANDY_TINT.forEach((_, i) => this.candyBurst(x, y, i, 5));
    this.chunks.setParticleTint(0x8edb9d); this.chunks.explode(10, x, y);
    this.sparks(x, y, 0xffffff, 12);
    punch(this.scene, 0.006, 200);
  }

  /** Rainbow Sphere: spinning rainbow ring and a light ray to every candy it clears. */
  rainbow(x: number, y: number, targets: { x: number; y: number }[]) {
    this.flash(x, y, 0xffffff, 2.6, 380, 1);
    this.ring(x, y, 0xffffff, 3, 520, "svg-rainbow-ring");
    this.rays(x, y, 0xffffff, 2.4, 480);
    targets.forEach((t, i) => {
      const dx = t.x - x, dy = t.y - y, len = Math.hypot(dx, dy);
      const tint = SPECTRUM[i % SPECTRUM.length];
      const b = this.img("svg-beam", (x + t.x) / 2, (y + t.y) / 2, tint).setAngle((Math.atan2(dy, dx) * 180) / Math.PI);
      b.setScale(Math.max(0.05, len / 512), 0.05).setAlpha(1);
      this.scene.tweens.add({ targets: b, scaleY: 0.45, duration: 90 + i * 12, yoyo: true, hold: 60, onComplete: () => b.destroy() });
      this.scene.time.delayedCall(120 + i * 12, () => { this.sparks(t.x, t.y, tint, 4); this.flash(t.x, t.y, tint, 0.8, 220); });
    });
    punch(this.scene, 0.004, 160);
  }

  /** A special piece is made: a white ring, rays and rainbow sparks. */
  created(x: number, y: number) {
    this.ring(x, y, 0xffffff, 1.3, 320);
    this.rays(x, y, 0xffd66e, 1.3, 360);
    SPECTRUM.forEach((c) => this.sparks(x, y, c, 1));
  }

  /** Blocker hit or broken. */
  blocker(x: number, y: number, tint: number, broken: boolean) {
    this.chunks.setParticleTint(tint);
    this.chunks.explode(broken ? 12 : 5, x, y);
    this.sparks(x, y, 0xffffff, broken ? 5 : 2);
    if (broken) this.ring(x, y, tint, 1.2, 300);
  }

  /** Cascade combo: a board-wide shimmer that grows with the cascade count. */
  cascade(x: number, y: number, n: number) {
    const tint = SPECTRUM[n % SPECTRUM.length];
    this.ring(x, y, tint, 1.6 + n * 0.5, 420);
    this.sparks(x, y, tint, 4 + n * 2);
    if (n >= 2) punch(this.scene, Math.min(0.0025 * n, 0.006), 150);
  }
}

/** Short camera shake plus a tiny zoom punch (kept mild so touch play is not disturbed). */
export function punch(scene: Phaser.Scene, intensity: number, ms: number) {
  const cam = scene.cameras.main;
  cam.shake(ms, intensity);
  scene.tweens.add({ targets: cam, zoom: 1 + intensity * 4, duration: ms / 2, yoyo: true, ease: "Quad.easeOut", onComplete: () => cam.setZoom(1) });
}

/** Screen-level confetti rain (Level Complete) from the SVG sprinkles, stars, petals and hearts. */
export function confettiRain(scene: Phaser.Scene, ms = 1700) {
  const W = scene.scale.width;
  const emitters = ["svg-sprinkle", "svg-star", "svg-petal", "svg-heart"].map((key) => scene.add.particles(0, -60, key, {
    x: { min: 0, max: W }, speedY: { min: 260, max: 620 }, speedX: { min: -140, max: 140 }, gravityY: 260,
    lifespan: 3200, rotate: { start: 0, end: 540 }, scale: { min: 0.7, max: 1.3 }, tint: PALETTE, frequency: key === "svg-sprinkle" ? 22 : 60,
    quantity: 1, maxAliveParticles: 90,
  }).setDepth(5));
  scene.time.delayedCall(ms, () => emitters.forEach((e) => e.stop()));
  scene.time.delayedCall(ms + 3400, () => emitters.forEach((e) => e.destroy()));
  return emitters;
}

/**
 * Rays and sparks behind an earned star or a finished goal. With `parent` and `below`, the rays go
 * into that container just under `below` (coordinates local to the container).
 */
export function starBurst(scene: Phaser.Scene, x: number, y: number, size: number, parent?: Phaser.GameObjects.Container, below?: Phaser.GameObjects.GameObject) {
  const b = scene.add.image(x, y, "svg-burst").setTint(0xffd66e).setBlendMode(ADD).setScale(size * 0.004).setAlpha(1);
  const f = scene.add.particles(x, y, "svg-flare", { emitting: false, speed: { min: 120, max: 420 }, lifespan: 520, scale: { start: 0.8, end: 0 }, tint: [0xffd66e, 0xffffff, 0xf47b91], blendMode: ADD });
  if (parent) {
    const i = below ? parent.getIndex(below) : parent.length;
    parent.addAt(b, Math.max(0, i));
    parent.add(f);
  }
  scene.tweens.add({ targets: b, scale: size * 0.012, angle: 90, alpha: 0, duration: 650, ease: "Cubic.easeOut", onComplete: () => b.destroy() });
  f.explode(14);
  scene.time.delayedCall(700, () => f.destroy());
  return b;
}
