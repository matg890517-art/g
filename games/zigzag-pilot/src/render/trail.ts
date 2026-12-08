/**
 * Cyan zigzag trail from pooled `trail_segment` sprites (ADD), art v2. Each straight run of the
 * path is cut into short pieces so the trail can fade toward its tail; a piece is centred on its
 * midpoint, rotated to the run and stretched so the 1-tile glow core (128 px after the 0.5 build)
 * covers its length.
 */
import Phaser from 'phaser';
import { ATLAS } from '../ui/kit';

export class SpriteTrail {
  private pool: Phaser.GameObjects.Image[] = [];

  constructor(private sc: Phaser.Scene, private parent: Phaser.GameObjects.Container, private thick = 1, private piece = 50) {}

  /**
   * Draws the trail through pts (pixels, oldest first). Pieces left of tailX are hidden; the
   * alpha rises from tailX to tailX + fadeLen.
   */
  draw(pts: { x: number; y: number }[], tailX: number, fadeLen: number) {
    let n = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.5) continue;
      const steps = Math.max(1, Math.ceil(len / this.piece));
      const rot = Math.atan2(b.y - a.y, b.x - a.x);
      for (let q = 0; q < steps; q++) {
        const t0 = q / steps, t1 = (q + 1) / steps;
        const x0 = a.x + (b.x - a.x) * t0, y0 = a.y + (b.y - a.y) * t0;
        const x1 = a.x + (b.x - a.x) * t1, y1 = a.y + (b.y - a.y) * t1;
        if (x1 <= tailX) continue;
        const f = Math.max(0, Math.min(1, (x1 - tailX) / fadeLen));
        const im = this.pool[n] ?? this.make();
        n++;
        im.setVisible(true).setPosition((x0 + x1) / 2, (y0 + y1) / 2).setRotation(rot);
        im.setScale((len / steps) / 128, this.thick * (0.45 + 0.55 * f)).setAlpha(f);
      }
    }
    for (let k = n; k < this.pool.length; k++) this.pool[k].setVisible(false);
  }

  hide() { for (const im of this.pool) im.setVisible(false); }

  private make() {
    const im = this.sc.add.image(0, 0, ATLAS, 'trail_segment').setBlendMode(Phaser.BlendModes.ADD);
    this.parent.add(im);
    this.pool.push(im);
    return im;
  }
}
