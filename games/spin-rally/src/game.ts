import { Autoplay } from './core/autoplay';
import * as C from './core/constants';
import { BATS, COINS, LEVEL_COUNT, LEVELS_PER_WORLD, secondChancePrice, starTarget, worldOf, WORLDS } from './core/content';
import { arcadeCpu, classicCpu, Difficulty } from './core/cpu';
import { Match, MatchEvent, PointReason, Side } from './core/match';
import { Rng, seedFrom } from './core/rng';
import { completeLevel, newSave, SaveData } from './core/save';
import { Platform } from './platform/platform';
import { Sound } from './render/sound';
import { Stage } from './render/stage';
import { Switches } from './test-tools/switches';
import * as V from './ui/views';

const SWING_WINDOW_MS = 70;
/** A swipe up of this many screen heights per second hits at full power. */
const SWING_FULL_SCREENS = 3;

type Mode = { kind: 'menu' } | { kind: 'arcade'; level: number } | { kind: 'classic'; diff: Difficulty; points: number; bestOf: number };

export class Game {
  readonly stage: Stage;
  readonly sound = new Sound();
  readonly platform: Platform;
  save: SaveData;
  sw: Switches;
  mode: Mode = { kind: 'menu' };
  match!: Match;
  private ap: Autoplay | null = null;
  private demoAp = new Autoplay(77);
  autoplay: boolean;
  speed: number;
  unlockAll: boolean;
  private stepping = false; // false while a popup is open over a match
  private hostPaused = false;
  private loopOn = false;
  private acc = 0;
  private last = 0;
  private pointer: { x: number; z: number } | null = null;
  /** Recent pointer samples, for swing speed measured on the screen (same feel in every orientation). */
  private trail: { y: number; x: number; t: number }[] = [];
  private lastSwing = { vx: 0, vz: 0, t: -1e9 };
  private overTimer = -1;
  private chancesUsed = 0;
  private screen = '';
  private toastEl: HTMLElement;
  private hudEl: HTMLElement;
  private hintEl: HTMLElement;
  private popEl: HTMLElement;
  private returnTo: string = 'home';
  private matchSeed = 1;

  constructor(private root: HTMLElement, private ui: HTMLElement, platform: Platform, save: SaveData, sw: Switches) {
    this.platform = platform;
    this.save = save;
    this.sw = sw;
    this.autoplay = sw.autoplay;
    this.speed = sw.speed;
    this.unlockAll = sw.unlock;
    this.stage = new Stage(root, sw.flat);
    ui.innerHTML = '<div class="hud" id="hud"></div><div class="toast" id="toast"></div><div class="hint" id="hint" style="display:none"></div><div id="pop"></div>';
    this.hudEl = ui.querySelector('#hud')!;
    this.toastEl = ui.querySelector('#toast')!;
    this.hintEl = ui.querySelector('#hint')!;
    this.popEl = ui.querySelector('#pop')!;
    this.stage.setYourBat(BATS.find((b) => b.id === save.bat) ?? BATS[0]);
    this.sound.setMuted(save.muted || platform.muted);
    this.bindInput();
    this.bindPlatform();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(root);
    this.resize();
    this.startDemo();
    this.setLoop(true);
  }

  // ---------- loop ----------
  private setLoop(on: boolean) {
    if (on === this.loopOn) return;
    this.loopOn = on;
    this.last = performance.now();
    this.acc = 0;
    this.stage.renderer.setAnimationLoop(on ? (t: number) => this.tick(t) : null);
  }

