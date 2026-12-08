// How to Play pages (requirements doc: 5 pages, one picture each). The pictures are not in the
// asset sheets, so they are composed here from the board, piece and particle sprites in the same
// style as designs 10a-10e.

import Phaser from 'phaser';
import { text } from '../ui/theme';

export const PAGES = [
  { tab: 'Leave base', title: 'Leave base', body: 'Roll a 6 to move a token out of your base onto your start square.' },
  { tab: 'Move by the dice', title: 'Move by the dice', body: 'Tap the dice, then tap a glowing token. It moves exactly the number you rolled. To finish you need the exact number.' },
  { tab: 'Capture', title: 'Capture & extra rolls', body: 'Land on an opponent to send it home. A 6, a capture or reaching home gives you an extra roll. Three 6s in a row lose the turn.' },
  { tab: 'Safe & blocks', title: 'Safe squares & blocks', body: 'Stars and start squares are safe: no captures there. Two tokens of one colour make a block: others can’t land on it, but can jump over it.' },
  { tab: 'Win', title: 'Bring all 4 home', body: 'Move up your coloured home column into the centre. The first player to bring all 4 tokens home wins!' },
];

/** A picture for page `i`, fitted into w x h and centred on (0, 0). */
export function picture(scene: Phaser.Scene, i: number, w: number, h: number): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const s = Math.min(w / 6, h / 5.4); // one cell
  const img = (x: number, y: number, key: string, size: number, opts: { angle?: number; alpha?: number; originY?: number; square?: boolean } = {}) => {
    const o = scene.add.image(x * s, y * s, key);
    if (opts.square) o.setDisplaySize(size * s, size * s); else o.setScale((size * s) / Math.max(o.width, o.height));
    if (opts.angle) o.setAngle(opts.angle);
    if (opts.alpha !== undefined) o.setAlpha(opts.alpha);
    if (opts.originY !== undefined) o.setOrigin(0.5, opts.originY);
    c.add(o);
    return o;
  };
  const cells = (list: [number, number, string?, number?][]) =>
    list.forEach(([x, y, key, angle]) => img(x, y, key ?? 'cell_plain', 0.97, { angle, square: true }));
  const bg = scene.add.graphics();
  bg.fillStyle(0xffffff, 1).fillRoundedRect(-3.1 * s, -2.8 * s, 6.2 * s, 5.6 * s, s * 0.35);
  bg.lineStyle(s * 0.08, 0x1d3a78, 1).strokeRoundedRect(-3.1 * s, -2.8 * s, 6.2 * s, 5.6 * s, s * 0.35);
  c.add(bg);
  const dotted = (pts: [number, number][], colour = 0x8a1d14) => {
    const g = scene.add.graphics();
    g.fillStyle(colour, 0.85);
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k]; const [x1, y1] = pts[k + 1];
      for (let t = 0; t < 1; t += 0.2) g.fillCircle((x0 + (x1 - x0) * t) * s, (y0 + (y1 - y0) * t) * s, s * 0.06);
    }
    c.add(g);
  };

  switch (i) {
    case 0: { // Leave base: Red base, start square, a token hopping out on a 6
      img(-1.3, 0.6, 'base_red', 3.4, { square: true });
      const slots: [number, number][] = [[-1.97, -0.07], [-0.63, -0.07], [-1.97, 1.27], [-0.63, 1.27]];
      slots.slice(1).forEach(([x, y]) => img(x, y + 0.42, 'token_red', 1.05, { originY: 1 }));
      cells([[1, -2.2], [1, -1.2], [1, -0.2], [2, -2.2], [2, -1.2, 'home_red'], [2, -0.2, 'home_red'], [1, 0.8], [2, 0.8, 'home_red'], [1, 1.8, 'start_red', -90], [2, 1.8, 'cell_entry_arrow', -90]]);
      dotted([[-1.97, -0.4], [-0.3, -1.6], [0.9, 1.2]]);
      img(1, 2.2, 'token_red', 1.05, { originY: 1 });
      img(1, 1.6, 'sparkle_cluster_small', 0.9, { alpha: 0.9 });
      img(-1.3, -1.9, 'dice_6', 1.15);
      break;
    }
    case 1: { // Move by the dice: hops along a row
      cells([[-2.5, 0.3], [-1.5, 0.3], [-0.5, 0.3], [0.5, 0.3], [1.5, 0.3], [2.5, 0.3]]);
      img(-2.5, 0.65, 'token_red', 1.05, { originY: 1, alpha: 0.35 });
      dotted([[-2.5, -0.3], [-2, -0.9], [-1.5, -0.3], [-1, -0.9], [-0.5, -0.3], [0, -0.9], [0.5, -0.3], [1, -0.9], [1.5, -0.3]]);
      img(1.5, 0.65, 'token_red_legal', 1.3, { originY: 1 });
      img(-1.6, -1.9, 'dice_4', 1.15);
      img(0.2, -1.9, 'icon_tap_hand', 0.9, { angle: -10 });
      [1, 2, 3, 4].forEach((n, k) => c.add(text(scene, (-1.5 + k) * s, 1.25 * s, String(n), Math.round(s * 0.45), { color: '#8a1d14' })));
      break;
    }
    case 2: { // Capture: Red lands on Green, Green flies home
      cells([[-2.5, 0.8], [-1.5, 0.8], [-0.5, 0.8], [0.5, 0.8], [1.5, 0.8], [2.5, 0.8]]);
      img(0.5, 0.7, 'capture_impact', 1.6);
      img(0.5, 1.15, 'token_red', 1.05, { originY: 1 });
      img(-0.9, -1.3, 'token_green', 1.0, { angle: -35 });
      dotted([[0.3, 0.1], [-0.4, -0.8], [-1.6, -1.6]]);
      img(-2.2, -1.9, 'base_green', 1.4, { square: true });
      img(1.9, -1.5, 'dice_6', 1.0);
      c.add(text(scene, 1.9 * s, -0.6 * s, '+1 roll', Math.round(s * 0.42), { color: '#1d6b12' }));
      break;
    }
    case 3: { // Safe squares and blocks
      cells([[-2.4, -1.3, 'cell_star_safe'], [-1.4, -1.3], [-3.4 + 3, -1.3]]);
      img(-2.85, -0.85, 'token_red', 0.8, { originY: 1 });
      img(-1.95, -0.85, 'token_green', 0.8, { originY: 1 });
      c.add(text(scene, -1.9 * s, -0.35 * s, 'Safe', Math.round(s * 0.42), { color: '#1d6b12' }));
      cells([[0.6, -1.3, 'start_blue', 180], [1.6, -1.3], [2.6, -1.3]]);
      img(0.6, -0.9, 'token_yellow', 0.95, { originY: 1 });
      cells([[-2.5, 1.4], [-1.5, 1.4], [-0.5, 1.4], [0.5, 1.4], [1.5, 1.4], [2.5, 1.4]]);
      img(-2.5, 1.75, 'token_red', 1.0, { originY: 1 });
      img(0.5, 1.8, 'stack2_green', 1.15, { originY: 1 });
      // Others can't land on a block, but can jump over it.
      dotted([[-2.3, 0.75], [-1.0, 0.2], [0.5, 0.05], [1.4, 0.2], [1.5, 0.75]], 0x1d6b12);
      img(1.5, 1.75, 'token_red', 1.0, { originY: 1, alpha: 0.35 });
      c.add(text(scene, 1.55 * s, 2.3 * s, 'Jump!', Math.round(s * 0.3), { color: '#1d6b12' }));
      const x = img(0.5, 0.55, 'icon_close', 0.55);
      x.setTint(0xe8312c);
      c.add(text(scene, 0.45 * s, 2.3 * s, 'Block', Math.round(s * 0.3), { color: '#8a1d14' }));
      break;
    }
    default: { // Win: all four in the centre triangle
      img(0, 0.35, 'centre_triangles', 3.6, { square: true });
      [-0.9, -0.3, 0.3, 0.9].forEach((x) => img(x, 1.8, 'token_red', 1.0, { originY: 1 }));
      img(0, -1.6, 'trophy_gold', 1.9);
      img(-1.6, -1.6, 'sparkle_cluster_large', 0.9);
      img(1.7, -1.3, 'star_twinkle', 0.6);
      break;
    }
  }
  return c;
}
