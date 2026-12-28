/**
 * Draws a physics tank with the kit's 4 parts (hull, turret, barrel, wheel) + a tread band.
 * The kit pieces are not drawn to one scale (turrets and barrels come normalised to 480 px), so each
 * part is sized from the tank's physics numbers here. Enemies use the same right-facing art, flipped.
 */
import Phaser from "phaser";
import { Vec2 } from "planck";
import { PPM } from "../shared/physics/world";
import { KICK_TIME, type Tank } from "../core/tank";
import type { TankSpec } from "../data/tanks";
import { size } from "./art";

export interface TankArt {
  key: string;
  /** Hull sprite width × spec.w; its centre is moved down by hullDY × spec.h. */
  hullW: number;
  hullDY: number;
  /** Turret width × spec.w; centre relative to the barrel pivot (× spec.w back, × spec.h up). */
  turretW: number;
  turretBack: number;
  turretUp: number;
  /** Barrel thickness × spec.h (the image keeps its aspect if 0). */
  barrelThick: number;
  /** Wheel drawn at diameter × 2·wheelR. */
  wheelK: number;
  /** Tread band colour. */
  tread: number;
}

const A = (key: string, o: Partial<TankArt> = {}): TankArt => ({
  key,
  hullW: 1.08,
  hullDY: 0.02,
  turretW: 0.5,
  turretBack: 0.1,
  turretUp: 0.12,
  barrelThick: 0.42,
  wheelK: 1.12,
  tread: 0x2c3150,
  ...o,
});

export const TANK_ART: Record<string, TankArt> = {
  rookie: A("rookie"),
  bastion: A("bastion", { turretW: 0.52 }),
  // kit parts recoloured at load time (art.ts TANK_RECOLOURS)
  sapper: A("sapper", { turretW: 0.5, turretUp: 0.12, barrelThick: 0.55, tread: 0x4a2a14 }),
  skyhook: A("skyhook", { turretW: 0.5, turretUp: 0.16, hullW: 1.12, tread: 0x2e2450 }),
  scout: A("scout", { turretW: 0.52, turretUp: 0.18 }),
  dasher: A("dasher", { turretW: 0.6, turretUp: 0.2, hullW: 1.1 }),
  brute: A("brute", { turretW: 0.5, turretUp: 0.1, barrelThick: 0.36 }),
  lobber: A("lobber", { turretW: 0.5, turretUp: 0.14, barrelThick: 0.55 }),
  boss_tusk: A("old_tusk", { hullW: 1.16, turretW: 0.42, turretUp: 0.12, barrelThick: 0.32, tread: 0x3a2a1e }),
  boss_magma: A("magma_king", { hullW: 1.1, turretW: 0.42, turretUp: 0.14, barrelThick: 0.3, tread: 0x2a1512 }),
  boss_warden: A("iron_warden", { hullW: 1.16, turretW: 0.42, turretUp: 0.12, barrelThick: 0.3, tread: 0x1e2a3a }),
};

/** How far the barrel slides back when it fires (× barrel length). */
const KICK_BACK = 0.3;

/** Builds and updates the sprites for one tank. */
export class TankRig {
  readonly hull: Phaser.GameObjects.Image;
  readonly turret: Phaser.GameObjects.Image;
  readonly barrel: Phaser.GameObjects.Image;
  readonly wheels: Phaser.GameObjects.Image[];
  readonly tread: Phaser.GameObjects.Graphics;
  private flash = false;
  private art: TankArt;

