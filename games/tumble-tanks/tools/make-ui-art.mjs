/**
 * Draws the UI button art (2 × the old kit size, so it stays sharp on high-resolution screens) and writes the PNGs
 * into public/assets/ui, with their sizes into src/data/art-sizes.json:
 *   - the long buttons in 6 colours, normal and pressed (9-slice: the 112 px caps stay, the middle stretches)
 *   - the round badges: arrows, back, close, pause, sound on/off, plus
 *   - the battle controls: drive left/right, fire, booster, the round cream button and its arrow
 * Same look as the owner's kit (navy outline, cream, glossy colours), redrawn with gradients, a lip and a soft gloss.
 *
 * Needs Chrome and playwright-core (a dev tool; nothing of it ships):
 *   node tools/make-ui-art.mjs <path or file:// URL of playwright-core/index.mjs> [chrome.exe]
 */
import { readFileSync, writeFileSync } from "node:fs";

const { chromium } = await import(process.argv[2]);
const exe = process.argv[3] ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();

const out = await page.evaluate(() => {
  const NAVY = "#1a2240";
  const files = {};
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
  };
  const rr = (g, x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  };
  const grad = (g, y0, y1, a, b) => {
    const k = g.createLinearGradient(0, y0, 0, y1);
    k.addColorStop(0, a);
    k.addColorStop(1, b);
    return k;
  };

  // ───────── long buttons, 640 × 224
  const COLORS = {
    green: ["#8be35c", "#4fb83f", "#2c7d2b"],
    blue: ["#7cc0ff", "#3f86e4", "#27559b"],
    orange: ["#ffc163", "#f28c2c", "#b3601a"],
    red: ["#ff8a72", "#e0452f", "#992a1b"],
    gold: ["#ffe680", "#ffbe2b", "#c28510"],
    grey_disabled: ["#cfd4e0", "#a6adbc", "#6c7386"],
  };
  for (const [name, [light, base, lip]] of Object.entries(COLORS)) {
    for (const pressed of [false, true]) {
      const [c, g] = canvas(640, 224);
      const off = pressed ? 12 : 0;
      const top = 10 + off;
      const bottom = 210;
      const R = 58;
      // no soft shadow here: the picture is cut in three and stretched, and a shadow shows the cuts
      g.fillStyle = NAVY;
      rr(g, 6, top, 628, bottom - top, R);
      g.fill();
      // the lip (the button's side) and the face on top of it
      g.fillStyle = lip;
      rr(g, 15, top + 9, 610, bottom - top - 18, R - 9);
      g.fill();
      const lipH = pressed ? 6 : 20;
      const fy = top + 9;
      const fh = bottom - top - 18 - lipH;
      g.fillStyle = grad(g, fy, fy + fh, light, base);
      rr(g, 15, fy, 610, fh, R - 9);
      g.fill();
      g.save();
      rr(g, 15, fy, 610, fh, R - 9);
      g.clip();
      // soft gloss on the upper half, a thin light edge, a darker foot
      g.fillStyle = grad(g, fy, fy + fh * 0.55, "rgba(255,255,255,0.34)", "rgba(255,255,255,0)");
      rr(g, 24, fy + 7, 592, fh * 0.52, R - 18);
      g.fill();
      g.fillStyle = grad(g, fy + fh * 0.6, fy + fh, "rgba(0,0,0,0)", "rgba(0,0,0,0.13)");
      g.fillRect(15, fy + fh * 0.6, 610, fh * 0.4);
      g.restore();
      // a thin shine along the top edge (it stretches with the middle)
      g.fillStyle = name === "grey_disabled" ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.62)";
      rr(g, 46, fy + 9, 548, 6, 3);
      g.fill();
      files[`ui/buttons/${name}_${pressed ? "pressed" : "normal"}`] = c.toDataURL("image/png");
    }
  }

  // ───────── round badges, 192 × 192
  const disc = (g, S, light, base, lip, press = 0) => {
    const cx = S / 2;
    const r = S * 0.44;
    g.fillStyle = "rgba(20,26,54,0.22)";
    g.beginPath();
    g.arc(cx, cx + S * 0.035, r, 0, 7);
    g.fill();
    g.fillStyle = NAVY;
    g.beginPath();
    g.arc(cx, cx, r, 0, 7);
    g.fill();
    g.fillStyle = lip;
    g.beginPath();
    g.arc(cx, cx, r - S * 0.045, 0, 7);
    g.fill();
    const fr = r - S * 0.045;
    const fcY = cx - S * 0.04 + press;
    g.save();
    g.beginPath();
    g.arc(cx, cx, fr, 0, 7);
    g.clip();
    g.fillStyle = grad(g, fcY - fr, fcY + fr, light, base);
    g.beginPath();
    g.arc(cx, fcY, fr, 0, 7);
    g.fill();
    g.beginPath();
    g.arc(cx, fcY, fr, 0, 7);
    g.clip();
    g.fillStyle = grad(g, fcY - fr, fcY, "rgba(255,255,255,0.42)", "rgba(255,255,255,0)");
    g.beginPath();
    g.ellipse(cx, fcY - fr * 0.42, fr * 0.78, fr * 0.5, 0, 0, 7);
    g.fill();
    g.restore();
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = S * 0.028;
    g.lineCap = "round";
    g.beginPath();
    g.arc(cx, fcY, fr * 0.8, Math.PI * 1.13, Math.PI * 1.33);
    g.stroke();
    return fcY;
  };
  // a white picture with a navy outline, like the kit's back arrow
  const icon = (g, S, draw, fill = "#ffffff") => {
    g.lineJoin = "round";
    g.lineCap = "round";
    g.strokeStyle = NAVY;
    g.lineWidth = S * 0.085;
    draw(g);
    g.stroke();
    g.fillStyle = fill;
    draw(g);
    g.fill();
  };
  const poly = (pts) => (g) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  const GOLD = ["#ffe27a", "#ffb81f", "#c68a10"];
  const RED = ["#ff8a72", "#e0452f", "#992a1b"];
  const GREEN = ["#8be35c", "#4fb83f", "#2c7d2b"];
  const CREAM = ["#fffdf5", "#f1e8d2", "#c8bea2"];
  const badge = (key, col, draw) => {
    const S = 192;
    const [c, g] = canvas(S, S);
    const y = disc(g, S, ...col);
    g.translate(0, y - S / 2);
    draw(g, S);
    files[key] = c.toDataURL("image/png");
  };
  const tri = (dir) => poly(dir > 0 ? [[74, 56], [132, 96], [74, 136]] : [[118, 56], [60, 96], [118, 136]]);
  badge("ui/arrow_right_badge", GOLD, (g, S) => icon(g, S, tri(1)));
  badge("ui/arrow_left_badge", GOLD, (g, S) => icon(g, S, tri(-1)));
  badge("ui/back_badge", GOLD, (g, S) => icon(g, S, poly([[46, 96], [92, 52], [92, 78], [146, 78], [146, 114], [92, 114], [92, 140]])));
  const bars = (list) => (g) => {
    g.beginPath();
    for (const [x, y, w, h, r] of list) g.roundRect(x, y, w, h, r);
  };
  badge("ui/pause_badge", GOLD, (g, S) => icon(g, S, bars([[62, 58, 24, 76, 8], [106, 58, 24, 76, 8]])));
  const cross = (cx, cy, n, t) => (g) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.roundRect(-n, -t, n * 2, t * 2, t * 0.6);
    g.roundRect(-t, -n, t * 2, n * 2, t * 0.6);
    g.restore();
  };
  badge("ui/close_badge", RED, (g, S) => icon(g, S, cross(96, 96, 42, 11)));
  const plus = (g) => {
    g.beginPath();
    g.roundRect(54, 85, 84, 22, 7);
    g.roundRect(85, 54, 22, 84, 7);
  };
  badge("ui/plus_badge", GREEN, (g, S) => icon(g, S, plus));
  const speaker = poly([[50, 80], [72, 80], [100, 56], [100, 136], [72, 112], [50, 112]]);
  badge("ui/sound_on_badge", GOLD, (g, S) => {
    icon(g, S, speaker);
    for (const [r, w] of [[26, 0.085], [44, 0.085]]) {
      g.strokeStyle = NAVY;
      g.lineWidth = S * (w + 0.06);
      g.beginPath();
      g.arc(102, 96, r, -0.75, 0.75);
      g.stroke();
    }
    for (const r of [26, 44]) {
      g.strokeStyle = "#ffffff";
      g.lineWidth = S * 0.05;
      g.beginPath();
      g.arc(102, 96, r, -0.72, 0.72);
      g.stroke();
    }
  });
  badge("ui/sound_off_badge", GOLD, (g, S) => {
    icon(g, S, speaker);
    icon(g, S, cross(134, 96, 19, 6));
  });
  badge("ui/round_icon_button", CREAM, () => undefined);
  // the arrow drawn on the cream button (turned up / down by the game)
  {
    const [c, g] = canvas(192, 192);
    g.lineJoin = "round";
    g.fillStyle = NAVY;
    g.strokeStyle = NAVY;
    g.lineWidth = 16;
    poly([[70, 52], [134, 96], [70, 140]])(g);
    g.stroke();
    g.fill();
    files["ui/arrow_right"] = c.toDataURL("image/png");
  }

  // ───────── battle controls
  for (const [key, col] of [["ui/fire_button", ["#ff9a80", "#e2412b", "#8f2417"]], ["ui/booster_button", ["#98ea66", "#49b23c", "#27732a"]]]) {
    const S = 320;
    const [c, g] = canvas(S, S);
    disc(g, S, ...col);
    files[key] = c.toDataURL("image/png");
  }
  for (const dir of [-1, 1]) {
    const [c, g] = canvas(320, 260);
    g.fillStyle = "rgba(20,26,54,0.22)";
    rr(g, 12, 22, 296, 230, 50);
    g.fill();
    g.fillStyle = NAVY;
    rr(g, 8, 8, 304, 240, 52);
    g.fill();
    g.fillStyle = CREAM[2];
    rr(g, 19, 19, 282, 218, 42);
    g.fill();
    g.fillStyle = grad(g, 19, 219, CREAM[0], CREAM[1]);
    rr(g, 19, 19, 282, 198, 42);
    g.fill();
    g.save();
    rr(g, 19, 19, 282, 198, 42);
    g.clip();
    g.fillStyle = grad(g, 19, 120, "rgba(255,255,255,0.6)", "rgba(255,255,255,0)");
    rr(g, 30, 27, 260, 86, 34);
    g.fill();
    g.restore();
    // a block arrow in the kit's orange
    g.save();
    g.translate(160, 116);
    g.scale(dir, 1);
    g.lineJoin = "round";
    const arrow = poly([[84, 0], [16, -64], [16, -30], [-80, -30], [-80, 30], [16, 30], [16, 64]]);
    g.strokeStyle = NAVY;
    g.lineWidth = 22;
    arrow(g);
    g.stroke();
    g.fillStyle = grad(g, -64, 64, "#ffc163", "#f08224");
    arrow(g);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.45)";
    rr(g, -70, -22, 80, 10, 5);
    g.fill();
    g.restore();
    files[dir < 0 ? "ui/drive_left" : "ui/drive_right"] = c.toDataURL("image/png");
  }
  return files;
});
await browser.close();

const sizes = JSON.parse(readFileSync("src/data/art-sizes.json", "utf8"));
for (const [key, url] of Object.entries(out)) {
  const png = Buffer.from(url.split(",")[1], "base64");
  writeFileSync(`public/assets/${key}.png`, png);
  sizes[key] = [png.readUInt32BE(16), png.readUInt32BE(20)];
}
// same layout as tools/prep_assets.py writes (one value per line, no indent)
writeFileSync("src/data/art-sizes.json", JSON.stringify(sizes, null, 1).replace(/^ +/gm, ""));
console.log(`${Object.keys(out).length} pictures written`);
