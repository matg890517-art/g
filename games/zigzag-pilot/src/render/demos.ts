/**
 * 1.1 How to Play clips (owner: "update the how to play for real game play"). Each page plays a
 * short stretch of real gameplay: a small corridor built here, flown by the real physics (Run) with
 * a scripted finger (heldAt). Rings, coins and hazards are placed on or beside the path the script
 * actually flies, worked out by flying it once without them.
 */
import { type LevelData, GridWorld } from '../engine/world';
import { newShip, stepShip } from '../engine/ship';
import { REVERSE_S, BOOST_S, STEEP_S, effectLen } from '../engine/constants';

export interface Clip {
  world: GridWorld;
  /** The finger: held or not at x (retry: flying again after the checkpoint continue). */
  heldAt: (x: number, retry: boolean) => boolean;
  /** Crash, then continue free from the checkpoint ring (the Checkpoint page). */
  checkpoint?: boolean;
  /** Tiles of height to show. */
  rows: number;
}

const START_X = 1.25;
type Put = Map<string, string>;
const key = (i: number, j: number) => `${i},${j}`;

function data(len: number, h: number, startY: number, put: Put, finish = len - 2): LevelData {
  const rows: string[] = [];
  for (let r = 0; r < h; r++) {
    const j = h - 1 - r;
    let row = '';
    for (let i = 0; i < len; i++) row += j === 0 || j === h - 1 ? '#' : put.get(key(i, j)) ?? '.';
    rows.push(row);
  }
  return { id: 0, name: 'demo', height: h, start: [START_X, startY], finishX: finish, rows };
}

/** Up for `half` units, down for `half` units, … (or the other way round). */
const zig = (half: number, upFirst = true, x0 = START_X) => (x: number) => (Math.floor((x - x0 + 1e-9) / half) % 2 === 0) === upFirst;

/** Flies the finger through an empty corridor; y of the ship's path at any x. */
function pathOf(len: number, h: number, startY: number, held: (x: number) => boolean, from?: { x: number; y: number }) {
  const w = new GridWorld(data(len, h, startY, new Map(), len + 10));
  const s = newShip(from?.x ?? START_X, from?.y ?? startY);
  const xs: number[] = [], ys: number[] = [];
  while (s.x < len - 1 && !s.crashed) { stepShip(w, s, held(s.x)); xs.push(s.x); ys.push(s.y); }
  return (x: number) => {
    let lo = 0, hi = xs.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m] < x) lo = m + 1; else hi = m; }
    return ys[lo] ?? startY;
  };
}

/** A ring on the path at column i (its cell is the one the path crosses at the column's centre). */
function ringAt(put: Put, c: string, i: number, y: (x: number) => number) { put.set(key(i, Math.floor(y(i + 0.5))), c); }

/** A clip world; its corridor is fully open, so any point inside seeds the world view's wall fill. */
function world(d: LevelData): GridWorld {
  return Object.assign(new GridWorld(d), { pathY: () => d.height / 2 });
}

function plain(len: number, h: number, startY: number, held: (x: number) => boolean, put: Put = new Map(), finish?: number): Clip {
  return { world: world(data(len, h, startY, put, finish)), heldAt: (x) => held(x), rows: h };
}

export type ClipId = 'fly' | 'slide' | 'hazards' | 'finish' | 'reverse' | 'boost' | 'steep' | 'coin' | 'checkpoint' | 'warp';

