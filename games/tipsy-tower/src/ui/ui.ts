/*
 * ui.ts — the HTML overlay: title, level select (worlds of 20 levels, one page each), HUD,
 * d-pad, tip, toast and popups, laid out after the owner's screen mock-ups (art/*.png) and
 * dressed with the UI kit sprites. It only shows things and reports taps; the game (game.ts)
 * decides what happens.
 */
import { ICONS } from "./icons";
import { SPR, img } from "./sprites";

export interface UIHandlers {
  play(): void;
  openLevels(): void;
  pickLevel(n: number): void;
  backToTitle(): void;
  pause(): void;
  resume(): void;
  undo(): void;
  restart(): void;
  hint(): void;
  swap(): void;
  skip(): void;
  dir(d: "U" | "D" | "L" | "R"): void;
  toggleSound(): void;
  next(): void;
  replay(): void;
  levelsFromGame(): void;
  buy(id: string): void;
  adHint(): void;
  coinAd(): void;
  login(): void;
  closeCoins(): void;
  shop(): void;
  settings(on: boolean): void;
}

export interface LevelItem { n: number; name: string; open: boolean; stars: number; current: boolean }
export interface WorldInfo { name: string; from: number; to: number }

type Popup = "pause" | "win" | "coins" | "settings";
const POPUPS: Popup[] = ["pause", "win", "coins", "settings"];

const h = (html: string) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const starRow = (n: number, cls = "") => [0, 1, 2].map((i) => img(SPR.star, `${cls} ${i < n ? "" : "off"}`.trim()).replace("<img", `<img style="animation-delay:${0.15 + i * 0.18}s"`)).join("");
const coinBar = () => `<div class="coinbar">${img(SPR.coin, "coin-ic")}<span class="coin-n">0</span><button class="plus" data-a="shop" aria-label="Get Coins">${img(SPR.plus)}</button></div>`;
const laurel = (flip: boolean) => `<svg class="laurel${flip ? " r" : ""}" viewBox="0 0 12 28" aria-hidden="true"><path d="M9 27C3 22 2 12 7 3" fill="none" stroke="#3f8f2f" stroke-width="1.6" stroke-linecap="round"/>${[5, 10, 15, 20].map((y, i) => `<ellipse cx="${i % 2 ? 9.5 : 3.6}" cy="${y}" rx="2.6" ry="4.2" transform="rotate(${i % 2 ? 35 : -35} ${i % 2 ? 9.5 : 3.6} ${y})" fill="#7cc84a" stroke="#3f8f2f" stroke-width=".8"/>`).join("")}</svg>`;

export class UI {
  root: HTMLElement;
  private q = <T extends HTMLElement = HTMLElement>(sel: string) => this.root.querySelector(sel) as T;
  private toastTimer = 0;
  private levelItems: LevelItem[] = [];
  private worlds: WorldInfo[] = [];
  page = 0;