  constructor(
    private scene: Phaser.Scene,
    private tank: Tank,
    artId: string,
    private night: boolean,
  ) {
    const art = (this.art = TANK_ART[artId] ?? TANK_ART.scout);
    const s = tank.spec;
    const k = `tanks/${art.key}/`;
    const flip = tank.dir < 0;
    const hs = size(k + "hull");
    this.hull = scene.add.image(0, 0, k + "hull").setDepth(13).setFlipX(flip);
    const hw = s.w * art.hullW * PPM;
    this.hull.setDisplaySize(hw, (hw * hs.h) / hs.w);
    const ts = size(k + "turret");
    const tw = s.w * art.turretW * PPM;
    this.turret = scene.add.image(0, 0, k + "turret").setDepth(15).setFlipX(flip).setDisplaySize(tw, (tw * ts.h) / ts.w);
    const bs = size(k + "barrel");
    const blen = (tank.barrelLen * PPM) / 0.88; // image origin sits 12% in, at the pivot ring
    this.barrel = scene.add
      .image(0, 0, k + "barrel")
      .setDepth(14)
      .setFlipX(flip)
      .setOrigin(flip ? 0.88 : 0.12, 0.5)
      .setDisplaySize(blen, art.barrelThick > 0 ? Math.max(8, s.h * art.barrelThick * PPM * 1.6) : (blen * bs.h) / bs.w);
    const wd = s.wheelR * 2 * art.wheelK * PPM;
    this.wheels = tank.wheels.map(() => scene.add.image(0, 0, k + "wheel").setDepth(12).setDisplaySize(wd, wd));
    this.tread = scene.add.graphics().setDepth(11);
    this.rest();
  }

  /** Colour wash over the whole tank (duel: the other team is reddish); null = none. */
  private tone: number | null = null;
  private wasWreck = false;
  setTone(c: number | null): void {
    if (c === this.tone) return;
    this.tone = c;
    if (!this.flash && !this.wasWreck) this.rest();
  }
  /** The tank's normal look: team tone, else the night wash, else the plain art. */
  private rest(): void {
    for (const o of this.imgs()) {
      o.setTintMode(Phaser.TintModes.MULTIPLY);
      if (this.tone !== null) o.setTint(this.tone);
      else if (this.night) o.setTint(0xb8c0e8);
      else o.clearTint();
    }
  }

  private imgs(): Phaser.GameObjects.Image[] {
    return [this.hull, this.turret, this.barrel, ...this.wheels];
  }

