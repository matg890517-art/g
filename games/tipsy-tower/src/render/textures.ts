/*
 * textures.ts — canvas textures drawn in code after the owner's block sheet (art/acffc24c…png):
 * cream stone tops in four slabs, teal sides with gold trim and a gold square emblem, frosty
 * ice, plank bridges, and the coral tower with its cream band and big-eyed face.
 * The effect sprites (dust, ice shards, sparkles, star burst) are images from src/assets/fx.
 * Made once and shared by every level (never disposed between levels).
 */
import * as THREE from "three";
import { PAL } from "./palette";
import dustUrl from "../assets/fx/dust.webp";
import shardsUrl from "../assets/fx/shards.webp";
import sparklesUrl from "../assets/fx/sparkles.webp";
import starburstUrl from "../assets/fx/starburst.webp";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** Teal tile side: gold trim along the top and bottom, a gold square emblem in the middle. */
function drawSide(g: CanvasRenderingContext2D, w: number, h: number, top = hex(PAL.stoneSide)) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, top); gr.addColorStop(1, hex(PAL.stoneSideDark));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = hex(PAL.trim); g.fillRect(0, 0, w, h * 0.12);
  g.fillStyle = hex(PAL.trimDark); g.fillRect(0, h * 0.12, w, h * 0.03);
  g.fillStyle = hex(PAL.trim); g.fillRect(0, h * 0.9, w, h * 0.1);
  const s = h * 0.42, x = w / 2 - s / 2, y = h * 0.52 - s / 2;
  g.strokeStyle = hex(PAL.trim); g.lineWidth = h * 0.06; rounded(g, x, y, s, s, s * 0.12); g.stroke();
  g.lineWidth = h * 0.035; rounded(g, x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4, s * 0.05); g.stroke();
}

