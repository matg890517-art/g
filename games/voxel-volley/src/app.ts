/**
 * Voxel Volley app: menus, Hangar, battle HUD, popups, the round flow with DareHop, and test tools.
 */
import { RewardAdWait } from "./core/adWait";
import { Battle, type BattleEvent } from "./core/battle";
import { SHELLS, UPGRADE_MAX, type ShellKind } from "./core/constants";
import {
  BREAK_AD_MIN_SHOTS,
  CHEST_REWARDS,
  chestState,
  claimChest,
  claimCoinAd,
  clock,
  COIN_AD_COINS,
  coinAdState,
  dayNumber,
  doubling,
  HINT_PRICE,
  lastChestWeekDay,
  LOSS_COINS,
  repairOffer,
  SKIP_AFTER_FAILS,
  UPGRADE_INFO,
  upgradeCost,
  unlockedShells,
  winCoins,
  type GameSave,
  type RepairUse,
  type UpgradeId,
} from "./core/economy";
import { ARENAS, duelMission, TURN_TIME, type Arena } from "./core/duel";
import { MISSIONS, MISSION_COUNT, WORLDS } from "./core/missions";
import { Platform } from "./platform/darehop";
import type { SaveStore } from "./platform/saveStore";
import { Sfx } from "./platform/sfx";
import { BattleView } from "./render/battleView";
import type { Engine } from "./render/engine";
import { HomeView } from "./render/homeView";
import { SKINS } from "./render/palette";
import type { Switches } from "./test-tools/switches";
import { el, fmt } from "./ui/dom";
import { badge, btn, coinIcon, healthCard, icon, iconBtn, img, installKitCss, levelTrack, setMeter, starsHtml, type BtnColor } from "./ui/kit";

import { plate, roomPanel, scoreRow, versusMenu, vsMark, vsTitle, type RoomData, type Seat } from "./ui/versus";

type Screen = "versus" | "home" | "missions" | "hangar" | "battle";

/** Fuel bar segments (the design shows a segmented green bar). */
const FUEL_SEGS = 8;

const SHELL_ICON: Record<ShellKind, string> = { shell: "crosshair", rocket: "rocket", cluster: "cluster" };
const SHELL_COLOR: Record<ShellKind, BtnColor> = { shell: "orange", rocket: "yellow", cluster: "purple" };
const UPGRADE_ICON: Record<UpgradeId, string> = { armor: "armor", damage: "firepower", fuel: "fuel" };
const THEME_COLOR: Record<string, BtnColor> = { meadow: "green", canyon: "orange", snow: "blue", ember: "purple", autumn: "red", marsh: "yellow", crystal: "white" };
/** Skin previews: the painted green tank re-tinted with CSS filters (the 3D Hangar tank shows the real colours). */
const SKIN_FILTER: Record<string, string> = {
  olive: "none",
  sky: "hue-rotate(140deg) saturate(1.2)",
  sunset: "hue-rotate(-50deg) saturate(1.5)",
  night: "grayscale(0.6) brightness(0.55) hue-rotate(160deg)",
  gold: "hue-rotate(-20deg) saturate(1.4) brightness(1.15)",
};

export class App {
  screen: Screen = "home";
  battle: Battle | null = null;
  private view: BattleView | null = null;
  private home: HomeView | null = null;
  private ui: HTMLElement;
  private layer: HTMLElement; // current screen
  private popupLayer: HTMLElement;
  private fx: HTMLElement; // banners, damage numbers
  private hud: Record<string, HTMLElement> = {};
  private userPaused = false;
  private hostPaused = false;
  private sessionUnlock: boolean;
  private hintsBought = 0;
  private hintFreeUsed = false;
  private repairs: RepairUse = { freeUsed: false, bought: 0, ads: 0 };
  /** An ad request or the login window is open: everything waits for its answer. */
  private adBusy = false;
  /** DareHop's ad limit: 2 minutes between reward ads watched to the end, shared by the repair and the Coin ad. */
  private wait?: RewardAdWait;
  get adWait(): RewardAdWait {
    return (this.wait ??= new RewardAdWait());
  }
  /** The Coins or reload popup: a battle under it waits. */
  private hold: HTMLElement | null = null;
  private revivePromptShown = false;
  private drag: { x: number; y: number; elev: number; yaw: number; moved: boolean; id: number } | null = null;
  private keys = new Set<string>();
  private resultShown = false;
  private autoNextTimer = 0;
  private missionIndex = 0;
  /** The battle is a duel, not a mission: equal tanks, a turn clock, no Coins, hints or repairs. */
  private duel: { arena: Arena; rival: Seat; freeze?: boolean } | null = null;
  private arenaIndex = 0;
  /** The daily chest pops up by itself once per session (on the home screen). */
  private chestOffered = false;

  constructor(
    private engine: Engine,
    private platform: Platform,
    readonly save: SaveStore<GameSave>,
    private sfx: Sfx,
    readonly sw: Switches,
  ) {
    this.ui = document.getElementById("ui")!;
    this.layer = el("div");
    this.fx = el("div", "hud");
    this.fx.style.zIndex = "5";
    this.popupLayer = el("div");
    this.ui.append(this.layer, this.fx, this.popupLayer);
    installKitCss();
    this.sessionUnlock = sw.unlock;
    this.sfx.setMuted(this.isMuted());
    save.onChange(() => this.refreshCoins());

    platform.onPause(() => this.onHostPause());
    platform.onResume(() => this.onHostResume());
    platform.onMute(() => this.sfx.setMuted(this.isMuted()));
    platform.onPlayer((reload) => {
      // Not for a login from the game: DareHop starts the game again by itself.
      if (reload && !this.platform.loginOpen) this.showReload();
    });
    this.bindInput();
    // Browsers only start sound after a tap or key.
    window.addEventListener("pointerdown", () => this.sfx.unlock(), { capture: true });
    window.addEventListener("keydown", () => this.sfx.unlock(), { capture: true });
  }

  private isMuted() {
    return this.platform.muted || !this.save.data.sound;
  }

  // ---------------- Loop ----------------

  tick(dt: number) {
    const sdt = dt * this.sw.speed;
    this.syncGameplay();
    if (this.battle && this.view) {
      if (!this.waiting) {
        this.applyKeys(dt);
        if (!this.duel?.freeze) this.battle.update(sdt);
        // Duel: the turn clock ran out, the shot goes off as it is aimed.
        if (this.duel && !this.duel.freeze && this.battle.canAim() && this.battle.phaseTime >= TURN_TIME) {
          this.drag = null;
          this.fire();
        }
        for (const e of this.battle.events.splice(0)) this.onEvent(e);
        this.view.update(sdt);
        if (this.sw.autoplay && this.resultShown) {
          this.autoNextTimer += dt;
          if (this.autoNextTimer > 2.5) this.autoNext();
        }
      }
      this.updateHud();
    } else if (this.home) {
      this.home.update(dt);
    }
  }

  // ---------------- Pause / resume (DareHop and hidden tab) ----------------

  /** The battle stands still: Pause menu, DareHop's pause, or a popup over it. */
  private get waiting(): boolean {
    return this.userPaused || this.hostPaused || !!this.hold?.isConnected;
  }