  constructor(private on: UIHandlers) {
    this.root = h(`<div class="layer" id="ui">
      <div class="screen" id="title">
        <div class="topbar"><span></span>${coinBar()}</div>
        <div class="title-main">
          ${img(SPR.tower, "hero")}
          <div class="logo frame-big">
            <h1><span>Tipsy</span><span>Tower</span></h1>
            <p>Tip the tower. Stand it in the glowing hole.</p>
          </div>
        </div>
        <button class="btn red big" data-a="play">${ICONS.play}<span>Play</span></button>
        <div class="row">
          <button class="btn tile" data-a="levels">${img(SPR.temple)}<span class="label">Levels</span></button>
          <button class="btn tile" data-a="shop">${img(SPR.coin)}<span class="label">Shop</span></button>
          <button class="btn tile" data-a="settings">${ICONS.gear}<span class="label">Settings</span></button>
        </div>
      </div>
      <div class="screen hidden" id="levels">
        <div class="topbar">
          <button class="ibtn" data-a="home" aria-label="Back">${img(SPR.btnBack)}</button>
          <div class="bar title-bar">${img(SPR.temple, "ic")}<span>Level Select</span></div>
          <span class="grow"></span>
          ${coinBar()}
        </div>
        <div class="bar world-bar">
          <span class="wname">✦ <span id="world-name"></span> ✦</span>
          <span class="sep"></span>
          ${img(SPR.star, "ic")}<span id="world-stars"></span>
          <span class="prog"><i id="world-prog"></i></span>
        </div>
        <div class="lv-body">
          <button class="arrow" data-a="page-prev" aria-label="Previous world">${img(SPR.arrowLeft)}</button>
          <div id="level-grid"></div>
          <button class="arrow" data-a="page-next" aria-label="Next world">${img(SPR.arrowRight)}</button>
        </div>
        <div class="pager">${img(SPR.divider, "div l")}<div id="dots"></div>${img(SPR.divider, "div")}</div>
      </div>
      <div class="hidden" id="hud">
        <div id="hud-top">
          <button class="ibtn" data-a="pause" aria-label="Pause">${img(SPR.btnPause)}</button>
          <div class="bar" id="lvl-name"></div>
          <div class="bar" id="moves"></div>
          ${coinBar()}
        </div>
        <div id="tip" class="hidden"></div>
        <div id="hud-bottom">
          <div id="actions">
            <button class="btn tile" data-a="undo">${ICONS.undo}<span class="label">Undo</span></button>
            <button class="btn tile" data-a="restart">${ICONS.restart}<span class="label">Restart</span></button>
            <button class="btn tile red" data-a="hint">${ICONS.hint}<span class="label">Hint</span><span id="hint-price"></span></button>
            <button class="btn tile hidden" data-a="swap">${ICONS.swap}<span class="label">Swap</span></button>
            <button class="btn tile hidden" data-a="skip">${ICONS.skip}<span class="label">Skip</span></button>
          </div>
          <div id="dpad">
            ${(["U", "L", "R", "D"] as const).map((d) => `<button data-d="${d}" aria-label="${{ U: "Up", D: "Down", L: "Left", R: "Right" }[d]}">${img({ U: SPR.arrowUp, D: SPR.arrowDown, L: SPR.arrowLeft, R: SPR.arrowRight }[d])}</button>`).join("")}
          </div>
        </div>
      </div>
      <div id="toast"></div>
      <div class="modal hidden" id="pause-pop"><div class="pop">
        <div class="frame-small"><h2>Paused</h2><p>Take a breather. The tower will wait.</p></div>
        <div class="row foot">
          <button class="btn red" data-a="resume">${ICONS.play}<span>Resume</span></button>
          <button class="btn" data-a="restart-p">${ICONS.restart}<span>Restart</span></button>
          <button class="btn" data-a="levels-g">${img(SPR.temple, "ic")}<span>Levels</span></button>
          <button class="btn sq" data-a="sound" aria-label="Sound"></button>
        </div>
      </div></div>
      <div class="modal hidden" id="win-pop"><div class="pop">
        <div class="win-stars" id="win-stars"></div>
        <div class="frame-big win-frame">
          <div class="ribbon"><span id="win-title">Level clear!</span></div>
          <p id="win-moves"></p>
          <div class="coins-line" id="win-coins"></div>
        </div>
        <div class="row foot">
          <button class="btn" data-a="levels-g">${img(SPR.temple, "ic")}<span class="label">Levels</span></button>
          <button class="btn" data-a="replay">${ICONS.restart}<span class="label">Replay</span></button>
          <button class="btn red" data-a="next" id="next-btn">${ICONS.play}<span>Next</span></button>
        </div>
      </div></div>
      <div class="modal hidden" id="coins-pop"><div class="pop">
        <div class="frame-small">
          <h2 id="coins-title">Shop</h2>
          <div class="coins-body">
            <p id="coins-msg"></p>
            <div class="offers">
              <div class="offer hidden" id="offer-hint">
                <button class="btn red" data-a="watch-hint">${ICONS.hint}<span>Watch an ad: free hint</span></button>
                <p class="reward-note hidden" id="reward-note"></p>
              </div>
              <div class="offer hidden" id="offer-coins">
                <button class="btn" data-a="watch-coins">${img(SPR.coin)}<span></span></button>
                <p class="reward-note"></p>
              </div>
            </div>
            <div class="login-ask hidden" id="login-ask">
              <p class="login-line">Log in to use Coins</p>
              <button class="btn red" data-a="login"><span>Log in</span></button>
              <p class="reward-note hidden"></p>
            </div>
            <div id="packs"></div>
          </div>
        </div>
        <div class="row foot"><button class="btn" data-a="close-coins">${ICONS.close}<span>Close</span></button></div>
      </div></div>
      <div class="modal hidden" id="settings-pop"><div class="pop">
        <div class="frame-small"><h2>Settings</h2>
          <button class="btn sound-row" data-a="sound"></button>
        </div>
        <div class="row foot"><button class="btn" data-a="close-settings">${ICONS.close}<span>Close</span></button></div>
      </div></div>
    </div>`);
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
      if (!b) return;
      const a = b.dataset.a, d = b.dataset.d, lvl = b.dataset.level, pack = b.dataset.pack, page = b.dataset.page;
      if (d) return; // d-pad uses pointerdown for speed
      if (lvl) { this.on.pickLevel(Number(lvl)); return; }
      if (pack) { this.on.buy(pack); return; }
      if (page) { this.setPage(Number(page)); return; }
      const map: Record<string, () => void> = {
        play: this.on.play, levels: this.on.openLevels, home: this.on.backToTitle, pause: this.on.pause, resume: this.on.resume,
        undo: this.on.undo, restart: this.on.restart, "restart-p": this.on.restart, hint: this.on.hint, swap: this.on.swap, skip: this.on.skip,
        sound: this.on.toggleSound, next: this.on.next, replay: this.on.replay, "levels-g": this.on.levelsFromGame, "close-coins": this.on.closeCoins, "watch-hint": this.on.adHint, "watch-coins": this.on.coinAd, login: this.on.login,
        shop: this.on.shop, settings: () => this.on.settings(true), "close-settings": () => this.on.settings(false),
        "page-prev": () => this.setPage(this.page - 1), "page-next": () => this.setPage(this.page + 1),
      };
      map[a ?? ""]?.();
    });
    this.root.querySelectorAll<HTMLButtonElement>("#dpad button").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); this.on.dir(b.dataset.d as "U" | "D" | "L" | "R"); }));
    document.body.appendChild(this.root);
  }

  // ---------- screens ----------
  show(screen: "title" | "levels" | "game" | "editor") {
    this.q("#title").classList.toggle("hidden", screen !== "title");
    this.q("#levels").classList.toggle("hidden", screen !== "levels");
    this.q("#hud").classList.toggle("hidden", screen !== "game");
    this.popup(null);
  }
  popup(which: Popup | null) {
    for (const p of POPUPS) this.q(`#${p}-pop`).classList.toggle("hidden", p !== which);
  }
  get popupOpen() { return POPUPS.some((p) => !this.q(`#${p}-pop`).classList.contains("hidden")); }
  isOpen(which: Popup) { return !this.q(`#${which}-pop`).classList.contains("hidden"); }

  setSound(on: boolean) {
    this.root.querySelectorAll('[data-a="sound"]').forEach((b) => (b.innerHTML = b.classList.contains("sound-row") ? `${on ? ICONS.soundOn : ICONS.soundOff}<span>Sound: ${on ? "on" : "off"}</span>` : on ? ICONS.soundOn : ICONS.soundOff));
  }
  setCoins(n: number) { this.root.querySelectorAll(".coin-n").forEach((s) => (s.textContent = n.toLocaleString("en-US"))); }

  // ---------- level select ----------
  /** Shows the levels one world (page) at a time; opens on the page of the current level. */
  levelGrid(items: LevelItem[], worlds: WorldInfo[]) {
    this.levelItems = items; this.worlds = worlds;
    const cur = items.find((i) => i.current)?.n ?? 1;
    this.setPage(Math.max(0, worlds.findIndex((w) => cur >= w.from && cur <= w.to)));
  }
  setPage(p: number) {
    if (!this.worlds.length) return;
    this.page = Math.max(0, Math.min(this.worlds.length - 1, p));
    const w = this.worlds[this.page];
    const items = this.levelItems.filter((i) => i.n >= w.from && i.n <= w.to);
    const got = items.reduce((s, i) => s + i.stars, 0), max = items.length * 3;
    this.q("#world-name").textContent = `World ${this.page + 1} · ${w.name}`;
    this.q("#world-stars").textContent = `${got} / ${max}`;
    this.q("#world-prog").style.width = `${max ? (100 * got) / max : 0}%`;
    this.q("#level-grid").innerHTML = items.map((it) => it.open
      ? `<button class="lvl${it.current ? " current" : ""}" data-level="${it.n}" title="${it.name}">${laurel(false)}${laurel(true)}<span class="num">${it.n}</span><span class="plate">${starRow(it.stars)}</span></button>`
      : `<button class="lvl locked" disabled aria-label="Level ${it.n} locked">${ICONS.lock}<span class="num">${it.n}</span></button>`).join("");
    this.q("#dots").innerHTML = this.worlds.map((_, i) => `<button class="dot" data-page="${i}" aria-label="World ${i + 1}">${img(i === this.page ? SPR.dotGold : SPR.dotTeal)}</button>`).join("");
    (this.q('[data-a="page-prev"]') as HTMLButtonElement).disabled = this.page === 0;
    (this.q('[data-a="page-next"]') as HTMLButtonElement).disabled = this.page === this.worlds.length - 1;
  }

  // ---------- HUD ----------
  setLevel(n: number | string, name: string) { this.q("#lvl-name").innerHTML = `${img(SPR.temple, "ic")}<span>Level ${n}</span><small>· ${name}</small>`; }
  setMoves(moves: number, best: number) { this.q("#moves").innerHTML = `<b>${moves}</b><span>Moves</span><span class="bst">· Best <b>${best}</b></span>`; }
  setHintPrice(price: number) { this.q("#hint-price").innerHTML = price ? `<span class="price">${img(SPR.coin)}${price}</span>` : `<span class="free">Free</span>`; }
  setSplit(on: boolean) { this.q('[data-a="swap"]').classList.toggle("hidden", !on); }
  setSkip(on: boolean) { this.q('[data-a="skip"]').classList.toggle("hidden", !on); }
  setUndo(on: boolean) { (this.q('[data-a="undo"]') as HTMLButtonElement).disabled = !on; }
  setDpad(on: boolean) { document.body.classList.toggle("no-dpad", !on); }
  tip(text: string | null) {
    const t = this.q("#tip");
    t.classList.toggle("hidden", !text);
    if (!text) return;
    t.textContent = text;
  }
  toast(text: string, ms = 1100) {
    const t = this.q("#toast"); t.textContent = text; t.classList.add("show");
    clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => t.classList.remove("show"), ms);
  }
  /** While a level from the ?edit editor is played, the "Levels" buttons go back to the editor. */
  setTestPlay(on: boolean) {
    this.root.querySelectorAll('[data-a="levels-g"] span').forEach((s) => (s.textContent = on ? "Editor" : "Levels"));
  }
  /**
   * The ad button: "off" hidden, "ready" to press, "wait" while DareHop plays it, a short note why no hint came,
   * or greyed with "Next ad in m:ss" while the wait between reward ads runs (now 0).
   */
  setAdHint(state: "off" | "ready" | "wait" | { note: string } | { wait: string }) {
    const b = this.q('[data-a="watch-hint"]') as HTMLButtonElement, note = this.q("#reward-note");
    this.q("#offer-hint").classList.toggle("hidden", state === "off");
    const waiting = typeof state === "object" && "wait" in state;
    b.disabled = state === "wait" || waiting;
    b.querySelector("span")!.textContent = waiting ? state.wait : "Watch an ad: free hint";
    const text = typeof state === "object" && "note" in state ? state.note : "";
    note.textContent = text;
    note.classList.toggle("hidden", !text);
  }
  /** The Coin ad button: null hides it; greyed while it counts down or is used up for today. */
  setCoinAd(o: { ready: boolean; label: string; note: string } | null) {
    this.q("#offer-coins").classList.toggle("hidden", !o);
    if (!o) return;
    (this.q("#offer-coins button") as HTMLButtonElement).disabled = !o.ready;
    this.q("#offer-coins button span").textContent = o.label;
    this.q("#offer-coins .reward-note").textContent = o.note;
  }
  /**
   * Guests: "Log in to use Coins" and a Log in button in place of the Coin packs; null hides it (packs show).
   * `note` is a line under the button ("" for none).
   */
  setLoginAsk(note: string | null) {
    this.q("#login-ask").classList.toggle("hidden", note === null);
    this.q("#packs").classList.toggle("hidden", note !== null);
    const n = this.q("#login-ask .reward-note");
    n.textContent = note ?? "";
    n.classList.toggle("hidden", !note);
  }
  /** While DareHop has the game paused, nothing takes taps. */
  setFrozen(on: boolean) { this.root.inert = on; }
  /** While an ad or the login window loads or shows over the Coins popup, the popup takes no taps. */
  setCoinsBusy(on: boolean) { this.q("#coins-pop").inert = on; }
  testBadge() { if (!document.getElementById("test-badge")) this.root.appendChild(h(`<div id="test-badge">TEST</div>`)); }

  /** HUD heights in px, so the 3D view can frame the board between them. */
  insets() {
    const hud = this.q("#hud");
    if (hud.classList.contains("hidden")) return { top: 0, bottom: 0, left: 0, right: 0 };
    const top = this.q("#hud-top").getBoundingClientRect().bottom + 8;
    const bottomEl = this.q("#hud-bottom").getBoundingClientRect();
    const tip = this.q("#tip");
    const tipH = tip.classList.contains("hidden") ? 0 : tip.getBoundingClientRect().height + 6;
    return { top: top + tipH, bottom: innerHeight - bottomEl.top + 6, left: 0, right: 0 };
  }

  // ---------- popups ----------
  win(o: { stars: number; moves: number; best: number; coins: number; last: boolean; newBest: boolean; title?: string }) {
    this.q("#win-title").textContent = o.title ?? (o.last ? "Summit reached!" : o.stars === 3 ? "Perfect!" : "Level clear!");
    this.q("#win-stars").innerHTML = starRow(o.stars, "pop");
    this.q("#win-moves").innerHTML = `<b>${o.moves}</b> moves · best <b>${o.best}</b>${o.newBest ? " · new record!" : ""}`;
    this.q("#win-coins").innerHTML = o.coins ? `+${o.coins} ${img(SPR.coin)}` : "";
    this.q("#next-btn").classList.toggle("hidden", o.last);
    this.popup("win");
  }
  /** `adHint`: also offer "Watch an ad: free hint" (only when DareHop shows ads). */
  coins(title: string, msg: string, packs: { id: string; title: string; coins: number }[], adHint = false) {
    this.q("#coins-title").textContent = title;
    this.setAdHint(adHint ? "ready" : "off");
    this.q("#coins-msg").textContent = msg;
    this.q("#packs").innerHTML = packs.map((p) => `<button class="btn gold pack" data-pack="${p.id}"><span>${p.title}</span><span class="price">${img(SPR.coin)}${p.coins.toLocaleString("en-US")}</span></button>`).join("");
    this.popup("coins");
  }
}