/** A face on a coral side: big dark eyes with a shine, a small smile. (cx, cy, r in px) */
function drawFace(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  for (const sx of [-1, 1]) {
    g.fillStyle = "#ffffff";
    g.beginPath(); g.ellipse(cx + sx * r * 0.62, cy, r * 0.34, r * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = hex(PAL.face);
    g.beginPath(); g.ellipse(cx + sx * r * 0.62, cy + r * 0.04, r * 0.26, r * 0.34, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath(); g.arc(cx + sx * r * 0.62 + r * 0.09, cy - r * 0.1, r * 0.09, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = hex(PAL.face); g.lineWidth = r * 0.09; g.lineCap = "round";
  g.beginPath(); g.arc(cx, cy + r * 0.42, r * 0.18, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
}

let cache: ReturnType<typeof make> | null = null;
export const textures = () => (cache ??= make());

function make() {
  const stone = canvasTex(128, 128, (g, s) => {
    g.fillStyle = hex(PAL.stoneTop); g.fillRect(0, 0, s, s);
    // four slabs, each with a soft highlight
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const gr = g.createLinearGradient(x * 64, y * 64, x * 64 + 64, y * 64 + 64);
      gr.addColorStop(0, "rgba(255,250,236,0.7)"); gr.addColorStop(1, "rgba(255,250,236,0)");
      g.fillStyle = gr; rounded(g, x * 64 + 5, y * 64 + 5, 54, 54, 8); g.fill();
    }
    g.strokeStyle = hex(PAL.stoneLine); g.lineWidth = 3;
    g.beginPath(); g.moveTo(64, 4); g.lineTo(64, 124); g.moveTo(4, 64); g.lineTo(124, 64); g.stroke();
    g.strokeStyle = "rgba(190,160,120,0.5)"; g.lineWidth = 4; rounded(g, 3, 3, s - 6, s - 6, 12); g.stroke();
    g.fillStyle = "rgba(190,160,120,0.22)";
    for (let i = 0; i < 12; i++) { const x = (i * 37 + 9) % s, y = (i * 61 + 17) % s; g.beginPath(); g.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2); g.fill(); }
  });
  const side = canvasTex(256, 128, (g, w, h) => drawSide(g, w, h));
  const ice = canvasTex(128, 128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, "#f2fcff"); gr.addColorStop(1, hex(PAL.iceTop));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(18, 30); g.lineTo(50, 58); g.lineTo(44, 96); g.moveTo(50, 58); g.lineTo(98, 70); g.lineTo(112, 40); g.stroke();
    g.strokeStyle = "rgba(110,190,230,0.6)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(70, 100); g.lineTo(98, 70); g.moveTo(30, 110); g.lineTo(44, 96); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 5; rounded(g, 4, 4, s - 8, s - 8, 12); g.stroke();
  });
  // Ice side: the teal side under a frozen cap with drips.
  const iceSide = canvasTex(256, 128, (g, w, h) => {
    drawSide(g, w, h);
    g.fillStyle = "rgba(214,244,255,0.95)";
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.3);
    for (let i = 8; i >= 0; i--) { const x = (i / 8) * w; g.lineTo(x + w / 16, h * (0.3 + (i % 3 === 0 ? 0.22 : 0.08))); g.lineTo(x, h * 0.3); }
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,0.8)"; g.fillRect(0, 0, w, h * 0.06);
  });
  const plank = canvasTex(128, 128, (g, s) => {
    g.fillStyle = hex(PAL.plankTop); g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(110,62,22,0.55)"; g.lineWidth = 4;
    for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo((i * s) / 3, 0); g.lineTo((i * s) / 3, s); g.stroke(); }
    g.fillStyle = "rgba(255,220,170,0.25)";
    for (let i = 0; i < 3; i++) g.fillRect((i * s) / 3 + 6, 4, 6, s - 8);
    g.fillStyle = "#b9b4aa";
    for (const [x, y] of [[21, 14], [64, 14], [107, 14], [21, 114], [64, 114], [107, 114]]) { g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = "rgba(110,62,22,0.7)"; g.lineWidth = 5; rounded(g, 2.5, 2.5, s - 5, s - 5, 10); g.stroke();
  });
  const plankSide = canvasTex(256, 128, (g, w, h) => drawSide(g, w, h));
  // Tower side: coral body with a cream band in the middle and the face on the upper half.
  const towerSide = canvasTex(256, 512, (g, w, h) => {
    towerBody(g, w, h);
    drawFace(g, w * 0.5, h * 0.25, w * 0.3);
  });
  const towerPlain = canvasTex(128, 256, (g, w, h) => towerBody(g, w, h));
  const towerEnd = canvasTex(64, 64, (g, s) => {
    g.fillStyle = hex(PAL.towerDark); g.fillRect(0, 0, s, s);
    g.fillStyle = hex(PAL.tower); rounded(g, 5, 5, s - 10, s - 10, 10); g.fill();
    g.fillStyle = "rgba(255,255,255,0.18)"; rounded(g, 10, 10, s - 30, 10, 5); g.fill();
  });
  const cube = canvasTex(128, 128, (g, s) => {
    g.fillStyle = hex(PAL.tower); g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(s * 0.08, 0, s * 0.08, s);
    drawFace(g, s * 0.5, s * 0.46, s * 0.3);
  });
  const glow = canvasTex(128, 128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s / 2);
    gr.addColorStop(0, "rgba(255,236,150,0.95)"); gr.addColorStop(0.5, "rgba(255,206,74,0.45)"); gr.addColorStop(1, "rgba(255,206,74,0)");
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const beam = canvasTex(64, 64, (g, s) => {
    const gr = g.createLinearGradient(0, s, 0, 0);
    gr.addColorStop(0, "rgba(255,220,100,0.45)"); gr.addColorStop(1, "rgba(255,220,100,0)");
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const load = (url: string) => { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const fx = { dust: load(dustUrl), shards: load(shardsUrl), sparkles: load(sparklesUrl), starburst: load(starburstUrl) };
  return { stone, side, ice, iceSide, plank, plankSide, towerSide, towerPlain, towerEnd, cube, glow, beam, fx };
}

function towerBody(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = hex(PAL.tower); g.fillRect(0, 0, w, h);
  // a soft seam each side of the band, like two stacked blocks
  g.fillStyle = hex(PAL.towerDark); g.fillRect(0, h * 0.41, w, h * 0.02); g.fillRect(0, h * 0.57, w, h * 0.02);
  g.fillStyle = hex(PAL.towerBand); g.fillRect(0, h * 0.43, w, h * 0.14);
  g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(0, h * 0.43, w, h * 0.025);
  g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(w * 0.08, 0, w * 0.08, h);
}