  /** Tells DareHop whether the player is playing now (it hears only changes). */
  private syncGameplay() {
    const b = this.battle;
    if (this.screen === "battle" && b && !b.result && b.phase !== "revive" && !this.waiting) this.platform.gameplayStart();
    else this.platform.gameplayStop();
  }

  onHostPause() {
    this.hostPaused = true;
    this.engine.pause();
    this.sfx.pause();
    this.stopInput();
    this.syncGameplay();
  }

  private onHostResume() {
    this.hostPaused = false;
    this.engine.resume();
    this.sfx.resume();
    this.syncGameplay();
  }

  /** Lets go of held keys, the drive buttons and the aim drag. */
  private stopInput() {
    this.keys.clear();
    this.drag = null;
    if (this.battle) this.battle.driveDir = 0;
  }

  // ---------------- Screens ----------------

  private clear() {
    this.layer.innerHTML = "";
    this.fx.innerHTML = "";
    this.popupLayer.innerHTML = "";
    this.hud = {};
  }

  private ensureHome() {
    if (this.view) {
      this.view.dispose();
      this.view = null;
      this.battle = null;
    }
    if (!this.home) this.home = new HomeView(this.engine, this.save.data.skin);
  }

  private coinChip(): HTMLElement {
    const pill = el("div", "coinpill p-coin-pill", `${coinIcon()}<span class="val coin-val">${fmt(this.save.coins)}</span>`);
    pill.append(iconBtn("plus", "green", () => this.showCoins()));
    pill.addEventListener("click", () => this.showCoins());
    return pill;
  }

  private refreshCoins() {
    for (const n of Array.from(this.ui.querySelectorAll(".coin-val"))) n.textContent = fmt(this.save.coins);
  }

  private soundButton(): HTMLButtonElement {
    const b = iconBtn(this.save.data.sound ? "sound" : "sound_off", "yellow", () => {
      this.save.data.sound = !this.save.data.sound;
      this.sfx.setMuted(this.isMuted());
      b.querySelector(".in")!.innerHTML = icon(this.save.data.sound ? "sound" : "sound_off");
      void this.save.save();
    }, "sound");
    b.title = "Sound";
    return b;
  }

  private reached() {
    return this.sessionUnlock ? MISSION_COUNT : Math.min(MISSION_COUNT, this.save.data.reached);
  }

  showHome() {
    this.screen = "home";
    this.platform.gameplayStop();
    this.ensureHome();
    this.home!.setMode("home");
    this.clear();
    const s = el("div", "screen home");
    const top = el("div", "topbar");
    const right = el("div", "tb-right");
    right.append(this.chestButton(), this.soundButton());
    top.append(this.coinChip(), right);
    const menu = el("div", "menu");
    const next = Math.min(this.reached(), MISSION_COUNT);
    const m = MISSIONS[next - 1];
    menu.insertAdjacentHTML("beforeend", img("branding/logo.png", "logo"));
    menu.append(btn(`<span class="row1">${icon("play")}PLAY</span><span class="mission">Mission ${m.n} · ${m.name}</span>`, "green", "cta", () => this.startMission(next), "play"));
    const row = el("div", "row");
    row.append(btn(`${icon("missions")}Missions`, "blue", "wide", () => this.showMissions()), btn(`${icon("wrench")}Hangar`, "orange", "wide", () => this.showHangar()));
    menu.append(row, btn(`${icon("crosshair")}Versus`, "red", "wide", () => this.showVersus(), "versus"));
    s.append(top, menu);
    this.layer.append(s);
    if (!this.chestOffered && !this.sw.autoplay && chestState(this.save.data, dayNumber()).ready) {
      this.chestOffered = true;
      this.showChest();
    }
  }

  // ---------------- Versus (duels) ----------------

  private mySeat(note: string): Seat {
    return { name: "You", note, tint: SKIN_FILTER[this.save.data.skin] ?? "none" };
  }

  private versusScreen(title: string, rival: boolean, cls: string): HTMLElement {
    this.screen = "versus";
    this.platform.gameplayStop();
    this.ensureHome();
    this.home!.setRival(rival);
    this.home!.setMode("versus");
    this.clear();
    const s = el("div", "screen vs " + cls);
    const top = el("div", "topbar");
    top.append(this.homeButton(), this.soundButton());
    s.append(top, vsTitle(title));
    this.layer.append(s);
    return s;
  }

  showVersus() {
    const s = this.versusScreen("VERSUS", true, "menu-mode");
    s.append(
      vsMark(),
      versusMenu({
        quick: () => this.toast("Online duels come next"),
        friend: () => this.showFriend(),
        practice: () => this.startDuel(ARENAS[this.arenaIndex], { name: "Bot · Rusty", note: "Computer", tint: "none" }),
      }),
    );
  }

  /** Make a room, or join one by its code. */
  private showFriend() {
    const wrap = this.popup((box) => {
      box.classList.add("has-ribbon", "friend-box");
      box.append(this.ribbon("PLAY A FRIEND"), iconBtn("close", "red", () => wrap.remove(), "close"));
      box.append(btn(`${icon("plus")}Make a room`, "green", "wide", () => this.showRoom({ ...this.sampleRoom(), rival: null }), "big"));
      box.append(el("p", "or", "or join with a code"));
      const row = el("div", "joinrow");
      const code = el("input", "codein p-up-row") as HTMLInputElement;
      code.maxLength = 6;
      code.placeholder = "CODE";
      code.autocomplete = "off";
      code.spellcheck = false;
      code.setAttribute("aria-label", "Room code");
      row.append(code, btn("Join", "blue", "wide", () => (code.value.trim().length === 6 ? this.toast("Online duels come next") : this.toast("A room code has 6 letters"))));
      box.append(row);
    }, () => wrap.remove());
  }

  private sampleRoom(): RoomData {
    return { code: "K7PX4M", host: true, me: this.mySeat("Host"), rival: { name: "Max", note: "Ready", tint: "none" }, arena: ARENAS[this.arenaIndex] };
  }

  private showRoom(r: RoomData) {
    this.closePopups();
    const s = this.versusScreen("ROOM", !!r.rival, "room-mode");
    s.append(
      plate("player", r.me),
      plate("enemy", r.rival),
      ...roomPanel(r, {
        copy: () => this.toast("Invite link copied"),
        arena: (d) => {
          this.arenaIndex = (this.arenaIndex + d + ARENAS.length) % ARENAS.length;
          this.showRoom({ ...r, arena: ARENAS[this.arenaIndex] });
        },
        start: () => this.startDuel(r.arena, r.rival!),
        computer: () => this.startDuel(r.arena, { name: "Bot · Rusty", note: "Computer", tint: "none" }),
      }),
    );
  }

  private startDuel(arena: Arena, rival: Seat) {
    this.duel = { arena, rival };
    this.openBattle(
      new Battle(duelMission(arena, rival.name), {
        seed: this.sw.seed ?? Math.floor(Math.random() * 1e9),
        upgrades: { armor: 0, damage: 0, fuel: 0 },
        unlockedShells: ["shell", "rocket", "cluster"],
        autoplay: this.sw.autoplay,
      }),
    );
    this.platform.event("duel_start", { arena: arena.id });
  }

