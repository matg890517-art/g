import Phaser from 'phaser';

/**
 * Stretchbug's head, built from the SVG parts in src/assets/bug (tools/make-svg-bug.py) so it can move:
 * antennae sway, the eyes blink, and the face changes for happy (win) and sad (stuck).
 *
 * Coordinates: 200 units = one board cell, head centre at (0, 0). Parts are rasterised at 2x, so each part is
 * shown at scale 0.5; scale the whole head with setScale(cellSize / 200).
 * The green block is NOT part of the head: on the board the head sits on the green head tile.
 */
const PART = {
  bug_head: [0.5, 0.5116],
  bug_eye_open: [0.5, 0.5], bug_eye_closed: [0.5, 0.5], bug_eye_happy: [0.5, 0.5], bug_eye_sad: [0.5, 0.5],
  bug_mouth_smile: [0.5, 0.3214], bug_mouth_big: [0.5, 0.3214], bug_mouth_sad: [0.5, 0.3214],
  bug_antenna: [0.7931, 0.9231],
} as const;
type Key = keyof typeof PART;

const EYE_X = 34, EYE_Y = -8, MOUTH_Y = 34, ANT_X = 28, ANT_Y = -72;
export const HEAD_UNITS = 188;   // one cell = 188 head units: the face fills ~85% of the green tile

export type Mood = 'normal' | 'happy' | 'sad';

export class BugHead extends Phaser.GameObjects.Container {
  private face: Phaser.GameObjects.Container;
  private eyeL: Phaser.GameObjects.Image;
  private eyeR: Phaser.GameObjects.Image;
  private mouth: Phaser.GameObjects.Image;
  /** wrappers turn the whole antenna (droop, lean); the image inside sways and wiggles */
  private antWrap: Phaser.GameObjects.Container[] = [];
  private ant: Phaser.GameObjects.Image[] = [];
  private swayTw: Phaser.Tweens.Tween[] = [];
  private blinkEv?: Phaser.Time.TimerEvent;
  private moodTimer?: Phaser.Time.TimerEvent;
  mood: Mood = 'normal';

  /** `animated`: idle loop (antennae sway, blinking, breathing). Off for still pictures such as Level Select. */
  constructor(scene: Phaser.Scene, x: number, y: number, private animated = true) {
    super(scene, x, y);
    const img = (key: Key, px: number, py: number, flip = false) =>
      scene.add.image(px, py, key).setOrigin(PART[key][0], PART[key][1]).setScale(flip ? -0.5 : 0.5, 0.5);
    for (const side of [-1, 1]) {
      const wrap = scene.add.container(side * ANT_X, ANT_Y);
      const a = img('bug_antenna', 0, 0, side > 0);
      wrap.add(a);
      this.antWrap.push(wrap);
      this.ant.push(a);
      this.add(wrap);
    }
    this.face = scene.add.container(0, 0);
    this.face.add(img('bug_head', 0, 0));
    this.eyeL = img('bug_eye_open', -EYE_X, EYE_Y);
    this.eyeR = img('bug_eye_open', EYE_X, EYE_Y, true);
    this.mouth = img('bug_mouth_smile', 0, MOUTH_Y);
    this.face.add([this.eyeL, this.eyeR, this.mouth]);
    this.add(this.face);
    scene.add.existing(this);
    if (animated) this.startIdle();
  }

  private add2(t: Phaser.Tweens.Tween) { return t; }

  private startIdle() {
    const s = this.scene;
    this.add2(s.tweens.add({ targets: this.face, scaleY: 1.025, scaleX: 0.99, yoyo: true, repeat: -1, duration: 1150, ease: 'Sine.easeInOut' }));
    this.sway();
    const blink = () => {
      this.blinkEv = s.time.delayedCall(2200 + Math.random() * 2600, () => {
        if (!this.active) return;
        if (this.mood === 'normal') {
          this.setEyes('bug_eye_closed');
          s.time.delayedCall(120, () => { if (this.active && this.mood === 'normal') this.setEyes('bug_eye_open'); });
        }
        blink();
      });
    };
    blink();
  }

