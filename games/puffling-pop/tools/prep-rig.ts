/**
 * Cuts the character parts sheets (art/rig/*.png, prompts in docs/RIG-ART-PROMPTS.md) into
 * public/art/rig/ and writes src/game/rig-data.ts: where each part sits on the full-body pose.
 *
 * usage: pnpm rig
 *
 * Each part is found on its sheet as a separate blob, then matched against the pose picture
 * (body parts) or the head / body part (face parts) to get its size and place. Hand fixes
 * for parts that can't be matched (e.g. a closed eye vs an open one) are in FIX below.
 * Also writes art/rig-preview.png: every character put back together, to check by eye.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readPng, writePng, crop, resize, flipX, Img } from "./png";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "art", "rig");
const out = join(root, "public", "art", "rig");
mkdirSync(out, { recursive: true });

interface Box { x: number; y: number; w: number; h: number }

/** Separate blobs (alpha > 40) on a sheet, in reading order (rows, then left to right). */
function blobs(im: Img): Box[] {
  const S = 4, gw = Math.ceil(im.w / S), gh = Math.ceil(im.h / S);
  const on = new Uint8Array(gw * gh), lab = new Int32Array(gw * gh).fill(-1);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (im.d[(y * S * im.w + x * S) * 4 + 3] > 40) on[y * gw + x] = 1;
  const found: (Box & { n: number })[] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || lab[i] >= 0) continue;
    let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, n = 0;
    const st = [i]; lab[i] = 0;
    while (st.length) {
      const j = st.pop()!, x = j % gw, y = (j / gw) | 0;
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const k of [j + 1, j - 1, j + gw, j - gw]) {
        const kx = k % gw;
        if (k >= 0 && k < on.length && Math.abs(kx - x) <= 1 && on[k] && lab[k] < 0) { lab[k] = 0; st.push(k); }
      }
    }
    if (n > 60) found.push({ x: x0 * S - 8, y: y0 * S - 8, w: (x1 - x0 + 1) * S + 16, h: (y1 - y0 + 1) * S + 16, n });
  }
  const rowOf = (b: Box) => Math.round((b.y + b.h / 2) / (im.h / 4));
  return found.sort((a, b) => rowOf(a) - rowOf(b) || a.x - b.x);
}

