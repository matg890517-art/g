import Phaser from "phaser";
import { FONT, UI } from "./art";
import { sfx } from "./audio";

export type Icon = "pause" | "play" | "restart" | "home" | "list" | "soundOn" | "soundOff" | "hint" | "close" | "lock" | "next" | "back" | "swap" | "plus";

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color = "#24324a", weight = 700): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, str, { fontFamily: FONT, fontSize: `${Math.round(size)}px`, color, fontStyle: String(weight), align: "center" })
    .setOrigin(0.5);
}

export function drawIcon(g: Phaser.GameObjects.Graphics, icon: Icon, s: number, color = 0xffffff): void {
  const w = s * 0.12;
  g.fillStyle(color, 1).lineStyle(w, color, 1);
  switch (icon) {
    case "pause": g.fillRoundedRect(-s * 0.28, -s * 0.32, s * 0.2, s * 0.64, s * 0.05).fillRoundedRect(s * 0.08, -s * 0.32, s * 0.2, s * 0.64, s * 0.05); break;
    case "play": case "next": g.fillTriangle(-s * 0.22, -s * 0.32, -s * 0.22, s * 0.32, s * 0.32, 0); break;
    case "back": g.fillTriangle(s * 0.22, -s * 0.32, s * 0.22, s * 0.32, -s * 0.32, 0); break;
    case "restart":
      g.beginPath().arc(0, 0, s * 0.27, -Math.PI * 0.35, Math.PI * 1.25, false).strokePath();
      g.fillTriangle(s * 0.1, -s * 0.42, s * 0.38, -s * 0.28, s * 0.1, -s * 0.1);
      break;
    case "home":
      g.fillTriangle(-s * 0.36, -s * 0.02, 0, -s * 0.36, s * 0.36, -s * 0.02);
      g.fillRect(-s * 0.24, -s * 0.04, s * 0.48, s * 0.34);
      break;
    case "list":
      for (let i = -1; i <= 1; i++) {
        g.fillCircle(-s * 0.24, i * s * 0.22, s * 0.06);
        g.fillRoundedRect(-s * 0.12, i * s * 0.22 - s * 0.05, s * 0.42, s * 0.1, s * 0.04);
      }
      break;
    case "soundOn": case "soundOff":
      g.fillRect(-s * 0.34, -s * 0.12, s * 0.14, s * 0.24);
      g.fillTriangle(-s * 0.22, -s * 0.12, s * 0.06, -s * 0.34, s * 0.06, s * 0.34).fillTriangle(-s * 0.22, s * 0.12, s * 0.06, -s * 0.34, s * 0.06, s * 0.34);
      if (icon === "soundOn") {
        g.beginPath().arc(s * 0.08, 0, s * 0.18, -0.8, 0.8).strokePath();
        g.beginPath().arc(s * 0.08, 0, s * 0.32, -0.8, 0.8).strokePath();
      } else {
        g.lineBetween(s * 0.14, -s * 0.16, s * 0.4, s * 0.16).lineBetween(s * 0.14, s * 0.16, s * 0.4, -s * 0.16);
      }
      break;
    case "hint":
      g.fillCircle(0, -s * 0.08, s * 0.24);
      g.fillRect(-s * 0.12, s * 0.1, s * 0.24, s * 0.14);
      g.fillRoundedRect(-s * 0.1, s * 0.26, s * 0.2, s * 0.08, s * 0.03);
      break;
    case "close": g.lineBetween(-s * 0.26, -s * 0.26, s * 0.26, s * 0.26).lineBetween(-s * 0.26, s * 0.26, s * 0.26, -s * 0.26); break;
    case "lock":
      g.fillRoundedRect(-s * 0.28, -s * 0.04, s * 0.56, s * 0.38, s * 0.06);
      g.beginPath().arc(0, -s * 0.06, s * 0.18, Math.PI, 0).strokePath();
      break;
    case "swap":
      g.beginPath().arc(0, 0, s * 0.26, Math.PI * 1.1, Math.PI * 1.9).strokePath();
      g.beginPath().arc(0, 0, s * 0.26, Math.PI * 0.1, Math.PI * 0.9).strokePath();
      g.fillTriangle(s * 0.22, -s * 0.34, s * 0.38, -s * 0.08, s * 0.08, -s * 0.12);
      g.fillTriangle(-s * 0.22, s * 0.34, -s * 0.38, s * 0.08, -s * 0.08, s * 0.12);
      break;
    case "plus": g.fillRect(-s * 0.06, -s * 0.28, s * 0.12, s * 0.56).fillRect(-s * 0.28, -s * 0.06, s * 0.56, s * 0.12); break;
  }
}

export interface ButtonOpts {
  color?: number;
  icon?: Icon;
  textSize?: number;
  round?: boolean;
  disabled?: boolean;
}

/** Round icon buttons from the art pack, by icon. */
const ROUND_ART: Partial<Record<Icon, string>> = {
  pause: "icPause", play: "icPlay", restart: "icRestart", home: "icHome", list: "icList", soundOn: "icSoundOn",
  soundOff: "icSoundOff", hint: "icHint", close: "icClose", lock: "icLock", next: "icNext", back: "icNext", swap: "icSwap",
};

function pillKey(color: number, disabled: boolean): { key: string; tint?: number } {
  if (disabled) return { key: "pillGrey" };
  if (color === UI.blue) return { key: "pillBlue" };
  if (color === UI.green) return { key: "pillGreen" };
  return { key: "pillGrey", tint: color }; // orange, gold: tint the neutral grey pill
}

