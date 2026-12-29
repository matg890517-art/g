/**
 * Versus screens (menu, room, result), built only from the game's own art: the ribbon, the glossy button and card
 * pictures, icons and tank portraits. The two tanks on their islands behind them are 3D (render/homeView.ts).
 * These functions draw what they are given; app.ts decides what the buttons do.
 */
import type { Arena } from "../core/duel";
import { el } from "./dom";
import { btn, icon, iconBtn, img } from "./kit";

export interface Seat {
  name: string;
  /** Small line under the name, e.g. "Host" or "Computer". */
  note: string;
  /** CSS filter that tints the portrait like the player's skin. */
  tint: string;
}

export interface RoomData {
  code: string;
  host: boolean;
  me: Seat;
  /** null: the place is still free. */
  rival: Seat | null;
  arena: Arena;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function vsTitle(text: string): HTMLElement {
  return el("div", "vs-title", `${img("panels/victory_banner.png")}<span class="txt">${text}</span>`);
}

/** Name plate under a tank: the green (you) or red (rival) card with the portrait. */
export function plate(side: "player" | "enemy", s: Seat | null): HTMLElement {
  if (!s) return el("div", "plate enemy empty p-navy-panel", `<div class="who">Free place</div><div class="sub">Waiting for a player<i>.</i><i>.</i><i>.</i></div>`);
  const p = el("div", `plate ${side} p-card-${side === "player" ? "green" : "red"}`, `${img(`tanks/${side}_tank_portrait.png`, "portrait")}<div class="who">${esc(s.name)}</div><div class="sub">${esc(s.note)}</div>`);
  if (side === "player") (p.firstElementChild as HTMLElement).style.filter = s.tint;
  return p;
}

/** The big VS between the tanks. */
export function vsMark(): HTMLElement {
  return el("div", "vs-mark", "VS");
}

export function versusMenu(on: { quick(): void; friend(): void; practice(): void }): HTMLElement {
  const m = el("div", "vs-menu");
  m.append(
    btn(`<span class="row1">${icon("play")}QUICK MATCH</span><span class="mission">Play the next free tank</span>`, "green", "cta", on.quick, "vs-quick"),
    btn(`${icon("plus")}With a friend`, "blue", "wide", on.friend, "vs-side"),
    btn(`${icon("crosshair")}Practice`, "orange", "wide", on.practice, "vs-side"),
  );
  return m;
}

export function roomPanel(r: RoomData, on: { copy(): void; arena(d: number): void; start(): void; computer(): void }): HTMLElement[] {
  // Full room: the code steps back to a small pill, "VS" takes the middle.
  const code = el("div", r.rival ? "room-code small pill p-pill-short" : "room-code p-navy-panel", r.rival ? `<span class="txt">Code ${esc(r.code)}</span>` : "");
  if (!r.rival) code.append(
    el("div", "lbl", "Room code"),
    el("div", "tiles", r.code.split("").map((c) => `<span class="b s-square c-white"><span class="in">${esc(c)}</span></span>`).join("")),
    btn("Copy invite link", "blue", "compact", on.copy, "copy"),
  );
  const foot = el("div", "room-foot");
  const pick = el("div", "arena");
  const name = el("div", "pill p-pill-wide", `<span class="txt">${esc(r.arena.name)}</span>`);
  if (r.host) pick.append(iconBtn("drive_left", "blue", () => on.arena(-1)), name, iconBtn("drive_right", "blue", () => on.arena(1)));
  else pick.append(name);
  foot.append(pick);
  if (!r.host) foot.append(el("div", "wait out", "The host starts the duel"));
  else if (r.rival) foot.append(btn(`${icon("crosshair")}START`, "green", "cta", on.start, "go"));
  else foot.append(btn("Play the computer", "orange", "wide", on.computer, "go alone"));
  return r.rival ? [code, vsMark(), foot] : [code, foot];
}

/** Health left of both tanks, for the result popup. */
export function scoreRow(me: Seat, myHp: number, rival: Seat, rivalHp: number): HTMLElement {
  const card = (side: "player" | "enemy", s: Seat, hp: number) =>
    `<div class="sc ${side} p-card-${side === "player" ? "green" : "red"}">${img(`tanks/${side}_tank_portrait.png`)}<div class="n">${esc(s.name)}</div><div class="h">${hp}%</div></div>`;
  return el("div", "score", `${card("player", me, myHp)}<span class="vs">VS</span>${card("enemy", rival, rivalHp)}`);
}