/** Trims a part to its visible pixels. */
function trim(im: Img): { img: Img; x: number; y: number } {
  let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.d[(y * im.w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { img: crop(im, x0, y0, x1 - x0 + 1, y1 - y0 + 1), x: x0, y: y0 };
}

/**
 * Finds where `part` sits on `target`: scale (part px -> target px) and the target position of
 * the part's top-left. Coarse search at 1/8 size, then a fine one at 1/2 size.
 */
function match(target: Img, part: Img, scales: number[], area?: Box): { s: number; x: number; y: number; err: number } {
  const search = (k: number, ss: number[], cx: number[] | null, cy: number[] | null) => {
    const T = resize(target, Math.round(target.w / k), Math.round(target.h / k));
    let best = { s: 1, x: 0, y: 0, err: 1e9 };
    for (const s of ss) {
      const pw = Math.max(4, Math.round((part.w * s) / k)), ph = Math.max(4, Math.round((part.h * s) / k));
      const P = resize(part, pw, ph);
      const pts: number[] = [];
      const step = k >= 8 ? 1 : 2;
      for (let y = 0; y < ph; y += step) for (let x = 0; x < pw; x += step) if (P.d[(y * pw + x) * 4 + 3] > 200) pts.push(x, y);
      const xs = cx ?? range(Math.floor(-pw * 0.3), Math.ceil(T.w - pw * 0.7));
      const ys = cy ?? range(Math.floor(-ph * 0.3), Math.ceil(T.h - ph * 0.7));
      for (const oy of ys) for (const ox of xs) {
        const gx = (ox * k) / 1, gy = (oy * k) / 1;
        if (area && (gx < area.x || gy < area.y || gx > area.x + area.w || gy > area.y + area.h)) continue;
        let e = 0;
        for (let i = 0; i < pts.length; i += 2) {
          const tx = pts[i] + ox, ty = pts[i + 1] + oy;
          if (tx < 0 || ty < 0 || tx >= T.w || ty >= T.h) { e += 400; continue; }
          const ti = (ty * T.w + tx) * 4, pi = (pts[i + 1] * pw + pts[i]) * 4;
          if (T.d[ti + 3] < 128) { e += 400; continue; }
          e += Math.abs(T.d[ti] - P.d[pi]) + Math.abs(T.d[ti + 1] - P.d[pi + 1]) + Math.abs(T.d[ti + 2] - P.d[pi + 2]);
        }
        e /= pts.length / 2;
        if (e < best.err) best = { s, x: ox * k, y: oy * k, err: e };
      }
    }
    return best;
  };
  const c = search(8, scales, null, null);
  const fine = range(-10, 11).map((v) => v * 0.005 + c.s);
  const f = search(2, fine, range(c.x / 2 - 7, c.x / 2 + 8), range(c.y / 2 - 7, c.y / 2 + 8));
  return f;
}
/** Box of the largest patch of pixels that pass `pred` (opaque only), inside `area` if given. */
function featureBox(im: Img, pred: (r: number, g: number, b: number) => boolean, area?: Box): Box | null {
  const S = 2;
  const ax = Math.max(0, Math.round(area?.x ?? 0)), ay = Math.max(0, Math.round(area?.y ?? 0));
  const bx = Math.min(im.w, Math.round(area ? area.x + area.w : im.w)), by = Math.min(im.h, Math.round(area ? area.y + area.h : im.h));
  const gw = Math.ceil((bx - ax) / S), gh = Math.ceil((by - ay) / S);
  if (gw <= 0 || gh <= 0) return null;
  const on = new Uint8Array(gw * gh), seen = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = ((ay + y * S) * im.w + ax + x * S) * 4;
    if (im.d[i + 3] > 200 && pred(im.d[i], im.d[i + 1], im.d[i + 2])) on[y * gw + x] = 1;
  }
  let best: Box | null = null, bestN = 10;
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || seen[i]) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
    const st = [i]; seen[i] = 1;
    while (st.length) {
      const j = st.pop()!, x = j % gw, y = (j / gw) | 0;
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, k = ny * gw + nx;
        if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && on[k] && !seen[k]) { seen[k] = 1; st.push(k); }
      }
    }
    if (n > bestN) { bestN = n; best = { x: ax + x0 * S, y: ay + y0 * S, w: (x1 - x0 + 1) * S, h: (y1 - y0 + 1) * S }; }
  }
  return best;
}
const DARK = (r: number, g: number, b: number) => r + g + b < 150;
const ORANGE = (r: number, g: number, b: number) => r > 180 && r - b > 120 && g > 60;

/**
 * Places an overlay (eye or beak) on a base part by a feature both have: the overlay's feature box is
 * scaled to `widthK` x the base feature's width and centred on it (shifted by `dy` x its height).
 * Returns the overlay's placement in base px.
 */
function fitFeature(base: Box, overlay: Img, feat: Box, widthK = 1, dy = 0, top = false): { s: number; x: number; y: number } {
  const s = (base.w * widthK) / feat.w;
  const cx = base.x + base.w / 2, cy = top ? base.y + (feat.h * s) / 2 : base.y + base.h / 2 + base.h * dy;
  return { s, x: cx - (feat.x + feat.w / 2) * s, y: cy - (feat.y + feat.h / 2) * s };
}

function range(a: number, b: number): number[] { const r: number[] = []; for (let i = Math.round(a); i < Math.round(b); i++) r.push(i); return r; }
const SCALES = range(0, 21).map((i) => 0.6 + i * 0.05);

/** Part placed on the pose: texture key, its top-left on the pose (pose px) and its scale. */
interface Placed { key: string; img: Img; x: number; y: number; s: number; flip?: boolean }

function sheet(name: string, count: number): { img: Img; parts: Img[] } {
  const img = readPng(join(src, `${name}.png`));
  const bs = blobs(img);
  if (bs.length !== count) throw new Error(`${name}: expected ${count} parts, found ${bs.length}`);
  return { img, parts: bs.map((b) => trim(crop(img, b.x, b.y, b.w, b.h)).img) };
}

