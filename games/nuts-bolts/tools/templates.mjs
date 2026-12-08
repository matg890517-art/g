// Level templates and the 100-slot recipe (10 chapters x 10 levels).
// Grid: columns 0-8, rows 0-10 (60 px apart). A template is a hand-authored silhouette made of
// backbone planks, listed bottom to top, with colours that support the picture. The generator
// (tools/levelgen.mjs) keeps the backbone, adds filler planks along the silhouette, chooses screws
// and free holes, and checks every candidate. No layout is copied from another game.

// ---- tiny drawing DSL ------------------------------------------------------------------------
const bar = (c1, r1, c2, r2, color, role = 'back') => ({ type: 'line', pts: [[c1, r1], [c2, r2]], color, role });
const path = (pts, color, role = 'back') => ({ type: 'line', pts, color, role });
const poly = (pts, color, role = 'back') => ({ type: 'poly', pts, color, role });
const disc = (c, r, color, role = 'back') => ({ type: 'disc', pts: [[c + 0.5, r + 0.5]], R: 63, color, role });

// Each template: strokes (bottom -> top), optional story holes {at, hidden, trap}, mirror allowed?,
// pins: cells that must carry a screw (designed pins), fill colour for filler planks.
// A stroke with role 'mech' carries only its designed pins (no filler crosses it). zones: discs
// {at, R} below a pivot that a designed swing sweeps: no filler and no other screw goes there.
export const TEMPLATES = {
  // ---- chapter 1: workshop basics
  tutorial: { strokes: [bar(2, 4, 6, 4, 'yellow')], pins: [[2, 4], [6, 4]], holes: [{ at: [2, 1] }, { at: [6, 1] }], fixed: true, keep: true },   // L1: both free holes above the bar, off its swing
  pair:     { strokes: [bar(1, 3, 5, 3, 'blue'), bar(3, 6, 7, 6, 'yellow')], fill: 'brown', mirror: true },
  vee:      { strokes: [bar(1, 2, 4, 5, 'green'), bar(7, 2, 4, 5, 'brown')], fill: 'yellow', mirror: true },
  tee:      { strokes: [bar(4, 3, 4, 8, 'brown'), bar(1, 3, 7, 3, 'blue')], fill: 'yellow' },
  stack:    { strokes: [bar(1, 4, 7, 4, 'blue'), bar(4, 2, 4, 7, 'pink')], pins: [[4, 4]], fill: 'yellow' },     // one screw pins two stacked planks
  ladder:   { strokes: [bar(2, 2, 2, 8, 'brown'), bar(6, 2, 6, 8, 'brown'), bar(2, 4, 6, 4, 'yellow'), bar(2, 6, 6, 6, 'yellow')], fill: 'green' },
  zig:      { strokes: [bar(1, 3, 4, 3, 'green'), bar(4, 3, 4, 6, 'yellow'), bar(4, 6, 7, 6, 'blue')], fill: 'pink', mirror: true },
  box:      { strokes: [bar(2, 2, 6, 2, 'brown'), bar(6, 2, 6, 6, 'brown'), bar(6, 6, 2, 6, 'brown'), bar(2, 6, 2, 2, 'brown')], fill: 'blue' },
  plusBoss: { strokes: [bar(1, 2, 7, 8, 'grey'), bar(7, 2, 1, 8, 'grey'), bar(0, 5, 8, 5, 'blue'), bar(4, 1, 4, 9, 'yellow')], pins: [[4, 5]], fill: 'pink', boss: true },

  // ---- chapter 2: frames & letters
  Lshape:   { strokes: [bar(4, 4, 8, 4, 'blue'), bar(5, 2, 5, 7, 'yellow'), path([[2, 2], [2, 7], [6, 7]], 'green')], fill: 'pink', mirror: true },
  frame:    { strokes: [bar(1, 2, 7, 2, 'brown'), bar(7, 2, 7, 8, 'brown'), bar(7, 8, 1, 8, 'brown'), bar(1, 8, 1, 2, 'brown'), bar(1, 2, 7, 8, 'yellow')], fill: 'blue', mirror: true },
  window:   { strokes: [bar(2, 2, 6, 2, 'brown'), bar(6, 2, 6, 8, 'brown'), bar(6, 8, 2, 8, 'brown'), bar(2, 8, 2, 2, 'brown'), bar(4, 2, 4, 8, 'blue'), bar(2, 5, 6, 5, 'blue')], fill: 'yellow' },
  I:        { strokes: [bar(4, 1, 4, 9, 'blue'), bar(2, 1, 6, 1, 'blue'), bar(2, 9, 6, 9, 'blue')], fill: 'yellow' },
  T:        { strokes: [bar(4, 2, 4, 9, 'blue'), bar(1, 2, 7, 2, 'blue')], fill: 'yellow' },
  L:        { strokes: [bar(2, 1, 2, 8, 'green'), bar(2, 8, 6, 8, 'green')], fill: 'yellow' },
  H:        { strokes: [bar(2, 1, 2, 9, 'pink'), bar(6, 1, 6, 9, 'pink'), bar(2, 5, 6, 5, 'pink')], fill: 'blue' },
  N:        { strokes: [bar(2, 1, 2, 9, 'yellow'), bar(6, 1, 6, 9, 'yellow'), bar(2, 1, 6, 9, 'yellow')], fill: 'brown' },
  X:        { strokes: [bar(1, 2, 7, 8, 'brown'), bar(7, 2, 1, 8, 'brown')], fill: 'green' },
  A:        { strokes: [bar(4, 1, 1, 7, 'blue'), bar(4, 1, 7, 7, 'blue'), bar(2, 5, 6, 5, 'yellow'), bar(1, 7, 1, 9, 'blue'), bar(7, 7, 7, 9, 'blue')], fill: 'pink', boss: true },

  // ---- chapter 3: simple pictures
  arrow:    { strokes: [bar(1, 5, 7, 5, 'brown'), bar(7, 5, 4, 2, 'yellow'), bar(7, 5, 4, 8, 'yellow')], fill: 'blue', mirror: true },
  house:    { strokes: [bar(2, 5, 2, 9, 'brown'), bar(6, 5, 6, 9, 'brown'), bar(2, 9, 6, 9, 'brown'), bar(1, 5, 4, 2, 'pink'), bar(4, 2, 7, 5, 'pink'), bar(4, 7, 4, 9, 'yellow')], fill: 'grey' },
  diamond:  { strokes: [bar(4, 1, 7, 4, 'blue'), bar(7, 4, 4, 7, 'blue'), bar(4, 7, 1, 4, 'blue'), bar(1, 4, 4, 1, 'blue'), bar(1, 4, 7, 4, 'yellow')], fill: 'pink' },
  fish:     { strokes: [bar(5, 4, 7, 2, 'yellow'), bar(5, 4, 7, 6, 'yellow'), bar(7, 2, 7, 6, 'yellow'), poly([[1, 4], [2, 2], [4, 2], [5, 4], [4, 6], [2, 6]], 'blue')], fill: 'yellow', mirror: true },
  arch:     { strokes: [bar(1, 4, 1, 9, 'grey'), bar(7, 4, 7, 9, 'grey'), bar(1, 4, 2, 2, 'brown'), bar(2, 2, 4, 1, 'brown'), bar(4, 1, 6, 2, 'brown'), bar(6, 2, 7, 4, 'brown')], fill: 'yellow' },
  star:     { strokes: [bar(1, 4, 7, 4, 'yellow'), bar(4, 1, 2, 8, 'yellow'), bar(4, 1, 6, 8, 'yellow'), bar(1, 4, 6, 8, 'yellow'), bar(7, 4, 2, 8, 'yellow')], fill: 'pink' },
  tree:     { strokes: [bar(4, 6, 4, 9, 'brown'), poly([[4, 3], [1, 6], [7, 6]], 'green'), poly([[4, 1], [2, 4], [6, 4]], 'green')], fill: 'yellow' },
  revealHole: { // L25: a bar covers a hole; swinging it away reveals it
    strokes: [bar(1, 6, 7, 6, 'brown'), bar(2, 3, 6, 3, 'blue'), bar(4, 3, 4, 6, 'yellow')], holes: [{ at: [5, 6], hidden: true }], pins: [[1, 6], [7, 6]], fill: 'green' },
  bigStar:  { strokes: [bar(0, 4, 8, 4, 'yellow'), bar(4, 0, 1, 9, 'yellow'), bar(4, 0, 7, 9, 'yellow'), bar(0, 4, 7, 9, 'yellow'), bar(8, 4, 1, 9, 'yellow'), disc(3, 4, 'pink')], fill: 'pink', boss: true },

  // ---- chapter 4: tight workshop
  wrongPin: { // L31: pull the wrong screw and the bar swings down over the hole you need
    strokes: [bar(5, 9, 8, 9, 'grey'), bar(1, 3, 5, 3, 'blue', 'mech'), bar(1, 9, 3, 9, 'yellow')], holes: [{ at: [5, 6] }], pins: [[1, 3], [5, 3]],
    zones: [{ at: [1, 3], R: 4.8 }, { at: [5, 3], R: 4.8 }], fill: 'green' },
  lattice:  { strokes: [bar(1, 2, 7, 2, 'brown'), bar(1, 5, 7, 5, 'brown'), bar(1, 8, 7, 8, 'brown'), bar(2, 1, 2, 9, 'yellow'), bar(6, 1, 6, 9, 'yellow')], fill: 'blue' },
  gate:     { strokes: [bar(1, 2, 1, 9, 'grey'), bar(7, 2, 7, 9, 'grey'), bar(1, 3, 7, 3, 'brown'), bar(1, 7, 7, 7, 'brown'), bar(1, 7, 7, 3, 'yellow')], fill: 'green' },
  stairs:   { strokes: [path([[1, 9], [1, 7], [3, 7]], 'brown'), path([[3, 7], [3, 5], [5, 5]], 'brown'), path([[5, 5], [5, 3], [7, 3]], 'brown'), bar(1, 9, 7, 3, 'yellow')], fill: 'blue', mirror: true },
  bridge3:  { // L35: a long bar held by three pins
    strokes: [bar(1, 2, 1, 7, 'grey'), bar(7, 2, 7, 7, 'grey'), bar(0, 4, 8, 4, 'brown', 'mech')], pins: [[1, 4], [4, 4], [7, 4]], fill: 'yellow' },
  comb:     { strokes: [bar(1, 2, 7, 2, 'blue'), bar(1, 2, 1, 6, 'blue'), bar(3, 2, 3, 6, 'blue'), bar(5, 2, 5, 6, 'blue'), bar(7, 2, 7, 6, 'blue'), bar(0, 5, 8, 5, 'yellow')], fill: 'pink' },
  zigzag:   { strokes: [bar(1, 2, 3, 4, 'green'), bar(3, 4, 5, 2, 'green'), bar(5, 2, 7, 4, 'green'), bar(1, 6, 3, 8, 'yellow'), bar(3, 8, 5, 6, 'yellow'), bar(5, 6, 7, 8, 'yellow')], fill: 'blue' },
  scarce:   { // L40: ONE free hole. A chain of bars joined end to end (each corner screw pins two): free the
              // loose end into the hole, and each bar that falls opens the hole for the next one.
    strokes: [bar(1, 1, 4, 1, 'grey'), bar(4, 1, 7, 4, 'yellow'), bar(7, 4, 4, 4, 'grey'), bar(4, 4, 1, 7, 'yellow'), bar(1, 7, 4, 7, 'grey'), bar(4, 7, 7, 10, 'yellow')],
    pins: [[1, 1], [4, 1], [7, 4], [4, 4], [1, 7], [4, 7], [7, 10]], holes: [{ at: [1, 4] }], fixed: true, mirror: true, boss: true },

  // ---- chapter 5: creatures & objects
  cat:      { strokes: [bar(6, 8, 8, 6, 'grey'), poly([[2, 5], [6, 5], [6, 8], [2, 8]], 'grey'), poly([[2, 1], [5, 1], [5, 4], [2, 4]], 'brown'), bar(2, 1, 1, 0, 'brown'), bar(5, 1, 6, 0, 'brown')], fill: 'yellow' },
  bird:     { strokes: [bar(3, 6, 3, 8, 'yellow'), bar(5, 6, 5, 8, 'yellow'), disc(3, 4, 'blue'), poly([[4, 4], [7, 2], [7, 5]], 'green'), bar(2, 4, 0, 4, 'yellow')], fill: 'pink', mirror: true },
  boat:     { strokes: [bar(1, 6, 7, 6, 'brown'), bar(1, 6, 2, 8, 'brown'), bar(7, 6, 6, 8, 'brown'), bar(2, 8, 6, 8, 'brown'), bar(4, 1, 4, 6, 'grey'), poly([[5, 2], [5, 5], [7, 5]], 'yellow')], fill: 'blue', mirror: true },
  cup:      { strokes: [bar(2, 2, 6, 2, 'yellow'), bar(2, 2, 3, 6, 'yellow'), bar(6, 2, 5, 6, 'yellow'), bar(3, 6, 5, 6, 'yellow'), bar(4, 6, 4, 8, 'brown'), bar(2, 8, 6, 8, 'brown')], fill: 'blue' },
  key:      { strokes: [disc(1, 4, 'yellow'), bar(2, 5, 8, 5, 'yellow'), bar(6, 5, 6, 7, 'yellow'), bar(8, 5, 8, 7, 'yellow')], fill: 'grey', mirror: true },
  heart:    { strokes: [path([[4, 3], [2, 1], [1, 2], [1, 4], [4, 7]], 'pink'), path([[4, 3], [6, 1], [7, 2], [7, 4], [4, 7]], 'pink'), bar(1, 4, 7, 4, 'pink'), bar(4, 3, 4, 7, 'yellow')], fill: 'pink', boss: true },

  // ---- chapter 6: metal + wood (grey/blue = iron, yellow = brass)
  girder:   { strokes: [bar(0, 3, 8, 3, 'grey'), bar(0, 7, 8, 7, 'grey'), bar(1, 3, 3, 7, 'blue'), bar(3, 7, 5, 3, 'blue'), bar(5, 3, 7, 7, 'blue')], fill: 'yellow' },
  gear:     { strokes: [disc(3, 4, 'yellow'), bar(4, 1, 4, 9, 'grey'), bar(1, 5, 7, 5, 'grey'), bar(2, 3, 6, 7, 'blue'), bar(6, 3, 2, 7, 'blue')], fill: 'brown' },
  crane:    { strokes: [bar(2, 2, 2, 9, 'grey'), bar(2, 2, 7, 2, 'grey'), bar(2, 5, 5, 2, 'blue'), bar(6, 2, 6, 6, 'yellow'), bar(1, 9, 3, 9, 'brown')], fill: 'yellow', mirror: true },
  ironArch: { strokes: [bar(1, 4, 1, 9, 'grey'), bar(7, 4, 7, 9, 'grey'), bar(1, 4, 2, 2, 'blue'), bar(2, 2, 4, 1, 'blue'), bar(4, 1, 6, 2, 'blue'), bar(6, 2, 7, 4, 'blue'), bar(1, 6, 7, 6, 'yellow'), bar(4, 1, 4, 6, 'yellow')], fill: 'brown', boss: true },

  // ---- chapter 7: precision swings
  saveHole: { // L61: a hole under a long bar's swing - fill it early and the bar jams on it
    strokes: [bar(5, 8, 7, 8, 'green'), bar(1, 2, 6, 2, 'brown', 'mech'), bar(7, 4, 7, 7, 'blue')], holes: [{ at: [3, 5], trap: true }, { at: [8, 9] }], pins: [[1, 2], [6, 2]],
    zones: [{ at: [1, 2], R: 5.8 }], fill: 'yellow' },
  pendulums:{ strokes: [bar(0, 1, 8, 1, 'grey'), bar(2, 1, 2, 6, 'brown'), bar(4, 1, 4, 7, 'yellow'), bar(6, 1, 6, 6, 'brown')], fill: 'blue' },
  chandelier:{ strokes: [bar(4, 0, 4, 3, 'grey'), bar(1, 3, 7, 3, 'yellow'), bar(1, 3, 1, 6, 'brown'), bar(7, 3, 7, 6, 'brown'), bar(4, 3, 4, 7, 'blue')], fill: 'pink' },
  seesaw:   { strokes: [bar(4, 6, 4, 9, 'grey'), bar(0, 6, 8, 6, 'brown'), bar(1, 3, 1, 6, 'yellow'), bar(7, 3, 7, 6, 'yellow')], fill: 'blue' },
  clock:    { strokes: [disc(3, 4, 'yellow'), bar(4, 5, 4, 2, 'grey'), bar(4, 5, 6, 5, 'grey'), bar(1, 1, 7, 1, 'brown')], fill: 'blue' },
  mobile:   { strokes: [bar(1, 2, 7, 2, 'grey'), bar(1, 2, 1, 5, 'blue'), bar(7, 2, 7, 5, 'pink'), bar(4, 2, 4, 8, 'yellow'), bar(2, 8, 6, 8, 'green')], fill: 'brown' },
  bigSwing: { strokes: [bar(0, 1, 8, 1, 'grey'), bar(1, 1, 3, 8, 'brown'), bar(7, 1, 5, 8, 'brown'), bar(3, 8, 5, 8, 'yellow'), bar(2, 5, 6, 5, 'blue'), bar(4, 1, 4, 5, 'pink')], fill: 'green', boss: true },

  // ---- chapter 8: big pictures
  hiddenHole: { // L71: a hole hidden under the top plank
    strokes: [bar(1, 7, 7, 7, 'brown'), bar(2, 2, 2, 7, 'green'), bar(6, 2, 6, 7, 'green'), bar(1, 3, 7, 3, 'blue')], holes: [{ at: [4, 3], hidden: true }], fill: 'yellow' },
  wifi:     { strokes: [disc(3, 8, 'blue'), bar(2, 6, 4, 4, 'blue'), bar(4, 4, 6, 6, 'blue'), bar(0, 5, 4, 1, 'blue'), bar(4, 1, 8, 5, 'blue')], fill: 'grey' },   // dot + two arcs, 2 cells apart
  robot:    { strokes: [bar(3, 7, 3, 9, 'grey'), bar(5, 7, 5, 9, 'grey'), bar(2, 5, 0, 7, 'blue'), bar(6, 5, 8, 7, 'blue'), poly([[2, 4], [6, 4], [6, 7], [2, 7]], 'grey'), poly([[3, 1], [5, 1], [5, 3], [3, 3]], 'blue'), bar(4, 0, 4, 1, 'yellow')], fill: 'yellow' },
  bigArch:  { strokes: [bar(0, 4, 0, 10, 'grey'), bar(8, 4, 8, 10, 'grey'), bar(0, 4, 1, 2, 'brown'), bar(1, 2, 3, 1, 'brown'), bar(3, 1, 5, 1, 'brown'), bar(5, 1, 7, 2, 'brown'), bar(7, 2, 8, 4, 'brown'), bar(2, 4, 2, 10, 'grey'), bar(6, 4, 6, 10, 'grey')], fill: 'yellow' },
  bigTree:  { strokes: [bar(4, 7, 4, 10, 'brown'), bar(2, 9, 6, 9, 'brown'), poly([[4, 4], [1, 7], [7, 7]], 'green'), poly([[4, 2], [2, 5], [6, 5]], 'green'), poly([[4, 0], [3, 2], [5, 2]], 'green')], fill: 'yellow' },
  bigHouse: { strokes: [bar(1, 5, 1, 10, 'brown'), bar(7, 5, 7, 10, 'brown'), bar(1, 10, 7, 10, 'brown'), bar(0, 5, 4, 1, 'pink'), bar(4, 1, 8, 5, 'pink'), bar(3, 7, 3, 10, 'yellow'), bar(5, 7, 5, 10, 'yellow'), bar(5, 2, 5, 3, 'grey')], fill: 'blue' },
  castle:   { strokes: [bar(0, 3, 0, 10, 'grey'), bar(8, 3, 8, 10, 'grey'), bar(0, 10, 8, 10, 'grey'), bar(0, 5, 8, 5, 'grey'), bar(2, 3, 2, 5, 'grey'), bar(4, 3, 4, 5, 'grey'), bar(6, 3, 6, 5, 'grey'), bar(3, 7, 3, 10, 'brown'), bar(5, 7, 5, 10, 'brown'), bar(3, 7, 5, 7, 'brown')], fill: 'yellow', boss: true },

  // ---- chapter 9: master locks
  keyScrew: { // L81: one key screw pins the top plank and the plank below it - free it first
    strokes: [bar(1, 6, 7, 6, 'grey'), bar(1, 3, 7, 3, 'brown'), bar(4, 1, 4, 8, 'yellow')], pins: [[4, 3], [4, 6]], fill: 'blue' },
  weave:    { strokes: [bar(1, 2, 7, 2, 'brown'), bar(1, 4, 7, 4, 'brown'), bar(1, 6, 7, 6, 'brown'), bar(1, 8, 7, 8, 'brown'), bar(2, 1, 2, 9, 'grey'), bar(4, 1, 4, 9, 'grey'), bar(6, 1, 6, 9, 'grey')], fill: 'yellow' },
  chain:    { strokes: [bar(0, 2, 3, 2, 'grey'), bar(2, 2, 2, 5, 'grey'), bar(2, 4, 5, 4, 'grey'), bar(4, 4, 4, 7, 'grey'), bar(4, 6, 7, 6, 'grey'), bar(6, 6, 6, 9, 'grey'), bar(6, 8, 8, 8, 'grey')], fill: 'yellow', mirror: true },
  padlock:  { strokes: [bar(2, 1, 6, 1, 'grey'), bar(2, 1, 2, 4, 'grey'), bar(6, 1, 6, 4, 'grey'), bar(1, 4, 7, 4, 'yellow'), bar(7, 4, 7, 9, 'yellow'), bar(7, 9, 1, 9, 'yellow'), bar(1, 9, 1, 4, 'yellow'), bar(4, 6, 4, 8, 'brown')], fill: 'blue' },   // shackle + body frame + keyhole
  safe:     { strokes: [bar(1, 1, 7, 1, 'grey'), bar(7, 1, 7, 9, 'grey'), bar(7, 9, 1, 9, 'grey'), bar(1, 9, 1, 1, 'grey'), disc(3, 4, 'yellow'), bar(1, 1, 7, 9, 'blue'), bar(7, 1, 1, 9, 'blue'), bar(4, 1, 4, 9, 'brown')], fill: 'yellow' },
  vault:    { strokes: [bar(0, 1, 8, 1, 'grey'), bar(0, 9, 8, 9, 'grey'), bar(0, 1, 0, 9, 'grey'), bar(8, 1, 8, 9, 'grey'), bar(0, 5, 8, 5, 'blue'), bar(4, 1, 4, 9, 'blue'), bar(1, 2, 7, 8, 'yellow'), bar(7, 2, 1, 8, 'yellow'), disc(3, 4, 'brown')], fill: 'pink', boss: true },

  // ---- chapter 10: showcase finale
  crown:    { strokes: [bar(1, 8, 7, 8, 'yellow'), bar(1, 9, 7, 9, 'brown'), bar(1, 8, 1, 3, 'yellow'), bar(1, 3, 2, 5, 'yellow'), bar(2, 5, 4, 2, 'yellow'), bar(4, 2, 6, 5, 'yellow'), bar(6, 5, 7, 3, 'yellow'), bar(7, 3, 7, 8, 'yellow'), disc(3, 5, 'pink'), bar(4, 2, 4, 0, 'pink')], fill: 'yellow', boss: true },
};

