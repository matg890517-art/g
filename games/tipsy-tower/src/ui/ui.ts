/*
 * ui.ts — the HTML overlay: title, level select, HUD, d-pad, tip, toast and popups.
 * It only shows things and reports taps; the game (game.ts) decides what happens.
 */
import { ICONS } from "./icons";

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
  closeCoins(): void;
}

const h = (html: string) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const stars = (n: number, cls = "") => [0, 1, 2].map((i) => (i < n ? ICONS.star : ICONS.starEmpty).replace("<svg", `<svg class="${cls}" style="animation-delay:${0.15 + i * 0.18}s"`)).join("");

export class UI {
  root: HTMLElement;
  private q = <T extends HTMLElement = HTMLElement>(sel: string) => this.root.querySelector(sel) as T;
  private toastTimer = 0;

  constructor(private on: UIHandlers) {
    this.root = h(`<div class="layer" id="ui">
      <div class="screen" id="title">
        <h1><span>Tipsy</span><span>Tower</span></h1>
        <p>Tip the tower. Stand it in the glowing hole.</p>
        <button class="btn primary big" data-a="play">${ICONS.play}<span>Play</span></button>
        <div class="row">
          <button class="btn" data-a="levels">${ICONS.levels}<span class="label">Levels</span></button>
          <button class="btn icon" data-a="sound" aria-label="Sound"></button>
        </div>
      </div>
      <div class="screen hidden" id="levels">
        <header><button class="btn icon" data-a="home" aria-label="Back">${ICONS.home}</button><h2>Levels</h2><div class="pill" id="lv-coins"></div></header>
        <div id="level-grid"></div>
      </div>
      <div class="hidden" id="hud">
        <div id="hud-top">
          <button class="btn icon" data-a="pause" aria-label="Pause">${ICONS.pause}</button>
          <div class="pill" id="lvl-name"></div>
          <div class="pill" id="moves"></div>
          <div class="pill" id="coins"></div>
        </div>
        <div id="tip" class="hidden"></div>
        <div id="hud-bottom">
          <div id="actions">
            <button class="btn" data-a="undo">${ICONS.undo}<span class="label">Undo</span></button>
            <button class="btn" data-a="restart">${ICONS.restart}<span class="label">Restart</span></button>
            <button class="btn" data-a="hint">${ICONS.hint}<span class="label">Hint</span><span id="hint-price"></span></button>
            <button class="btn hidden" data-a="swap">${ICONS.swap}<span class="label">Swap</span></button>
            <button class="btn hidden" data-a="skip">${ICONS.skip}<span class="label">Skip</span></button>
          </div>
          <div id="dpad">
            ${(["U", "L", "D", "R"] as const).map((d) => `<button class="btn" data-d="${d}" aria-label="${d}">${ICONS.arrow}</button>`).join("")}
          </div>
        </div>
      </div>
      <div id="toast"></div>
      <div class="modal hidden" id="pause-pop"><div class="card">
        <h2>Paused</h2>
        <button class="btn primary big" data-a="resume">${ICONS.play}<span>Resume</span></button>
        <div class="row">
          <button class="btn" data-a="restart-p">${ICONS.restart}<span>Restart</span></button>
          <button class="btn" data-a="levels-g">${ICONS.levels}<span>Levels</span></button>
          <button class="btn icon" data-a="sound" aria-label="Sound"></button>
        </div>
      </div></div>
      <div class="modal hidden" id="win-pop"><div class="card">
        <h2 id="win-title">Level clear!</h2>
        <div class="stars-big" id="win-stars"></div>
        <p id="win-moves"></p>
        <div class="coins-line" id="win-coins"></div>
        <div class="row">
          <button class="btn" data-a="levels-g">${ICONS.levels}<span class="label">Levels</span></button>
          <button class="btn" data-a="replay">${ICONS.restart}<span class="label">Replay</span></button>
          <button class="btn primary" data-a="next" id="next-btn"><span>Next</span>${ICONS.next}</button>
        </div>
      </div></div>
      <div class="modal hidden" id="coins-pop"><div class="card">
        <h2>Need more Coins</h2>
        <p id="coins-msg"></p>
        <div id="packs" style="display:flex;flex-direction:column;gap:10px;width:100%"></div>
        <button class="btn" data-a="close-coins">${ICONS.close}<span>Close</span></button>
      </div></div>
    </div>`);
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
      if (!b) return;
      const a = b.dataset.a, d = b.dataset.d as any, lvl = b.dataset.level, pack = b.dataset.pack;
      if (d) return; // d-pad uses pointerdown for speed
      if (lvl) { this.on.pickLevel(Number(lvl)); return; }
      if (pack) { this.on.buy(pack); return; }
      const map: Record<string, () => void> = {
        play: this.on.play, levels: this.on.openLevels, home: this.on.backToTitle, pause: this.on.pause, resume: this.on.resume,
        undo: this.on.undo, restart: this.on.restart, "restart-p": this.on.restart, hint: this.on.hint, swap: this.on.swap, skip: this.on.skip,
        sound: this.on.toggleSound, next: this.on.next, replay: this.on.replay, "levels-g": this.on.levelsFromGame, "close-coins": this.on.closeCoins,
      };
      map[a ?? ""]?.();
    });
    this.root.querySelectorAll<HTMLButtonElement>("#dpad button").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); this.on.dir(b.dataset.d as any); }));
    document.body.appendChild(this.root);
  }

  // ---------- screens ----------
  show(screen: "title" | "levels" | "game" | "editor") {
    this.q("#title").classList.toggle("hidden", screen !== "title");
    this.q("#levels").classList.toggle("hidden", screen !== "levels");
    this.q("#hud").classList.toggle("hidden", screen !== "game");
    this.popup(null);
  }
  popup(which: "pause" | "win" | "coins" | null) {
    for (const p of ["pause", "win", "coins"]) this.q(`#${p}-pop`).classList.toggle("hidden", p !== which);
  }
  get popupOpen() { return ["pause", "win", "coins"].some((p) => !this.q(`#${p}-pop`).classList.contains("hidden")); }

  setSound(on: boolean) { this.root.querySelectorAll('[data-a="sound"]').forEach((b) => (b.innerHTML = on ? ICONS.soundOn : ICONS.soundOff)); }
  setCoins(n: number) { const html = `${ICONS.coin}<span>${n.toLocaleString("en-US")}</span>`; this.q("#coins").innerHTML = html; this.q("#lv-coins").innerHTML = html; }

  levelGrid(items: { n: number; name: string; open: boolean; stars: number; current: boolean }[]) {
    this.q("#level-grid").innerHTML = items.map((it) => it.open
      ? `<button class="lvl${it.current ? " current" : ""}" data-level="${it.n}">${it.n}<span class="stars">${stars(it.stars)}</span><small>${it.name}</small></button>`
      : `<button class="lvl locked" disabled>${ICONS.lock}<small>${it.n}</small></button>`).join("");
  }

  // ---------- HUD ----------
  setLevel(n: number | string, name: string) { this.q("#lvl-name").innerHTML = `${n} <small>· ${name}</small>`; }
  setMoves(moves: number, best: number) { this.q("#moves").innerHTML = `<b>${moves}</b><span>moves</span><span class="bst">· best ${best}</span>`; }
  setHintPrice(price: number) { this.q("#hint-price").innerHTML = price ? `<span class="price">${ICONS.coin}${price}</span>` : `<span class="free">free</span>`; }
  setSplit(on: boolean) { this.q('[data-a="swap"]').classList.toggle("hidden", !on); }
  setSkip(on: boolean) { this.q('[data-a="skip"]').classList.toggle("hidden", !on); }
  setUndo(on: boolean) { (this.q('[data-a="undo"]') as HTMLButtonElement).disabled = !on; }
  setDpad(on: boolean) { document.body.classList.toggle("no-dpad", !on); }
  tip(text: string | null) { const t = this.q("#tip"); t.classList.toggle("hidden", !text); if (text) t.textContent = text; }
  toast(text: string, ms = 1100) {
    const t = this.q("#toast"); t.textContent = text; t.classList.add("show");
    clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => t.classList.remove("show"), ms);
  }
  /** While a level from the ?edit editor is played, the "Levels" buttons go back to the editor. */
  setTestPlay(on: boolean) {
    this.root.querySelectorAll('[data-a="levels-g"] span').forEach((s) => (s.textContent = on ? "Editor" : "Levels"));
  }
  testBadge() { if (!document.getElementById("test-badge")) this.root.appendChild(h(`<div id="test-badge">TEST</div>`)); }

  /** HUD heights in px, so the 3D view can frame the board between them. */
  insets() {
    const hud = this.q("#hud");
    if (hud.classList.contains("hidden")) return { top: 0, bottom: 0, left: 0, right: 0 };
    const top = this.q("#hud-top").getBoundingClientRect().bottom + 8;
    const bottomEl = this.q("#hud-bottom").getBoundingClientRect();
    const portrait = innerHeight > innerWidth;
    if (portrait) return { top, bottom: innerHeight - bottomEl.top + 8, left: 0, right: 0 };
    // landscape: actions bottom-left, d-pad bottom-right: keep the bottom strip as tall as the taller one
    const tip = this.q("#tip");
    const tipH = tip.classList.contains("hidden") ? 0 : tip.getBoundingClientRect().height + 6;
    return { top: top + tipH, bottom: innerHeight - bottomEl.top + 6, left: 0, right: 0 };
  }

  // ---------- popups ----------
  win(o: { stars: number; moves: number; best: number; coins: number; last: boolean; newBest: boolean; title?: string }) {
    this.q("#win-title").textContent = o.title ?? (o.last ? "Summit reached!" : o.stars === 3 ? "Perfect!" : "Level clear!");
    this.q("#win-stars").innerHTML = stars(o.stars, "pop");
    this.q("#win-moves").textContent = `${o.moves} moves · best ${o.best}${o.newBest ? " · new record!" : ""}`;
    this.q("#win-coins").innerHTML = o.coins ? `+${o.coins} ${ICONS.coin}` : "";
    this.q("#next-btn").classList.toggle("hidden", o.last);
    this.popup("win");
  }
  coins(msg: string, packs: { id: string; title: string; coins: number }[]) {
    this.q("#coins-msg").textContent = msg;
    this.q("#packs").innerHTML = packs.length
      ? packs.map((p) => `<button class="btn pack" data-pack="${p.id}"><span>${p.title}</span><span class="price">${ICONS.coin}${p.coins.toLocaleString("en-US")}</span></button>`).join("")
      : "";
    this.popup("coins");
  }
}
