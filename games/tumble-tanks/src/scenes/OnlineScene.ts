/**
 * Play together: practice against computer tanks (works everywhere), and online rooms on DareHop:
 * quick match, make a room (code + invite link), join by code. In a room: who is here with which tank,
 * the host's choices (duel or co-op, arena or level, computer tanks in free places) and Start.
 */
import Phaser from "phaser";
import { ARENAS, arenaOf } from "../data/arenas";
import { LEVELS } from "../data/levels";
import { PLAYER_TANKS } from "../data/tanks";
import { store } from "../game/app";
import { myTank, onlineBlocked, roomOrNull, theRoom, type Versus } from "../game/online";
import { MAX_PLAYERS, roomError, type MatchSetup, type Room } from "../net/rooms";
import { platform } from "../platform/platform";
import { randomSeed } from "../shared/rng";
import { sfx } from "../audio/sfx";
import { button, C, text, uiScale } from "../ui/kit";
import { dpr } from "../ui/dpr";
import type { HeroOpt } from "../core/battle";

const CPU = ["Rusty", "Bolt", "Pepper"];
const tankName = (id: string): string => PLAYER_TANKS.find((t) => t.id === id)?.name ?? "Rookie";

export class OnlineScene extends Phaser.Scene {
  private note = "";
  private good = false;
  private busy = false;
  private codeInput: HTMLInputElement | null = null;
  private usedInvite = false;

  constructor() {
    super("online");
  }

  init(data: { note?: string }): void {
    this.note = data?.note ?? "";
    this.good = false;
    this.busy = false;
  }

