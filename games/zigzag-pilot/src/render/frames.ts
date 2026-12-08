/**
 * Atlas frame names built from parts at run time (ship poses, button states, animation strips),
 * and the frame animations. Everything listed here must exist in public/assets/atlas.json
 * (checked by tests/atlas-frames.test.ts).
 */
import type Phaser from 'phaser';
import type { ShipId } from '../engine/ships';

export const ATLAS_KEY = 'a';
export const SHIP_IDS: ShipId[] = ['vanguard', 'comet', 'orbiter', 'flux', 'prism', 'eclipse'];
export type Pose = 'normal' | 'slide' | 'hold' | 'dive' | 'crashed';
export const POSES: Pose[] = ['normal', 'slide', 'hold', 'dive', 'crashed'];
export const shipFrame = (id: ShipId, pose: Pose) => `${id}_${pose}`;

export const BTN_COLORS = ['cyan', 'purple', 'coral', 'pink', 'grey'] as const;
export const BTN_STATES = ['normal', 'pressed', 'disabled'] as const;

export const DARK_PILLS = ['dark_pill_gold', 'dark_pill_violet', 'dark_pill_pink', 'dark_pill_cyan'] as const;
export const CONFETTI = ['pink', 'cyan', 'gold', 'violet', 'green'].flatMap((c) => [`confetti_rect_${c}`, `confetti_ribbon_${c}`]);
export const HOWTO = [1, 2, 3, 4, 5].flatMap((n) => [`howto_${n}_L`, `howto_${n}_P`]);

const seq = (base: string, n: number) => Array.from({ length: n }, (_, k) => `${base}${k}`);
/** Frame animations from the effect strips (fps from the manifest). */
export const ANIMS: { key: string; frames: string[]; fps: number; repeat: number }[] = [
  { key: 'crash_burst', frames: seq('crash_burst_', 6), fps: 20, repeat: 0 },
  { key: 'level_burst', frames: seq('level_burst_', 6), fps: 16, repeat: 0 },
  { key: 'coin_spark', frames: seq('coin_spark_', 4), fps: 16, repeat: 0 },
  { key: 'checkpoint_place', frames: seq('checkpoint_place_', 4), fps: 16, repeat: 0 },
  { key: 'flag_wave', frames: seq('checkpoint_flag_wave_', 4), fps: 9, repeat: -1 },
];

export function createAnims(sc: Phaser.Scene) {
  for (const a of ANIMS) {
    if (sc.anims.exists(a.key)) continue;
    sc.anims.create({ key: a.key, frames: a.frames.map((f) => ({ key: ATLAS_KEY, frame: f })), frameRate: a.fps, repeat: a.repeat });
  }
}

/** Every frame name built from parts above (for the atlas test). */
export function dynamicFrames(): string[] {
  return [
    ...SHIP_IDS.flatMap((id) => POSES.map((p) => shipFrame(id, p))),
    ...BTN_COLORS.flatMap((c) => BTN_STATES.map((s) => `button_${c}_${s}`)),
    ...DARK_PILLS, ...CONFETTI, ...HOWTO, ...ANIMS.flatMap((a) => a.frames),
  ];
}
