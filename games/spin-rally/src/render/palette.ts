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
    sky: '#d8f1ff', skyTop: '#7cc6f5', fog: [10, 30], floor: '#86c96f', table: '#2f63b5', tableSide: '#234b8a', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#e8f6ff', hemiGround: '#5d8f4a', sun: '#fff4d6', sunI: 2.2,
  },
  pier: {
    sky: '#f3c7cf', skyTop: '#b39ce6', fog: [12, 42], floor: '#c4874e', table: '#1f8a64', tableSide: '#176b4d', line: '#ffffff', legs: '#3b2a1e',
    hemiSky: '#ffe9e4', hemiGround: '#7a5233', sun: '#ffd9b0', sunI: 2.1,
  },
  rooftop: {
    sky: '#2b2f5e', skyTop: '#0d1030', fog: [9, 30], floor: '#3c4160', table: '#5b3fc4', tableSide: '#43309a', line: '#e8e6ff', legs: '#15172a',
    hemiSky: '#8f96ff', hemiGround: '#20233d', sun: '#d8dcff', sunI: 1.5,
  },
  // Worlds 4–10. Tables stay clear of orange/yellow so the orange ball always reads.
  snow: { // late-afternoon winter: lavender sky, peach haze, warm low sun on snow
    sky: '#ffd9c8', skyTop: '#a3a6dc', fog: [11, 36], floor: '#eef3fa', table: '#2e7052', tableSide: '#215640', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#e4ebff', hemiGround: '#b9c4dc', sun: '#ffd6ae', sunI: 1.9,
  },
  desert: { // warm golden sky over pale sand; turquoise table
    sky: '#ffe3b5', skyTop: '#f2b26a', fog: [12, 44], floor: '#ead3a8', table: '#17a39b', tableSide: '#107a74', line: '#ffffff', legs: '#3b2a1e',
    hemiSky: '#fff0d6', hemiGround: '#b08a5a', sun: '#ffe2b0', sunI: 2.3,
  },
  beach: { // bright midday
    sky: '#c8ecff', skyTop: '#4aa8f2', fog: [14, 50], floor: '#f2e0b6', table: '#1e86cf', tableSide: '#16659c', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#eaf7ff', hemiGround: '#c9ad7a', sun: '#fff6e0', sunI: 2.4,
  },
  autumn: { // soft autumn day, warm haze
    sky: '#f4e6d0', skyTop: '#86b2dc', fog: [13, 44], floor: '#9bb25f', table: '#47409e', tableSide: '#352f7c', line: '#ffffff', legs: '#2b2f3a',
    hemiSky: '#fff1dc', hemiGround: '#6f7a3e', sun: '#ffe2b8', sunI: 2.1,
  },
  neon: { // night indoors: near-black floor, indigo table with hot-pink edges, cyan-white lines
    sky: '#2a1050', skyTop: '#08051a', fog: [10, 30], floor: '#100c24', table: '#2a2f7a', tableSide: '#ff4fa8', line: '#c8fbff', legs: '#14112a',
    hemiSky: '#8a6cff', hemiGround: '#1c1033', sun: '#d6c8ff', sunI: 1.5,
  },
  moon: { // black sky, hard white sun on grey dust
    sky: '#11152a', skyTop: '#000005', fog: [26, 78], floor: '#85878f', table: '#7a3590', tableSide: '#5b2870', line: '#ffffff', legs: '#22242c',
    hemiSky: '#8a93b5', hemiGround: '#2a2c35', sun: '#ffffff', sunI: 2.7,
  },
  stadium: { // evening under floodlights
    sky: '#8a6a9e', skyTop: '#1a2152', fog: [20, 70], floor: '#262b40', table: '#1c3f86', tableSide: '#142e63', line: '#ffffff', legs: '#1a1d29',
    hemiSky: '#d4dbff', hemiGround: '#3c3754', sun: '#fff6e6', sunI: 2.4,
  },
};

export const BALL_COLOR = '#ff8a1f';
export const CPU_BAT = { face: '#262a33', edge: '#e03131', handle: '#868e96' };