  private duelResult() {
    const b = this.battle!;
    const d = this.duel!;
    const won = b.result!.won;
    if (won) this.sfx.win();
    else this.sfx.lose();
    this.platform.event(won ? "duel_win" : "duel_lose", { arena: d.arena.id, shots: b.stats.playerShots });
    const pct = (t: { hp: number; maxHp: number }) => Math.max(0, Math.round((t.hp / t.maxHp) * 100));
    this.popup((box) => {
      box.classList.add("has-ribbon", "duel-result");
      box.append(this.ribbon(won ? "VICTORY!" : "DEFEATED", !won), scoreRow(this.mySeat(""), pct(b.player), d.rival, pct(b.enemy)));
      const btns = el("div", "btns");
      btns.append(
        btn(`${icon("crosshair")}Rematch`, "green", "wide", () => this.startDuel(d.arena, d.rival)),
        btn("Versus", "blue", "wide", () => this.showVersus()),
      );
      box.append(btns);
    });
  }

  // ---------------- Daily chest ----------------

  private chestButton(): HTMLButtonElement {
    const ready = chestState(this.save.data, dayNumber()).ready;
    const b = iconBtn("chest", "orange", () => this.showChest(), "chest");
    b.title = "Daily chest";
    if (ready) b.insertAdjacentHTML("beforeend", badge("!", "chest-dot"));
    return b;
  }

  /** The daily chest: a week row of rewards, today's chest to open, or when the next one comes. */
  showChest() {
    this.popupLayer.querySelectorAll(".chest-pop").forEach((n) => n.remove());
    const d = this.save.data;
    const st = chestState(d, dayNumber());
    const wrap = this.popup((box) => {
      box.classList.add("has-ribbon", "chest-box");
      box.append(this.ribbon("DAILY CHEST"));
      box.append(iconBtn("close", "red", () => wrap.remove(), "close"));
      // Days already opened in this week's row, today's chest, the days to come.
      const opened = st.ready ? st.weekDay - 1 : lastChestWeekDay(d);
      const row = el("div", "chest-week");
      CHEST_REWARDS.forEach((coins, i) => {
        const day = i + 1;
        const cls = day <= opened ? "got" : st.ready && day === st.weekDay ? "today" : "";
        row.append(el("div", `cday p-up-row ${cls}`, `<div class="dn">Day ${day}</div>${icon(day === CHEST_REWARDS.length ? "chest" : "coin", "ci")}<div class="cv">${coins}</div>`));
      });
      box.append(row);
      const btns = el("div", "btns");
      if (st.ready) {
        box.append(el("p", "", st.weekDay > 1 ? `Day ${st.weekDay} in a row! Come back every day for bigger chests.` : "A free chest every day, and a bigger one each day in a row."));
        btns.append(btn(`${icon("chest")}Open · ${coinIcon()}${st.coins}`, "green", "wide", () => this.openChest(wrap), "open-chest"));
      } else {
        box.append(el("p", "", `Come back tomorrow for Day ${st.weekDay}: ${st.coins} Coins. Miss a day and the row starts over.`));
        btns.append(btn("Close", "white", "wide", () => wrap.remove()));
      }
      box.append(btns);
    }, () => wrap.remove());
    wrap.classList.add("chest-pop");
  }

  private openChest(wrap: HTMLElement) {
    const d = this.save.data;
    const today = dayNumber();
    const st = chestState(d, today);
    const coins = claimChest(d, today);
    if (!coins) return;
    this.save.addCoins(coins);
    void this.save.save();
    this.sfx.coin();
    this.platform.event("daily_chest", { day: st.weekDay, streak: st.streak, coins });
    wrap.remove();
    this.layer.querySelectorAll(".chest-dot").forEach((n) => n.remove());
    this.showChest();
    this.toast(`+${coins} Coins`);
  }

  private homeButton() {
    return iconBtn("home", "yellow", () => this.showHome());
  }

  private header(title: string): HTMLElement {
    const top = el("div", "topbar");
    const left = el("div", "titlegroup");
    left.append(this.homeButton(), el("h2", "", title));
    top.append(left, this.coinChip());
    return top;
  }

  showMissions() {
    this.screen = "missions";
    this.ensureHome();
    this.home!.setMode("home");
    this.clear();
    const s = el("div", "screen page");
    const scroll = el("div", "scroll");
    const box = el("div", "p-up-panel missions-panel");
    const grid = el("div", "missions-grid");
    let world = "";
    for (const m of MISSIONS) {
      if (m.theme !== world) {
        world = m.theme;
        grid.append(el("div", "world-head", WORLDS[m.theme]));
      }
      const locked = m.n > this.reached();
      const st = this.save.data.stars[m.n - 1] ?? 0;
      const skipped = this.save.data.skipped.includes(m.n);
      const c = btn(
        `<div class="num">${m.n}</div><div class="name">${m.name}</div><div class="stars">${locked ? icon("lock", "lock") : skipped && !st ? "<small>skipped</small>" : starsHtml(st)}</div>${m.boss ? '<div class="mtag">BOSS</div>' : m.wind ? '<div class="mtag wind">WIND</div>' : ""}`,
        THEME_COLOR[m.theme],
        "square",
        () => {
          this.sfx.click();
          this.startMission(m.n);
        },
        "mcard" + (locked ? " dis" : ""),
      );
      grid.append(c);
    }
    box.append(grid);
    scroll.append(box);
    s.append(this.header("Missions"), scroll);
    this.layer.append(s);
  }

