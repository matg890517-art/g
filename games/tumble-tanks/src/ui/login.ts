/** "Log in to use Coins" for guests in the Get Coins popups (garage and battle), where the packages would be. */
import type Phaser from "phaser";
import { logIn } from "../game/ads";
import { button, C, text } from "./kit";

/**
 * Adds a line, the button and a note for errors, from `top` down (about 170 high). `w` = width of the note.
 * `close` shuts the popup when the player cancels the login.
 */
export function addLogin(s: Phaser.Scene, root: Phaser.GameObjects.Container, top: number, w: number, close: () => void): void {
  const b = button(s, 0, top + 46, { w: 240, h: 56, label: "Log in", color: C.blue, size: 24 }, async () => {
    const line = await logIn(s);
    if (line === null || !root.active) return;
    if (line === "") close();
    else note.setText(line);
  });
  const note = text(s, 0, top + 124, "", { size: 18, color: C.inkS, stroke: 0, wrap: w });
  root.add([text(s, 0, top, "Log in to use Coins", { size: 22, color: C.inkS, stroke: 0 }), b, note]);
}