// ---- chapters -----------------------------------------------------------------------------------
// planks / layers / screws / free holes: [min, max]. "screws" counts screw-plank pins: screws are shared
// Poki-style (one screw through a stack pins every plank in it), so the number of screws is lower. band: bot win rate [start, end] across the chapter.
export const CHAPTERS = [
  { n: 1,  theme: 'Workshop basics',     planks: [2, 4],   layers: [1, 2], screws: [4, 8],   holes: [2, 3], band: [0.90, 0.75] },
  { n: 2,  theme: 'Frames & letters',    planks: [4, 6],   layers: [2, 2], screws: [8, 12],  holes: [2, 3], band: [0.70, 0.55] },
  { n: 3,  theme: 'Simple pictures',     planks: [5, 7],   layers: [2, 3], screws: [10, 15], holes: [2, 3], band: [0.55, 0.45] },
  { n: 4,  theme: 'Tight workshop',      planks: [6, 8],   layers: [3, 3], screws: [13, 18], holes: [2, 2], band: [0.50, 0.35] },
  { n: 5,  theme: 'Creatures & objects', planks: [7, 9],   layers: [3, 3], screws: [15, 20], holes: [2, 3], band: [0.40, 0.30] },
  { n: 6,  theme: 'Metal + wood',        planks: [8, 10],  layers: [3, 4], screws: [18, 22], holes: [2, 3], band: [0.35, 0.22] },
  { n: 7,  theme: 'Precision swings',    planks: [8, 11],  layers: [3, 4], screws: [18, 24], holes: [2, 2], band: [0.28, 0.18] },
  { n: 8,  theme: 'Big pictures',        planks: [9, 12],  layers: [4, 4], screws: [20, 26], holes: [2, 3], band: [0.22, 0.12] },
  { n: 9,  theme: 'Master locks',        planks: [10, 12], layers: [4, 4], screws: [22, 28], holes: [1, 2], band: [0.15, 0.06] },
  { n: 10, theme: 'Showcase finale',     planks: [10, 13], layers: [4, 5], screws: [24, 30], holes: [1, 2], band: [0.12, 0.04] },
];

