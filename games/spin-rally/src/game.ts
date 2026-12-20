import { Autoplay } from './core/autoplay';
import * as C from './core/constants';
import {
  AwardDef, BATS, CAREER_ROUNDS, careerOpponent, COINS, LEVEL_COUNT, Opponent, RANK_START, rankLoss,
  adChanceOffered, BREAK_AD_MIN_SECONDS, secondChancePrice, SENSITIVITY, starTarget, ThemeId, worldOf, WORLDS,
} from './core/content';
import { claimCoinAd, coinAdState, rewardWaitMs, withRewardWait } from './core/coin-ad';
import { arcadeCpu, classicCpu, CpuProfile, Difficulty } from './core/cpu';
import { Match, MatchEvent, PointReason, Rules, Side } from './core/match';
import { Rng, seedFrom } from './core/rng';
import {
  CareerResult, checkAwards, completeLevel, finishBugRun, finishCareerMatch, finishTargetRun, newSave, SaveData,
} from './core/save';
import { Platform, type RewardedResult } from './platform/platform';
import { Sound } from './render/sound';
import { Stage } from './render/stage';
import { Switches } from './test-tools/switches';
import * as V from './ui/views';

const SWING_WINDOW_MS = 70;
/** A swipe up of this many screen heights per second hits at full power (at Normal sensitivity). */
const SWING_FULL_SCREENS = 3;

type Mode =
  | { kind: 'menu' }
  | { kind: 'arcade'; level: number }
  | { kind: 'classic'; diff: Difficulty; points: number; bestOf: number }
  | { kind: 'career'; opp: Opponent; points: number; bestOf: number; season: number; round: number }
  | { kind: 'target' }
  | { kind: 'bugs' };

export type ModeKind = Mode['kind'];

