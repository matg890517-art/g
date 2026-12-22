/*
 * game.ts — Tipsy Tower's controller: screens, input, moves, undo, hints, falls, wins, Coins,
 * saves, play time and the test tools. Rules come from src/core, drawing from src/render and src/ui.
 */
import { RewardAdWait, breakAllowed } from "./core/ad-wait";
import { claimCoinAd, clock, coinAdState, coinAdText } from "./core/coin-ad";
import { LEVELS } from "./core/levels";
import { move, startState, starsFor, swap, type Dir, type Level, type Move, type State } from "./core/rules";
import type { Progress } from "./core/progress";
import { solve } from "./core/solver";
import { worldsFor } from "./core/worlds";
import { LevelHelp, canSkip, DEFAULT_HELP, type Shell, Sfx } from "./darehop";
import { World } from "./render/world";
import { UI } from "./ui/ui";

export const HELP = { ...DEFAULT_HELP, hintBase: 30 };
export const COINS = { firstClear: 20, replay: 5, threeStars: 10 };

export class Game {
  ui: UI;
  screen: "title" | "levels" | "game" | "editor" = "title";
  levelNo = 1;
  level: Level = LEVELS[0];
  state: State = startState(LEVELS[0]);
  history: State[] = [];
  help = new LevelHelp(HELP);
  busy = false;
  queued: Move | null = null;
  won = false;
  tipShown = false;
  /** An ad request is running (Next, the free-hint ad or the Coin ad), or the login: no other one and no keys meanwhile. */
  adBusy = false;
  /** Set while a level from the ?edit editor is played: no save and no Coins. */
  test: { onExit: () => void } | null = null;
  private autoWait = 0;
  private coinAdTimer: ReturnType<typeof setInterval> | undefined;

  constructor(private shell: Shell<Progress>, public world: World, private sfx: Sfx) {
    const g = this;
    this.ui = new UI({
      play: () => g.startLevel(Math.min(LEVELS.length, g.firstUnfinished())),
      openLevels: () => g.openLevels(),
      pickLevel: (n) => g.startLevel(n),
      backToTitle: () => g.toTitle(),
      pause: () => g.pause(true),
      resume: () => g.pause(false),
      undo: () => g.undo(),
      restart: () => { g.ui.popup(null); g.shell.platform.setMenuPause(false); g.restart(true); },
      hint: () => g.hint(),
      swap: () => g.swapCube(),
      skip: () => g.skip(),
      dir: (d) => g.input({ d }),
      toggleSound: () => g.toggleSound(),
      next: () => g.next(),
      replay: () => g.replay(),
      levelsFromGame: () => g.leaveLevel(() => (g.test ? g.exitTest() : g.openLevels())),
      buy: (id) => void g.buy(id),
      adHint: () => void g.adHint(),
      coinAd: () => void g.coinAd(),
      login: () => void g.login(),
      closeCoins: () => { g.ui.popup(null); g.shell.platform.setMenuPause(false); },
      shop: () => void g.openCoins(true),
      settings: (on) => g.ui.popup(on ? "settings" : null),
    });
    this.ui.setSound(shell.save.data.sound);
    shell.save.onCoins((c) => this.ui.setCoins(c));
    if (shell.switches.any) this.ui.testBadge();
    this.ui.setDpad(true);
    shell.platform.onState(() => this.ui.setFrozen(shell.platform.hostPaused));
    this.bindInput();
    addEventListener("resize", () => this.layout());
  }

  // ---------- progress ----------
  get data() { return this.shell.save.data; }
  isOpen(n: number) { return this.shell.switches.unlock || n <= this.data.unlocked; }
  firstUnfinished() { for (const l of LEVELS) if (!this.data.stars[l.id]) return Math.min(l.id, this.data.unlocked); return this.data.unlocked; }

  // ---------- screens ----------
  /** Title as in the owner's mock-up: logo frame, Play, Levels / Shop / Settings over the sky scenery (no 3D board). */
  showTitle() {
    this.screen = "title";
    this.ui.show("title");
    this.world.hideHint();
    this.world.setVisible(false);
  }
  toTitle() { this.showTitle(); }
  openLevels() {
    this.screen = "levels";
    this.ui.levelGrid(LEVELS.map((l) => ({ n: l.id, name: l.name, open: this.isOpen(l.id), stars: this.data.stars[l.id] ?? 0, current: l.id === this.firstUnfinished() })), worldsFor(LEVELS.length));
    this.ui.show("levels");
    this.world.setVisible(false);
  }
  private layout() {
    if (this.screen === "game") requestAnimationFrame(() => this.world.setInsets(this.ui.insets()));
  }