export function makeClip(id: ClipId): Clip {
  const H = 10, Y = 4.25;
  switch (id) {
    case 'fly': return plain(60, H, Y, zig(1.6));
    case 'slide': {
      // Let go until the ship slides on the floor, hold until it slides along the ceiling, again.
      const held = (x: number) => { const p = (x - START_X) % 16; return p >= 5.5 && p < 13.5; };
      return plain(70, 8, 4, held);
    }
    case 'hazards': {
      const held = zig(1.6, true), y = pathOf(60, H, Y, held), put: Put = new Map();
      for (let i = 4; i < 56; i++) {
        let lo = 99, hi = -99;
        for (let x = i - 0.2; x <= i + 1.2; x += 0.1) { lo = Math.min(lo, y(x)); hi = Math.max(hi, y(x)); }
        if (lo > 2.9 && i % 2 === 0) put.set(key(i, 1), '^');
        if (hi < H - 3.9 && i % 2 === 1) put.set(key(i, H - 2), 'v');
        if (i % 9 === 4 && hi < H - 4.6) put.set(key(i, H - 3), i % 18 === 4 ? 'G' : 'M');
      }
      return plain(60, H, Y, held, put);
    }
    case 'finish': return plain(34, H, Y, zig(1.6), new Map(), 26);
    case 'reverse': {
      // The finger flips while the ring works, so the path keeps its zigzag: hold → down.
      const want = zig(1.6), rx = 8.5, len = rx + effectLen(REVERSE_S) + 8;
      const put: Put = new Map();
      ringAt(put, 'R', 8, pathOf(len, H, Y, want));
      const held = (x: number) => want(x) !== (x >= rx - 1e-7 && x < rx + effectLen(REVERSE_S) - 1e-7);
      return plain(Math.ceil(len), H, Y, held, put);
    }
    case 'boost': {
      const want = zig(1.6), len = 8.5 + effectLen(BOOST_S) + 8, put: Put = new Map();
      ringAt(put, 'F', 8, pathOf(len, H, Y, want));
      return plain(Math.ceil(len), H, Y, want, put);
    }
    case 'steep': {
      const want = zig(1.2), len = 8.5 + effectLen(STEEP_S) + 8, put: Put = new Map();
      ringAt(put, 'T', 8, pathOf(len, H, Y, want));
      return plain(Math.ceil(len), H, Y, want, put);
    }
    case 'coin': {
      const want = zig(1.6), put: Put = new Map(), y = pathOf(40, H, Y, want);
      ringAt(put, '$', 8, y);
      ringAt(put, '$', 20, y);
      return plain(40, H, Y, want, put);
    }
    case 'checkpoint': {
      // Through the checkpoint ring, into a mine, back at the ring for free, past the mine.
      const first = zig(1.6), second = zig(1.6, false), len = 36;
      const y1 = pathOf(len, H, Y, first), put: Put = new Map();
      ringAt(put, 'K', 7, y1);
      const kj = Math.floor(y1(7.5));
      const y2 = pathOf(len, H, Y, second, { x: 7.5, y: kj + 0.5 });
      // A mine the first flight hits (within 0.55 of its centre) and the second clears (0.9+ away).
      let best = 13, bestJ = Math.floor(y1(13.5)), gap = -1;
      for (let i = 11; i <= 18; i++) {
        const j = Math.floor(y1(i + 0.5)), cy = j + 0.5;
        let hit = 99, clear = 99;
        for (let x = i - 0.3; x <= i + 1.3; x += 0.05) { hit = Math.min(hit, Math.hypot(x - i - 0.5, y1(x) - cy)); clear = Math.min(clear, Math.hypot(x - i - 0.5, y2(x) - cy)); }
        if (hit < 0.55 && clear > 0.9 && clear > gap) { gap = clear; best = i; bestJ = j; }
      }
      put.set(key(best, bestJ), 'M');
      return { world: world(data(len, H, Y, put)), heldAt: (x, retry) => (retry ? second(x) : first(x)), checkpoint: true, rows: H };
    }
    case 'warp': {
      // Into the violet ring, out of the cyan one 11 units on; a wall of mines in between.
      const want = zig(1.6), y = pathOf(40, H, Y, want), put: Put = new Map();
      ringAt(put, 'W', 8, y);
      put.set(key(19, 4), 'X');
      for (let j = 1; j < H - 1; j++) put.set(key(14, j), 'M');
      return plain(40, H, Y, want, put);
    }
  }
}