function place(key: string, target: Img, part: Img, scales = SCALES, area?: Box): Placed {
  const m = match(target, part, scales, area);
  console.log(`${key.padEnd(14)} scale ${m.s.toFixed(3)} at ${Math.round(m.x)},${Math.round(m.y)} err ${m.err.toFixed(0)}`);
  return { key, img: part, x: m.x, y: m.y, s: m.s };
}

// ------------------------------------------------------------------ Mama
const mamaPose = trim(readPng(join(src, "mama-pose.png"))).img;
const mp = sheet("mama-parts", 6); // head, wing (top), wing, body, foot, foot
const [mHead, mWingA, mWingB, mBody, mFootA, mFootB] = mp.parts;
const mf = sheet("mama-face", 6); // closed, happy, sad eye; open, sad, smile beak
const [mEyeClosed, mEyeHappy, mEyeSad, mBeakOpen, mBeakSad, mBeakSmile] = mf.parts;

const mama: Placed[] = [
  place("mHead", mamaPose, mHead),
  place("mBody", mamaPose, mBody),
  place("mWingL", mamaPose, mWingB, SCALES, { x: 0, y: mamaPose.h * 0.35, w: mamaPose.w * 0.4, h: mamaPose.h * 0.5 }),
  // Both wings on the sheet are the same drawing: the right one is its mirror.
  place("mWingR", mamaPose, flipX(mWingB), SCALES, { x: mamaPose.w * 0.45, y: mamaPose.h * 0.35, w: mamaPose.w * 0.55, h: mamaPose.h * 0.5 }),
  place("mFootL", mamaPose, mFootA, SCALES, { x: 0, y: mamaPose.h * 0.7, w: mamaPose.w * 0.5, h: mamaPose.h * 0.3 }),
  place("mFootR", mamaPose, mFootB, SCALES, { x: mamaPose.w * 0.4, y: mamaPose.h * 0.7, w: mamaPose.w * 0.6, h: mamaPose.h * 0.3 }),
];
void mWingA;
// Face parts are matched on the head part (in head px), then moved to pose px.
const head = mama[0];
const onHead = (key: string, im: Img, area?: Box): Placed => {
  const p = place(key, head.img, im, range(0, 21).map((i) => 0.4 + i * 0.05), area);
  return { key, img: im, x: head.x + p.x * head.s, y: head.y + p.y * head.s, s: p.s * head.s };
};
const near = (s: number) => range(-4, 5).map((i) => s * (1 + i * 0.0125));
const beak = onHead("mBeakSmile", mBeakSmile);
const onHeadNear = (key: string, im: Img, like: Placed, area?: Box): Placed => {
  const p = place(key, head.img, im, near(like.s / head.s), area);
  return { key, img: im, x: head.x + p.x * head.s, y: head.y + p.y * head.s, s: p.s * head.s };
};
// Eyes: the open eye's dark pixels (lashes, pupil) on the head vs. each patch's dark pixels.
const mEyeBox = featureBox(head.img, DARK, { x: 0, y: head.img.h * 0.15, w: head.img.w * 0.62, h: head.img.h * 0.45 })!;
const onHeadEye = (key: string, im: Img, widthK: number, dy: number): Placed => {
  const f = fitFeature(mEyeBox, im, featureBox(im, DARK)!, widthK, dy);
  console.log(`${key.padEnd(14)} by eye box, scale ${f.s.toFixed(3)}`);
  return { key, img: im, x: head.x + f.x * head.s, y: head.y + f.y * head.s, s: f.s * head.s };
};
const mamaFace: Placed[] = [
  beak,
  onHeadNear("mBeakOpen", mBeakOpen, beak),
  onHeadNear("mBeakSad", mBeakSad, beak),
  onHeadEye("mEyeSad", mEyeSad, 1.0, 0),
  onHeadEye("mEyeClosed", mEyeClosed, 1.0, 0.18),
  onHeadEye("mEyeHappy", mEyeHappy, 1.0, 0.0),
];
/** Mama's far eye (behind the beak), in head px: the game blinks it with a lid drawn in code. */
const mFarEye = featureBox(head.img, DARK, { x: head.img.w * 0.72, y: head.img.h * 0.15, w: head.img.w * 0.28, h: head.img.h * 0.4 })!;

