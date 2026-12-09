/** Minimal PNG read/write for the art tools (8-bit RGB/RGBA, not interlaced). No packages needed. */
import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync, deflateSync } from "node:zlib";

export interface Img { w: number; h: number; d: Uint8ClampedArray } // RGBA

export function readPng(file: string): Img {
  const b = readFileSync(file);
  let p = 8, w = 0, h = 0, type = 0;
  const idat: Buffer[] = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), name = b.toString("latin1", p + 4, p + 8), data = b.subarray(p + 8, p + 8 + len);
    if (name === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || data[12] !== 0 || (type !== 6 && type !== 2)) throw new Error(`${file}: only 8-bit RGB/RGBA, not interlaced`);
    } else if (name === "IDAT") idat.push(data);
    p += len + 12;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, up = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += up;
      else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const q = a + up - c, pa = Math.abs(q - a), pb = Math.abs(q - up), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      px[row + x] = v & 255;
    }
  }
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    d[i * 4] = px[i * bpp]; d[i * 4 + 1] = px[i * bpp + 1]; d[i * 4 + 2] = px[i * bpp + 2]; d[i * 4 + 3] = bpp === 4 ? px[i * bpp + 3] : 255;
  }
  return { w, h, d };
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc(buf: Buffer): number { let c = -1; for (const v of buf) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(name: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(name, 4, "latin1");
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

export function writePng(file: string, im: Img): void {
  const stride = im.w * 4, raw = Buffer.alloc(im.h * (stride + 1));
  for (let y = 0; y < im.h; y++) {
    // Filter "up" (2) on every row: small files, simple to write.
    raw[y * (stride + 1)] = 2;
    for (let x = 0; x < stride; x++) raw[y * (stride + 1) + 1 + x] = (im.d[y * stride + x] - (y ? im.d[(y - 1) * stride + x] : 0)) & 255;
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(im.w, 0); ihdr.writeUInt32BE(im.h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}

export function crop(im: Img, x0: number, y0: number, w: number, h: number): Img {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x + x0, sy = y + y0;
    if (sx < 0 || sy < 0 || sx >= im.w || sy >= im.h) continue;
    for (let k = 0; k < 4; k++) d[(y * w + x) * 4 + k] = im.d[(sy * im.w + sx) * 4 + k];
  }
  return { w, h, d };
}

/** Area-average downscale (premultiplied, so edges don't go dark). */
export function resize(im: Img, w: number, h: number): Img {
  const d = new Uint8ClampedArray(w * h * 4), sx = im.w / w, sy = im.h / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    const x0 = x * sx, x1 = (x + 1) * sx, y0 = y * sy, y1 = (y + 1) * sy;
    for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
      const wgt = (Math.min(xx + 1, x1) - Math.max(xx, x0)) * (Math.min(yy + 1, y1) - Math.max(yy, y0));
      const i = (Math.min(yy, im.h - 1) * im.w + Math.min(xx, im.w - 1)) * 4, al = im.d[i + 3] * wgt;
      r += im.d[i] * al; g += im.d[i + 1] * al; b += im.d[i + 2] * al; a += al; n += wgt;
    }
    const o = (y * w + x) * 4;
    if (a > 0) { d[o] = r / a; d[o + 1] = g / a; d[o + 2] = b / a; }
    d[o + 3] = a / n;
  }
  return { w, h, d };
}

export function flipX(im: Img): Img {
  const d = new Uint8ClampedArray(im.d.length);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) for (let k = 0; k < 4; k++) d[(y * im.w + x) * 4 + k] = im.d[(y * im.w + im.w - 1 - x) * 4 + k];
  return { w: im.w, h: im.h, d };
}
