/*
 * textures.ts — small canvas textures drawn in code: stone top, ice cracks, planks, the tower's
 * face and band. Made once and shared by every level (never disposed between levels).
 */
import * as THREE from "three";
import { PAL } from "./palette";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

let cache: ReturnType<typeof make> | null = null;
export const textures = () => (cache ??= make());

function make() {
  const stone = canvasTex(128, (g, s) => {
    g.fillStyle = hex(PAL.stoneTop); g.fillRect(0, 0, s, s);
    // soft inner bevel
    g.strokeStyle = "rgba(156,132,102,0.35)"; g.lineWidth = 6; rounded(g, 5, 5, s - 10, s - 10, 14); g.stroke();
    // a few speckles
    g.fillStyle = "rgba(156,132,102,0.18)";
    for (let i = 0; i < 14; i++) { const x = (i * 37) % s, y = (i * 61 + 17) % s; g.beginPath(); g.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); g.fill(); }
  });
  const ice = canvasTex(128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, "#eafaff"); gr.addColorStop(1, hex(PAL.iceTop));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(18, 30); g.lineTo(50, 58); g.lineTo(44, 96); g.moveTo(50, 58); g.lineTo(98, 70); g.lineTo(112, 40); g.stroke();
    g.strokeStyle = "rgba(110,180,215,0.6)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(70, 100); g.lineTo(98, 70); g.moveTo(30, 110); g.lineTo(44, 96); g.stroke();
    g.strokeStyle = "rgba(143,207,233,0.8)"; g.lineWidth = 5; rounded(g, 4, 4, s - 8, s - 8, 12); g.stroke();
  });
  const plank = canvasTex(128, (g, s) => {
    g.fillStyle = hex(PAL.plankTop); g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(90,55,25,0.55)"; g.lineWidth = 4;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, (i * s) / 4); g.lineTo(s, (i * s) / 4); g.stroke(); }
    g.fillStyle = "rgba(90,55,25,0.6)";
    for (const [x, y] of [[14, 16], [114, 16], [14, 112], [114, 112], [14, 48], [114, 80]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  });
  // Tower side: coral body with a cream band and a tiny face on the upper half.
  const towerSide = canvasTex(256, (g, s) => {
    g.fillStyle = hex(PAL.tower); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(PAL.towerBand); g.fillRect(0, s * 0.47, s, s * 0.06);
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(s * 0.08, 0, s * 0.08, s);
    // face on the upper half; the square texture is stretched 1:2 on the side, so draw squashed
    g.save(); g.scale(1, 0.5);
    g.fillStyle = hex(PAL.goalHole);
    g.beginPath(); g.arc(s * 0.36, s * 0.46, s * 0.055, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(s * 0.64, s * 0.46, s * 0.055, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath(); g.arc(s * 0.375, s * 0.44, s * 0.018, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(s * 0.655, s * 0.44, s * 0.018, 0, Math.PI * 2); g.fill();
    g.strokeStyle = hex(PAL.goalHole); g.lineWidth = s * 0.022; g.lineCap = "round";
    g.beginPath(); g.arc(s * 0.5, s * 0.58, s * 0.08, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.fillStyle = "rgba(255,150,160,0.85)";
    g.beginPath(); g.arc(s * 0.25, s * 0.6, s * 0.045, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(s * 0.75, s * 0.6, s * 0.045, 0, Math.PI * 2); g.fill();
    g.restore();
  });
  const towerPlain = canvasTex(128, (g, s) => {
    g.fillStyle = hex(PAL.tower); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(PAL.towerBand); g.fillRect(0, s * 0.47, s, s * 0.06);
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(s * 0.08, 0, s * 0.08, s);
  });
  const towerEnd = canvasTex(64, (g, s) => {
    g.fillStyle = hex(PAL.towerDark); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(PAL.tower); rounded(g, 6, 6, s - 12, s - 12, 10); g.fill();
  });
  const cube = canvasTex(128, (g, s) => {
    g.fillStyle = hex(PAL.tower); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(PAL.towerBand); g.fillRect(0, s * 0.8, s, s * 0.08);
    g.fillStyle = hex(PAL.goalHole);
    g.beginPath(); g.arc(s * 0.36, s * 0.42, s * 0.06, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(s * 0.64, s * 0.42, s * 0.06, 0, Math.PI * 2); g.fill();
  });
  const glow = canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s / 2);
    gr.addColorStop(0, "rgba(255,230,140,0.95)"); gr.addColorStop(0.5, "rgba(255,210,74,0.45)"); gr.addColorStop(1, "rgba(255,210,74,0)");
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const beam = canvasTex(64, (g, s) => {
    const gr = g.createLinearGradient(0, s, 0, 0);
    gr.addColorStop(0, "rgba(255,214,90,0.32)"); gr.addColorStop(1, "rgba(255,214,90,0)");
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  return { stone, ice, plank, towerSide, towerPlain, towerEnd, cube, glow, beam };
}