// ------------------------------------------------------------------ Puffling
const puffPose = trim(readPng(join(src, "puff-pose.png"))).img;
const pp = sheet("puff-parts", 6); // reading order: wing L, wing R (higher than the body's centre), body, foot L, foot R, tuft
const [pWingL, pWingR, pBody, pFootL, pFootR, pTuft] = pp.parts;
const pf = sheet("puff-face", 6); // closed, happy, scared eye; open, scared, closed beak
const [pEyeClosed, pEyeHappy, pEyeScared, pBeakOpen, pBeakScared, pBeakClosed] = pf.parts;
const W2 = puffPose.w / 2;
// ChatGPT drew the parts at different sizes from the pose, so each part gets its own size range.
const span = (a: number, b: number) => range(0, Math.round((b - a) / 0.04) + 1).map((i) => a + i * 0.04);
// The fluffy body matches badly by colour, so it is placed by its two eyes instead.
const eyeC = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const poseEyeL = eyeC(featureBox(puffPose, DARK, { x: 0, y: puffPose.h * 0.15, w: puffPose.w * 0.52, h: puffPose.h * 0.3 })!);
const poseEyeR = eyeC(featureBox(puffPose, DARK, { x: puffPose.w * 0.52, y: puffPose.h * 0.15, w: puffPose.w * 0.48, h: puffPose.h * 0.3 })!);
const partEyeL = eyeC(featureBox(pBody, DARK, { x: pBody.w * 0.05, y: pBody.h * 0.1, w: pBody.w * 0.45, h: pBody.h * 0.35 })!);
const partEyeR = eyeC(featureBox(pBody, DARK, { x: pBody.w * 0.5, y: pBody.h * 0.1, w: pBody.w * 0.45, h: pBody.h * 0.35 })!);
const bodyS = Math.hypot(poseEyeR.x - poseEyeL.x, poseEyeR.y - poseEyeL.y) / Math.hypot(partEyeR.x - partEyeL.x, partEyeR.y - partEyeL.y);
const bodyAt: Placed = {
  key: "pBody", img: pBody, s: bodyS,
  x: (poseEyeL.x + poseEyeR.x) / 2 - ((partEyeL.x + partEyeR.x) / 2) * bodyS,
  y: (poseEyeL.y + poseEyeR.y) / 2 - ((partEyeL.y + partEyeR.y) / 2) * bodyS,
};
console.log(`pBody          by eyes, scale ${bodyS.toFixed(3)} at ${Math.round(bodyAt.x)},${Math.round(bodyAt.y)}`);
const puff: Placed[] = [
  bodyAt,
  place("pWingL", puffPose, pWingL, span(0.85, 1.15), { x: 0, y: puffPose.h * 0.3, w: W2 * 0.6, h: puffPose.h * 0.5 }),
  place("pWingR", puffPose, pWingR, span(0.85, 1.15), { x: W2 * 1.1, y: puffPose.h * 0.3, w: W2 * 0.9, h: puffPose.h * 0.5 }),
  place("pFootL", puffPose, pFootL, SCALES, { x: 0, y: puffPose.h * 0.5, w: W2, h: puffPose.h * 0.5 }),
  place("pFootR", puffPose, pFootR, SCALES, { x: W2 * 0.8, y: puffPose.h * 0.5, w: W2 * 1.2, h: puffPose.h * 0.5 }),
  place("pTuft", puffPose, pTuft, SCALES, { x: 0, y: 0, w: puffPose.w, h: puffPose.h * 0.3 }),
];
const pb = puff[0];
const onBody = (key: string, im: Img, base: Box, feat: Box, widthK: number, dy: number, top = false): Placed => {
  const f = fitFeature(base, im, feat, widthK, dy, top);
  console.log(`${key.padEnd(14)} by feature box, scale ${f.s.toFixed(3)}`);
  return { key, img: im, x: pb.x + f.x * pb.s, y: pb.y + f.y * pb.s, s: f.s * pb.s };
};
const bw = pb.img.w, bh = pb.img.h;
const pEyeBoxR = featureBox(pb.img, DARK, { x: bw * 0.5, y: bh * 0.1, w: bw * 0.45, h: bh * 0.35 })!;
const pEyeBoxL = featureBox(pb.img, DARK, { x: bw * 0.05, y: bh * 0.1, w: bw * 0.45, h: bh * 0.35 })!;
const pBeakBox = featureBox(pb.img, ORANGE, { x: bw * 0.3, y: bh * 0.15, w: bw * 0.4, h: bh * 0.35 })!;
const beakFeat = (im: Img) => featureBox(im, ORANGE)!;
const eyeFeat = (im: Img) => featureBox(im, DARK)!;
// The scared eye is a right eye; the left one is its mirror (the game flips the right overlays).
const puffFace: Placed[] = [
  onBody("pBeakClosed", pBeakClosed, pBeakBox, beakFeat(pBeakClosed), 1.0, 0, true),
  onBody("pBeakOpen", pBeakOpen, pBeakBox, beakFeat(pBeakOpen), 1.2, 0, true),
  onBody("pBeakScared", pBeakScared, pBeakBox, beakFeat(pBeakScared), 0.95, 0, true),
  onBody("pEyeScared", pEyeScared, pEyeBoxR, eyeFeat(pEyeScared), 1.1, -0.05),
  onBody("pEyeClosed", pEyeClosed, pEyeBoxR, eyeFeat(pEyeClosed), 1.0, 0.15),
  onBody("pEyeHappy", pEyeHappy, pEyeBoxR, eyeFeat(pEyeHappy), 1.0, 0),
];
const eyeDx = (pEyeBoxL.x + pEyeBoxL.w / 2 - (pEyeBoxR.x + pEyeBoxR.w / 2)) * pb.s;
const eyeDy = (pEyeBoxL.y + pEyeBoxL.h / 2 - (pEyeBoxR.y + pEyeBoxR.h / 2)) * pb.s;
for (const p of puffFace.filter((q) => q.key.startsWith("pEye"))) {
  // Left eye: the mirrored patch, its feature centre moved onto the left eye.
  const f = eyeFeat(p.img), fcx = p.x + (f.x + f.w / 2) * p.s;
  puffFace.push({ key: `${p.key}L`, img: flipX(p.img), s: p.s, x: fcx + eyeDx - (p.img.w - (f.x + f.w / 2)) * p.s, y: p.y + eyeDy });
}