  /** `force` (test switches, console) opens a level even if it is locked; the save is not changed. */
  startLevel(n: number, force = false) {
    if (!force && !this.isOpen(n)) return;
    this.test = null;
    this.begin(LEVELS[n - 1], n);
  }
  replay() { if (this.test) this.begin(this.level, 0); else this.startLevel(this.levelNo); }

  // ---------- ?edit ----------
  enterEditor() {
    this.test = null;
    this.screen = "editor";
    this.queued = null;
    this.shell.platform.setPlaying(false);
    this.shell.platform.setMenuPause(false);
    this.ui.show("editor");
    this.world.hideHint();
    this.world.setVisible(true);
  }
  playTest(level: Level, onExit: () => void) {
    this.test = { onExit };
    this.begin(level, 0);
  }
  exitTest() { this.test?.onExit(); }

  /** When the current level began (ms): a break ad needs 20 s of it first. */
  private levelAt = 0;
  private begin(level: Level, n: number) {
    this.levelAt = Date.now();
    this.screen = "game";
    this.levelNo = n;
    this.level = level;
    this.state = startState(this.level);
    this.history = [];
    this.help = new LevelHelp(HELP);
    this.won = false; this.queued = null; this.busy = true;
    this.shell.platform.setMenuPause(false);
    this.ui.show("game");
    this.world.setVisible(true);
    this.ui.setLevel(this.test ? "Test" : n, this.level.name);
    this.ui.setTestPlay(!!this.test);
    this.tipShown = !!this.level.tip && (!!this.test || n <= 10 || !this.data.stars[n]);
    this.ui.tip(this.tipShown ? this.level.tip : null);
    this.refreshHud();
    this.world.setInsets(this.ui.insets());
    // Play time starts with the player's first move (input()), not when the level appears.
    this.shell.platform.setPlaying(false);
    this.world.loadLevel(this.level, this.state, true, () => { this.busy = false; });
    this.layout();
    if (!this.test) this.shell.platform.event("level_start", { level: n });
    this.sfx.play({ f: 392, t: 0.07 }, { f: 523, t: 0.09 });
  }

  /** Ends play of the current level and runs `then`. */
  leaveLevel(then: () => void) {
    this.shell.platform.setPlaying(false);
    this.shell.platform.setMenuPause(false);
    this.world.hideHint();
    then();
  }

  next() {
    if (this.test) { this.leaveLevel(() => this.exitTest()); return; }
    if (this.levelNo >= LEVELS.length) { this.leaveLevel(() => this.openLevels()); return; }
    if (this.adBusy) return;
    this.ui.popup(null);
    this.busy = true;
    void this.breakAd().then(() => this.world.outro(() => this.startLevel(this.levelNo + 1)));
  }

  /**
   * Between levels, a natural pause: DareHop may play a break ad, after at least 20 s in the level (core/ad-wait.ts). It decides (none in the first minute, then at
   * most one every 2 minutes) and pauses and mutes the game while it plays. Not in the editor or with ?autoplay.
   */
  private async breakAd() {
    if (this.test || this.shell.switches.autoplay || !breakAllowed(this.levelAt, Date.now())) return;
    this.adBusy = true;
    try { await this.shell.platform.adBreak("level_end"); } finally { this.adBusy = false; }
  }

  refreshHud() {
    this.ui.setMoves(this.state.moves, this.level.best);
    this.ui.setHintPrice(this.help.hintPrice);
    this.ui.setSplit(this.state.p.t === "cubes");
    this.ui.setSkip(!this.test && canSkip(this.data.fails, this.level.id, HELP) && !this.won);
    this.ui.setUndo(this.history.length > 0);
  }

