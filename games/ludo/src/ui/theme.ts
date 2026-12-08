// Shared look: font, colours and design sizes (requirements doc: landscape 1920x1080 and portrait
// 1080x1920 design sizes, scaled to fit).

import Phaser from 'phaser';

export const FONT = 'Baloo2, "Arial Rounded MT Bold", Arial, sans-serif';
export const LAND = { w: 1920, h: 1080 };
export const PORT = { w: 1080, h: 1920 };

export const INK = '#3a2a20';          // dark text on cream
export const INK_NAVY = '#26304f';
export const CREAM = 0xfff3dc;

/** Colour per seat (Red, Green, Yellow, Blue). */
export const SEAT_HEX = [0xe8312c, 0x3fae2a, 0xf5b800, 0x1f7fe8];
export const SEAT_DARK = ['#8c1410', '#1f6312', '#9a6200', '#0d468f'];
export const SEAT_LIGHT = [0xfbd3cf, 0xd6f2c9, 0xfdedb5, 0xcfe4fb];
export const SEAT_BTN = ['red', 'green', 'yellow', 'blue'] as const;

export type BtnColour = 'green' | 'blue' | 'red' | 'yellow' | 'grey';

/** Dark outline colour that goes with each button colour (white text on it). */
export const BTN_STROKE: Record<BtnColour, string> = {
  green: '#1d6b12', blue: '#0d4a9a', red: '#8f1310', yellow: '#946000', grey: '#5d5d66',
};

export interface TextOpts {
  color?: string;
  stroke?: string;
  strokeThickness?: number;
  weight?: 600 | 800;
  align?: 'left' | 'center' | 'right';
  shadow?: boolean;
  wrap?: number;
  lineSpacing?: number;
}

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, o: TextOpts = {}) {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: String(o.weight ?? 800),
    color: o.color ?? INK,
    align: o.align ?? 'center',
    stroke: o.stroke,
    strokeThickness: o.stroke ? (o.strokeThickness ?? Math.max(3, Math.round(size / 9))) : 0,
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
    lineSpacing: o.lineSpacing ?? -Math.round(size * 0.18),
    padding: { x: 4, y: 2 },
  });
  t.setOrigin(0.5);
  if (o.shadow) t.setShadow(0, Math.max(2, size / 14), 'rgba(0,0,0,0.35)', 0, true, true);
  return t;
}

export const placeName = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);