// ------------------------------------------------------------------ output
/** Pose px -> texture px. */
const MAMA_F = 440 / mamaPose.h;
const PUFF_F = 260 / puffPose.h;

interface OutPart { key: string; x: number; y: number; w: number; h: number }

function emit(parts: Placed[], F: number, ax: number, ay: number): OutPart[] {
  return parts.map((p) => {
    const w = Math.max(2, Math.round(p.img.w * p.s * F)), h = Math.max(2, Math.round(p.img.h * p.s * F));
    writePng(join(out, `${p.key}.png`), resize(p.img, w, h));
    // Centre of the part relative to the character's anchor, in texture px.
    return { key: p.key, x: Math.round((p.x * F + w / 2 - ax) * 10) / 10, y: Math.round((p.y * F + h / 2 - ay) * 10) / 10, w, h };
  });
}

// Mama's anchor: bottom centre of the pose (between her feet). Puffling's: pose centre.
const mamaOut = emit([...mama, ...mamaFace], MAMA_F, (mamaPose.w * MAMA_F) / 2, mamaPose.h * MAMA_F);
const puffOut = emit([...puff, ...puffFace], PUFF_F, (puffPose.w * PUFF_F) / 2, (puffPose.h * PUFF_F) / 2);

const bubble = trim(readPng(join(src, "bubble-empty.png"))).img;
writePng(join(out, "bubble.png"), resize(bubble, 192, Math.round((192 * bubble.h) / bubble.w)));