// Template per slot (index = position in chapter, 1..10; 10 = boss).
const PLAN = [
  ['tutorial', 'pair', 'vee', 'tee', 'zig', 'stack', 'ladder', 'X', 'box', 'plusBoss'],
  ['Lshape', 'frame', 'I', 'window', 'T', 'L', 'H', 'N', 'X', 'A'],
  ['arrow', 'house', 'diamond', 'fish', 'revealHole', 'star', 'tree', 'arch', 'house', 'bigStar'],
  ['wrongPin', 'lattice', 'gate', 'stairs', 'bridge3', 'comb', 'zigzag', 'H', 'lattice', 'scarce'],
  ['cat', 'bird', 'boat', 'fish', 'cup', 'key', 'cat', 'bird', 'boat', 'heart'],
  ['girder', 'gear', 'crane', 'house', 'arrow', 'robot', 'diamond', 'A', 'girder', 'ironArch'],
  ['saveHole', 'pendulums', 'chandelier', 'seesaw', 'clock', 'mobile', 'pendulums', 'chandelier', 'seesaw', 'bigSwing'],
  ['hiddenHole', 'wifi', 'robot', 'bigArch', 'bigTree', 'bigHouse', 'wifi', 'robot', 'bigTree', 'castle'],
  ['keyScrew', 'weave', 'chain', 'padlock', 'safe', 'weave', 'chain', 'padlock', 'safe', 'vault'],
  ['star', 'bird', 'fish', 'robot', 'house', 'bigTree', 'boat', 'cat', 'wifi', 'crown'],
];
// Mechanic introduced at a slot (shown in the report).
const MECHANIC = {
  1: 'lift and place, first swing', 6: 'one screw pins two stacked planks', 11: 'first L-shaped plank', 15: 'first letter',
  25: 'a swing reveals a hidden hole', 31: 'the wrong pin swings a bar over the hole you need', 35: 'a long bar on 3 pins',
  51: '2 free holes by default; iron & brass colours', 61: 'a trap hole: fill it early and a bar jams on it',
  71: 'a hole hidden under the top plank', 81: 'a key screw pins two planks: free it first',
};
const METAL = { brown: 'grey', green: 'blue', pink: 'yellow' };   // chapter 6 recolour (visual only)