  // ---------- input ----------
  private bindInput() {
    const keys: Record<string, Dir> = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R", KeyW: "U", KeyS: "D", KeyA: "L", KeyD: "R" };
    addEventListener("keydown", (e) => {
      if (this.adBusy || this.shell.platform.hostPaused) return;
      if (this.screen !== "game") {
        if (this.ui.popupOpen) { if (e.code === "Escape") { this.ui.popup(null); this.shell.platform.setMenuPause(false); } return; }
        if (this.screen === "title" && (e.code === "Enter" || e.code === "Space")) this.startLevel(this.firstUnfinished());
        if (this.screen === "levels") {
          if (e.code === "ArrowLeft") this.ui.setPage(this.ui.page - 1);
          else if (e.code === "ArrowRight") this.ui.setPage(this.ui.page + 1);
          else if (e.code === "Escape") this.toTitle();
        }
        return;
      }
      if (this.ui.popupOpen) {
        if (e.code === "Escape" || e.code === "KeyP") { if (!this.won) this.pause(false); }
        if (e.code === "Enter" && this.won) this.next();
        return;
      }
      if (keys[e.code]) { e.preventDefault(); this.input({ d: keys[e.code] }); }
      else if (e.code === "Space" || e.code === "Tab") { e.preventDefault(); this.swapCube(); }
      else if (e.code === "KeyZ" || e.code === "Backspace") this.undo();
      else if (e.code === "KeyR") this.restart(true);
      else if (e.code === "KeyH") this.hint();
      else if (e.code === "Escape" || e.code === "KeyP") this.pause(true);
    });
    const el = this.world.renderer.domElement;
    let down: { x: number; y: number; id: number } | null = null;
    el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    el.addEventListener("pointerup", (e) => {
      if (!down || down.id !== e.pointerId || this.screen !== "game" || this.ui.popupOpen || this.shell.platform.state.paused) { down = null; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (Math.hypot(dx, dy) < 24) {
        const c = this.world.pickCube(e.clientX, e.clientY);
        if (c != null && this.state.p.t === "cubes" && this.state.p.active !== c) this.swapCube();
        return;
      }
      this.input({ d: this.world.screenDir(dx, dy) });
    });
  }

  input(m: Move) {
    if (this.screen !== "game" || this.won || this.ui.popupOpen || this.shell.platform.state.paused) return;
    this.shell.platform.setPlaying(true);   // the first move starts play time; sent once (platform skips repeats)
    if (this.busy) { this.queued = m; return; }
    this.doMove(m);
  }

  doMove(m: Move) {
    const r = move(this.level, this.state, m);
    if (!r) return;
    const prev = this.state;
    if (this.tipShown) { this.tipShown = false; this.ui.tip(null); this.layout(); }
    this.history.push(prev);
    this.state = r.state;
    this.busy = true;
    this.refreshHud();
    this.sfx.play({ f: 170 + Math.random() * 30, t: 0.07, type: "sine", gain: 0.22 });
    if (r.fired.length) this.sfx.play({ f: 880, t: 0.05, type: "square", gain: 0.07 }, { f: 660, t: 0.06, type: "square", gain: 0.05 });
    if (r.split) this.sfx.play({ f: 520, t: 0.06 }, { f: 780, t: 0.08 });
    if (r.merged) this.sfx.play({ f: 780, t: 0.06 }, { f: 520, t: 0.08 });
    this.world.animateMove(prev, m, r, () => {
      if (r.outcome === "fall") return this.onFall(prev);
      if (r.outcome === "win") return this.onWin();
      this.busy = false;
      this.refreshHud();
      const q = this.queued; this.queued = null;
      if (q) this.doMove(q);
    });
    if (r.outcome === "fall") this.sfx.play({ f: 420, t: 0.5, type: "sine", slide: -330, gain: 0.18 });
  }

  // ---------- falls, restart, undo ----------
  private addFail() { if (this.test) return; this.shell.save.update((d) => { d.fails[this.level.id] = (d.fails[this.level.id] ?? 0) + 1; }); }

  private onFall(_before: State) {
    this.queued = null;
    this.addFail();
    if (!this.test) this.shell.platform.event("level_fall", { level: this.levelNo, moves: this.state.moves });
    this.ui.toast(!this.test && canSkip(this.data.fails, this.level.id, HELP) ? "Oops! Skip is open if you're stuck." : "Oops!");
    // Back to the start; the history stays, so Undo goes back to just before the fall.
    this.state = startState(this.level);
    this.world.loadLevel(this.level, this.state, false);
    this.busy = false;
    this.refreshHud();
  }

  restart(countFail: boolean) {
    if (this.screen !== "game" || this.won) return;
    if (countFail && this.state.moves > 0) this.addFail();
    this.history = [];
    this.state = startState(this.level);
    this.queued = null;
    this.world.loadLevel(this.level, this.state, false);
    this.busy = false;
    this.refreshHud();
  }

  undo() {
    if (this.screen !== "game" || this.busy || this.won || !this.history.length) return;
    const p = this.history.pop()!;
    const bridgesChanged = p.bridges !== this.state.bridges;
    this.state = p;
    if (bridgesChanged) this.world.setBridges(p.bridges, false);
    this.world.setPiece(p.p);
    this.world.hideHint();
    this.refreshHud();
    this.sfx.play({ f: 300, t: 0.05, type: "sine" });
  }

  swapCube() {
    if (this.state.p.t !== "cubes" || this.busy || this.won) return;
    this.state = swap(this.state);
    this.world.setActive(this.state.p);
    this.sfx.play({ f: 640, t: 0.04 });
  }

  // ---------- hint, skip, coins ----------
  hint() {
    if (this.screen !== "game" || this.busy || this.won) return;
    const path = solve(this.level, this.state);
    if (!path) { this.ui.toast("No way from here. Undo or restart.", 1800); return; }
    if (!this.test && !this.help.useHint((n, why) => this.shell.save.spend(n, why))) { void this.openCoins(); return; }
    this.showHintMove(path[0]);
  }

  /** Shows one solver move on the board (a paid, free or ad hint). */
  private showHintMove(m: Move) {
    if (this.state.p.t === "cubes" && m.cube !== undefined && m.cube !== this.state.p.active) { this.state = swap(this.state); this.world.setActive(this.state.p); }
    this.world.showHint(m, this.state);
    this.refreshHud();
    this.sfx.play({ f: 988, t: 0.06 }, { f: 1319, t: 0.1 });
  }

  /** The Coins popup: from the Shop / + buttons, or when a hint costs more than the player has. */
  async openCoins(shop = false) {
    this.shell.platform.setMenuPause(true);
    // A guest gets "Log in to use Coins" in place of the packs (only where DareHop can log players in).
    const ask = this.canLogin;
    const packs = ask ? [] : await this.shell.save.packages();
    const earn = `Earn ${COINS.firstClear} Coins for each new level and ${COINS.threeStars} more for 3 stars.`;
    if (shop) this.ui.coins("Shop", packs.length ? "Coins pay for hints when a level gets tricky." : `Coins pay for hints. ${earn}`, packs);
    else this.ui.coins("Need more Coins", packs.length ? `A hint costs ${this.help.hintPrice} Coins.` : `A hint costs ${this.help.hintPrice} Coins. ${earn}`, packs, this.shell.platform.adsEnabled && !this.test);
    this.hintOffered = !shop && this.shell.platform.adsEnabled && !this.test;
    this.ui.setLoginAsk(ask ? "" : null);
    this.offerCoinAd();
  }

  /** Guests are asked to log in in place of the Coin packs; not while a level from the editor is played. */
  private get canLogin() { return this.shell.platform.canLogin && !this.test; }

  /**
   * "Log in" (Coins popup, guests): saves, then opens DareHop's login window. After a login DareHop starts the game
   * again, signed in, so the popup stays shut to taps. Cancelled: the popup just closes.
   */
  async login() {
    if (this.adBusy || !this.canLogin) return;
    this.setPopupAd(true);
    const msg = await this.shell.save.login();
    this.shell.platform.event("login", { from: "coins", status: msg === null ? "done" : msg ? "error" : "cancelled" });
    if (msg === null) { this.ui.setLoginAsk("Loading your account…"); return; }
    this.setPopupAd(false);
    if (msg) { this.ui.setLoginAsk(msg); return; }
    this.ui.popup(null);
    this.shell.platform.setMenuPause(false);
  }

  /** DareHop's ad limit: 2 minutes between reward ads watched to the end (core/ad-wait.ts). */
  private wait?: RewardAdWait;
  get adWait() { return (this.wait ??= new RewardAdWait()); }

  /** "Watch an ad: +30 Coins" in every Coins popup while DareHop shows ads; not in the editor or with ?autoplay. */
  private offerCoinAd() {
    clearInterval(this.coinAdTimer);
    const coinAd = this.shell.platform.adsEnabled && !this.test && !this.shell.switches.autoplay;
    if (coinAd) this.showCoinAd(); else this.ui.setCoinAd(null);
    this.showHintWait();
    if (!coinAd && !this.hintOffered) return;
    // The countdowns; they end with the popup.
    this.coinAdTimer = setInterval(() => {
      if (!this.ui.isOpen("coins")) clearInterval(this.coinAdTimer);
      else if (!this.adBusy) {
        if (coinAd && !this.coinAdShown) this.showCoinAd();
        if (this.hintWaiting) this.showHintWait();
      }
    }, 500);
  }
  /** The free-hint button counts down "Next ad in m:ss" while the 2-minute wait runs. */
  private hintWaiting = false;
  private showHintWait() {
    if (!this.hintOffered) return;
    const w = this.adWait.waitMs();
    this.ui.setAdHint(w ? { wait: `Next ad in ${clock(w)}` } : "ready");
    this.hintWaiting = w > 0;
  }
  /** The open popup offers the free-hint ad. */
  private hintOffered = false;
  /** The button already says "Watch an ad" (nothing to count down, and its note may hold a message). */
  private coinAdShown = false;
  private showCoinAd(note?: string) {
    const st = coinAdState(this.data, new Date()), text = coinAdText(st), w = this.adWait.waitMs();
    const ready = st.ready && !w;
    this.coinAdShown = ready;
    this.ui.setCoinAd({ ready, label: st.left && w > st.waitMs ? `Next ad in ${clock(w)}` : text.label, note: note ?? text.note });
  }

  /** The Coin ad: Coins only when it was watched to the end, 5 a day and 10 minutes apart (core/coin-ad.ts). */
  async coinAd() {
    if (this.adBusy || this.test || !coinAdState(this.data, new Date()).ready || !this.adWait.ready) return;
    this.setPopupAd(true);
    let r;
    try { r = await this.shell.platform.adRewarded("coins"); } finally { this.setPopupAd(false); }
    this.adWait.done(r.status);
    this.shell.platform.event("ad_coins", { status: r.status });
    if (!r.rewarded) { this.showCoinAd(r.shown ? "The ad was closed early, so no Coins." : "No ad right now. Try again later."); return; }
    let coins = 0;
    this.shell.save.update((d) => { coins = claimCoinAd(d, new Date()); });
    if (coins) {
      this.shell.save.earn(coins, "coin_ad");
      void this.shell.save.flush();
      this.ui.toast(`+${coins} Coins!`);
      this.sfx.play({ f: 988, t: 0.06 }, { f: 1319, t: 0.1 });
    }
    this.showCoinAd();
  }

  /** While an ad asked for in the Coins popup loads or plays, the popup takes no taps and keys do nothing. */
  private setPopupAd(on: boolean) { this.adBusy = on; this.ui.setCoinsBusy(on); }

  /**
   * "Watch an ad: free hint" (Need more Coins popup): DareHop plays a rewarded ad; watched to the end, the player
   * gets the next move for free. It doesn't count as a used hint, so the Coin price stays the same.
   */
  async adHint() {
    if (this.adBusy || this.screen !== "game" || this.won || this.test || !this.adWait.ready) return;
    this.setPopupAd(true);
    this.ui.setAdHint("wait");
    let r;
    try { r = await this.shell.platform.adRewarded("hint"); } finally { this.setPopupAd(false); }
    this.adWait.done(r.status);
    this.shell.platform.event("ad_hint", { level: this.levelNo, status: r.status });
    if (!r.rewarded) { this.ui.setAdHint({ note: r.shown ? "The ad was closed early, so no hint." : "No ad right now. Try again later." }); return; }
    this.ui.popup(null);
    this.shell.platform.setMenuPause(false);
    const path = solve(this.level, this.state);
    if (!path) { this.ui.toast("No way from here. Undo or restart.", 1800); return; }
    this.showHintMove(path[0]);
  }

  async buy(id: string) {
    const ok = await this.shell.save.buy(id);
    if (ok) { this.ui.popup(null); this.shell.platform.setMenuPause(false); this.ui.toast("Coins added!"); }
  }

  skip() {
    if (this.test) return;
    if (!canSkip(this.data.fails, this.level.id, HELP) || this.won) return;
    this.shell.save.update((d) => { d.unlocked = Math.max(d.unlocked, Math.min(LEVELS.length, this.level.id + 1)); d.fails[this.level.id] = 0; });
    void this.shell.save.flush();
    this.shell.platform.event("level_skip", { level: this.levelNo });
    if (this.levelNo >= LEVELS.length) { this.leaveLevel(() => this.openLevels()); return; }
    this.leaveLevel(() => { this.busy = true; this.world.outro(() => this.startLevel(this.levelNo + 1)); });
  }

  // ---------- win ----------
  onWin() {
    this.won = true;
    this.busy = false;
    this.shell.platform.setPlaying(false);   // level end: play time stops
    const l = this.level, moves = this.state.moves;
    const stars = starsFor(l.best, moves);
    if (this.test) {   // editor level: show the result only
      this.sfx.play({ f: 523, t: 0.1 }, { f: 659, t: 0.1 }, { f: 784, t: 0.1 }, { f: 1047, t: 0.22 });
      this.refreshHud();
      this.ui.win({ stars, moves, best: l.best, coins: 0, last: true, newBest: false, title: "Test clear!" });
      return;
    }
    const firstClear = !this.data.stars[l.id];
    const firstThree = stars === 3 && (this.data.stars[l.id] ?? 0) < 3;
    const prevBest = this.data.best[l.id];
    const coins = (firstClear ? COINS.firstClear : COINS.replay) + (firstThree ? COINS.threeStars : 0);
    this.shell.save.update((d) => {
      d.stars[l.id] = Math.max(d.stars[l.id] ?? 0, stars);
      d.best[l.id] = Math.min(d.best[l.id] ?? Infinity, moves);
      d.unlocked = Math.max(d.unlocked, Math.min(LEVELS.length, l.id + 1));
      d.fails[l.id] = 0;
    });
    this.shell.save.earn(coins, firstClear ? "level_first" : "level_replay");
    void this.shell.save.flush();
    this.shell.platform.event("level_win", { level: l.id, moves, stars });
    this.sfx.play({ f: 523, t: 0.1 }, { f: 659, t: 0.1 }, { f: 784, t: 0.1 }, { f: 1047, t: 0.22 });
    this.refreshHud();
    this.ui.win({ stars, moves, best: l.best, coins, last: l.id === LEVELS.length, newBest: prevBest !== undefined && moves < prevBest });
    this.autoWait = 0;
  }

  // ---------- pause, sound ----------
  pause(on: boolean) {
    if (this.screen !== "game" || this.won) return;
    this.shell.platform.setMenuPause(on);
    this.ui.popup(on ? "pause" : null);
  }
  toggleSound() {
    this.shell.save.update((d) => (d.sound = !d.sound));
    this.shell.platform.setSoundOn(this.data.sound);
    this.ui.setSound(this.data.sound);
  }

  // ---------- frame ----------
  /** Called every frame while gameplay isn't frozen. Runs ?autoplay. */
  tick(dt: number) {
    if (!this.shell.switches.autoplay || this.screen !== "game") return;
    if (this.won) {
      this.autoWait += dt;
      if (this.autoWait > 0.8 && this.levelNo < LEVELS.length) { this.autoWait = -99; this.ui.popup(null); this.busy = true; this.world.outro(() => this.startLevel(this.levelNo + 1, true)); }
      return;
    }
    if (this.busy || this.ui.popupOpen) return;
    const m = solve(this.level, this.state)?.[0];
    if (m) this.doMove(m);
  }

  // ---------- test helpers ----------
  forceWin() {
    if (this.screen !== "game" || this.won) return;
    this.state = { ...this.state, moves: this.level.best };
    this.world.hideHint();
    this.onWin();
  }
  forceFall() {
    if (this.screen !== "game" || this.won) return;
    this.onFall(this.state);
  }
}