export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private face?: Phaser.GameObjects.Image | Phaser.GameObjects.NineSlice;
  label?: Phaser.GameObjects.Text;
  private iconG?: Phaser.GameObjects.Graphics;
  private bw: number;
  private bh: number;
  private opts: ButtonOpts;
  disabled = false;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    this.bw = w; this.bh = h; this.opts = opts;
    this.bg = scene.add.graphics();
    this.add(this.bg);
    this.disabled = !!opts.disabled;
    this.buildFace();
    const artIcon = opts.round && opts.icon && ROUND_ART[opts.icon] && scene.textures.exists(ROUND_ART[opts.icon]!);
    if (opts.icon && !artIcon) {
      this.iconG = scene.add.graphics();
      const iconSize = Math.min(h * 0.62, opts.round ? w * 0.62 : h * 0.62);
      drawIcon(this.iconG, opts.icon, iconSize);
      if (label) this.iconG.x = -w / 2 + h * 0.6;
      this.add(this.iconG);
    }
    if (label) {
      this.label = text(scene, opts.icon && !opts.round ? h * 0.25 : 0, -h * 0.06, label, opts.textSize ?? h * 0.42, "#ffffff", 800);
      this.label.setStroke("#00000055", Math.max(2, h * 0.07));
      this.add(this.label);
    }
    this.setSize(w, h);
    this.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    // Phaser containers put the hit area's origin at the top-left of the size box.
    this.on("pointerdown", () => { if (!this.disabled) this.setScale(0.94); });
    this.on("pointerout", () => this.setScale(1));
    this.on("pointerup", () => {
      this.setScale(1);
      if (this.disabled) return;
      sfx.unlock();
      sfx.play("click");
      onClick();
    });
    scene.add.existing(this);
  }

  setDisabled(d: boolean): this {
    this.disabled = d;
    this.buildFace();
    return this;
  }

  setLabel(s: string): this {
    this.label?.setText(s);
    return this;
  }

  setColor(c: number): this {
    this.opts.color = c;
    this.buildFace();
    return this;
  }

  /** Art face when the texture exists, otherwise the code-drawn face. */
  private buildFace(): void {
    const { bw: w, bh: h, opts } = this;
    const sc = this.scene;
    this.face?.destroy();
    this.face = undefined;
    this.bg.clear();
    const col = opts.color ?? UI.green;
    if (opts.round) {
      const art = opts.icon ? ROUND_ART[opts.icon] : undefined;
      const key = art && sc.textures.exists(art) ? art : this.disabled || col === UI.grey ? "roundGrey" : "roundBlue";
      if (sc.textures.exists(key)) {
        const img = sc.add.image(0, 0, key);
        img.setScale(Math.min(w, h) / Math.max(img.width, img.height));
        if (opts.icon === "back") img.setFlipX(true);
        if (this.disabled) img.setTint(0xb8bec8);
        else if (!art && col !== UI.blue && col !== UI.grey) {
          img.setTexture("roundGrey").setTint(col);
        }
        this.face = img;
        this.addAt(img, 1);
        this.setAlpha(1);
        return;
      }
    } else {
      const { key, tint } = pillKey(col, this.disabled);
      if (sc.textures.exists(key)) {
        const t = sc.textures.get(key).getSourceImage() as HTMLImageElement;
        const k = h / t.height;
        const cap = Math.floor(t.height / 2) + 2;
        const ns = sc.add.nineslice(0, 0, key, undefined, Math.max(cap * 2 + 2, w / k), t.height, cap, cap, 0, 0);
        ns.setScale(k);
        if (tint !== undefined) ns.setTint(tint);
        this.face = ns;
        this.addAt(ns, 1);
        this.setAlpha(1);
        return;
      }
    }
    // Code-drawn fallback.
    const fc = this.disabled ? UI.grey : col;
    const r = opts.round ? Math.min(w, h) / 2 : h * 0.3;
    const dark = Phaser.Display.Color.IntegerToColor(fc).darken(25).color;
    this.bg.fillStyle(dark, 1).fillRoundedRect(-w / 2, -h / 2 + h * 0.06, w, h, r);
    this.bg.fillStyle(fc, 1).fillRoundedRect(-w / 2, -h / 2, w, h * 0.96, r);
    this.bg.fillStyle(0xffffff, 0.22).fillRoundedRect(-w / 2 + h * 0.12, -h / 2 + h * 0.08, w - h * 0.24, h * 0.3, Math.min(r, h * 0.15));
    this.setAlpha(this.disabled ? 0.85 : 1);
  }
}

/** A rounded cream panel with a blue border and an optional ribbon title. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, title?: string): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const r = Math.min(w, h) * 0.08;
  g.fillStyle(0x000000, 0.18).fillRoundedRect(-w / 2 + 4, -h / 2 + 10, w, h, r);
  g.fillStyle(UI.border, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  g.fillStyle(UI.panel, 1).fillRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, r * 0.8);
  c.add(g);
  if (title) {
    const rw = w * 0.78, rh = Math.min(h * 0.16, w * 0.16);
    const rg = scene.add.graphics();
    rg.fillStyle(0xc94a3c, 1).fillRoundedRect(-rw / 2 - rh * 0.25, -h / 2 - rh * 0.4, rw + rh * 0.5, rh, rh * 0.3);
    rg.fillStyle(UI.orange, 1).fillRoundedRect(-rw / 2, -h / 2 - rh * 0.5, rw, rh, rh * 0.3);
    c.add(rg);
    const t = text(scene, 0, -h / 2 - rh * 0.02, title, rh * 0.58, "#ffffff", 800);
    t.setStroke("#7a3a12", rh * 0.08);
    c.add(t);
  }
  return c;
}

/** Fits a text object inside a width by shrinking its font. */
export function fitText(t: Phaser.GameObjects.Text, maxW: number): void {
  let size = parseInt(String(t.style.fontSize), 10);
  while (t.width > maxW && size > 8) {
    size -= 1;
    t.setFontSize(size);
  }
}
