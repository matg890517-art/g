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

export const THEMES: Record<'garden' | 'pier' | 'rooftop', ThemeColors> = {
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
};

export const BALL_COLOR = '#ff8a1f';
export const CPU_BAT = { face: '#262a33', edge: '#e03131', handle: '#868e96' };