  private sway() {
    for (const t of this.swayTw) t.stop();
    this.swayTw = [];
    if (!this.animated) return;
    this.ant.forEach((a, i) => {
      a.setAngle(0);
      const dir = i === 0 ? -1 : 1;
      this.swayTw.push(this.add2(this.scene.tweens.add({
        targets: a, angle: { from: -5 * dir, to: 6 * dir }, yoyo: true, repeat: -1,
        duration: 1000 + i * 130, delay: i * 260, ease: 'Sine.easeInOut',
      })));
    });
  }

  private setEyes(key: Key) { this.eyeL.setTexture(key); this.eyeR.setTexture(key); }

  setMood(m: Mood) {
    this.mood = m;
    this.setEyes(m === 'happy' ? 'bug_eye_happy' : m === 'sad' ? 'bug_eye_sad' : 'bug_eye_open');
    this.mouth.setTexture(m === 'happy' ? 'bug_mouth_big' : m === 'sad' ? 'bug_mouth_sad' : 'bug_mouth_smile');
  }

  /** Happy face and wiggling antennae. `holdMs`: back to normal after this long (Infinity = stay happy). */
  happy(holdMs = 1600) {
    this.moodTimer?.remove();
    this.setMood('happy');
    this.swayTw = [];
    this.scene.tweens.killTweensOf([...this.ant, ...this.antWrap]);
    this.antWrap.forEach((w) => this.add2(this.scene.tweens.add({ targets: w, angle: 0, duration: 120 })));
    this.ant.forEach((a, i) => {
      const dir = i === 0 ? -1 : 1;
      a.setAngle(0);
      this.add2(this.scene.tweens.add({
        targets: a, angle: { from: -16 * dir, to: 16 * dir }, yoyo: true, repeat: 5, duration: 95, delay: i * 40,
        onComplete: () => { if (this.active && i === 1) this.sway(); },
      }));
    });
    if (Number.isFinite(holdMs)) this.moodTimer = this.scene.time.delayedCall(holdMs, () => { if (this.active) this.neutral(); });
  }

  /** Sad face; the antennae droop outwards and tremble. Stays until neutral(). */
  sad() {
    this.moodTimer?.remove();
    this.setMood('sad');
    this.swayTw = [];
    this.scene.tweens.killTweensOf([...this.ant, ...this.antWrap]);
    this.antWrap.forEach((w, i) => {
      const dir = i === 0 ? -1 : 1;
      this.add2(this.scene.tweens.add({ targets: w, angle: 34 * dir, duration: 280, ease: 'Back.easeOut' }));
    });
    this.ant.forEach((a, i) => {
      a.setAngle(0);
      if (this.animated) this.add2(this.scene.tweens.add({ targets: a, angle: { from: -3, to: 3 }, yoyo: true, repeat: -1, duration: 70, delay: 300 + i * 35 }));
    });
  }

  neutral() {
    this.moodTimer?.remove();
    this.setMood('normal');
    this.scene.tweens.killTweensOf(this.ant);
    this.ant.forEach((a) => a.setAngle(0));
    this.antWrap.forEach((w) => this.add2(this.scene.tweens.add({ targets: w, angle: 0, duration: 220, ease: 'Sine.easeOut' })));
    this.sway();
  }

  /** On a slide: the antennae lean back against the movement, then spring upright. */
  lean(dx: number, dy: number) {
    if (this.mood === 'sad') return;
    const a = dx !== 0 ? -dx * 16 : 0;
    const spread = dy < 0 ? 10 : dy > 0 ? -8 : 0;   // moving up: antennae blown apart; down: together
    this.antWrap.forEach((w, i) => {
      const dir = i === 0 ? -1 : 1;
      this.add2(this.scene.tweens.add({
        targets: w, angle: a + spread * dir, duration: 90, yoyo: true, hold: 60, ease: 'Sine.easeOut',
        onComplete: () => w.setAngle(0),
      }));
    });
  }

  destroy(fromScene?: boolean) {
    this.scene?.tweens.killTweensOf([this, this.face, ...this.antWrap, ...this.ant]);
    this.blinkEv?.remove();
    this.moodTimer?.remove();
    super.destroy(fromScene);
  }
}