  showHangar(tab: "upgrades" | "skins" = "upgrades") {
    this.screen = "hangar";
    this.ensureHome();
    this.home!.setMode("hangar");
    this.clear();
    const s = el("div", "screen hangar");
    const top = el("div", "topbar");
    top.append(this.coinChip(), this.homeButton());
    const wrap = el("div", "panelwrap");
    const tabs = el("div", "tabs");
    tabs.append(
      btn(`${icon("wrench")}Upgrades`, tab === "upgrades" ? "yellow" : "blue", "tab", () => this.showHangar("upgrades")),
      btn(`${icon("paintbrush")}Skins`, tab === "skins" ? "yellow" : "blue", "tab", () => this.showHangar("skins")),
    );
    // Hangar design: a navy frame around the cream list.
    const panel = el("div", "p-navy-panel hframe");
    const inner = el("div", "p-up-panel");
    const list = el("div", "list");
    if (tab === "upgrades") {
      for (const id of Object.keys(UPGRADE_INFO) as UpgradeId[]) {
        const lvl = this.save.data.upgrades[id];
        const info = UPGRADE_INFO[id];
        const row = el("div", "uprow");
        row.append(
          el("div", "tile b s-square c-blue", `<span class="in">${icon(UPGRADE_ICON[id])}</span>`),
          el("div", "info", `<div class="t">${info.name} · Lv ${lvl}</div>${levelTrack(lvl, UPGRADE_MAX)}`),
        );
        const cost = upgradeCost(lvl);
        if (lvl >= UPGRADE_MAX) row.append(btn("MAX", "navy", "compact", () => {}, "price dis"));
        else {
          const b = btn(`${coinIcon()}${fmt(cost)}`, "green", "price", () => {
            if (!this.save.spend(cost)) return this.showCoins(true);
            this.save.data.upgrades[id]++;
            this.sfx.coin();
            void this.save.save();
            this.platform.event("upgrade", { id, level: this.save.data.upgrades[id] });
            this.showHangar("upgrades");
            this.toast(`${info.name} Lv ${lvl + 1}: ${info.text(lvl + 1)}`);
          }, "price");
          if (this.save.coins < cost) b.style.filter = "grayscale(0.7) brightness(0.9)";
          row.append(b);
        }
        list.append(row);
      }
    } else {
      const grid = el("div", "skins");
      for (const sk of SKINS) {
        const owned = this.save.data.skins.includes(sk.id);
        const on = this.save.data.skin === sk.id;
        const c = el("div", "skin p-up-row" + (on ? " on" : ""));
        c.insertAdjacentHTML("beforeend", img("tanks/player_green_front.png", "tank"));
        (c.lastElementChild as HTMLElement).style.filter = SKIN_FILTER[sk.id] ?? "none";
        c.append(el("div", "name", sk.name));
        if (on) c.append(btn("Equipped", "navy", "compact", () => {}, "dis"));
        else if (owned)
          c.append(
            btn("Equip", "blue", "compact", () => {
              this.save.data.skin = sk.id;
              this.home?.setSkin(sk.id);
              void this.save.save();
              this.showHangar("skins");
            }),
          );
        else {
          const b = btn(`${coinIcon()}${fmt(sk.price)}`, "green", "compact", () => {
            if (!this.save.spend(sk.price)) return this.showCoins(true);
            this.save.data.skins.push(sk.id);
            this.save.data.skin = sk.id;
            this.home?.setSkin(sk.id);
            this.sfx.coin();
            void this.save.save();
            this.platform.event("skin_bought", { id: sk.id });
            this.showHangar("skins");
          });
          if (this.save.coins < sk.price) b.style.filter = "grayscale(0.7) brightness(0.9)";
          c.append(b);
        }
        c.addEventListener("click", () => this.home?.setSkin(sk.id));
        grid.append(c);
      }
      list.append(grid);
    }
    inner.append(list);
    panel.append(inner);
    wrap.append(tabs, panel);
    s.append(top, wrap);
    this.layer.append(s);
  }

  // ---------------- Battle ----------------

  startMission(n: number) {
    n = Math.max(1, Math.min(MISSION_COUNT, n));
    if (n > this.reached()) n = this.reached();
    this.missionIndex = n;
    this.duel = null;
    const m = MISSIONS[n - 1];
    const seed = this.sw.seed ?? Math.floor(Math.random() * 1e9);
    this.openBattle(
      new Battle(m, {
        seed,
        upgrades: { ...this.save.data.upgrades },
        unlockedShells: unlockedShells(Math.max(n, this.sessionUnlock ? MISSION_COUNT : this.save.data.reached)),
        autoplay: this.sw.autoplay,
        startAtBoss: this.sw.boss,
      }),
    );
    this.platform.event("mission_start", { mission: n });
  }

  /** Shows a battle (a mission or a duel) from its start. */
  private openBattle(battle: Battle) {
    if (this.home) {
      this.home.dispose();
      this.home = null;
    }
    if (this.view) {
      this.view.dispose();
      this.view = null;
    }
    this.battle = battle;
    this.view = new BattleView(this.engine, this.battle, this.save.data.skin, {
      onDamage: (side, amount, at, direct) => this.showDamage(side, amount, at, direct),
    });
    this.hintsBought = 0;
    this.hintFreeUsed = false;
    this.repairs = { freeUsed: false, bought: 0, ads: 0 };
    this.revivePromptShown = false;
    this.resultShown = false;
    this.autoNextTimer = 0;
    this.userPaused = false;
    this.screen = "battle";
    this.buildHud();
    this.syncGameplay();
  }

  private buildHud() {
    this.clear();
    const b = this.battle!;
    const hud = el("div", this.duel ? "hud duel" : "hud");
    const top = el("div", "hud-top");
    const pc = healthCard("player", "You");
    const ec = healthCard("enemy", b.enemy.name);
    const mid = el("div", "hud-mid");
    // HUD design A: yellow-rim Mission pill; under it the wind as just an arrow and a number (no
    // pill, so it never hides the enemy).
    const label = el("div", "pill p-pill-wide mission-pill", `<span class="txt">${this.duel ? b.mission.name : `Mission ${b.mission.n} · ${b.mission.name}`}</span>`);
    const wind = el("div", "wind-ind", `${icon("wind")}<span class="wv">0</span>`);
    if (!b.mission.wind) wind.style.display = "none";
    // Duel: whose turn it is and the seconds left, under the arena's name.
    const clock = el("div", "turnclock");
    if (this.duel) {
      label.classList.add("duel");
      mid.append(label, clock, wind);
    } else mid.append(label, wind);
    const pause = iconBtn("pause", "yellow", () => this.showPause(), "pause");
    top.append(pc, mid, ec, pause);

    // Bottom controls are one flat grid (laid out per orientation in styles.css):
    // fuel, drive left/right, angle, hint, rocket, cluster, fire.
    const bottom = el("div", "hud-bottom");
    const mkDrive = (name: string, dir: number) => {
      const bt = btn(icon(name), "green", "square", () => {}, `drive lockable ${dir < 0 ? "dl" : "dr"}`);
      const start = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        this.sfx.unlock();
        if (this.waiting) return;
        b.driveDir = dir;
      };
      const stop = () => {
        if (b.driveDir === dir) b.driveDir = 0;
      };
      bt.addEventListener("pointerdown", start);
      bt.addEventListener("pointerup", stop);
      bt.addEventListener("pointerleave", stop);
      bt.addEventListener("pointercancel", stop);
      return bt;
    };
    const fuel = el("div", "pill p-pill-short fuel-pill", `${icon("fuel", "can")}<span class="txt">FUEL</span><div class="fuelbar p-track">${"<i></i>".repeat(FUEL_SEGS)}</div>`);
    const fuelMeter = fuel.querySelector(".fuelbar") as HTMLElement;