  update(wreck = false): void {
    const t = this.tank;
    const s = t.spec;
    const a = t.angle;
    const dir = t.dir;
    const W = (lx: number, ly: number) => {
      const p = t.hull.getWorldPoint(new Vec2(lx, ly));
      return { x: p.x * PPM, y: p.y * PPM };
    };
    const hp = W(0, s.h * this.art.hullDY);
    this.hull.setPosition(hp.x, hp.y).setRotation(a);
    const piv = t.pivot();
    const tl = t.turretLocal();
    const tp = W(tl.x - dir * s.w * this.art.turretBack, tl.y - s.h * this.art.turretUp);
    this.turret.setPosition(tp.x, tp.y).setRotation(a);
    const d = t.barrelDir();
    // recoil: the barrel slides back along itself in ~2 frames after a shot, then eases home
    const u = 1 - t.kick / KICK_TIME;
    const f = t.kick <= 0 ? 0 : u < 0.12 ? u / 0.12 : ((1 - u) / 0.88) ** 2;
    const back = t.barrelLen * KICK_BACK * f;
    this.barrel.setPosition((piv.x - d.x * back) * PPM, (piv.y - d.y * back) * PPM).setRotation(dir > 0 ? Math.atan2(d.y, d.x) : Math.atan2(-d.y, -d.x));
    t.wheels.forEach((w, i) => {
      const p = w.getPosition();
      this.wheels[i].setPosition(p.x * PPM, p.y * PPM).setRotation(w.getAngle());
    });
    // track band around the wheels (rounded ends)
    const w0 = t.wheels[0].getPosition();
    const w1 = t.wheels[t.wheels.length - 1].getPosition();
    drawTrack(this.tread, w0.x * PPM, w0.y * PPM, w1.x * PPM, w1.y * PPM, s.wheelR * PPM, wreck ? 0x3a3a40 : this.art.tread, this.night);
    // hit flash / wreck
    const flash = t.hitFlash > 0;
    if (wreck) {
      for (const o of this.imgs()) o.setTint(0x6a6a72).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (flash !== this.flash || this.wasWreck) {
      if (flash) for (const o of this.imgs()) o.setTint(0x8a6a60).setTintMode(Phaser.TintModes.ADD);
      else this.rest();
    }
    this.wasWreck = wreck;
    this.flash = flash;
  }

  setVisible(v: boolean): void {
    for (const o of this.imgs()) o.setVisible(v);
    this.tread.setVisible(v);
  }

  destroy(): void {
    for (const o of this.imgs()) o.destroy();
    this.tread.destroy();
  }
}

/** Static tank from the kit parts (map, garage): (x, y) = hull centre, ppm = pixels per metre. */
export function tankPicture(scene: Phaser.Scene, artId: string, spec: TankSpec, x: number, y: number, ppm: number, locked = false): Phaser.GameObjects.Container {
  const art = TANK_ART[artId] ?? TANK_ART.scout;
  const k = `tanks/${art.key}/`;
  const c = scene.add.container(x, y);
  const s = spec;
  const wheelY = (s.h / 2 + s.wheelR * 0.55) * ppm;
  const tg = scene.add.graphics();
  drawTrack(tg, s.wheelX[0] * ppm, wheelY, s.wheelX[s.wheelX.length - 1] * ppm, wheelY, s.wheelR * ppm, locked ? 0x4a4f60 : art.tread, false);
  c.add(tg);
  const wd = s.wheelR * 2 * art.wheelK * ppm;
  for (const wx of s.wheelX) c.add(scene.add.image(wx * ppm, wheelY, k + "wheel").setDisplaySize(wd, wd));
  const hs = size(k + "hull");
  const hw = s.w * art.hullW * ppm;
  c.add(scene.add.image(0, s.h * art.hullDY * ppm, k + "hull").setDisplaySize(hw, (hw * hs.h) / hs.w));
  const pivX = -s.w * 0.04 * ppm;
  const pivY = (-s.h / 2 - s.h * 0.1) * ppm;
  const blen = (s.w * 0.42 * ppm) / 0.88;
  const bs = size(k + "barrel");
  const e = (-s.elevationDeg * Math.PI) / 180 - 0.12;
  c.add(
    scene.add
      .image(pivX, pivY, k + "barrel")
      .setOrigin(0.12, 0.5)
      .setDisplaySize(blen, art.barrelThick > 0 ? Math.max(8, s.h * art.barrelThick * ppm * 1.6) : (blen * bs.h) / bs.w)
      .setRotation(e),
  );
  const ts = size(k + "turret");
  const tw = s.w * art.turretW * ppm;
  c.add(scene.add.image(pivX - s.w * art.turretBack * ppm, pivY - s.h * art.turretUp * ppm, k + "turret").setDisplaySize(tw, (tw * ts.h) / ts.w));
  if (locked) for (const o of c.list) if (o instanceof Phaser.GameObjects.Image) o.setTint(0x6a6f80);
  return c;
}

/** Track band: a rounded capsule around the wheel line, with link marks along its bottom. */
function drawTrack(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, r: number, color: number, night: boolean): void {
  g.clear();
  const R = r * 1.22;
  g.lineStyle(2 * R + 6, 0x1a2240, 1).lineBetween(x0, y0, x1, y1);
  g.fillStyle(0x1a2240, 1).fillCircle(x0, y0, R + 3).fillCircle(x1, y1, R + 3);
  const c = night ? Phaser.Display.Color.IntegerToColor(color).darken(25).color : color;
  g.lineStyle(2 * R, c, 1).lineBetween(x0, y0, x1, y1);
  g.fillStyle(c, 1).fillCircle(x0, y0, R).fillCircle(x1, y1, R);
  // link marks on the lower run
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(2, Math.round(len / (r * 0.7)));
  g.lineStyle(Math.max(1.5, r * 0.12), 0x5a6080, 1);
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const px = x0 + (x1 - x0) * k + nx * R * 0.82;
    const py = y0 + (y1 - y0) * k + ny * R * 0.82;
    g.lineBetween(px - nx * r * 0.18, py - ny * r * 0.18, px + nx * r * 0.18, py + ny * r * 0.18);
  }
}
