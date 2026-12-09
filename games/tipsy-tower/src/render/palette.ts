/*
 * palette.ts — Tipsy Tower's look (from the owner's art sheets in art/): a coral toy tower on
 * cream stone tiles with teal-and-gold sides, floating in a bright sky temple.
 * Every 3D colour in one place; the UI sprites come from src/assets (tools/cut-sprites.mjs).
 */
export const PAL = {
  skyTop: "#3fa9e6",
  skyMid: "#8fd0f2",
  skyBottom: "#dff3fb",
  flatBg: "#8fd0f2",

  stoneTop: 0xf2dfc0,
  stoneLine: 0xd9bf98,
  stoneSide: 0x1f8577,     // teal band on every tile side
  stoneSideDark: 0x14665b,
  trim: 0xe8b33a,          // gold trim and emblem
  trimDark: 0xb7841f,
  stoneDark: 0x9c8466,
  grass: 0x8fd16a,

  iceTop: 0xbfe8fb,
  iceSide: 0x8fd4f2,

  plankTop: 0xc98a4b,
  plankSide: 0x8c5a2e,

  goalRim: 0xf3c241,
  goalHole: 0x7a4a0c,

  tower: 0xf0674c,
  towerBand: 0xf3dcb8,
  towerDark: 0xcf4e36,
  face: 0x3a2318,

  // switch colours: one per switch in a level, also tints its bridges
  switchColors: [0xf2b33a, 0x8f6bd8, 0x3cb4e6, 0xe24b9b],
  split: 0x3fc0a8,

  hint: 0x6cc04a,
  light: 0xffffff,
  ambientSky: 0xe4f5ff,
  ambientGround: 0xf0d2a8,
};

export const CSS = {
  ink: "#1d4f48",
  inkSoft: "#4f6f69",
  panel: "#f6e8cc",
  panelEdge: "#e8b33a",
  accent: "#ef6a50",
  accentDark: "#c9472f",
  gold: "#f3c241",
  good: "#6cc04a",
  btn: "#1f8577",
};