    const aim = el("div", "pill p-pill-wide angle-pill", `<span class="txt"><span class="av1">Angle 22°</span><span class="sep">·</span><span class="av2">Turn 0°</span></span>`);
    const hint = btn(`${icon("hint_bulb")}<span class="hint-label">Perfect<br>Shot</span>`, "blue", "square", () => this.useHint(), "wbtn col hintbtn lockable");
    hint.insertAdjacentHTML("beforeend", badge("FREE", "hb tag"));
    const wb: Record<string, HTMLButtonElement> = {};
    for (const k of ["rocket", "cluster"] as ShellKind[]) {
      const bt = btn(
        `${icon(SHELL_ICON[k])}${SHELLS[k].name}`,
        SHELL_COLOR[k],
        "square",
        () => {
          if (!b.isUnlocked(k)) return this.toast(`${SHELLS[k].name} opens at mission ${SHELLS[k].unlockAt}`);
          if (!b.isReady(k) && b.armed !== k) return this.toast(`${SHELLS[k].name} is ready in ${b.charge[k]} turn${b.charge[k] > 1 ? "s" : ""}`);
          b.arm(k);
          this.sfx.click();
        },
        `wbtn col lockable w-${k}`,
      );
      bt.insertAdjacentHTML("beforeend", badge("", "cd"));
      wb[k] = bt;
    }
    const fire = btn(`${icon("crosshair")}FIRE`, "orange", "cta", () => this.fire(), "firebtn lockable");
    bottom.append(fuel, mkDrive("drive_left", -1), mkDrive("drive_right", 1), aim, hint, wb.rocket, wb.cluster, fire);
    hud.append(top, bottom);
    this.layer.append(hud);
    this.hud = {
      root: hud,
      clock,
      pcard: pc,
      ecard: ec,
      pm: pc.querySelector(".meter")!,
      em: ec.querySelector(".meter")!,
      ename: ec.querySelector(".who")!,
      wind,
      warrow: wind.querySelector(".ico")!,
      wv: wind.querySelector(".wv")!,
      fuel: fuelMeter,
      av1: aim.querySelector(".av1")!,
      av2: aim.querySelector(".av2")!,
      hint,
      hb: hint.querySelector(".hb")!,
      rocket: wb.rocket,
      cluster: wb.cluster,
      fire,
    };
  }

  private updateHud() {
    const b = this.battle;
    if (!b || !this.hud.root) return;
    const h = this.hud;
    const pp = b.player.hp / b.player.maxHp;
    setMeter(h.pm, pp, `${Math.round(pp * 100)}%`);
    const ep = b.enemy.hp / b.enemy.maxHp;
    setMeter(h.em, ep, `${Math.round(ep * 100)}%`);
    if (h.ename.textContent !== b.enemy.name) h.ename.textContent = b.enemy.name;
    if (b.mission.wind) {
      h.wv.textContent = Math.abs(b.wind).toFixed(1);
      // + wind pushes towards the enemy: the arrow points up the screen (away from the camera).
      // The arrow is drawn pointing up: + wind (towards the enemy, away from the camera) = up.
      h.warrow.style.transform = `rotate(${b.wind >= 0 ? 0 : 180}deg)`;
      h.warrow.style.opacity = b.wind === 0 ? "0.3" : "1";
    }
    const on = Math.ceil((b.fuel / b.fuelMax) * FUEL_SEGS - 0.001);
    if (h.fuel.dataset.v !== String(on)) {
      h.fuel.dataset.v = String(on);
      Array.from(h.fuel.children).forEach((seg, i) => seg.classList.toggle("off", i >= on));
    }
    if (this.duel) this.updateClock(b);
    const canAim = b.canAim();
    h.root.classList.toggle("locked", !canAim);
    const turn = `Turn ${b.player.yaw > 0.5 ? "◀ " : b.player.yaw < -0.5 ? "▶ " : ""}${Math.abs(b.player.yaw).toFixed(0)}°`;
    h.av1.textContent = `Angle ${b.player.elev.toFixed(0)}°`;
    h.av2.textContent = turn;
    for (const k of ["rocket", "cluster"] as ShellKind[]) {
      const btn = h[k] as HTMLButtonElement;
      const cd = btn.querySelector(".cd") as HTMLElement;
      const unlocked = b.isUnlocked(k);
      btn.classList.toggle("armed", b.armed === k);
      // Locked: the navy disabled art with a lock. Recharging: own colour, turns left on the badge.
      btn.classList.toggle("dis", !unlocked);
      btn.classList.toggle("wait", unlocked && !b.isReady(k) && b.armed !== k);
      const txt = !unlocked ? icon("lock") : b.charge[k] > 0 ? String(b.charge[k]) : "";
      if (cd.dataset.v !== txt) {
        cd.dataset.v = txt;
        cd.innerHTML = txt;
      }
      cd.style.display = txt ? "" : "none";
    }
    const hintPrice = this.hintPrice();
    const hb = this.view?.hint ? "ON" : hintPrice === 0 ? "FREE" : `${coinIcon()}${hintPrice}`;
    if (h.hb.dataset.v !== hb) {
      h.hb.dataset.v = hb;
      h.hb.innerHTML = hb;
    }
    // A duel has no repairs: a wrecked tank has lost.
    if (this.duel && b.phase === "revive") b.giveUp();
    if (b.phase === "revive" && !this.revivePromptShown) {
      this.revivePromptShown = true;
      this.platform.gameplayStop();
      this.showRevive();
    }
  }

  private updateClock(b: Battle) {
    const h = this.hud;
    const mine = b.phase === "aim" && !b.firedThisTurn;
    const theirs = b.phase === "enemyAim";
    const left = Math.max(0, Math.ceil(TURN_TIME - b.phaseTime));
    const v = mine ? `YOUR TURN|${left}` : theirs ? `${b.enemy.name.replace("Bot · ", "").toUpperCase()} AIMS|${left}` : "";
    if (h.clock.dataset.v !== v) {
      h.clock.dataset.v = v;
      const [t, n] = v.split("|");
      h.clock.textContent = "";
      if (v) {
        const s = el("span", "t");
        s.textContent = t;
        h.clock.append(s, el("b", "", n));
      }
      h.clock.className = `turnclock ${mine ? "mine" : "theirs"}${v ? "" : " none"}${left <= 5 ? " low" : ""}`;
    }
    h.pcard.classList.toggle("active", mine || b.phase === "flight");
    h.ecard.classList.toggle("active", theirs || b.phase === "enemyFlight");
  }

  private hintPrice() {
    return this.hintFreeUsed ? doubling(HINT_PRICE, this.hintsBought) : 0;
  }

  private useHint() {
    const b = this.battle;
    if (!b || this.duel || this.waiting || !b.canAim() || !this.view || this.view.hint) return;
    const price = this.hintPrice();
    if (price > 0) {
      if (!this.save.spend(price)) return this.showCoins(true);
      this.hintsBought++;
      void this.save.save();
    } else this.hintFreeUsed = true;
    this.view.hint = true;
    this.sfx.coin();
    this.platform.event("hint", { mission: b.mission.n, price });
    this.toast("Perfect Shot: the yellow line shows the whole shot, wind included");
  }

  private fire() {
    const b = this.battle;
    if (!b || this.waiting) return;
    this.sfx.unlock();
    if (b.fire() && this.view) this.view.hint = false;
  }

  private onEvent(e: BattleEvent) {
    this.view?.handle(e);
    switch (e.type) {
      case "countdown":
        this.sfx.countdown(e.n);
        if (e.n > 0) this.banner(String(e.n), "count");
        break;
      case "banner":
        this.banner(e.text, e.kind ?? "");
        break;
      case "fire":
        this.sfx.fire();
        break;
      case "blast":
        this.sfx.boom(e.big);
        break;
      case "propBlast":
        this.sfx.boom(true);
        break;
      case "split":
        this.sfx.split();
        break;
      case "damage":
        this.sfx.hit();
        break;
      case "turn":
        this.sfx.turn();
        if (e.side === "player" && this.view) this.view.hint = false;
        break;
      case "result":
        this.onResult();
        break;
    }
  }

  private banner(text: string, kind: string) {
    for (const old of Array.from(this.fx.querySelectorAll(".banner"))) old.remove();
    const d = el("div", "banner " + kind, text);
    this.fx.append(d);
    setTimeout(() => d.remove(), 2600);
  }

  private showDamage(side: string, amount: number, at: { x: number; y: number } | null, direct: boolean) {
    if (!at) return;
    const d = el("div", `dmg ${side}${direct ? " direct" : ""}`, `-${amount}`);
    d.style.left = at.x + "px";
    d.style.top = at.y + "px";
    this.fx.append(d);
    setTimeout(() => d.remove(), 1200);
  }

  toast(text: string) {
    for (const old of Array.from(this.ui.querySelectorAll(".toast"))) old.remove();
    const t = el("div", "toast pill p-pill-short", `<span class="txt">${text}</span>`);
    this.ui.append(t);
    setTimeout(() => t.remove(), 2300);
  }

  // ---------------- Popups ----------------

  private popup(build: (box: HTMLElement) => void, onBackdrop?: () => void): HTMLElement {
    const wrap = el("div", "popup-wrap");
    const box = el("div", "popup p-popup");
    build(box);
    wrap.append(box);
    wrap.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.target === wrap && onBackdrop) onBackdrop();
    });
    this.popupLayer.append(wrap);
    return wrap;
  }

  private ribbon(text: string, bad = false): HTMLElement {
    return el("div", "ribbon" + (bad ? " bad" : ""), `${img("panels/victory_banner.png")}<span class="txt">${text}</span>`);
  }

  private closePopups() {
    this.popupLayer.innerHTML = "";
  }

  private showPause() {
    // The Tank down popup is a pause already (and Esc there would close it with no way back).
    if (!this.battle || this.battle.result || this.battle.phase === "revive") return;
    this.userPaused = true;
    this.platform.gameplayStop();
    this.battle.driveDir = 0;
    const resume = () => {
      this.closePopups();
      this.userPaused = false;
      this.syncGameplay();
    };
    this.popup((box) => {
      box.classList.add("has-ribbon");
      box.append(this.ribbon("PAUSED"));
      const btns = el("div", "btns");
      btns.append(
        btn(`${icon("play")}Resume`, "green", "wide", resume),
        ...(this.duel
          ? [btn("Leave duel", "red", "wide", () => this.showVersus())]
          : [
              btn("Restart mission", "blue", "wide", () => {
                this.startMission(this.missionIndex);
              }),
              btn(`${icon("missions")}Missions`, "white", "wide", () => {
                this.showMissions();
              }),
            ]),
      );
      const snd = el("div", "");
      snd.append(this.soundButton());
      box.append(btns, snd);
    }, resume);
  }

  private showRevive() {
    const b = this.battle!;
    const { price, ad } = repairOffer(this.repairs, this.platform.adsEnabled && !this.sw.autoplay);
    const repair = () => {
      this.closePopups();
      this.revivePromptShown = false;
      b.revive();
      this.syncGameplay();
    };
    this.popup((box) => {
      box.classList.add("has-ribbon");
      const text = el("p", "", "Repair your tank and keep fighting with 40% health?");
      box.append(this.ribbon("TANK DOWN!", true), text);
      const btns = el("div", "btns");
      const giveUp = btn("Give up", "white", "wide", () => {
        if (this.adBusy) return;
        this.closePopups();
        b.giveUp();
      });
      if (ad) {
        // The ad repair is given only by an ad: no Coin price next to it (owner's rule, 2026-12-19).
        const watch = btn("", "orange", "wide", () => void this.adRepair(b, text, repair), "watch-repair");
        const label = watch.querySelector(".in")!;
        const show = () => {
          const wait = this.adWait.label();
          watch.classList.toggle("dis", !!wait);
          label.innerHTML = wait ?? `${icon("play")}Watch ad · repair`;
          return !!wait;
        };
        if (show()) {
          // "Next ad in m:ss" counts down, then the button plays the ad; it ends with the popup.
          const timer = setInterval(() => {
            if (!watch.isConnected || !show()) clearInterval(timer);
          }, 500);
        }
        btns.append(watch, giveUp);
        box.append(btns);
        return;
      }
      btns.append(
        btn(price === 0 ? `${icon("wrench")}Repair · free` : `${icon("wrench")}Repair · ${coinIcon()}${price}`, "green", "wide", () => {
          if (this.adBusy) return;
          if (price > 0) {
            if (!this.save.spend(price)) return this.showCoins(true);
            this.repairs.bought++;
            void this.save.save();
          } else this.repairs.freeUsed = true;
          this.platform.event("revive", { mission: b.mission.n, price });
          repair();
        }),
        giveUp,
      );
      box.append(btns);
    });
  }

  // ---------------- Ads (DareHop plays, paces and covers them; docs/RULES.md) ----------------

  /** "Watch ad · repair": the repair comes only for an ad watched to the end, once per battle, 2 minutes after the last. */
  private async adRepair(b: Battle, text: HTMLElement, repair: () => void) {
    if (this.adBusy || !this.adWait.ready) return;
    this.setAdBusy(true);
    const r = await this.platform.adRewarded("repair");
    this.setAdBusy(false);
    this.adWait.done(r.status);
    this.platform.event("ad_reward", { placement: "repair", mission: b.mission.n, status: r.status });
    // The battle this ad was for must still be waiting for its repair.
    if (this.battle !== b || b.phase !== "revive") return;
    if (!r.rewarded) {
      text.textContent = r.shown ? "The ad was closed early, so no repair." : "No ad right now. Try again in a moment.";
      return;
    }
    this.repairs.ads++;
    repair();
  }

  /**
   * From the result popup to the next battle: a natural pause, so DareHop may play a break ad first (none in the
   * first minute, then at most one every 2 minutes). Not after a very short battle and not with ?autoplay.
   */
  private async nextBattle(n: number) {
    const b = this.battle;
    if (this.adBusy || !b) return;
    if (!this.sw.autoplay && b.stats.playerShots >= BREAK_AD_MIN_SHOTS) {
      this.setAdBusy(true);
      const r = await this.platform.adBreak("battle_end");
      this.setAdBusy(false);
      if (r.shown) this.platform.event("ad_break", { placement: "battle_end", mission: b.mission.n, status: r.status });
      if (this.battle !== b) return;
    }
    this.startMission(n);
  }

  /** No button takes taps while an ad is loading or playing, or the login is open (the screen under a popup neither). */
  private setAdBusy(on: boolean) {
    this.adBusy = on;
    this.popupLayer.inert = on;
    this.layer.inert = on;
  }

  private onResult() {
    const b = this.battle!;
    const r = b.result!;
    this.resultShown = true;
    this.platform.gameplayStop();
    if (this.duel) return this.duelResult();
    const n = b.mission.n;
    const d = this.save.data;
    let coins = 0;
    if (r.won) {
      const first = d.stars[n - 1] === 0 && !d.skipped.includes(n);
      coins = winCoins(r.stars, first);
      d.stars[n - 1] = Math.max(d.stars[n - 1], r.stars);
      d.fails[n - 1] = 0;
      d.wins++;
      // Progress only moves from the frontier, so ?unlock and goto() never open missions in the save.
      if (n === d.reached && n < MISSION_COUNT) d.reached = n + 1;
      this.sfx.win();
    } else {
      coins = LOSS_COINS;
      d.fails[n - 1] = (d.fails[n - 1] ?? 0) + 1;
      this.sfx.lose();
    }
    this.save.addCoins(coins);
    void this.save.save();
    this.platform.event(r.won ? "mission_win" : "mission_lose", { mission: n, stars: r.stars, hp: r.hpPct, shots: b.stats.playerShots });

    this.popup((box) => {
      box.classList.add("has-ribbon", "has-hero");
      box.insertAdjacentHTML("beforeend", `<div class="hero">${img(r.won ? "tanks/player_green_front.png" : "tanks/enemy_red_front.png")}</div>`);
      if (r.won) (box.querySelector(".hero .ui-img") as HTMLElement).style.filter = SKIN_FILTER[this.save.data.skin] ?? "none";
      box.append(this.ribbon(r.won ? "VICTORY!" : "DEFEATED", !r.won));
      if (r.won) {
        const st = el("div", "result-stars", starsHtml(r.stars));
        Array.from(st.children).forEach((c, i) => ((c as HTMLElement).style.animationDelay = `${0.2 + i * 0.25}s`));
        box.append(st);
      }
      box.append(el("div", "reward pill p-coin-pill", `${coinIcon()}<span class="txt">+${coins}</span>`));
      if (!r.won) box.append(el("p", "", "Drive between shots to dodge, and use Perfect Shot to see the whole path."));
      const btns = el("div", "btns");
      if (r.won && n < MISSION_COUNT) btns.append(btn(`Next mission ${icon("play")}`, "green", "wide", () => void this.nextBattle(n + 1)));
      if (r.won && n === MISSION_COUNT) box.append(el("p", "", "You beat every mission of this version! More missions are on the way."));
      btns.append(btn(r.won ? "Play again" : "Retry", r.won ? "blue" : "green", "wide", () => void this.nextBattle(n)));
      if (!r.won && d.fails[n - 1] >= SKIP_AFTER_FAILS && n < MISSION_COUNT && d.reached <= n) {
        btns.append(
          btn("Skip mission · free", "orange", "wide", () => {
            if (!d.skipped.includes(n)) d.skipped.push(n);
            d.reached = Math.max(d.reached, n + 1);
            d.fails[n - 1] = 0;
            void this.save.save();
            this.platform.event("skip", { mission: n });
            this.startMission(n + 1);
          }),
        );
      }
      btns.append(btn("Missions", "white", "wide", () => this.showMissions()));
      box.append(btns);
    });
  }



  private autoNext() {
    const b = this.battle;
    if (!b || !b.result) return;
    if (this.duel) return this.startDuel(this.duel.arena, this.duel.rival);
    const n = b.mission.n;
    if (b.result.won && n < MISSION_COUNT) this.startMission(n + 1);
    else if (!b.result.won) this.startMission(n);
    else this.resultShown = false;
  }

  async showCoins(notEnough = false) {
    this.popupLayer.querySelectorAll(".coins-pop").forEach((n) => n.remove());
    const wrap = this.popup((box) => {
      box.classList.add("has-ribbon");
      box.append(this.ribbon(notEnough ? "NEED COINS" : "COINS"), el("div", "reward pill p-coin-pill", `${coinIcon()}<span class="txt coin-val">${fmt(this.save.coins)}</span>`));
      box.append(iconBtn("close", "red", () => wrap.remove(), "close"));
      box.append(el("p", "coins-note", "Win missions for 70–160 Coins, plus a free daily chest."));
      if (this.platform.adsEnabled) box.append(this.coinAdOffer());
      const packs = el("div", "packs");
      box.append(packs);
      const btns = el("div", "btns");
      btns.append(btn("Close", "white", "wide", () => wrap.remove()));
      box.append(btns);
      if (this.platform.canLogin) packs.replaceWith(this.loginOffer(() => wrap.remove()));
      else void this.fillPacks(packs);
    }, () => wrap.remove());
    wrap.classList.add("coins-pop");
    this.holdBattle(wrap);
  }

  /** A popup that can open over a battle: the battle waits until it is gone. */
  private holdBattle(wrap: HTMLElement) {
    this.hold = wrap;
    this.stopInput();
    this.syncGameplay();
  }

  /**
   * Guests: "Log in to use Coins" and a Log in button in the Coins popup, where the packs would be. There is no other
   * Log in in the game (the DareHop site's bar has one). `close` shuts the popup when the player cancels.
   */
  private loginOffer(close: () => void): HTMLElement {
    const row = el("div", "watch-coins login-offer");
    const note = el("p", "coins-note");
    row.append(el("p", "coins-note login-line", "Log in to use Coins"), btn("Log in", "blue", "wide", () => void this.logIn(note, close), "login"), note);
    return row;
  }

  /** Saves, then opens DareHop's login window. After a login DareHop starts the game again, signed in. Cancelled: `close`. */
  private async logIn(note: HTMLElement, close: () => void = () => {}) {
    if (this.adBusy) return;
    this.setAdBusy(true);
    if (!(await this.save.saveAndLock())) {
      this.setAdBusy(false);
      note.textContent = "Your game couldn't be saved, so you weren't logged in. Please try again.";
      return;
    }
    const r = await this.platform.login();
    this.platform.event("login", { from: "coins", status: r });
    if (r === "done") {
      note.textContent = "Loading your account…";
      return; // still locked: this page must not write the guest save again
    }
    this.save.unlock();
    this.setAdBusy(false);
    if (r === "error") note.textContent = "Login didn't work. Please try again.";
    else close();
  }

  /** "Watch ad · +25" in the Coins popup: ready, counting down to the next one, or used up for today. */
  private coinAdOffer(): HTMLElement {
    const row = el("div", "watch-coins");
    const note = el("p", "coins-note");
    const b = btn("", "orange", "wide", () => void this.coinAd(note, show));
    const label = b.querySelector(".in")!;
    const show = () => {
      const st = coinAdState(this.save.data, new Date());
      // The Coin ad's own 10 minutes and the 2-minute wait after any reward ad: the longer one shows.
      const wait = Math.max(st.waitMs, this.adWait.waitMs());
      const ready = st.ready && this.adWait.ready;
      b.classList.toggle("dis", !ready);
      const html = ready ? `${icon("play")}Watch ad · ${coinIcon()}+${COIN_AD_COINS}` : st.left ? `Next ad in ${clock(wait)}` : "Come back tomorrow";
      if (b.dataset.v !== html) {
        b.dataset.v = html;
        label.innerHTML = html;
      }
      note.textContent = st.left ? `${st.left} left today` : "No more Coin ads today";
    };
    show();
    // Only the countdown needs the timer; it ends with the popup.
    const timer = setInterval(() => {
      if (!row.isConnected) clearInterval(timer);
      else if (b.classList.contains("dis")) show();
    }, 500);
    row.append(b, note);
    return row;
  }

  /** Coins only for an ad watched to the end, at most COIN_AD_PER_DAY a day and COIN_AD_WAIT_MS apart. */
  private async coinAd(note: HTMLElement, show: () => void) {
    if (this.adBusy || !coinAdState(this.save.data, new Date()).ready || !this.adWait.ready) return;
    this.setAdBusy(true);
    const r = await this.platform.adRewarded("coins");
    this.setAdBusy(false);
    this.adWait.done(r.status);
    this.platform.event("ad_reward", { placement: "coins", status: r.status });
    if (!r.rewarded) {
      note.textContent = r.shown ? "The ad was closed early, so no Coins." : "No ad right now. Try again in a moment.";
      return;
    }
    const coins = claimCoinAd(this.save.data, new Date());
    if (coins > 0) {
      this.save.addCoins(coins);
      void this.save.save();
      this.sfx.coin();
      this.toast(`+${coins} Coins`);
    }
    show();
  }

  private async fillPacks(box: HTMLElement) {
    if (!this.platform.canBuyCoins) {
      box.append(el("p", "", this.platform.env === "local" ? "Coin packs are sold on DareHop." : this.platform.signedIn ? "No Coin packs right now." : "Sign in on DareHop to buy Coin packs."));
      return;
    }
    const list = await this.platform.getPackages();
    if (!list.length) {
      box.append(el("p", "", "No Coin packs right now."));
      return;
    }
    for (const p of list) {
      const row = el("div", "pack p-up-row", `${coinIcon()}<div class="amt">${fmt(p.coins)}</div><div class="pt">${p.title}</div>`);
      row.append(
        btn(`${fmt(p.credits)} Credits`, "green", "compact", async () => {
          const r = await this.platform.buyPackage(p.id);
          if ("coinsTotal" in r) {
            this.save.setRemoteCoins(r.coinsTotal);
            this.sfx.coin();
            this.toast(`+${fmt(p.coins)} Coins`);
            this.platform.event("coins_bought", { id: p.id });
          } else if (r.error !== "cancelled") this.toast("Purchase did not go through");
        }),
      );
      box.append(row);
    }
  }

  private showReload() {
    if (this.popupLayer.querySelector(".reload-pop")) return;
    const wrap = this.popup((box) => {
      box.classList.add("has-ribbon");
      box.append(this.ribbon("SIGNED IN"), el("p", "", "Reload to load the progress saved in your account?"));
      const btns = el("div", "btns");
      btns.append(btn("Reload", "green", "wide", () => location.reload()), btn("Later", "white", "wide", () => wrap.remove()));
      box.append(btns);
    });
    wrap.classList.add("reload-pop");
    this.holdBattle(wrap);
  }

  // ---------------- Input ----------------

  private bindInput() {
    const canvas = this.engine.renderer.domElement;
    canvas.addEventListener("pointerdown", (e) => {
      this.sfx.unlock();
      const b = this.battle;
      if (!b || this.waiting || this.adBusy || !b.canAim()) return;
      this.drag = { x: e.clientX, y: e.clientY, elev: b.player.elev, yaw: b.player.yaw, moved: false, id: e.pointerId };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      const b = this.battle;
      const d = this.drag;
      if (!b || !d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > 10) d.moved = true;
      const scale = 520 / Math.max(320, Math.min(window.innerWidth, window.innerHeight));
      b.setAim(d.elev - dy * 0.11 * scale, d.yaw - dx * 0.07 * scale);
    });
    const end = (e: PointerEvent) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      if (d.moved && e.type === "pointerup") this.fire();
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    window.addEventListener("keydown", (e) => {
      if (this.hostPaused || this.adBusy) return;
      const b = this.battle;
      if (!b || this.screen !== "battle") return;
      const esc = e.code === "KeyP" || e.code === "Escape";
      if (this.hold?.isConnected) {
        if (esc && this.hold.classList.contains("coins-pop")) this.hold.remove();
        return;
      }
      if (this.userPaused && !esc) return;
      this.keys.add(e.code);
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (this.resultShown) return;
        this.fire();
      }
      if (e.code === "Digit1") b.arm("shell");
      if (e.code === "Digit2") b.arm("rocket");
      if (e.code === "Digit3") b.arm("cluster");
      if (e.code === "KeyH") this.useHint();
      if (esc) {
        if (this.userPaused) {
          this.closePopups();
          this.userPaused = false;
          this.syncGameplay();
        } else this.showPause();
      }
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (this.battle && (e.code === "KeyW" || e.code === "KeyS")) this.battle.driveDir = 0;
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      if (this.battle) this.battle.driveDir = 0;
    });
  }

  private applyKeys(dt: number) {
    const b = this.battle;
    if (!b || !this.keys.size) return;
    const k = this.keys;
    let de = 0;
    let dy = 0;
    if (k.has("ArrowUp")) de += 1;
    if (k.has("ArrowDown")) de -= 1;
    if (k.has("ArrowLeft")) dy += 1;
    if (k.has("ArrowRight")) dy -= 1;
    if (de || dy) b.setAim(b.player.elev + de * 18 * dt, b.player.yaw + dy * 14 * dt);
    if (k.has("KeyW")) b.driveDir = 1;
    else if (k.has("KeyS")) b.driveDir = -1;
  }

  // ---------------- Test helpers (console) ----------------

  /** Design pictures: a room with a free place, or full. */
  previewRoom(which: "host" | "full") {
    const r = this.sampleRoom();
    this.showRoom(which === "full" ? r : { ...r, rival: null });
  }

  /** Design pictures: a duel held at one moment. */
  previewDuel(at: "mine" | "theirs" | "win" | "lose") {
    this.startDuel(ARENAS[this.arenaIndex], { name: "Max", note: "", tint: "none" });
    const b = this.battle!;
    for (let i = 0; i < 400 && b.phase === "intro"; i++) b.update(1 / 60);
    b.events.length = 0;
    b.player.hp = 64;
    b.enemy.hp = 41;
    if (at === "win" || at === "lose") b.forceResult(at === "win");
    else {
      if (at === "theirs") b.phase = "enemyAim";
      b.phaseTime = at === "mine" ? 5.4 : 8;
      b.wind = 1.5;
      this.duel!.freeze = true;
    }
  }

  unlockAll() {
    this.sessionUnlock = true;
    if (this.screen === "missions") this.showMissions();
    if (this.screen === "home") this.showHome();
  }

  goto(n: number) {
    this.closePopups();
    this.sessionUnlock = true;
    this.startMission(n);
  }

  win() {
    this.battle?.forceResult(true);
  }

  lose() {
    this.battle?.forceResult(false);
  }

  async resetSave() {
    await this.save.reset();
    this.sessionUnlock = this.sw.unlock;
    this.chestOffered = false;
    this.showHome();
  }

  /** Test helper: pretend a day has passed since the last chest (the chest is ready again, the streak goes on). */
  chestNextDay() {
    const d = this.save.data;
    if (d.chestDay >= 0) d.chestDay = dayNumber() - 1;
    void this.save.save();
    if (this.screen === "home") {
      this.chestOffered = false;
      this.showHome();
    }
  }
}