// Target bot win rate for a slot: x1-x2 open, falling to the chapter's end value at x9, the boss
// below that and below the next chapter's start (so the next chapter starts easier than the boss).
export function slotTarget(lv) {
  const ch = CHAPTERS[Math.floor((lv - 1) / 10)], p = ((lv - 1) % 10) + 1;
  const [hi, lo] = ch.band;
  if (lv === 95) return { target: hi + 0.02, breather: true };
  if (p === 10) { const next = CHAPTERS[ch.n] ? CHAPTERS[ch.n].band[0] : lo; return { target: Math.max(0.03, Math.min(lo, next) * 0.8) }; }
  const k = p <= 2 ? 0 : (p - 2) / 7;
  return { target: hi - (hi - lo) * k };
}

export function recipe(lv) {
  const ci = Math.floor((lv - 1) / 10), p = ((lv - 1) % 10) + 1, ch = CHAPTERS[ci];
  const name = PLAN[ci][p - 1], T = TEMPLATES[name];
  const { target, breather } = slotTarget(lv);
  const tol = Math.max(0.05, target * 0.2);
  let holes = ch.holes.slice();
  if (lv >= 51 && lv <= 80) holes = [2, Math.max(2, holes[1])];            // L51+: 2 holes by default
  if (p === 10 && lv === 40) holes = [1, 1];                               // L40: scarce-hole boss
  return {
    lv, chapter: ch.n, theme: ch.theme, pos: p, template: name, boss: p === 10, breather: !!breather,
    mechanic: MECHANIC[lv] || null, fixed: !!T.fixed, mirror: !!T.mirror,
    // a boss may go one plank, three pins and one hole past its chapter's ranges
    planks: lv === 95 ? [ch.planks[0], ch.planks[0] + 1] : p === 10 ? [ch.planks[0], ch.planks[1] + 1] : ch.planks.slice(),
    layers: ch.layers.slice(), screws: p === 10 ? [ch.screws[0], ch.screws[1] + 3] : ch.screws.slice(),
    holes: p === 10 && lv !== 40 ? [Math.max(1, holes[0] - 1), holes[1]] : holes,
    target, band: [Math.max(0, target - tol), Math.min(1, target + tol)],
    threePin: lv >= 35 ? Math.min(0.5, 0.15 + (lv - 35) / 150) : 0,
    recolor: ch.n === 6 ? METAL : null,
  };
}