  create(): void {
    platform.gameplayStop();
    const blocked = onlineBlocked();
    const room = blocked ? null : theRoom();
    if (room) {
      room.onChange = () => this.scene.isActive() && this.build();
      room.onGo = (m) => this.begin(m, room.me, true);
      room.onLeft = () => undefined;
      room.onClosed = (why) => {
        this.note = why;
        this.good = false;
      };
      // back from a battle: the room is open for joining again, and everyone hears my tank (it may have changed)
      if (room.data) {
        room.setJoinable(true);
        room.hello();
      } else if (room.invite && !this.usedInvite) {
        this.usedInvite = true;
        void this.call(() => room.join(room.invite!));
      }
    }
    this.input.keyboard?.on("keydown-ESC", () => this.back());
    this.build();
    this.scale.on("resize", this.build, this);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.build, this);
      this.dropInput();
    });
  }

  private back(): void {
    this.scene.start("map");
  }

  private begin(setup: MatchSetup, me: string, online: boolean): void {
    const versus: Versus = { setup, me, online };
    this.scene.start("battle", { versus });
  }

  private practice(mode: "duel" | "coop", tanks: number): void {
    const seed = randomSeed();
    const heroes: HeroOpt[] = [{ id: "me", name: "You", tank: myTank() }];
    const ids = PLAYER_TANKS.map((t) => t.id);
    for (let i = 1; i < tanks; i++) heroes.push({ id: "cpu:" + i, name: CPU[(i - 1) % CPU.length], tank: ids[(seed + i) % ids.length], bot: true });
    const level = mode === "duel" ? ARENAS[seed % ARENAS.length].n : Math.max(1, store.data.unlocked);
    this.begin({ mode, level, fill: true, seed, heroes, n: 0 }, "me", false);
  }

  /** Runs a room call; shows a kind sentence when it fails. */
  private async call(fn: () => Promise<unknown>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.note = "";
    this.build();
    try {
      await fn();
    } catch (e) {
      this.note = roomError(e);
      this.good = false;
    }
    this.busy = false;
    if (this.scene.isActive()) this.build();
  }

  private dropInput(): void {
    this.codeInput?.remove();
    this.codeInput = null;
  }

  private build(): void {
    this.tweens.killAll();
    this.children.removeAll(true);
    const W = this.scale.width;
    const H = this.scale.height;
    const sc = uiScale(this);
    const g = this.add.graphics();
    g.fillGradientStyle(0x3a6fc4, 0x3a6fc4, 0x8fd0f0, 0x8fd0f0, 1, 1, 1, 1).fillRect(0, 0, W, H);
    g.fillStyle(0x6bc04a, 1).fillRect(0, H * 0.9, W, H * 0.1);
    g.fillStyle(0x58a83c, 1).fillEllipse(W * 0.25, H * 0.92, W * 0.7, H * 0.12).fillEllipse(W * 0.8, H * 0.93, W * 0.6, H * 0.1);
    const room = roomOrNull();
    if (room?.data) this.buildRoom(room, W, H, sc);
    else this.buildMenu(W, H, sc);
  }

  // ───────────────────────────── no room: practice and the ways into a room

  private buildMenu(W: number, H: number, sc: number): void {
    const portrait = H > W;
    const blocked = onlineBlocked();
    text(this, W / 2, 46 * sc, "Play together", { size: Math.round(44 * sc) });
    const colL = portrait ? W / 2 : W * 0.28;
    const colR = portrait ? W / 2 : W * 0.72;
    let y = (portrait ? 110 : 130) * sc;
    const step = (portrait ? 66 : 76) * sc;
    const bh = portrait ? 58 : 66;
    // practice
    text(this, colL, y, "Practice (computer tanks)", { size: Math.round(24 * sc), color: "#ffe066" });
    button(this, colL, y + step, { w: 320, h: bh, label: "Duel 1 against 1", color: C.orange, size: 24 }, () => this.practice("duel", 2)).setScale(sc);
    button(this, colL, y + step * 2, { w: 320, h: bh, label: "Duel 2 against 2", color: C.orange, size: 24 }, () => this.practice("duel", 4)).setScale(sc);
    button(this, colL, y + step * 3, { w: 320, h: bh, label: "Co-op with a partner", color: C.orange, size: 24 }, () => this.practice("coop", 2)).setScale(sc);
    // online
    if (portrait) y += step * 4 + 12 * sc;
    text(this, colR, y, "Online (2–4 players)", { size: Math.round(24 * sc), color: "#ffe066" });
    const off = !!blocked || this.busy;
    button(this, colR, y + step, { w: 320, h: bh, label: "Quick match", icon: "▶", disabled: off, size: 24 }, () => void this.call(() => theRoom().quick())).setScale(sc);
    button(this, colR, y + step * 2, { w: 320, h: bh, label: "Make a room", color: C.blue, disabled: off, size: 24 }, () => void this.call(() => theRoom().create())).setScale(sc);
    const jy = y + step * 3;
    button(this, colR + 96 * sc, jy, { w: 128, h: bh, label: "Join", color: C.blue, disabled: off, size: 24 }, () => {
      const code = (this.codeInput?.value ?? "").trim();
      if (code.length !== 6) {
        this.note = "A room code has 6 letters.";
        this.good = false;
        this.build();
      } else void this.call(() => theRoom().join(code));
    }).setScale(sc);
    if (!blocked) this.placeInput(colR - 70 * sc, jy, 176 * sc, bh * sc * 0.86, sc);
    else this.dropInput();
    const msg = blocked ? `${blocked} Practice works everywhere.` : this.note;
    if (msg) text(this, colR, jy + step * 0.82, msg, { size: Math.round(19 * sc), color: blocked || this.good ? "#ffffff" : "#ffd0c8", wrap: Math.min(W * 0.9, 420 * sc) });
    button(this, portrait ? W / 2 : 110 * sc, H - 46 * sc, { w: 170, h: 58, label: "Map", color: C.grey, size: 22 }, () => this.back()).setScale(sc);
  }

  /** The room code box: a real text field over the canvas (the keyboard opens on phones). */
  private placeInput(cx: number, cy: number, w: number, h: number, sc: number): void {
    let el = this.codeInput;
    if (!el) {
      el = this.codeInput = document.createElement("input");
      el.maxLength = 6;
      el.placeholder = "CODE";
      el.autocomplete = "off";
      el.spellcheck = false;
      el.setAttribute("aria-label", "Room code");
      el.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter" && el!.value.trim().length === 6) void this.call(() => theRoom().join(el!.value));
      });
      document.body.appendChild(el);
    }
    // the scene works in real pixels; the page in CSS pixels
    const d = dpr();
    const r = this.game.canvas.getBoundingClientRect();
    el.style.cssText = `position:fixed;left:${r.left + (cx - w / 2) / d}px;top:${r.top + (cy - h / 2) / d}px;width:${w / d}px;height:${h / d}px;box-sizing:border-box;border:4px solid #1a2240;border-radius:${(14 * sc) / d}px;background:#fdf8ec;color:#1a2240;font:800 ${Math.round((24 * sc) / d)}px 'Baloo 2',sans-serif;text-align:center;letter-spacing:.14em;text-transform:uppercase;outline:none;z-index:5`;
  }

  // ───────────────────────────── in a room

  private buildRoom(room: Room, W: number, H: number, sc: number): void {
    this.dropInput();
    const r = room.data!;
    const host = room.isHost;
    const portrait = H > W;
    const seat = room.seat;
    text(this, W / 2, 34 * sc, "Room code", { size: Math.round(20 * sc) });
    text(this, W / 2, 74 * sc, r.code.split("").join(" "), { size: Math.round(46 * sc), color: "#ffe066" });
    if (room.connection === "reconnecting") text(this, W / 2, 108 * sc, "Reconnecting…", { size: Math.round(20 * sc), color: "#ffd0c8" });

    // who is here
    const colL = portrait ? W / 2 : W * 0.27;
    const colR = portrait ? W / 2 : W * 0.72;
    let y = 136 * sc;
    const row = 44 * sc;
    const g = this.add.graphics();
    const lw = Math.min(W * 0.9, 400 * sc);
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const m = r.members[i];
      const ry = y + i * row;
      g.fillStyle(0x1a2240, m ? 0.55 : 0.25).fillRoundedRect(colL - lw / 2, ry - row * 0.42, lw, row * 0.84, 10 * sc);
      if (!m) {
        const cpu = seat.mode === "duel" && seat.fill && i < (r.members.length <= 2 ? 2 : 4);
        text(this, colL, ry, cpu ? "Computer tank" : "Free place", { size: Math.round(19 * sc), color: "#c9d6f0", stroke: 0 });
        continue;
      }
      const side = seat.mode === "duel" ? (i % 2 ? "  ·  right team" : "  ·  left team") : "";
      const label = `${m.name.slice(0, 14)}${m.id === r.you ? " (you)" : ""}${m.id === r.hostId ? "  ★" : ""}`;
      this.add.text(colL - lw / 2 + 14 * sc, ry, label, { fontFamily: "'Baloo 2', sans-serif", fontSize: `${Math.round(21 * sc)}px`, fontStyle: "800", color: "#ffffff" }).setOrigin(0, 0.5);
      this.add.text(colL + lw / 2 - 14 * sc, ry, `${tankName(room.tanks.get(m.id) ?? "rookie")}${side}`, { fontFamily: "'Baloo 2', sans-serif", fontSize: `${Math.round(17 * sc)}px`, fontStyle: "600", color: "#ffe9a8" }).setOrigin(1, 0.5);
    }
    text(this, colL, y + MAX_PLAYERS * row + 4 * sc, "★ host  ·  your tank is the one picked in the Garage", { size: Math.round(15 * sc), color: "#e8f0ff", stroke: 0 });

    // the host's choices
    y = portrait ? y + MAX_PLAYERS * row + 52 * sc : 150 * sc;
    const duel = seat.mode === "duel";
    const bw = 190;
    if (host) {
      button(this, colR - 100 * sc, y, { w: bw, h: 58, label: "Duel", color: duel ? C.green : C.grey, size: 24 }, () => room.setSeat({ mode: "duel", level: ARENAS[0].n })).setScale(sc);
      button(this, colR + 100 * sc, y, { w: bw, h: 58, label: "Co-op", color: duel ? C.grey : C.green, size: 24 }, () => room.setSeat({ mode: "coop", level: Math.min(Math.max(1, store.data.unlocked), LEVELS.length) })).setScale(sc);
    } else text(this, colR, y, duel ? "Duel: team against team" : "Co-op: together against the enemy tanks", { size: Math.round(22 * sc) });
    y += 66 * sc;
    const name = duel ? `Arena: ${arenaOf(seat.level).name}` : `Level ${seat.level} · ${LEVELS[seat.level - 1]?.name ?? ""}`;
    text(this, colR, y, name, { size: Math.round(22 * sc), color: "#ffe066" });
    if (host) {
      const turn = (d: number) => {
        if (duel) {
          const i = (ARENAS.findIndex((a) => a.n === seat.level) + d + ARENAS.length) % ARENAS.length;
          room.setSeat({ level: ARENAS[i].n });
        } else {
          const max = Math.max(1, Math.min(LEVELS.length, store.data.unlocked));
          room.setSeat({ level: ((seat.level - 1 + d + max) % max) + 1 });
        }
      };
      button(this, colR - 190 * sc, y, { w: 56, h: 52, label: "◀", color: C.blue, size: 24 }, () => turn(-1)).setScale(sc);
      button(this, colR + 190 * sc, y, { w: 56, h: 52, label: "▶", color: C.blue, size: 24 }, () => turn(1)).setScale(sc);
    }
    y += 58 * sc;
    if (duel) {
      if (host) button(this, colR, y, { w: 380, h: 52, label: seat.fill ? "Computer tanks in free places: yes" : "Computer tanks in free places: no", color: C.grey, size: 19 }, () => room.setSeat({ fill: !seat.fill })).setScale(sc);
      else text(this, colR, y, seat.fill ? "Computer tanks fill free places" : "No computer tanks", { size: Math.round(19 * sc), stroke: 0 });
    } else text(this, colR, y, "Enemy tanks get tougher with each player", { size: Math.round(19 * sc), stroke: 0 });
    y += 70 * sc;
    const enough = duel ? r.members.length >= 2 || seat.fill : true;
    if (host) {
      button(this, colR, y, { w: 300, h: 78, label: "Start", icon: "▶", disabled: !enough, size: 30 }, () => {
        const m = room.start(randomSeed());
        if (m) {
          sfx.play("pick");
          this.begin(m, room.me, true);
        }
      }).setScale(sc);
      if (!enough) text(this, colR, y + 56 * sc, "Waiting for a second player.", { size: Math.round(18 * sc), stroke: 0 });
    } else text(this, colR, y, "Waiting for the host to start…", { size: Math.round(24 * sc) });

    if (this.note) text(this, W / 2, H - 100 * sc, this.note, { size: Math.round(19 * sc), color: this.good ? "#ffffff" : "#ffd0c8", wrap: W * 0.9 });
    const by = H - 46 * sc;
    button(this, W / 2 - 140 * sc, by, { w: 250, h: 58, label: "Copy invite link", color: C.blue, size: 21 }, () => void this.copyInvite(room)).setScale(sc);
    button(this, W / 2 + 130 * sc, by, { w: 190, h: 58, label: "Leave room", color: C.red, size: 21 }, () => {
      void room.leave();
      this.note = "";
      this.build();
    }).setScale(sc);
  }

  private async copyInvite(room: Room): Promise<void> {
    try {
      const url = await room.inviteUrl();
      await navigator.clipboard?.writeText(url).catch(() => undefined);
      this.note = "Invite link copied. Send it to a friend.";
      this.good = true;
    } catch (e) {
      this.note = roomError(e);
      this.good = false;
    }
    if (this.scene.isActive()) this.build();
  }
}
