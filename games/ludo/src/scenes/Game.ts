// Game screen (design 05_game): board, a panel per seat in use, Pause, message banner. Runs the turn
// loop of the requirements doc ("Turn and dice rules") on top of the rules engine, with the
// animations, sounds and timings of the "Feedback" table. Input is locked while a move animates.
// The match is saved after every move (and when a roll waits for a token pick).

import Phaser from 'phaser';
import { app } from '../app';
import { audio } from '../audio';
import { BoardView, BOARD, CELL } from '../game/BoardView';
import { PanelView } from '../game/PanelView';
import { TOKEN_H, TokenView } from '../game/TokenView';
import { platform } from '../platform/darehop';
import { chooseMove } from '../rules/ai';
import { COLOUR_NAMES, FINISH, IN_BASE, PATHS, SEATS, isSafeCell, type Seat } from '../rules/board';
import { random, rollDie } from '../rules/dice';
import {
  commitRoll, inspectRoll, seatsInUse, tokensHome, type MatchState, type Move, type RollInfo, type TurnResult,
} from '../rules/engine';
import { isAutoPick, isAutoRoll } from '../rules/control';
import { text } from '../ui/theme';
import { pillBg, pressable, roundButton, ribbon, setRibbonText } from '../ui/widgets';
import { BaseScene, tweenP, wait } from './BaseScene';
import { overlay } from './Overlay';
import { speedSwitch } from '../testtools';

export interface GameData {
  state: MatchState;
  /** true when the match was continued from Home. */
  resumed?: boolean;
}

class Aborted extends Error {}

export class Game extends BaseScene {
  s!: MatchState;
  private board!: BoardView;
  private views: TokenView[][] = [];
  private panels: (PanelView | null)[] = [];
  private pauseBtn!: Phaser.GameObjects.Container;
  private banner!: Phaser.GameObjects.Container;
  private turnMsg = '';
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private alive = false;
  /** Resolves the roll the current person is waiting to make ('auto' when Autoplay is switched on and rolls for you). */
  private rollWaiter: ((how: 'tap' | 'auto') => void) | null = null;
  /** Resolves the token pick the current person is waiting to make. */
  private pickWaiter: ((m: Move) => void) | null = null;
  /** Ends an automatic-roll delay early (Autoplay switched off while it waits to roll for you). */
  private cancelAuto: (() => void) | null = null;
  private picks = new Map<TokenView, Move>();
  private autoPill!: Phaser.GameObjects.Container;
  private readonly onAutoplay = (on: boolean) => this.autoplayChanged(on);

  constructor() { super('Game'); }