const ts = `// Generated by tools/prep-rig.ts (pnpm rig). Do not edit by hand.
/** Part centres relative to the character's anchor, in texture px (Mama: between the feet; puffling: centre). */
export interface RigPart { key: string; x: number; y: number; w: number; h: number }
export const MAMA_RIG: RigPart[] = ${JSON.stringify(mamaOut)};
export const MAMA_H = ${Math.round(mamaPose.h * MAMA_F)};
export const PUFF_RIG: RigPart[] = ${JSON.stringify(puffOut)};
export const PUFF_H = ${Math.round(puffPose.h * PUFF_F)};
/** Mama's far eye (behind the beak) relative to the head part's centre, texture px: blinked with a lid drawn in code. */
export const MAMA_FAR_EYE = ${JSON.stringify((() => {
  const hp = mamaOut.find((p) => p.key === "mHead")!, k = (head.s * MAMA_F);
  return { x: Math.round((mFarEye.x + mFarEye.w / 2) * k - hp.w / 2), y: Math.round((mFarEye.y + mFarEye.h / 2) * k - hp.h / 2), w: Math.round(mFarEye.w * k), h: Math.round(mFarEye.h * k) };
})())};
`;
writeFileSync(join(root, "src", "game", "rig-data.ts"), ts);

// Preview: pose | rebuilt from parts | faces (each overlay on the rebuilt one), for both characters.
function over(dst: Img, im: Img, x0: number, y0: number): void {
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const dx = Math.round(x + x0), dy = Math.round(y + y0);
    if (dx < 0 || dy < 0 || dx >= dst.w || dy >= dst.h) continue;
    const s = (y * im.w + x) * 4, d = (dy * dst.w + dx) * 4, a = im.d[s + 3] / 255;
    for (let k = 0; k < 3; k++) dst.d[d + k] = im.d[s + k] * a + dst.d[d + k] * (1 - a);
    dst.d[d + 3] = 255;
  }
}
function rebuilt(parts: OutPart[], order: string[], ax: number, ay: number, dst: Img, ox: number, oy: number): void {
  for (const key of order) {
    const p = parts.find((q) => q.key === key)!;
    over(dst, readPng(join(out, `${key}.png`)), ox + ax + p.x - p.w / 2, oy + ay + p.y - p.h / 2);
  }
}
const cellW = 300, cellH = 460;
const prev: Img = { w: cellW * 8, h: cellH * 2, d: new Uint8ClampedArray(cellW * 8 * cellH * 2 * 4).fill(230) };
over(prev, resize(mamaPose, Math.round(mamaPose.w * MAMA_F), Math.round(mamaPose.h * MAMA_F)), 10, 10);
const mBase = ["mWingL", "mFootL", "mFootR", "mBody", "mHead", "mWingR"];
const mAx = (mamaPose.w * MAMA_F) / 2, mAy = mamaPose.h * MAMA_F;
rebuilt(mamaOut, mBase, mAx, mAy, prev, cellW + 10, 10);
["mEyeClosed", "mEyeHappy", "mEyeSad", "mBeakOpen", "mBeakSad", "mBeakSmile"].forEach((k, i) => {
  rebuilt(mamaOut, [...mBase, k], mAx, mAy, prev, cellW * (2 + i) + 10, 10);
});
const pAx = (puffPose.w * PUFF_F) / 2, pAy = (puffPose.h * PUFF_F) / 2;
over(prev, resize(puffPose, Math.round(puffPose.w * PUFF_F), Math.round(puffPose.h * PUFF_F)), 10, cellH + 10);
const pBase = ["pWingL", "pWingR", "pBody", "pTuft", "pFootL", "pFootR"];
rebuilt(puffOut, pBase, pAx, pAy, prev, cellW + 10, cellH + 10);
["pEyeClosed", "pEyeHappy", "pEyeScared", "pBeakOpen", "pBeakScared", "pBeakClosed"].forEach((k, i) => {
  rebuilt(puffOut, [...pBase, k, ...(k.startsWith("pEye") ? [`${k}L`] : [])], pAx, pAy, prev, cellW * (2 + i) + 10, cellH + 10);
});
writePng(join(root, "art", "rig-preview.png"), prev);
console.log("wrote", mamaOut.length + puffOut.length + 1, "textures to public/art/rig/ and src/game/rig-data.ts");