  private tick(now: number) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.stepping) {
      this.acc += dt * (this.mode.kind === 'menu' ? 1 : this.speed);
      let n = 0;
      while (this.acc >= C.STEP && n < 120) {
        this.acc -= C.STEP;
        n++;
        this.stepOnce();
      }
    }
    const m = this.match;
    const yourServe = this.mode.kind !== 'menu' && m.phase === 'serve' && m.server === 'you' && !this.autoplay;
    this.stage.sync(m, dt, yourServe && this.stepping);
    this.hintEl.style.display = yourServe && this.stepping && this.screen === '' ? '' : 'none';
    this.stage.render();
  }

  private stepOnce() {
    const m = this.match;
    let input = null;
    if (this.mode.kind === 'menu') input = this.demoAp.input(m);
    else if (this.autoplay && this.ap) input = this.ap.input(m);
    else if (this.pointer) input = { x: this.pointer.x, z: this.pointer.z, ...this.swing() };
    m.step(input);
    for (const e of m.events) this.onEvent(e);
    m.events.length = 0;
    if (this.overTimer >= 0) {
      this.overTimer -= C.STEP;
      if (this.overTimer < 0) this.showResult();
    }
  }

  /**
   * Swing from the last ~70 ms of pointer movement: forward speed in screen heights per second
   * (full power at SWING_FULL_SCREENS), sideways speed in metres per second along the table.
   */
  /** The swing measured at the last pointer event; zero once the pointer has rested a moment. */
  private swing(): { vx: number; vz: number } {
    if (performance.now() - this.lastSwing.t > SWING_WINDOW_MS * 2) return { vx: 0, vz: 0 };
    return { vx: this.lastSwing.vx, vz: this.lastSwing.vz };
  }

  private swingAt(now: number): { vx: number; vz: number } {
    const t = this.trail;
    if (t.length < 2) return { vx: 0, vz: 0 };
    const b = t[t.length - 1];
    // Oldest sample inside the window; with sparse events, the one just before the newest.
    let a = t[t.length - 2];
    for (const p of t) if (now - p.t <= SWING_WINDOW_MS) { a = p; break; }
    if (a === b) a = t[t.length - 2];
    const dt = Math.max(0.008, (b.t - a.t) / 1000);
    const h = Math.max(1, this.root.clientHeight);
    const up = (a.y - b.y) / h / dt; // screen heights per second, up is positive
    return { vx: (b.x - a.x) / dt, vz: -(up / SWING_FULL_SCREENS) * C.SWING_FULL_SPEED };
  }

  private resize() {
    const r = this.root.getBoundingClientRect();
    this.stage.resize(r.width, r.height);
  }

  // ---------- input ----------
  private bindInput() {
    const el = this.root;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.buttons === 0 && e.type === 'pointermove') return;
      this.pointer = this.stage.screenToBat(e.clientX, e.clientY, e.pointerType !== 'mouse');
      const now = e.timeStamp > 0 && Math.abs(e.timeStamp - performance.now()) < 1000 ? e.timeStamp : performance.now(); // when the finger was really there
      this.trail.push({ x: this.pointer.x, y: e.clientY, t: now });
      while (this.trail.length > 2 && now - this.trail[0].t > 300) this.trail.shift();
      this.lastSwing = { ...this.swingAt(now), t: now };
    };
    el.addEventListener('pointerdown', (e) => { this.sound.unlock(); move(e); });
    el.addEventListener('pointermove', (e) => {
      const list = (e as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] }).getCoalescedEvents?.();
      move(list && list.length ? list[list.length - 1] : e);
    });
    this.ui.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null;
      if (!t) return;
      this.sound.unlock();
      this.sound.button();
      this.action(t.dataset.a!, t.dataset.v, t);
    });
    window.addEventListener('keydown', (e) => {
      if ((e.key === 'Escape' || e.key === 'p') && this.mode.kind !== 'menu' && this.screen === '') this.pause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.hostPause(); else if (!this.platform || this.platform.env === 'local') this.hostResume();
    });
  }

  private bindPlatform() {
    this.platform.on('pause', () => this.hostPause());
    this.platform.on('resume', () => this.hostResume());
    this.platform.on('mute', (m) => this.sound.setMuted(m || this.save.muted));
    this.platform.on('player', () => this.popup(V.messageView('Signed in', 'Reload the game to play with your DareHop save.', 'reload', 'Reload')));
  }

  private hostPause() {
    if (this.hostPaused) return;
    this.hostPaused = true;
    if (this.mode.kind !== 'menu' && this.screen === '') this.pause();
    this.setLoop(false);
    this.sound.setPaused(true);
    this.platform.gameplay(false);
  }

  private hostResume() {
    if (!this.hostPaused) return;
    this.hostPaused = false;
    this.sound.setPaused(false);
    this.setLoop(true);
  }

  // ---------- modes ----------
  private startDemo() {
    this.mode = { kind: 'menu' };
    this.match = new Match({ kind: 'classic', points: 9999, bestOf: 1 }, classicCpu('normal'), 5);
    this.stage.setTheme(WORLDS[(Math.floor(Date.now() / 60000)) % WORLDS.length].theme);
    this.stepping = true;
    this.overTimer = -1;
    this.renderHud();
  }

  startArcade(level: number) {
    level = Math.max(1, Math.min(LEVEL_COUNT, level));
    this.mode = { kind: 'arcade', level };
    const seed = this.sw.seed ?? 0;
    const cpu = arcadeCpu(level, new Rng(seedFrom(level, seed)));
    this.matchSeed = this.sw.seed !== null ? seedFrom(level, seed, 3) : (Math.random() * 2 ** 31) | 0;
    this.match = new Match({ kind: 'arcade', targetStars: starTarget(level) }, cpu, this.matchSeed);
    this.beginPlay(worldOf(level).theme);
    this.platform.event('level_start', { level });
  }

  startClassic() {
    const c = this.save.classic;
    this.mode = { kind: 'classic', diff: c.difficulty, points: c.points, bestOf: c.bestOf };
    this.matchSeed = this.sw.seed !== null ? seedFrom(99, this.sw.seed) : (Math.random() * 2 ** 31) | 0;
    this.match = new Match({ kind: 'classic', points: c.points, bestOf: c.bestOf }, classicCpu(c.difficulty), this.matchSeed);
    this.chancesUsed = 0;
    this.beginPlay(c.difficulty === 'easy' ? 'garden' : c.difficulty === 'normal' ? 'pier' : 'rooftop');
    this.platform.event('classic_start', { difficulty: c.difficulty, points: c.points, bestOf: c.bestOf });
  }

  private beginPlay(theme: 'garden' | 'pier' | 'rooftop') {
    this.stage.setTheme(theme);
    this.stage.clearFx();
    this.ap = this.autoplay ? new Autoplay(this.matchSeed + 1) : null;
    this.overTimer = -1;
    this.pointer = null;
    this.trail = [];
    this.lastSwing = { vx: 0, vz: 0, t: -1e9 };
    this.closePopup();
    this.renderHud();
    void this.platform.startRound();
    if (!this.save.seenHelp && !this.autoplay) {
      this.stepping = false;
      this.popup(V.helpView(true));
      return;
    }
    this.play();
  }

  private play() {
    this.closePopup();
    this.stepping = true;
    this.last = performance.now();
    this.platform.gameplay(true);
  }

  pause() {
    if (this.mode.kind === 'menu') return;
    this.stepping = false;
    this.platform.gameplay(false);
    this.popup(V.pauseView(this.save.muted, this.mode.kind));
  }

  private leaveToMenu(view: string) {
    if (this.mode.kind !== 'menu') {
      void this.platform.endRound(null);
      this.awardClassicLoss();
    }
    this.platform.gameplay(false);
    this.startDemo();
    this.show(view);
  }

  // ---------- events ----------
  private onEvent(e: MatchEvent) {
    const live = this.mode.kind !== 'menu';
    switch (e.t) {
      case 'hit':
        if (live) this.sound.hit(e.power);
        this.stage.hitBurst(e.x, e.y, e.z, e.power);
        break;
      case 'bounce':
        if (live) this.sound.bounce();
        this.stage.bounceMark(e.x, e.z);
        break;
      case 'net': if (live) this.sound.net(); break;
      case 'floor': if (live) this.sound.floor(); break;
      case 'cheer':
        if (!live) break;
        this.sound.cheer();
        this.toast('Great rally!', true);
        this.stage.burstConfetti(0, C.TABLE_Y + 0.3, 0);
        break;
      case 'point':
        if (!live) break;
        if (e.winner === 'you') this.sound.pointWon(); else this.sound.pointLost();
        this.toast(pointText(e.winner, e.reason), e.winner === 'you');
        break;
      case 'stars':
      case 'score':
      case 'serve':
        if (live) this.renderHud(e.t === 'stars' ? e.delta : 0);
        break;
      case 'game':
        if (live && this.match.phase !== 'over') this.toast(e.winner === 'you' ? 'Game to you!' : 'Game to CPU', e.winner === 'you');
        break;
      case 'over':
        if (!live) break;
        this.overTimer = 0.9;
        this.platform.gameplay(false);
        if (e.won) { this.sound.win(); this.stage.burstConfetti(0, C.TABLE_Y + 0.5, 0.5); } else this.sound.lose();
        break;
    }
  }

  private showResult() {
    const m = this.match;
    this.stepping = false;
    if (this.mode.kind === 'arcade') {
      const level = this.mode.level;
      const perfect = m.pointsPlayed === m.stars; // no point lost
      const r = completeLevel(this.save, level, perfect);
      this.platform.earn(this.save, r.coins);
      void this.platform.endRound(level);
      void this.platform.save(this.save);
      this.platform.event('level_complete', { level, perfect, coins: r.coins });
      const w = worldOf(level).id;
      this.sound.coin();
      this.popup(V.levelDoneView({
        level, target: starTarget(level), coins: r.coins, perfect, firstClear: r.firstClear,
        worldCleared: this.save.cleared.filter((l) => Math.ceil(l / LEVELS_PER_WORLD) === w),
        newBat: r.newBat ? BATS.find((b) => b.id === r.newBat)! : null, next: r.nextLevel,
      }));
      return;
    }
    if (this.mode.kind === 'classic') {
      const won = !!m.won;
      let coins = 0;
      if (won) {
        coins = COINS.classicWin[this.mode.diff] * (this.mode.bestOf > 1 ? 2 : 1);
        this.platform.earn(this.save, coins);
        this.save.classic.wins++;
        this.sound.coin();
      }
      void this.platform.endRound(m.gamesYou * 100 + m.you);
      if (won) void this.platform.save(this.save);
      this.platform.event('classic_end', { won, difficulty: this.mode.diff });
      const price = won ? null : secondChancePrice(this.chancesUsed);
      this.popup(V.classicDoneView({
        won, you: m.you, cpu: m.cpu, gamesYou: m.gamesYou, gamesCpu: m.gamesCpu, bestOf: this.mode.bestOf, coins,
        chancePrice: price, canAfford: price !== null && this.platform.coins(this.save) >= price, diff: this.mode.diff,
      }));
    }
  }

  /** A lost classic match pays a little when you leave it (not before a second chance). */
  private awardClassicLoss() {
    if (this.mode.kind === 'classic' && this.match.phase === 'over' && this.match.won === false) {
      this.platform.earn(this.save, COINS.classicLoss);
      this.save.classic.losses++;
      void this.platform.save(this.save);
      this.match.won = null; // paid once
    }
  }

  // ---------- UI ----------
  private renderHud(starDelta = 0) {
    if (this.mode.kind === 'menu') {
      this.hudEl.innerHTML = `<span></span><span></span><button class="round-btn" data-a="mute" aria-label="Sound">${this.save.muted ? V.ICONS.soundOff : V.ICONS.soundOn}</button>`;
      return;
    }
    const m = this.match;
    let center = '';
    if (this.mode.kind === 'arcade') {
      const target = starTarget(this.mode.level);
      const stars = Array.from({ length: target }, (_, i) => V.starSvg(i < m.stars, starDelta > 0 && i === m.stars - 1 ? 'pop' : starDelta < 0 && i === m.stars ? 'drop' : '')).join('');
      center = `<div class="hud-center"><div class="stars">${stars}</div><div class="pill">Level ${this.mode.level} · ${worldOf(this.mode.level).name}</div></div>`;
    } else {
      const need = Math.floor(this.mode.bestOf / 2) + 1;
      const dots = (n: number) => this.mode.kind === 'classic' && this.mode.bestOf > 1 ? `<div class="dots">${Array.from({ length: need }, (_, i) => `<span class="dot ${i < n ? 'on' : ''}"></span>`).join('')}</div>` : '';
      const srv = (s: Side) => `<span class="serve ${m.server === s && m.phase !== 'over' ? 'on' : ''}"></span>`;
      center = `<div class="hud-center"><div class="score"><div><div class="who">You</div>${dots(m.gamesYou)}</div>${srv('you')}<span class="n">${m.you}</span><span>–</span><span class="n">${m.cpu}</span>${srv('cpu')}<div><div class="who">CPU · ${cap(this.mode.diff)}</div>${dots(m.gamesCpu)}</div></div></div>`;
    }
    this.hudEl.innerHTML = `<button class="round-btn" data-a="pause" aria-label="Pause">${V.ICONS.pause}</button>${center}<button class="round-btn" data-a="mute" aria-label="Sound">${this.save.muted ? V.ICONS.soundOff : V.ICONS.soundOn}</button>`;
    this.hintEl.innerHTML = '<span class="hand">☝</span> Swipe up through the ball to serve';
  }

  private toast(text: string, good: boolean) {
    const t = this.toastEl;
    t.textContent = text;
    t.className = 'toast';
    void t.offsetWidth;
    t.className = `toast show${good ? ' good' : ''}`;
  }

  private popup(html: string) {
    this.popEl.innerHTML = html;
    this.screen = 'popup';
    this.hudEl.style.visibility = this.mode.kind === 'menu' ? 'hidden' : 'visible';
  }

  private closePopup() {
    this.popEl.innerHTML = '';
    this.screen = '';
    this.hudEl.style.visibility = 'visible';
  }

  show(view: string) {
    this.returnTo = view;
    const coins = this.platform.coins(this.save);
    if (view === 'home') this.popup(V.homeView(this.save, coins));
    else if (view === 'levels') this.popup(V.levelsView(this.save, coins, this.unlockAll));
    else if (view === 'classic-setup') this.popup(V.classicView(this.save));
    else if (view === 'bats') this.popup(V.batsView(this.save, coins));
    else if (view === 'help') this.popup(V.helpView(false));
  }

  private async openCoins() {
    const coins = this.platform.coins(this.save);
    this.popup(V.coinsView(coins, null, this.platform.canBuy));
    if (!this.platform.canBuy) return;
    const packs = await this.platform.packages();
    if (this.screen === 'popup') this.popup(V.coinsView(this.platform.coins(this.save), packs, true));
  }

  private action(a: string, v: string | undefined, el: HTMLElement) {
    const s = this.save;
    switch (a) {
      case 'mute':
        s.muted = !s.muted;
        this.sound.setMuted(s.muted || this.platform.muted);
        void this.platform.save(s);
        this.renderHud();
        if (this.screen && this.mode.kind !== 'menu' && !this.stepping && el.closest('#pop')) this.popup(V.pauseView(s.muted, this.mode.kind as 'arcade' | 'classic'));
        break;
      case 'pause': this.pause(); break;
      case 'resume': this.play(); break;
      case 'restart':
        void this.platform.endRound(null);
        if (this.mode.kind === 'arcade') this.startArcade(this.mode.level); else this.startClassic();
        break;
      case 'home': this.leaveToMenu('home'); break;
      case 'levels': this.leaveToMenu('levels'); break;
      case 'classic-setup': this.leaveToMenu('classic-setup'); break;
      case 'bats': this.show('bats'); break;
      case 'help': this.show('help'); break;
      case 'help-ok':
        s.seenHelp = true;
        void this.platform.save(s);
        this.play();
        break;
      case 'arcade': this.awardClassicLoss(); this.startArcade(Number(v)); break;
      case 'diff': s.classic.difficulty = v as Difficulty; this.show('classic-setup'); break;
      case 'points': s.classic.points = Number(v); this.show('classic-setup'); break;
      case 'bestof': s.classic.bestOf = Number(v); this.show('classic-setup'); break;
      case 'classic-start':
        this.awardClassicLoss();
        void this.platform.save(s);
        this.startClassic();
        break;
      case 'second-chance': {
        const price = secondChancePrice(this.chancesUsed);
        if (price > 0 && !this.platform.spend(s, price)) { void this.openCoins(); break; }
        this.chancesUsed++;
        if (price > 0) void this.platform.save(s);
        this.match.secondChance();
        this.renderHud();
        void this.platform.startRound();
        this.platform.event('second_chance', { price });
        this.play();
        break;
      }
      case 'bat': {
        const def = BATS.find((b) => b.id === v);
        if (!def) break;
        if (s.bats.includes(def.id)) {
          s.bat = def.id;
          this.stage.setYourBat(def);
          void this.platform.save(s);
        } else if (def.unlock.kind === 'coins') {
          if (this.platform.spend(s, def.unlock.price)) {
            s.bats.push(def.id);
            s.bat = def.id;
            this.stage.setYourBat(def);
            this.sound.coin();
            void this.platform.save(s);
            this.platform.event('bat_bought', { bat: def.id, price: def.unlock.price });
          } else { void this.openCoins(); break; }
        }
        this.show('bats');
        break;
      }
      case 'equip-new': {
        const def = BATS.find((b) => b.id === v);
        if (def && s.bats.includes(def.id)) { s.bat = def.id; this.stage.setYourBat(def); void this.platform.save(s); }
        el.remove();
        break;
      }
      case 'coins-popup': void this.openCoins(); break;
      case 'coins-close':
        if (this.mode.kind === 'classic' && this.match.phase === 'over') this.showResult(); else this.show(this.returnTo === 'home' ? 'home' : this.returnTo);
        break;
      case 'buy':
        void this.platform.buy(v!).then(async (r) => {
          if (r === 'ok') { this.sound.coin(); await this.platform.save(s); }
          if (this.screen) void this.openCoins();
        });
        break;
      case 'reset-ask': this.popup(V.confirmResetView()); break;
      case 'reset-do': this.resetSave(); this.show('home'); break;
      case 'reload': location.reload(); break;
    }
  }

  resetSave() {
    const coins = this.save.coins;
    this.save = newSave();
    if (!this.platform.dareHopCoins) this.save.coins = 0; else this.save.coins = coins;
    this.stage.setYourBat(BATS[0]);
    void this.platform.save(this.save);
  }

  // ---------- console helper hooks ----------
  private settle() {
    const m = this.match;
    for (let i = 0; i < 400 && m.phase === 'point'; i++) { m.step(null); for (const e of m.events) this.onEvent(e); m.events.length = 0; }
  }
  forceWin() {
    if (this.mode.kind === 'menu') return;
    const m = this.match;
    for (let g = 0; g < 200 && m.phase !== 'over'; g++) { this.forcePoint('you'); if ((m.phase as string) !== 'over') this.settle(); }
    this.stepping = true;
  }
  forceLose() {
    if (this.mode.kind === 'menu') return;
    const m = this.match;
    if (m.rules.kind === 'arcade') { this.forcePoint('cpu'); return; } // arcade has no losing: stars just drop
    for (let g = 0; g < 200 && m.phase !== 'over'; g++) { this.forcePoint('cpu'); if ((m.phase as string) !== 'over') this.settle(); }
    this.stepping = true;
  }
  forcePoint(side: Side) {
    if (this.mode.kind === 'menu' || this.match.phase === 'over') return;
    this.match.point(side, 'missed');
    for (const e of this.match.events) this.onEvent(e);
    this.match.events.length = 0;
  }
  setAutoplay(on: boolean) {
    this.autoplay = on;
    this.ap = on ? new Autoplay(this.matchSeed + 1) : null;
  }
}

function cap(s: string) { return s[0].toUpperCase() + s.slice(1); }

function pointText(w: Side, r: PointReason): string {
  if (w === 'you') {
    if (r === 'out') return 'Out! Your point';
    if (r === 'net') return 'Net! Your point';
    if (r === 'fault') return 'Fault! Your point';
    return 'Point!';
  }
  if (r === 'out') return 'Out!';
  if (r === 'net') return 'Net!';
  if (r === 'fault') return 'Fault!';
  if (r === 'ownside') return 'Bounced your side';
  return 'Missed!';
}
