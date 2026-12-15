// Result (design 11_result): title, trophy, places in order with colour and name, Play Again / Home.
// Confetti for 2 s when a human wins (win jingle; a gentler tune otherwise).

import Phaser from 'phaser';
import { audio } from '../audio';
import { platform } from '../platform/darehop';
import { beforeNextMatch } from '../platform/nextmatch';
import { COLOUR_KEYS, COLOUR_NAMES, type Seat } from '../rules/board';
import type { MatchState } from '../rules/engine';
import { placeName, text } from '../ui/theme';
import { button, ribbon, roundRect } from '../ui/widgets';
import { BaseScene } from './BaseScene';

const CARD = [
  { fill: 0xffd23f, edge: 0xd99a00, ink: '#7a5200' },
  { fill: 0xe4e7ec, edge: 0x9aa2ae, ink: '#4a5565' },
  { fill: 0xeaa46c, edge: 0xb0652c, ink: '#6b3510' },
  { fill: 0xe0e0e0, edge: 0x9a9a9a, ink: '#555555' },
];

export class Result extends BaseScene {
  private s!: MatchState;
  private title!: Phaser.GameObjects.Container;
  private trophy!: Phaser.GameObjects.Container;
  private cards: Phaser.GameObjects.Container[] = [];
  private home!: Phaser.GameObjects.Container;
  private again!: Phaser.GameObjects.Container;

  constructor() { super('Result'); }

  create(data: { state: MatchState }) {
    this.s = data.state;
    const s = this.s;
    this.setup();
    const youPlace = s.places.indexOf(0) + 1;
    const winner = s.places[0];
    const title = s.mode === 'vs' ? (youPlace === 1 ? 'You win!' : `${placeName(youPlace)} place`) : `${COLOUR_NAMES[winner]} wins!`;
    const humanWon = s.kinds[winner] === 'human';

    this.title = ribbon(this, 0, 0, 900, 185, title, 84);
    this.trophy = this.add.container(0, 0);
    const rays = this.add.image(0, 0, 'glow_burst_rays').setScale(3).setAlpha(0.8);
    this.tweens.add({ targets: rays, angle: 360, duration: 16000, repeat: -1 });
    const tp = s.mode === 'vs' ? youPlace : 1;
    const tkey = tp === 1 ? 'trophy_gold' : tp === 2 ? 'trophy_silver' : tp === 3 ? 'trophy_bronze' : 'badge_4th_grey';
    const trophy = this.add.image(0, 0, tkey);
    trophy.setScale(300 / trophy.width);
    this.trophy.add([rays, trophy]);
    this.trophy.setScale(0);
    this.tweens.add({ targets: this.trophy, scale: 1, duration: 450, ease: 'Back.Out', delay: 150 });

    this.cards = s.places.map((seat, i) => this.card(seat, i + 1));
    this.home = button(this, 0, 0, { w: 440, h: 150, colour: 'blue', label: 'Home', icon: 'icon_home', iconSize: 78, fontSize: 60, onClick: () => this.go('Home') });
    this.again = button(this, 0, 0, {
      w: 480, h: 150, colour: 'green', label: 'Play Again', icon: 'icon_play', iconSize: 74, fontSize: 58,
      onClick: () => void this.playAgain(),
    });
    this.ready();
    audio.music(null);
    if (humanWon) { audio.play('win'); this.confetti(); } else audio.play('gentle');
    this.time.delayedCall(2200, () => audio.music('home'));
  }

  /** Play Again: perhaps a break ad, then always the next match. No taps while an ad is asked for or playing. */
  private async playAgain() {
    const s = this.s;
    await beforeNextMatch(platform, s, () => { this.input.enabled = false; });
    if (this.s !== s || !this.scene.isActive()) return;
    this.go('Decide', { config: { mode: s.mode, playerCount: s.playerCount, kinds: s.kinds, names: s.names } });
  }

  private card(seat: Seat, place: number) {
    const c = this.add.container(0, 0);
    const st = CARD[place - 1];
    const name = this.s.mode === 'vs' && seat === 0 ? 'You' : this.s.names[seat];
    c.setData('parts', { st, name, seat, place });
    return c;
  }

  private drawCard(c: Phaser.GameObjects.Container, w: number, h: number) {
    const { st, name, seat, place } = c.getData('parts') as { st: typeof CARD[number]; name: string; seat: Seat; place: number };
    c.removeAll(true);
    if (place === 1) {
      const glow = this.add.graphics();
      for (let i = 4; i >= 1; i--) glow.lineStyle(i * 8, 0xfff2a0, 0.18).strokeRoundedRect(-w / 2, -h / 2, w, h, 34);
      c.add(glow);
    }
    c.add(roundRect(this, w, h, 32, st.fill, 1, { w: 6, color: st.edge }));
    c.add(roundRect(this, w - 24, h * 0.4, 24, 0xffffff, 0.22).setPosition(0, -h * 0.22));
    const tok = this.add.image(-w * 0.18, -h * 0.12, `token_${COLOUR_KEYS[seat]}`);
    tok.setScale((h * 0.48) / tok.height);
    const pt = text(this, w * 0.16, -h * 0.13, placeName(place), Math.round(h * 0.3), { color: '#ffffff', stroke: st.ink, strokeThickness: 8 });
    const nt = text(this, 0, h * 0.27, name, Math.round(h * 0.19), { color: '#2b2b2b' });
    if (nt.width > w - 40) nt.setScale((w - 40) / nt.width);
    c.add([tok, pt, nt]);
  }

  layout() {
    const { land, W } = this;
    const n = this.cards.length;
    if (land) {
      this.title.setPosition(W / 2, 108);
      this.trophy.setPosition(W / 2, 345);
      const cw = 400; const ch = 255; const gap = 430;
      this.cards.forEach((c, i) => { this.drawCard(c, cw, ch); c.setPosition(W / 2 + (i - (n - 1) / 2) * gap, 660); });
      this.home.setPosition(W / 2 - 260, 935);
      this.again.setPosition(W / 2 + 260, 935);
    } else {
      this.title.setPosition(W / 2, 170);
      this.trophy.setPosition(W / 2, 450);
      const cw = 560; const ch = 240; const gap = 266;
      const y0 = 770 + (4 - n) * 80;
      this.cards.forEach((c, i) => { this.drawCard(c, cw, ch); c.setPosition(W / 2, y0 + i * gap); });
      this.home.setPosition(W / 2 - 255, 1810);
      this.again.setPosition(W / 2 + 255, 1810);
    }
  }

  /** 2 s of confetti from the top. */
  private confetti() {
    const keys = ['confetti_strip_red', 'confetti_curl_green', 'confetti_dot_yellow', 'confetti_tri_blue', 'confetti_curl_red', 'confetti_dot_green', 'confetti_tri_yellow', 'confetti_strip_blue'];
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * this.W;
      const img = this.add.image(x, -60 - Math.random() * 300, keys[i % keys.length]).setDepth(50);
      img.setScale((24 + Math.random() * 22) / img.height * (img.height > 100 ? 1.6 : 1));
      img.setAngle(Math.random() * 360);
      this.tweens.add({
        targets: img,
        y: this.H + 80,
        x: x + (Math.random() - 0.5) * 300,
        angle: img.angle + (Math.random() - 0.5) * 720,
        duration: 1500 + Math.random() * 500,
        delay: Math.random() * 350,
        ease: 'Quad.In',
        onComplete: () => img.destroy(),
      });
    }
  }
}
