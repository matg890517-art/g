// Flat colours per world. Our own palette.
export interface ThemeColors {
  sky: string; // horizon colour (fog)
  skyTop: string;
  fog: [number, number];
  floor: string;
  table: string;
  tableSide: string;
  line: string;
  legs: string;
  hemiSky: string;
  hemiGround: string;
  sun: string;
  sunI: number;
}

import type { ThemeId } from '../core/content';

export const THEMES: Record<ThemeId, ThemeColors> = {
  garden: {
    sky: '#a9dcff', skyTop: '#1595f4', fog: [9, 35], floor: '#719c54', table: '#145bc5', tableSide: '#222b42', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#e8f6ff', hemiGround: '#5d8f4a', sun: '#fff4d6', sunI: 2.2,
  },
  pier: {
    sky: '#a6e5ff', skyTop: '#158df2', fog: [21, 64], floor: '#d99655', table: '#135eaf', tableSide: '#173b75', line: '#ffffff', legs: '#3b2a1e',
    hemiSky: '#e7f7ff', hemiGround: '#8a633f', sun: '#fff0d6', sunI: 2.2,
  },
  rooftop: {
    sky: '#283ba0', skyTop: '#061f65', fog: [12, 54], floor: '#253f88', table: '#244dba', tableSide: '#172d78', line: '#e8e6ff', legs: '#15172a',
    hemiSky: '#8f96ff', hemiGround: '#20233d', sun: '#d8dcff', sunI: 1.5,
  },
  // Worlds 4–10. Tables stay clear of orange/yellow so the orange ball always reads.
  snow: { // bright alpine daylight
    sky: '#c4e7ff', skyTop: '#2676ce', fog: [24, 76], floor: '#edf6ff', table: '#245f96', tableSide: '#173d79', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#e4ebff', hemiGround: '#b9c4dc', sun: '#eaf4ff', sunI: 2.05,
  },
  desert: { // warm golden sky over pale sand; turquoise table
    sky: '#ffd09c', skyTop: '#f68b5d', fog: [12, 44], floor: '#ead3a8', table: '#17a39b', tableSide: '#107a74', line: '#ffffff', legs: '#3b2a1e',
    hemiSky: '#fff0d6', hemiGround: '#b08a5a', sun: '#ffe2b0', sunI: 2.3,
  },
  beach: { // bright midday
    sky: '#c8ecff', skyTop: '#4aa8f2', fog: [14, 50], floor: '#f2e0b6', table: '#1e86cf', tableSide: '#16659c', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#eaf7ff', hemiGround: '#c9ad7a', sun: '#fff6e0', sunI: 2.4,
  },
  autumn: { // pink blossom garden
    sky: '#efcefc', skyTop: '#5e9dec', fog: [21, 66], floor: '#9bb25f', table: '#47409e', tableSide: '#352f7c', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#fff1dc', hemiGround: '#6f7a3e', sun: '#ffe2b8', sunI: 2.1,
  },
  neon: { // night indoors: near-black floor, indigo table with hot-pink edges, cyan-white lines
    sky: '#55227c', skyTop: '#17104c', fog: [10, 30], floor: '#100c24', table: '#2a2f7a', tableSide: '#ff4fa8', line: '#c8fbff', legs: '#14112a',
    hemiSky: '#8a6cff', hemiGround: '#1c1033', sun: '#d6c8ff', sunI: 1.5,
  },
  moon: { // black sky, hard white sun on grey dust
    sky: '#241652', skyTop: '#070824', fog: [24, 75], floor: '#9090b1', table: '#7a3590', tableSide: '#5b2870', line: '#ffffff', legs: '#22242c',
    hemiSky: '#8a93b5', hemiGround: '#2a2c35', sun: '#ffffff', sunI: 2.7,
  },
  stadium: { // volcanic arena at dusk
    sky: '#c36b48', skyTop: '#4a1637', fog: [28, 75], floor: '#463136', table: '#1c3f86', tableSide: '#142e63', line: '#ffffff', legs: '#1a1d29',
    hemiSky: '#ffd5b2', hemiGround: '#713523', sun: '#ffd3a2', sunI: 2.25,
  },
};

export const BALL_COLOR = '#ff8a1f';
export const CPU_BAT = { face: '#182d58', edge: '#b97640', handle: '#ce9a66' };