/** Buttons that go from a result to the next match: a natural pause, where DareHop may play a break ad. */
const NEXT_MATCH = new Set(['arcade', 'classic-start', 'career-next', 'target-start', 'bugs-start']);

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
  private pointer: { x: number; y: number; touch: boolean } | null = null;
  /** Recent pointer samples, for swing speed measured on the screen (same feel in every orientation). */
  private trail: { y: number; x: number; t: number }[] = [];
  private lastSwing = { vx: 0, vz: 0, t: -1e9 };
  private overTimer = -1;
  private chancesUsed = 0; // free and paid second chances this match
  private adChances = 0; // second chances from a watched ad this match
  /** An ad or the login is open: buttons wait for its answer. */
  private adBusy = false;
  private coinAdTimer: ReturnType<typeof setInterval> | undefined;
  private chanceTimer: ReturnType<typeof setInterval> | undefined;
  /** When the last reward ad was watched to the end (ms); closed-early or missing ads don't count. */
  private lastRewardAt?: number;
  private screen = '';
  private pendingWorldReward: { batId: string; result: string } | null = null;
  private toastEl: HTMLElement;
  private hudEl: HTMLElement;
  private hintEl: HTMLElement;
  private popEl: HTMLElement;
  private returnTo: string = 'home';
  private batFilter: V.BatFilter = 'all';
  private matchSeed = 1;
  private hudSecs = -1;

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
    if (platform.paused) this.hostPause(); // DareHop paused the game while it loaded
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
    if (this.mode.kind === 'bugs') this.updateTimer();
    this.stage.render();
  }

  private stepOnce() {
    const m = this.match;
    let input = null;
    if (this.mode.kind === 'menu') input = this.demoAp.input(m);
    else if (this.autoplay && this.ap) input = this.ap.input(m);
    else if (this.pointer) {
      const { x, y, touch } = this.pointer;
      input = { ...this.stage.screenToBat(x, y, touch), ...this.swing() };
    }
    m.step(input);
    for (const e of m.events) this.onEvent(e);
    m.events.length = 0;
    if (this.overTimer >= 0) {
      this.overTimer -= C.STEP;
      if (this.overTimer < 0) this.showResult();
    }
  }

  /** The swing measured at the last pointer event; zero once the pointer has rested a moment. */
  private swing(): { vx: number; vz: number } {
    if (performance.now() - this.lastSwing.t > SWING_WINDOW_MS * 2) return { vx: 0, vz: 0 };
    return { vx: this.lastSwing.vx, vz: this.lastSwing.vz };
  }

  /**
   * Swing from the last ~70 ms of pointer movement: forward speed in screen heights per second
   * (full power at SWING_FULL_SCREENS ÷ sensitivity), sideways speed in metres per second along the table.
   */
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
    const full = SWING_FULL_SCREENS / (SENSITIVITY[this.save.sensitivity] ?? 1);
    return { vx: (b.x - a.x) / dt, vz: -(up / full) * C.SWING_FULL_SPEED };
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
      this.pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
      const bat = this.stage.screenToBat(this.pointer.x, this.pointer.y, this.pointer.touch);
      const now = e.timeStamp > 0 && Math.abs(e.timeStamp - performance.now()) < 1000 ? e.timeStamp : performance.now(); // when the finger was really there
      this.trail.push({ x: bat.x, y: e.clientY, t: now });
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
      if (document.hidden) this.hostPause(); else this.hostResume();
    });
  }

  private bindPlatform() {
    this.platform.on('pause', () => this.hostPause());
    this.platform.on('resume', () => this.hostResume());
    this.platform.on('mute', (m) => this.sound.setMuted(m || this.save.muted));
    this.platform.on('player', () => {
      if (this.mode.kind !== 'menu') { this.stepping = false; this.platform.gameplay(false); }
      this.popup(V.messageView('Signed in', 'Reload the game to play with your DareHop save.', 'reload', 'Reload'));
    });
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
    if (!this.hostPaused || this.platform.paused || document.hidden) return; // both DareHop and the tab can hold the game
    this.hostPaused = false;
    this.sound.setPaused(false);
    this.setLoop(true);
  }

  // ---------- modes ----------
  private startDemo() {
    this.mode = { kind: 'menu' };
    this.match = new Match({ kind: 'classic', points: 9999, bestOf: 1 }, classicCpu('normal'), 5);
    // The demo rally behind the menus shows a world you have reached.
    const reached = WORLDS.slice(0, worldOf(Math.min(this.save.unlocked, LEVEL_COUNT)).id);
    this.stage.setTheme(reached[Math.floor(Date.now() / 60000) % reached.length].theme);
    this.stepping = true;
    this.overTimer = -1;
    this.renderHud();
  }

  private newSeed(...parts: number[]) {
    return this.sw.seed !== null ? seedFrom(...parts, this.sw.seed) : (Math.random() * 2 ** 31) | 0;
  }

  private begin(mode: Mode, rules: Rules, cpu: CpuProfile, theme: ThemeId) {
    this.mode = mode;
    this.match = new Match(rules, cpu, this.matchSeed);
    this.chancesUsed = 0;
    this.adChances = 0;
    this.hudSecs = -1;
    this.stage.setTheme(theme);
    this.stage.clearFx();
    this.ap = this.autoplay ? this.newAutoplay() : null;
    this.overTimer = -1;
    this.pointer = null;
    this.trail = [];
    this.lastSwing = { vx: 0, vz: 0, t: -1e9 };
    this.closePopup();
    this.renderHud();
    if (!this.save.seenHelp && !this.autoplay) {
      this.stepping = false;
      this.popup(V.helpView(true));
      return;
    }
    this.play();
  }

  startArcade(level: number) {
    level = Math.max(1, Math.min(LEVEL_COUNT, level));
    const cpu = arcadeCpu(level, new Rng(seedFrom(level, this.sw.seed ?? 0)));
    this.matchSeed = this.newSeed(level, 3);
    this.begin({ kind: 'arcade', level }, { kind: 'arcade', targetStars: starTarget(level) }, cpu, worldOf(level).theme);
    this.platform.event('level_start', { level });
  }

  startClassic() {
    const c = this.save.classic;
    this.matchSeed = this.newSeed(99);
    const theme: ThemeId = c.difficulty === 'easy' ? 'garden' : c.difficulty === 'normal' ? 'pier' : 'rooftop';
    this.begin({ kind: 'classic', diff: c.difficulty, points: c.points, bestOf: c.bestOf }, { kind: 'classic', points: c.points, bestOf: c.bestOf }, classicCpu(c.difficulty), theme);
    this.platform.event('classic_start', { difficulty: c.difficulty, points: c.points, bestOf: c.bestOf });
  }

  startCareer() {
    this.seasonSummary = null;
    const c = this.save.career;
    const opp = careerOpponent(c.season, c.round, c.seasonRank);
    this.matchSeed = this.newSeed(c.season, c.round, 55);
    // Round 6 is always the stadium; the others visit the worlds you have reached.
    const reached = WORLDS.slice(0, Math.max(3, worldOf(Math.min(this.save.unlocked, LEVEL_COUNT)).id));
    const theme = c.round === 6 ? 'stadium' : reached[(c.season * 5 + c.round) % reached.length].theme;
    this.begin({ kind: 'career', opp, points: c.points, bestOf: c.bestOf, season: c.season, round: c.round }, { kind: 'classic', points: c.points, bestOf: c.bestOf }, opp.cpu, theme);
    this.platform.event('career_start', { season: c.season + 1, round: c.round, opponentRank: opp.rank });
  }

  startTarget() {
    this.matchSeed = this.newSeed(201);
    this.begin({ kind: 'target' }, { kind: 'target' }, classicCpu('easy'), 'pier');
    this.platform.event('target_start');
  }

  startBugs() {
    this.matchSeed = this.newSeed(301);
    this.begin({ kind: 'bugs' }, { kind: 'bugs', seconds: C.BUG_TIME }, classicCpu('easy'), 'garden');
    this.platform.event('bugs_start');
  }

  private restart() {
    switch (this.mode.kind) {
      case 'arcade': this.startArcade(this.mode.level); break;
      case 'classic': this.startClassic(); break;
      case 'career': this.startCareer(); break;
      case 'target': this.startTarget(); break;
      case 'bugs': this.startBugs(); break;
    }
  }

  private play() {
    if (this.hostPaused) { this.pause(); return; } // DareHop still holds the game: the player resumes it later
    this.closePopup();
    this.stepping = true;
    this.last = performance.now();
    this.platform.gameplay(this.match.phase !== 'over');
  }

  pause() {
    if (this.mode.kind === 'menu') return;
    this.stepping = false;
    this.platform.gameplay(false);
    this.popup(V.pauseView(this.save.muted), false);
  }

  private leaveToMenu(view: string) {
    if (this.mode.kind !== 'menu') this.settleLoss();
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
        if (this.match.isDrill) {
          if (e.winner === 'cpu') { this.sound.pointLost(); this.toast(pointText(e.winner, e.reason), false); }
          break;
        }
        if (e.winner === 'you') this.sound.pointWon(); else this.sound.pointLost();
        this.toast(pointText(e.winner, e.reason), e.winner === 'you');
        break;
      case 'target':
        this.sound.target();
        this.stage.targetHit(e.x, e.z);
        this.toast(e.score % 5 === 0 ? `${e.score} targets!` : 'Target!', true);
        this.renderHud();
        break;
      case 'targetMiss':
        this.sound.pointLost();
        this.toast('Missed the target', false);
        break;
      case 'squash':
        this.sound.squash();
        this.stage.squash(e.x, e.z);
        this.renderHud();
        break;
      case 'wave':
        this.sound.wave();
        this.toast(`Wave ${e.wave}! +${e.bonus} s`, true);
        this.renderHud();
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
        if (this.match.isDrill) {
          if (this.mode.kind === 'bugs') this.toast('Time!', true);
          this.sound.win();
        } else if (e.won) { this.sound.win(); this.stage.burstConfetti(0, C.TABLE_Y + 0.5, 0.5); } else this.sound.lose();
        break;
    }
  }

  private showResult() {
    const m = this.match;
    const mode = this.mode;
    this.stepping = false;
    if (mode.kind === 'arcade') {
      const level = mode.level;
      const perfect = m.pointsPlayed === m.stars; // no point lost
      const r = completeLevel(this.save, level, perfect);
      this.platform.earn(this.save, r.coins);
      const awards = this.grantAwards();
      void this.platform.save(this.save);
      this.platform.event('level_complete', { level, perfect, coins: r.coins });
      this.sound.coin();
      const result = V.levelDoneView({
        level, stars: m.stars, coins: r.coins, baseCoins: r.baseCoins, perfect,
        firstClear: r.firstClear, next: r.nextLevel, awards,
      });
      const bat = BATS.find((b) => b.id === r.newBat);
      this.pendingWorldReward = bat ? { batId: bat.id, result } : null;
      this.popup(bat ? V.worldRewardView(level, bat) : result, false);
      this.popEl.querySelector<HTMLElement>('h1')?.focus();
      return;
    }
    if (mode.kind === 'classic' || mode.kind === 'career') {
      const won = !!m.won;
      const price = won ? null : secondChancePrice(this.chancesUsed);
      const chance = { chancePrice: price, canAfford: price !== null && this.platform.coins(this.save) >= price, adChance: !won && !this.autoplay && adChanceOffered(this.chancesUsed, this.adChances, this.platform.adsEnabled), adWait: this.rewardWait() };
      if (chance.adChance) this.startChanceTimer();
      const score = { won, you: m.you, cpu: m.cpu, gamesYou: m.gamesYou, gamesCpu: m.gamesCpu, bestOf: mode.bestOf };
      if (mode.kind === 'classic') {
        let coins = 0;
        if (won) {
          coins = COINS.classicWin[mode.diff] * (mode.bestOf > 1 ? 2 : 1);
          this.platform.earn(this.save, coins);
          this.save.classic.wins++;
          this.sound.coin();
          void this.platform.save(this.save);
        }
        this.platform.event('classic_end', { won, difficulty: mode.diff });
        this.popup(V.classicDoneView({ ...score, ...chance, coins, balance: this.platform.coins(this.save), stats: m.stats }), false);
        return;
      }
      // Career: a win counts now; a loss counts when you move on (so a second chance can still save it).
      this.platform.event('career_end', { won, season: mode.season + 1, round: mode.round });
      if (won) {
        const r = finishCareerMatch(this.save, true);
        this.platform.earn(this.save, r.coins);
        this.noteSeason(r);
        const awards = this.grantAwards();
        this.sound.coin();
        void this.platform.save(this.save);
        this.match.won = null; // settled
        this.popup(V.careerDoneView({ ...score, ...chance, opp: mode.opp, coins: r.coins, rankBefore: r.rankBefore, rankAfter: r.rankAfter, round: r.round, seasonDone: r.seasonDone, results: r.results, awards }));
      } else {
        const rank = this.save.career.rank;
        this.popup(V.careerDoneView({ ...score, ...chance, opp: mode.opp, coins: COINS.careerLoss, rankBefore: rank, rankAfter: Math.min(RANK_START, rank + rankLoss(mode.round)), round: mode.round, seasonDone: mode.round >= CAREER_ROUNDS, results: [...this.save.career.results, 'L'], awards: [] }));
      }
      return;
    }
    if (mode.kind === 'target' || mode.kind === 'bugs') {
      const score = mode.kind === 'target' ? m.targetScore : m.squashed;
      const r = mode.kind === 'target' ? finishTargetRun(this.save, score) : finishBugRun(this.save, score);
      this.platform.earn(this.save, r.coins);
      const awards = this.grantAwards();
      void this.platform.save(this.save);
      this.platform.event(mode.kind === 'target' ? 'target_end' : 'bugs_end', { score, coins: r.coins, best: r.newBest });
      if (r.coins > 0) this.sound.coin();
      if (r.newBest && score > 0) this.stage.burstConfetti(0, C.TABLE_Y + 0.5, 0.5);
      this.popup(V.drillDoneView({ kind: mode.kind, score, best: r.best, newBest: r.newBest, coins: r.coins, awards }));
    }
  }

  /** A lost match pays when you leave it (not before a second chance). Career: the loss also moves your rank and round. */
  private settleLoss(): boolean {
    const m = this.match;
    if (m.phase !== 'over' || m.won !== false) return false;
    if (this.mode.kind === 'classic') {
      this.platform.earn(this.save, COINS.classicLoss);
      this.save.classic.losses++;
    } else if (this.mode.kind === 'career') {
      const r = finishCareerMatch(this.save, false);
      this.platform.earn(this.save, r.coins);
      this.noteSeason(r);
      this.grantAwards();
    } else return false;
    m.won = null; // paid once
    void this.platform.save(this.save);
    return true;
  }

  /** New awards: pay their Coins, play a sound and return them for the result popup. */
  private grantAwards(): AwardDef[] {
    const got = checkAwards(this.save);
    if (got.length) {
      this.platform.earn(this.save, got.length * COINS.award);
      this.sound.award();
      for (const a of got) this.platform.event('award', { award: a.id });
    }
    return got;
  }

  // ---------- UI ----------
  private renderHud(starDelta = 0) {
    const mute = `<button class="round-btn" data-a="mute" aria-label="Sound">${this.save.muted ? V.ICONS.soundOff : V.ICONS.soundOn}</button>`;
    if (this.mode.kind === 'menu') {
      this.hudEl.innerHTML = `<span></span><span></span>${mute}`;
      return;
    }
    const m = this.match;
    const mode = this.mode;
    let center = '';
    if (mode.kind === 'arcade') {
      const target = starTarget(mode.level);
      const stars = Array.from({ length: target }, (_, i) => V.starSvg(i < m.stars, starDelta > 0 && i === m.stars - 1 ? 'pop' : starDelta < 0 && i === m.stars ? 'drop' : '')).join('');
      center = `<div class="hud-center arcade-board"><strong class="arcade-level">Level ${mode.level}</strong><span class="arcade-world">${worldOf(mode.level).name}</span><div class="stars" role="img" aria-label="${m.stars} of ${target} stars">${stars}</div></div>`;
    } else if (mode.kind === 'target') {
      center = `<div class="hud-center"><div class="score drill"><span class="who">Targets</span><span class="n">${m.targetScore}</span></div><div class="pill small">Best ${this.save.best.target}</div></div>`;
    } else if (mode.kind === 'bugs') {
      const alive = m.bugs.filter((b) => b.alive).length;
      center = `<div class="hud-center"><div class="score drill">${V.ICONS.bug}<span class="n">${m.squashed}</span><span class="timer" id="timer">${clock(m.timeLeft)}</span></div><div class="pill small">Wave ${m.wave} · ${alive} left · best ${this.save.best.bugs}</div></div>`;
      this.hudSecs = Math.ceil(m.timeLeft);
    } else {
      const need = Math.floor(mode.bestOf / 2) + 1;
      const dots = (n: number) => mode.bestOf > 1 ? `<div class="dots">${Array.from({ length: need }, (_, i) => `<span class="dot ${i < n ? 'on' : ''}"></span>`).join('')}</div>` : '';
      const srv = (s: Side) => `<span class="serve ${m.server === s && m.phase !== 'over' ? 'on' : ''}"></span>`;
      const who = mode.kind === 'classic' ? `CPU · ${cap(mode.diff)}` : `CPU · ${mode.opp.name} #${mode.opp.rank}`;
      center = `<div class="hud-center"><div class="score"><div><div class="who">You</div>${dots(m.gamesYou)}</div>${srv('you')}<span class="n">${m.you}</span><span>–</span><span class="n">${m.cpu}</span>${srv('cpu')}<div><div class="who">${who}</div>${dots(m.gamesCpu)}</div></div></div>`;
    }
    this.hudEl.innerHTML = `<div class="match-logo" aria-hidden="true">${V.ICONS.matchLogo}</div>${center}<button class="match-pause" data-a="pause" aria-label="Pause"><span class="pause-mark" aria-hidden="true"></span></button>`;
    this.hintEl.textContent = 'Swipe up to serve';
  }

  /** Bug Squash clock: only the number changes, once a second. */
  private updateTimer() {
    const s = Math.ceil(this.match.timeLeft);
    if (s === this.hudSecs) return;
    this.hudSecs = s;
    const el = this.hudEl.querySelector('#timer');
    if (el) {
      el.textContent = clock(this.match.timeLeft);
      el.classList.toggle('low', s <= 10);
    }
  }

  private toast(text: string, good: boolean) {
    const t = this.toastEl;
    t.textContent = text;
    t.className = 'toast';
    void t.offsetWidth;
    t.className = `toast show${good ? ' good' : ''}`;
  }

  private popup(html: string, showHud = this.mode.kind !== 'menu') {
    const screenName = () => this.popEl.querySelector('h1, h2')?.textContent?.trim()
      || this.popEl.querySelector('main')?.getAttribute('aria-label');
    const previous = screenName();
    this.popEl.innerHTML = html;
    if (screenName() !== previous && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const components = this.popEl.querySelectorAll<HTMLElement>(
        '.topbar, .home-logo, .home-bat, .home-ball, .start-controls button, .onboarding header, .onboarding-steps li, ' +
        '.onboarding footer, .mode-card, .world, .career-board > section, .award-tile, .bats-board > *, .settings-board > *, ' +
        '.coin-pack, .pause-grid > *, .arcade-result > *, .quick-grid > *, .quick-layout > footer, .panel:not(:has(.topbar)) > *',
      );
      const origin = [...components].map((element) => ({ element, rect: element.getBoundingClientRect() }));
      origin.sort((a, b) => Math.round(a.rect.left / 24) - Math.round(b.rect.left / 24) || a.rect.top - b.rect.top);
      origin.forEach(({ element }, i) => {
        element.style.setProperty('--entry-delay', `${Math.min(i, 8) * 40}ms`);
        element.classList.add('screen-enter');
      });
    }
    this.screen = 'popup';
    this.hudEl.style.visibility = showHud ? 'visible' : 'hidden';
  }

  private closePopup() {
    this.pendingWorldReward = null;
    this.popEl.innerHTML = '';
    this.screen = '';
    this.hudEl.style.visibility = 'visible';
  }

  show(view: string) {
    this.returnTo = view;
    const coins = this.platform.coins(this.save);
    const s = this.save;
    if (view === 'home') this.popup(V.homeView(s, coins));
    else if (view === 'levels') this.popup(V.levelsView(s, coins, this.unlockAll));
    else if (view === 'modes') this.popup(V.modesView(s, coins));
    else if (view === 'classic-setup') this.popup(V.classicView(s));
    else if (view === 'career') this.popup(V.careerView(s, careerOpponent(s.career.season, s.career.round, s.career.seasonRank), coins));
    else if (view === 'bats') this.popup(V.batsView(s, coins, [], this.batFilter));
    else if (view === 'awards') this.popup(V.awardsView(s, coins));
    else if (view === 'settings') this.popup(V.settingsView(s));
    else if (view === 'help') this.popup(V.helpView(false));
  }

  async openCoins() {
    const watch = () => (this.platform.adsEnabled && !this.autoplay ? this.coinAdNow() : null);
    this.popup(V.coinsView(this.platform.coins(this.save), null, this.platform.canBuy, watch(), this.platform.canLogin));
    // Counts down to the next Coin ad while the shop is open.
    clearInterval(this.coinAdTimer);
    if (watch()) this.coinAdTimer = setInterval(() => this.refreshCoinAd(), 500);
    if (!this.platform.canBuy) return;
    const shop = this.popEl.firstElementChild;
    const packs = await this.platform.packages();
    if (this.popEl.firstElementChild === shop) this.popup(V.coinsView(this.platform.coins(this.save), packs, true, watch()));
  }

  private action(a: string, v: string | undefined, el: HTMLElement) {
    if (this.adBusy) return;
    if (NEXT_MATCH.has(a) && this.breakAdFits()) void this.breakAd().then(() => this.act(a, v, el));
    else this.act(a, v, el);
  }

  // ---------- ads (DareHop plays, paces and covers them) ----------
  /** On the result of a finished match that was not over in seconds. Never on the menus or with autoplay. */
  private breakAdFits(): boolean {
    return this.platform.adsEnabled && !this.autoplay && this.mode.kind !== 'menu' && this.match.phase === 'over' && this.match.time >= BREAK_AD_MIN_SECONDS;
  }

  private async breakAd() {
    this.settleLoss(); // the player has moved on: the loss counts before the ad, not after it
    this.adBusy = true;
    this.platform.gameplay(false); // a break: play time stops before the ad
    const r = await this.platform.adBreak('match_end');
    this.adBusy = false;
    if (r.shown) this.platform.event('ad_break', { placement: 'match_end', mode: this.mode.kind, status: r.status });
  }

  /** Until the next reward ad may play (0: now). One wait for the second chance and the Coin ad. */
  private rewardWait(): number { return rewardWaitMs(this.lastRewardAt ?? -Infinity, Date.now()); }
  private rewardEnded(r: RewardedResult) { if (r.status === 'viewed') this.lastRewardAt = Date.now(); }
  /** The Coin ad's own limit (a few a day, 10 minutes apart) with the shared wait. */
  private coinAdNow() { return withRewardWait(coinAdState(this.save, new Date()), this.rewardWait()); }

  /** Counts the ad second chance's "Next ad in m:ss" down while the result is open. */
  private startChanceTimer() {
    clearInterval(this.chanceTimer);
    this.chanceTimer = setInterval(() => {
      const b = this.popEl.querySelector<HTMLButtonElement>('[data-a="watch-chance"]');
      if (!b) { clearInterval(this.chanceTimer); return; }
      const w = this.rewardWait();
      if (!b.disabled && w === 0) return;
      b.disabled = w > 0;
      b.innerHTML = V.adChanceLabel(w);
    }, 500);
  }

  /** "Watch an ad" second chance: only for an ad watched to the end, once per match, with the Coin price unchanged. */
  private async adChance(el: HTMLElement) {
    const m = this.match;
    if (!adChanceOffered(this.chancesUsed, this.adChances, this.platform.adsEnabled) || m.phase !== 'over' || m.won !== false || this.rewardWait() > 0) return;
    this.adBusy = true;
    const r = await this.platform.adRewarded('second_chance');
    this.adBusy = false;
    this.rewardEnded(r);
    this.platform.event('ad_reward', { placement: 'second_chance', mode: this.mode.kind, status: r.status });
    if (this.match !== m || m.phase !== 'over' || m.won !== false) return;
    if (!r.rewarded) {
      const note = el.querySelector('small');
      if (note) note.textContent = r.shown ? 'Ad closed early — no second chance' : 'No ad right now — try again in a moment';
      return;
    }
    this.adChances++;
    this.takeSecondChance();
  }

  /** Coin shop: Coins for an ad watched to the end, a few a day with a wait between them (core/coin-ad.ts). */
  private async coinAd() {
    if (this.adBusy || !this.platform.adsEnabled || !this.coinAdNow().ready) return;
    this.adBusy = true;
    const r = await this.platform.adRewarded('coins');
    this.adBusy = false;
    this.rewardEnded(r);
    this.platform.event('ad_reward', { placement: 'coins', status: r.status });
    if (!r.rewarded) {
      this.refreshCoinAd(r.shown ? 'Ad closed early — no Coins' : 'No ad right now — try again in a moment');
      return;
    }
    const coins = claimCoinAd(this.save, new Date());
    if (coins > 0) {
      this.platform.earn(this.save, coins);
      void this.platform.save(this.save);
      this.sound.coin();
    }
    const left = this.coinAdNow();
    this.refreshCoinAd(coins > 0 ? `+${coins} Coins! ${V.coinAdNote(left)}` : V.coinAdNote(left));
  }

  /** Brings the open shop's Coin ad button and balance up to date; stops the countdown once the shop is closed. */
  private refreshCoinAd(note?: string) {
    const row = this.popEl.querySelector('.watch-coins');
    if (!row) { clearInterval(this.coinAdTimer); return; }
    const b = row.querySelector('button')!;
    if (note === undefined && !b.disabled) return; // ready: nothing to count, and a message stays
    const st = this.coinAdNow();
    if (b.disabled === st.ready || !st.ready) b.querySelector('span')!.innerHTML = V.coinAdLabel(st);
    b.disabled = !st.ready;
    if (note !== undefined || st.ready) row.querySelector('small')!.textContent = note ?? V.coinAdNote(st);
    const balance = this.popEl.querySelector('.topbar > .coins');
    if (note !== undefined && balance) balance.outerHTML = V.coinChip(this.platform.coins(this.save));
  }

  /** Coin shop: saves and opens DareHop's login. After a login DareHop starts the game again, signed in. */
  private async logIn() {
    if (this.adBusy || !this.platform.canLogin || this.platform.loginOpen) return;
    const row = this.popEl.querySelector('.login-row')!;
    const button = row.querySelector('button')!;
    const note = row.querySelector('small')!;
    button.disabled = true;
    note.textContent = V.LOGIN_NOTE;
    this.adBusy = true;
    const message = await this.platform.login();
    this.adBusy = false;
    this.platform.event('login', { placement: 'coins', status: message === null ? 'done' : message ? 'error' : 'cancelled' });
    if (message === null) { note.textContent = 'Loading your account…'; return; }
    button.disabled = false;
    if (message) note.textContent = message;
  }

  private takeSecondChance() {
    this.match.secondChance();
    this.renderHud();
    this.play();
  }

  private act(a: string, v: string | undefined, el: HTMLElement) {
    const s = this.save;
    switch (a) {
      case 'mute':
        s.muted = !s.muted;
        this.sound.setMuted(s.muted || this.platform.muted);
        void this.platform.save(s);
        this.renderHud();
        if (this.screen && el.closest('#pop')) {
          if (this.mode.kind !== 'menu' && !this.stepping) this.popup(V.pauseView(s.muted), false);
          else if (this.returnTo === 'settings') this.show('settings');
        }
        break;
      case 'sound':
        s.muted = v === 'off';
        this.sound.setMuted(s.muted || this.platform.muted);
        void this.platform.save(s);
        if (this.mode.kind === 'menu') this.show('settings');
        else this.popup(V.settingsView(s, true), false);
        break;
      case 'pause-settings': this.popup(V.settingsView(s, true), false); break;
      case 'pause-help': this.popup(V.helpView(false, 'pause'), false); break;
      case 'pause': this.pause(); break;
      case 'resume': this.play(); break;
      case 'restart':
        this.settleLoss();
        this.restart();
        break;
      case 'home': this.leaveToMenu('home'); break;
      case 'levels': this.leaveToMenu('levels'); break;
      case 'modes': this.leaveToMenu('modes'); break;
      case 'classic-setup': this.leaveToMenu('classic-setup'); break;
      case 'career': this.leaveToMenu('career'); break;
      case 'bats': this.show('bats'); break;
      case 'awards': this.show('awards'); break;
      case 'settings': this.show('settings'); break;
      case 'help': this.show('help'); break;
      case 'help-ok':
        s.seenHelp = true; // stored with the next save: a guest who only looked must not leave an empty one
        this.play();
        break;
      case 'arcade': this.settleLoss(); this.startArcade(Number(v)); break;
      case 'diff': s.classic.difficulty = v as Difficulty; this.show('classic-setup'); break;
      case 'points': s.classic.points = Number(v); this.show('classic-setup'); break;
      case 'bestof': s.classic.bestOf = Number(v); this.show('classic-setup'); break;
      case 'classic-start':
        this.settleLoss();
        void this.platform.save(s);
        this.startClassic();
        break;
      case 'career-points': s.career.points = Number(v) === 7 ? 7 : 11; void this.platform.save(s); this.show('career'); break;
      case 'career-bestof': s.career.bestOf = Number(v) === 1 ? 1 : 3; void this.platform.save(s); this.show('career'); break;
      case 'career-start':
        this.settleLoss();
        this.startCareer();
        break;
      case 'career-next':
        // Leaving a career result: a loss counts now; after round 6 the season summary shows first.
        this.settleLoss();
        this.platform.gameplay(false);
        this.startDemo();
        if (this.seasonSummary) {
          this.returnTo = 'career';
          this.popup(V.seasonDoneView(this.seasonSummary, s.career.rank));
          this.seasonSummary = null;
        } else this.show('career');
        break;
      case 'career-map': this.show('career'); break;
      case 'target-start': this.startTarget(); break;
      case 'bugs-start': this.startBugs(); break;
      case 'sens':
        s.sensitivity = Math.max(0, Math.min(SENSITIVITY.length - 1, Number(v)));
        void this.platform.save(s);
        if (this.mode.kind === 'menu') this.show('settings');
        else this.popup(V.settingsView(s, true), false);
        break;
      case 'second-chance': {
        const price = secondChancePrice(this.chancesUsed);
        if (price > 0 && !this.platform.spend(s, price)) { void this.openCoins(); break; }
        this.chancesUsed++;
        if (price > 0) void this.platform.save(s);
        this.platform.event('second_chance', { price, mode: this.mode.kind });
        this.takeSecondChance();
        break;
      }
      case 'watch-chance': void this.adChance(el); break;
      case 'login': void this.logIn(); break;
      case 'watch-coins': void this.coinAd(); break;
      case 'bat-filter':
        if (v === 'all' || v === 'coins' || v === 'world') { this.batFilter = v; this.show('bats'); }
        break;
      case 'bat': {
        const def = BATS.find((b) => b.id === v);
        if (!def) break;
        let awards: AwardDef[] = [];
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
            awards = this.grantAwards();
            void this.platform.save(s);
            this.platform.event('bat_bought', { bat: def.id, price: def.unlock.price });
          } else { void this.openCoins(); break; }
        }
        this.returnTo = 'bats';
        const scroll = this.popEl.querySelector('.bats-library')?.scrollTop ?? 0;
        this.popup(V.batsView(s, this.platform.coins(s), awards, this.batFilter));
        const list = this.popEl.querySelector('.bats-library');
        if (list) list.scrollTop = scroll;
        break;
      }
      case 'equip-new':
      case 'reward-later': {
        const reward = this.pendingWorldReward;
        if (!reward) break;
        const def = BATS.find((b) => b.id === reward.batId);
        if (a === 'equip-new' && def && s.bats.includes(def.id)) {
          s.bat = def.id;
          this.stage.setYourBat(def);
          void this.platform.save(s);
        }
        this.pendingWorldReward = null;
        this.popup(reward.result, false);
        this.popEl.querySelector<HTMLElement>('h1')?.focus();
        break;
      }
      case 'coins-popup': void this.openCoins(); break;
      case 'coins-close':
        // Back from buying Coins for a second chance: show the (still unsettled) lost match again.
        if ((this.mode.kind === 'classic' || this.mode.kind === 'career') && this.match.phase === 'over' && this.match.won === false) this.showResult();
        else this.show(this.returnTo === 'home' ? 'home' : this.returnTo);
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

  /** Set when a career match ends a season; shown when you leave the result. */
  private seasonSummary: { season: number; results: ('W' | 'L')[] } | null = null;

  private noteSeason(r: CareerResult) {
    this.seasonSummary = r.seasonDone ? { season: r.season, results: r.results } : null;
  }

  resetSave() {
    const coins = this.save.coins;
    const { coinAdAt, coinAdDay, coinAdCount } = this.save; // a reset gives no extra Coin ads
    this.save = { ...newSave(), coinAdAt, coinAdDay, coinAdCount };
    if (!this.platform.dareHopCoins) this.save.coins = 0; else this.save.coins = coins;
    this.stage.setYourBat(BATS[0]);
    void this.platform.save(this.save);
  }

  // ---------- console helper hooks ----------
  /** What DareHop asked for, and what the game and its sound do. */
  hostState() {
    const p = this.platform;
    return {
      paused: p.paused, muted: p.muted, canLogin: p.canLogin, loginOpen: p.loginOpen,
      loopOn: this.loopOn, stepping: this.stepping, matchTime: this.match.time, sound: this.sound.state(),
    };
  }
  private settle() {
    const m = this.match;
    for (let i = 0; i < 400 && m.phase === 'point'; i++) { m.step(null); for (const e of m.events) this.onEvent(e); m.events.length = 0; }
  }
  forceWin() {
    if (this.mode.kind === 'menu') return;
    const m = this.match;
    if (m.isDrill) { this.forceEnd(); return; }
    for (let g = 0; g < 200 && m.phase !== 'over'; g++) { this.forcePoint('you'); if ((m.phase as string) !== 'over') this.settle(); }
    this.stepping = true;
  }
  forceLose() {
    if (this.mode.kind === 'menu') return;
    const m = this.match;
    if (m.isDrill) { this.forceEnd(); return; }
    if (m.rules.kind === 'arcade') { this.forcePoint('cpu'); return; } // arcade has no losing: stars just drop
    for (let g = 0; g < 200 && m.phase !== 'over'; g++) { this.forcePoint('cpu'); if ((m.phase as string) !== 'over') this.settle(); }
    this.stepping = true;
  }
  /** Drills: end the run now with the score so far. */
  private forceEnd() {
    const m = this.match;
    if (m.rules.kind === 'bugs') m.timeLeft = 0.001;
    else m.point('cpu', 'missed');
    this.stepping = true;
  }
  forcePoint(side: Side) {
    if (this.mode.kind === 'menu' || this.match.phase === 'over') return;
    this.match.point(side, 'missed');
    for (const e of this.match.events) this.onEvent(e);
    this.match.events.length = 0;
  }
  /** Test autoplay. In the Target challenge it plays like a person (it sometimes misses), so a run ends. */
  private newAutoplay() {
    return new Autoplay(this.matchSeed + 1, this.mode.kind === 'target');
  }
  setAutoplay(on: boolean) {
    this.autoplay = on;
    this.ap = on ? this.newAutoplay() : null;
  }
}

function cap(s: string) { return s[0].toUpperCase() + s.slice(1); }

function clock(t: number) {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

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