  create(data: GameData) {
    this.s = data.state;
    this.alive = true;
    this.views = [];
    this.panels = [];
    this.picks.clear();
    this.rollWaiter = null;
    this.pickWaiter = null;
    this.cancelAuto = null;
    this.setup();

    this.board = new BoardView(this, seatsInUse(this.s));
    for (const seat of SEATS) {
      this.views[seat] = [];
      if (this.s.kinds[seat] === 'empty') continue;
      for (let t = 0; t < 4; t++) {
        const tv = new TokenView(this, seat, t);
        this.board.tokens.add(tv);
        this.views[seat][t] = tv;
        tv.hit.on('pointerdown', () => this.tapToken(tv));
      }
    }
    for (const seat of SEATS) {
      if (this.s.kinds[seat] === 'empty') { this.panels[seat] = null; continue; }
      const p = new PanelView(this, seat, this.s.names[seat], this.s.kinds[seat] === 'computer', 400, 340);
      this.add.existing(p);
      p.dice.onTap = () => { if (this.s.current === seat) this.tapRoll(); };
      p.setHome(tokensHome(this.s, seat));
      const place = this.s.places.indexOf(seat);
      p.setPlace(place >= 0 ? place + 1 : null, false);
      p.dice.setMode('disabled');
      this.panels[seat] = p;
    }
    this.pauseBtn = roundButton(this, 0, 0, 108, 'blue', 'icon_pause', () => this.openPause());
    this.banner = ribbon(this, 0, 0, 640, 112, '', 52, 'ribbon_message_blank');
    this.autoPill = this.makeAutoPill();

    this.input.keyboard?.on('keydown-SPACE', () => this.tapRoll());
    this.input.keyboard?.on('keydown-ESC', () => this.openPause());
    // While a popup is open this scene is paused: hide the Pause button so it can't touch the popup.
    const hideHud = () => this.pauseBtn.setVisible(false);
    const showHud = () => this.pauseBtn.setVisible(true);
    this.events.on(Phaser.Scenes.Events.PAUSE, hideHud);
    this.events.on(Phaser.Scenes.Events.RESUME, showHud);
    app.autoplayListeners.add(this.onAutoplay);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.alive = false;
      this.flashTimer = null;
      this.events.off(Phaser.Scenes.Events.PAUSE, hideHud);
      this.events.off(Phaser.Scenes.Events.RESUME, showHud);
      app.autoplayListeners.delete(this.onAutoplay);
      app.gameplay(false);
    });

    this.ready();
    // Test aid: ?speed=N runs the match N times faster (for automated playthroughs; off for real players).
    const speed = speedSwitch();
    if (speed > 1) { this.time.timeScale = speed; this.tweens.timeScale = speed; }
    this.arrange(false);
    audio.music('game');
    app.gameplay(true); // not while DareHop has the game paused
    platform.roundStart();
    // Started while DareHop has the game paused: open the Pause popup at once (nothing plays meanwhile).
    this.events.once(Phaser.Scenes.Events.UPDATE, () => { if (app.platformPaused) this.openPause(); });
    if (!data.resumed) {
      platform.event('match_start', {
        mode: this.s.mode, player_count: this.s.playerCount,
        human_count: this.s.kinds.filter((k) => k === 'human').length,
      });
    }
    app.saveMatch(this.s);
    this.loop().catch((e) => { if (!(e instanceof Aborted)) throw e; });
  }

  update(_t: number, delta: number) {
    if (this.alive && !this.s.over) this.s.playedMs += delta;
  }

  // ---------------------------------------------------------------- layout

  layout() {
    const { land, W } = this;
    const outer = BOARD + 36;
    const size = land ? 960 : 1040;
    const cy = land ? 520 : 955;
    const sc = size / outer;
    this.board.setScale(sc).setPosition(W / 2 - (BOARD / 2) * sc, cy - (BOARD / 2) * sc);
    const pos: Record<Seat, [number, number]> = land
      ? { 0: [245, 790], 1: [245, 300], 2: [1675, 300], 3: [1675, 790] }
      : { 0: [275, 1627], 1: [275, 282], 2: [805, 282], 3: [805, 1627] };
    for (const seat of SEATS) {
      const p = this.panels[seat];
      if (!p) continue;
      p.setPosition(...pos[seat]);
      p.setBox(land ? 400 : 480, land ? 340 : 290);
    }
    this.pauseBtn.setPosition(land ? 1852 : 1012, land ? 68 : 64);
    // "Auto" pill under your panel in landscape, on its bottom-left corner in portrait (the
    // "Thinking..." bubble sits above the panel, the banner is centred under the board).
    const you = this.panels[0];
    if (you) this.autoPill.setPosition(land ? you.x : you.x - 168, land ? you.y + 206 : you.y + 146);
    this.banner.setPosition(W / 2, land ? 1030 : 1846);
  }

  // ---------------------------------------------------------------- token placement

  /** Puts every token where the match says, with stacks drawn slightly offset (3+ with a count). */
  private arrange(animate: boolean, skip: TokenView[] = []) {
    const groups = new Map<string, TokenView[]>();
    for (const seat of seatsInUse(this.s)) {
      for (let t = 0; t < 4; t++) {
        const tv = this.views[seat][t];
        const step = this.s.tokens[seat][t];
        const k = this.board.key(seat, step);
        tv.setBadge(0);
        if (k) { const g = groups.get(k); if (g) g.push(tv); else groups.set(k, [tv]); continue; }
        if (skip.includes(tv)) continue;
        const p = this.board.spot(seat, t, step);
        this.place(tv, p.x, p.y, step === IN_BASE ? TOKEN_H.base : TOKEN_H.finish, animate);
      }
    }
    for (const g of groups.values()) {
      const n = g.length;
      const first = g[0];
      const c = this.board.spot(first.seat, first.index, this.s.tokens[first.seat][first.index]);
      const size = n === 1 ? TOKEN_H.board : n === 2 ? TOKEN_H.board * 0.9 : TOKEN_H.board * 0.8;
      const gap = n === 2 ? 15 : 11;
      g.sort((a, b) => a.seat - b.seat || a.index - b.index);
      g.forEach((tv, i) => {
        if (skip.includes(tv)) return;
        const o = i - (n - 1) / 2;
        this.place(tv, c.x + o * gap, c.y + Math.abs(o) * 2 - o * 3, size, animate);
      });
      // Count badge on the top token of a colour with 3+ tokens here.
      for (const seat of SEATS) {
        const mine = g.filter((tv) => tv.seat === seat);
        if (mine.length >= 3) mine[mine.length - 1].setBadge(mine.length);
      }
    }
    this.sortDepth();
  }

  private place(tv: TokenView, x: number, y: number, size: number, animate: boolean) {
    if (animate && (Math.abs(tv.x - x) > 0.5 || Math.abs(tv.y - y) > 0.5 || tv.size !== size)) {
      tv.setSizeTo(size);
      this.tweens.add({ targets: tv, x, y, duration: 120, ease: 'Quad.Out' });
    } else {
      tv.setPosition(x, y);
      tv.setSizeTo(size);
    }
  }

  private sortDepth() {
    this.board.tokens.sort('y');
  }

  // ---------------------------------------------------------------- the turn loop

  private check() { if (!this.alive) throw new Aborted(); }

  private async loop() {
    while (this.alive && !this.s.over) await this.step();
  }

  /** Highlights whose turn it is (glow moves in 0.2 s) and sets the banner. */
  private focus(seat: Seat) {
    for (const s of SEATS) {
      const p = this.panels[s];
      if (!p) continue;
      p.setTurn(s === seat);
      if (s !== seat && !this.s.places.includes(s)) p.dice.setMode('disabled');
    }
    const human = this.s.kinds[seat] === 'human';
    this.turnMsg = this.s.mode === 'vs' && human ? 'Your turn!' : `${this.s.mode === 'vs' ? COLOUR_NAMES[seat] : this.s.names[seat]}'s turn`;
    if (!this.flashTimer) setRibbonText(this.banner, this.turnMsg);
  }

  /** Shows a banner message for `ms`, then the turn message again. */
  private flash(msg: string, ms: number) {
    this.flashTimer?.remove();
    setRibbonText(this.banner, msg);
    this.banner.setScale(0.85);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 160, ease: 'Back.Out' });
    this.flashTimer = this.time.delayedCall(ms, () => { this.flashTimer = null; setRibbonText(this.banner, this.turnMsg); });
  }

  /** The dice rolls by itself: computer seats, and your seat with Autoplay on (vs Computer). */
  private autoRoll(seat: Seat) { return isAutoRoll(this.s, seat, app.settings.autoplay); }
  /** The computer player picks the token: computer seats only. You always pick your own. */
  private autoPick(seat: Seat) { return isAutoPick(this.s, seat); }

  /** One roll and its move. */
  private async step() {
    const s = this.s;
    const seat = s.current;
    const panel = this.panels[seat]!;
    this.focus(seat);

    let roll: number;
    if (s.pendingRoll) {
      roll = s.pendingRoll;
      panel.dice.showValue(roll);
      panel.dice.setMode('value');
    } else {
      // Roll: by itself after 0.6 s (computer seats, or your seat with Autoplay on), or by a tap.
      for (;;) {
        if (this.autoRoll(seat)) {
          const computer = this.autoPick(seat);
          panel.dice.setMode('disabled');
          if (computer) panel.setThinking(true); // your seat with Autoplay: no "Thinking..." bubble
          const played = await this.autoDelay(600);
          this.check();
          if (computer) panel.setThinking(false);
          if (played) break;
        } else if ((await this.waitRoll(panel)) === 'tap') {
          this.check();
          break;
        }
        this.check();
      }
      roll = rollDie();
      audio.play('dice');
      await panel.dice.roll(roll);
      this.check();
    }

    const info = inspectRoll(s, roll);
    if (info.cancelled) {
      panel.dice.setMode('nomove');
      this.flash('Three 6s – turn lost', 800);
      audio.play('buzz');
      await Promise.all([panel.dice.shake(), wait(this, 800)]);
      this.check();
      commitRoll(s, roll, null);
      app.saveMatch(s);
      panel.dice.setMode('disabled');
      return;
    }
    if (!info.moves.length) {
      panel.dice.setMode('nomove');
      this.flash('No move', 800);
      audio.play('buzz');
      await Promise.all([panel.dice.shake(), wait(this, 800)]);
      this.check();
      const res = commitRoll(s, roll, null);
      app.saveMatch(s);
      panel.dice.setMode(res.extraRoll ? 'value' : 'disabled');
      if (res.extraRoll) { await panel.dice.rollAgain(); this.check(); }
      return;
    }

    // Move: one possible move plays by itself (also for you, after 250 ms); otherwise a computer seat
    // picks after 0.5 s, and a person always taps the token (Autoplay never picks for you).
    let move: Move | null = null;
    if (info.auto) {
      await wait(this, this.autoPick(seat) ? 500 : 250);
      move = info.auto;
    }
    while (!move) {
      if (this.autoPick(seat)) {
        panel.setThinking(true);
        const played = await this.autoDelay(500);
        this.check();
        panel.setThinking(false);
        if (played) move = chooseMove(s, info.moves, random);
      } else {
        s.pendingRoll = roll;
        app.saveMatch(s);
        move = await this.waitPick(info);
        this.check();
      }
    }
    this.check();

    const res = commitRoll(s, roll, move);
    if (s.over) app.clearMatch(); else app.saveMatch(s);
    await this.animate(res);
    this.check();

    if (res.over) {
      await wait(this, 1000);
      this.check();
      this.finish();
      return;
    }
    if (res.extraRoll) { await panel.dice.rollAgain(); this.check(); }
    else panel.dice.setMode('disabled');
  }

  /** A computer "thinking" delay on this scene's clock (it stops while paused). false = cut short by Autoplay off. */
  private autoDelay(ms: number) {
    return new Promise<boolean>((resolve) => {
      const timer = this.time.delayedCall(ms, () => { this.cancelAuto = null; resolve(true); });
      this.cancelAuto = () => { timer.remove(); this.cancelAuto = null; resolve(false); };
    });
  }

  private waitRoll(panel: PanelView) {
    panel.dice.setMode('idle');
    return new Promise<'tap' | 'auto'>((resolve) => {
      this.rollWaiter = (how) => { this.rollWaiter = null; resolve(how); };
    });
  }

  private tapRoll() {
    if (!app.platformPaused && !this.autoRoll(this.s.current)) this.rollWaiter?.('tap');
  }

  private waitPick(info: RollInfo) {
    this.picks.clear();
    for (const m of info.moves) {
      const tv = this.views[m.seat][m.token];
      this.picks.set(tv, m);
      tv.setLegal(true);
    }
    return new Promise<Move>((resolve) => {
      this.pickWaiter = (r) => {
        this.pickWaiter = null;
        for (const v of this.picks.keys()) v.setLegal(false);
        this.picks.clear();
        resolve(r);
      };
    });
  }

  private tapToken(tv: TokenView) {
    const m = this.picks.get(tv);
    if (m && this.pickWaiter && !app.platformPaused) this.pickWaiter(m);
  }

  /**
   * Autoplay switched (Settings or the Auto pill).
   * On: rolls for you if you are waiting to roll. A token choice already waiting stays yours.
   * Off: a roll it was about to make for you is cancelled at once; you tap the dice again.
   */
  private autoplayChanged(on: boolean) {
    this.autoPill.setVisible(on && this.s.mode === 'vs');
    if (!this.alive || this.s.kinds[this.s.current] !== 'human' || this.s.mode !== 'vs') return;
    if (on) {
      if (this.rollWaiter) {
        this.panels[this.s.current]?.dice.setMode('disabled');
        this.rollWaiter('auto');
      }
    } else {
      this.cancelAuto?.();
    }
  }

  /** The "Auto" pill: shows that Autoplay will roll for you; tap to turn it off. */
  private makeAutoPill() {
    const c = this.add.container(0, 0);
    c.add(pillBg(this, 'pill_selected', 168, 62));
    const ic = this.add.image(-48, -3, 'icon_robot');
    ic.setScale(40 / ic.height);
    c.add([ic, text(this, 18, -5, 'Auto', 34, { color: '#26304f' })]);
    pressable(this, c, 168, 62, () => app.setAutoplay(false));
    c.setVisible(app.settings.autoplay && this.s.mode === 'vs');
    c.setDepth(5);
    return c;
  }

  // ---------------------------------------------------------------- animation

  private hop(tv: TokenView, x: number, y: number, dur: number, height: number) {
    const x0 = tv.x; const y0 = tv.y;
    const o = { t: 0 };
    return tweenP(this, {
      targets: o, t: 1, duration: dur, ease: 'Linear',
      onUpdate: () => {
        tv.x = x0 + (x - x0) * o.t;
        tv.y = y0 + (y - y0) * o.t - Math.sin(Math.PI * o.t) * height;
      },
    });
  }

  private fxAt(key: string, x: number, y: number, size: number, dur: number, opts: { from?: number; to?: number; spin?: boolean } = {}) {
    const img = this.add.image(x, y, key);
    img.setScale((size / Math.max(img.width, img.height)) * (opts.from ?? 0.6));
    this.board.fx.add(img);
    const end = (size / Math.max(img.width, img.height)) * (opts.to ?? 1.1);
    this.tweens.add({ targets: img, scale: end, alpha: { from: 1, to: 0 }, angle: opts.spin ? 90 : 0, duration: dur, ease: 'Quad.Out', onComplete: () => img.destroy() });
  }

  private async animate(res: TurnResult) {
    const m = res.move!;
    const tv = this.views[m.seat][m.token];
    this.board.tokens.bringToTop(tv);
    // Lift the token out of its stack and re-space the tokens it leaves.
    const captured = res.captured ? this.views[res.captured.seat][res.captured.token] : null;
    this.arrange(true, captured ? [tv, captured] : [tv]);
    tv.setSizeTo(TOKEN_H.board);
    if (m.leavesBase) {
      const p = this.board.spot(m.seat, m.token, 0);
      audio.play('pop');
      await this.hop(tv, p.x, p.y, 300, CELL * 0.9);
      this.fxAt('puff_hop_dust', p.x, p.y + 14, CELL * 0.9, 250);
    } else {
      for (let k = m.from + 1; k <= m.to; k++) {
        if (k === FINISH) {
          const p = this.board.spot(m.seat, m.token, FINISH);
          tv.setSizeTo(TOKEN_H.finish);
          await tweenP(this, { targets: tv, x: p.x, y: p.y, duration: 400, ease: 'Quad.InOut' });
          audio.play('finish');
          this.fxAt('sparkle_cluster_large', p.x, p.y - 12, CELL * 1.6, 450, { from: 0.4, to: 1.2 });
          this.fxAt('glow_soft', p.x, p.y - 8, CELL * 1.8, 450);
        } else {
          const [c, r] = PATHS[m.seat][k];
          audio.play('tick', 0.8);
          await this.hop(tv, c * CELL + CELL / 2, r * CELL + CELL / 2, 150, CELL * 0.35);
        }
        this.check();
      }
    }
    this.check();
    if (m.to <= 50 && isSafeCell(PATHS[m.seat][m.to])) {
      const [c, r] = PATHS[m.seat][m.to];
      audio.play('chime');
      this.fxAt('safe_shine_ring', c * CELL + CELL / 2, r * CELL + CELL / 2 + 8, CELL * 1.3, 300, { from: 0.5, to: 1.15 });
    }
    if (res.captured) {
      const cap = res.captured;
      const cv = this.views[cap.seat][cap.token];
      const [c, r] = PATHS[m.seat][m.to];
      audio.play('capture');
      this.flash('Captured!', 900);
      this.fxAt('capture_impact', c * CELL + CELL / 2, r * CELL + CELL / 2, CELL * 1.6, 350, { from: 0.5, to: 1.2 });
      const home = this.board.spot(cap.seat, cap.token, IN_BASE);
      this.board.tokens.bringToTop(cv);
      cv.setSizeTo(TOKEN_H.base);
      await tweenP(this, { targets: cv, x: home.x, y: home.y, duration: 500, ease: 'Cubic.InOut' });
      this.check();
      this.fxAt('poof_f3', home.x, home.y, CELL * 1.2, 250);
    }
    this.arrange(true);
    const panel = this.panels[m.seat]!;
    panel.setHome(tokensHome(this.s, m.seat));
    if (res.captured) this.panels[res.captured.seat]?.setHome(tokensHome(this.s, res.captured.seat));
    if (res.playerFinished && res.place) {
      audio.play('fanfare');
      panel.setPlace(res.place, true);
      panel.setTurn(false);
      await wait(this, 500);
    }
    if (res.over) {
      // Everyone placed by the end of the match gets their badge.
      this.s.places.forEach((seat, i) => { if (seat !== m.seat || !res.playerFinished) this.panels[seat]?.setPlace(i + 1, true); });
    }
  }

  // ---------------------------------------------------------------- pause, leave, end

  openPause() {
    if (!this.alive || this.s.over || overlay().isOpen()) return;
    // Paused while the screen is still fading in: finish the fade, or it would stay dark behind the popup.
    this.cameras.main.resetFX();
    overlay().openPause(this);
  }

  /** Pause -> Restart -> Yes: a new match with the same seats; the starting player is drawn again. */
  restartMatch() {
    platform.event('match_quit', { mode: this.s.mode, reason: 'restart', turns: this.s.turns });
    platform.roundEnd(null);
    app.clearMatch();
    this.alive = false;
    this.go('Decide', { config: { mode: this.s.mode, playerCount: this.s.playerCount, kinds: this.s.kinds, names: this.s.names } });
  }

  /** Pause -> Home -> Yes: the match stays saved for Continue. */
  leaveMatch() {
    platform.event('match_quit', { mode: this.s.mode, reason: 'home', turns: this.s.turns });
    platform.roundEnd(null);
    app.saveMatch(this.s);
    this.alive = false;
    this.go('Home');
  }

  private finish() {
    const s = this.s;
    const humanPlaces = s.places.map((seat, i) => (s.kinds[seat] === 'human' ? i + 1 : 0)).filter(Boolean);
    platform.event('match_end', {
      mode: s.mode,
      winner_type: s.kinds[s.places[0]],
      human_place: s.mode === 'vs' ? s.places.indexOf(0) + 1 : (humanPlaces[0] ?? null),
      turns: s.turns,
      minutes: Math.round((s.playedMs / 60000) * 10) / 10,
    });
    platform.roundEnd(null);
    app.clearMatch();
    this.alive = false;
    this.go('Result', { state: s });
  }
}
