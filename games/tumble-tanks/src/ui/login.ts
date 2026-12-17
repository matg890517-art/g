/** "Log in" for guests in the Get Coins popups (garage and battle), where the packages would be. */
import type Phaser from "phaser";
import { logIn, LOGIN_NOTE } from "../game/ads";
import { button, C, text } from "./kit";

/** Adds a line, the button and its note, from `top` down (about 170 high). `w` = width of the note. */
export function addLogin(s: Phaser.Scene, root: Phaser.GameObjects.Container, top: number, w: number): void {
  const b = button(s, 0, top + 46, { w: 240, h: 56, label: "Log in", color: C.blue, size: 24 }, async () => {
    const line = await logIn(s);
    if (line !== null && root.active) note.setText(line);
  });
  const note = text(s, 0, top + 124, LOGIN_NOTE, { size: 18, color: C.inkS, stroke: 0, wrap: w });
  root.add([text(s, 0, top, "Log in to buy Coin packs.", { size: 20, color: C.inkS, stroke: 0 }), b, note]);
}
