/**
 * Art drawn in code at boot (no image files): the axe, the icons of the 1.4 abilities and talents,
 * and the gear icons in the menu. Kept in the same paper-and-ink style as the painted art.
 */
import Phaser from "phaser";
import { COL } from "./draw";

/** The axe picture's size in metres and where the hand holds it (share of width, height). */
export const AXE_SIZE = { w: 1.0, h: 0.5 };
export const AXE_GRIP = { x: 0.9, y: 0.5 };

const INK = COL.ink, PAPER = COL.paper;
type G = Phaser.GameObjects.Graphics;
const pts = (a: number[][]) => a.map(([x, y]) => new Phaser.Math.Vector2(x, y));

function shape(g: G, a: number[][], fill: number, line = INK, w = 4) {
  const p = pts(a);
  g.fillStyle(fill, 1);
  g.fillPoints(p, true);
  g.lineStyle(w, line, 1);
  g.strokePoints(p, true);
}

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void) {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics();
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** A paper disc with an ink ring: the background of the drawn icons. */
function badge(g: G, fill: number = PAPER) {
  g.fillStyle(INK, 1);
  g.fillCircle(64, 66, 58);
  g.fillStyle(fill, 1);
  g.fillCircle(64, 64, 56);
  g.lineStyle(5, INK, 1);
  g.strokeCircle(64, 64, 56);
}

function arrow(g: G, x0: number, y0: number, x1: number, y1: number) {
  g.lineStyle(7, INK, 1);
  g.lineBetween(x0, y0, x1, y1);
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
  g.fillStyle(INK, 1);
  g.fillTriangle(x1 + ux * 14, y1 + uy * 14, x1 - uy * 9, y1 + ux * 9, x1 + uy * 9, y1 - ux * 9);
  g.lineStyle(5, COL.red, 1);
  g.lineBetween(x0, y0, x0 - uy * 9 + ux * 8, y0 + ux * 9 + uy * 8);
  g.lineBetween(x0, y0, x0 + uy * 9 + ux * 8, y0 - ux * 9 + uy * 8);
}

export function makeDrawnTextures(scene: Phaser.Scene) {
  // axe: head on the left with its edge up, haft along the middle, grip on the right
  bake(scene, "axe", 256, 128, (g) => {
    g.fillStyle(INK, 1);
    g.fillRoundedRect(16, 55, 236, 18, 8);
    g.fillStyle(0x8a5a33, 1);
    g.fillRoundedRect(19, 58, 230, 12, 6);
    g.fillStyle(0x3b2a20, 1);
    g.fillRect(200, 58, 44, 12);
    shape(g, [[28, 72], [62, 72], [70, 50], [98, 16], [92, 7], [52, 3], [12, 7], [4, 16], [20, 50]], 0xcfd6dc);
    g.lineStyle(4, 0xffffff, 0.85);
    g.strokePoints(pts([[10, 12], [52, 8], [90, 12]]), false);
    g.fillStyle(INK, 1);
    g.fillCircle(45, 64, 5);
  });
  // Twin Arrows: two arrows side by side
  bake(scene, "ab-twin", 128, 128, (g) => {
    badge(g);
    arrow(g, 30, 84, 82, 32);
    arrow(g, 46, 100, 98, 48);
  });
  // Quick Study: an open book
  bake(scene, "ab-scholar", 128, 128, (g) => {
    badge(g);
    shape(g, [[64, 46], [22, 36], [22, 88], [64, 98]], 0xfaf3e3);
    shape(g, [[64, 46], [106, 36], [106, 88], [64, 98]], 0xfaf3e3);
    g.lineStyle(3, INK, 0.7);
    for (let i = 0; i < 3; i++) {
      g.lineBetween(30, 52 + i * 12, 56, 58 + i * 12);
      g.lineBetween(72, 58 + i * 12, 98, 52 + i * 12);
    }
    g.fillStyle(COL.red, 1);
    g.fillTriangle(60, 46, 68, 46, 64, 22);
  });
  // Calm Breath: a green disc with a paper cross
  bake(scene, "tl-recovery", 128, 128, (g) => {
    badge(g, 0x5aa469);
    g.fillStyle(INK, 1);
    g.fillRoundedRect(52, 26, 24, 76, 8);
    g.fillRoundedRect(26, 52, 76, 24, 8);
    g.fillStyle(PAPER, 1);
    g.fillRoundedRect(55, 29, 18, 70, 6);
    g.fillRoundedRect(29, 55, 70, 18, 6);
  });
  // Weapon Rack: a sword and an axe crossed
  bake(scene, "tl-stash", 128, 128, (g) => {
    badge(g);
    g.lineStyle(12, INK, 1); g.lineBetween(34, 98, 96, 30);
    g.lineStyle(7, 0xcfd6dc, 1); g.lineBetween(36, 96, 96, 30);
    g.lineStyle(10, INK, 1); g.lineBetween(30, 40, 90, 100);
    g.lineStyle(6, 0x8a5a33, 1); g.lineBetween(31, 41, 89, 99);
    shape(g, [[26, 30], [46, 26], [50, 50], [34, 56], [22, 44]], 0xcfd6dc, INK, 3);
    g.lineStyle(8, COL.gold, 1); g.lineBetween(38, 78, 54, 94);
  });
  // Fine Craft: an anvil
  bake(scene, "tl-stuff", 128, 128, (g) => {
    badge(g);
    shape(g, [[24, 46], [104, 46], [104, 58], [84, 64], [80, 80], [92, 92], [36, 92], [48, 80], [44, 64], [28, 58]], 0x5f6470);
    g.lineStyle(4, 0xffffff, 0.6);
    g.lineBetween(30, 50, 98, 50);
    g.fillStyle(COL.gold, 1);
    g.fillCircle(90, 32, 6); g.fillCircle(78, 24, 4); g.fillCircle(100, 22, 4);
  });
  // Long Training: a red arrow up
  bake(scene, "tl-stature", 128, 128, (g) => {
    badge(g);
    shape(g, [[64, 20], [98, 60], [76, 60], [76, 104], [52, 104], [52, 60], [30, 60]], COL.red);
  });
}

/** A gear piece's icon in the menu: a helmet (head) or a fist wrap (hands), outlined in its rarity colour. */
export function drawGearIcon(g: G, x: number, y: number, size: number, slot: "head" | "hands", rarity: number) {
  const s = size / 100;
  const P = (a: number[][]) => pts(a.map(([px, py]) => [x + (px - 50) * s, y + (py - 50) * s]));
  g.fillStyle(PAPER, 1);
  g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 12 * s);
  g.lineStyle(Math.max(3, 6 * s), rarity, 1);
  g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 12 * s);
  g.lineStyle(Math.max(2, 3.5 * s), INK, 1);
  if (slot === "head") {
    const dome = P([[22, 62], [24, 42], [36, 26], [50, 22], [64, 26], [76, 42], [78, 62]]);
    g.fillStyle(rarity, 1); g.fillPoints(dome, true); g.strokePoints(dome, true);
    const brim = P([[12, 62], [88, 62], [80, 72], [20, 72]]);
    g.fillStyle(INK, 1); g.fillPoints(brim, true);
  } else {
    const fist = P([[28, 34], [70, 30], [78, 42], [76, 62], [60, 70], [30, 68], [24, 52]]);
    g.fillStyle(rarity, 1); g.fillPoints(fist, true); g.strokePoints(fist, true);
    for (const fx of [40, 52, 64]) g.lineBetween(x + (fx - 50) * s, y - 18 * s, x + (fx - 50) * s, y - 6 * s);
    const cuff = P([[30, 68], [60, 70], [62, 84], [32, 84]]);
    g.fillStyle(INK, 1); g.fillPoints(cuff, true);
  }
}
