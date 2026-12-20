/**
 * "Log in" for guests, only in the Coins popups (menu and stage), in place of the packs. After a login DareHop starts the
 * game again, signed in. There is no other Log in in the game: the DareHop site's bar has one.
 */
import type Phaser from "phaser";
import { LOGIN_H, LOGIN_NOTE_SIZE } from "../core/shopLayout";
import { runAd } from "./ads";
import { platform } from "./platform";
import { button, txt } from "./ui";

/** The message in place of the packs. */
export const LOGIN_TEXT = "Log in to use Coins";
const LOADING = "Loading your account…";

/** Banks the run's Coins, saves, and opens DareHop's login window. Returns the line to show. */
export async function logIn(scene: { input: { enabled: boolean } }, bank?: () => () => void): Promise<string | null> {
  return runAd(scene, async () => {
    const undo = bank?.();
    const msg = await platform.login();
    platform.event("login", { from: "coins", status: msg === null ? "done" : msg ? "error" : "cancelled" });
    if (msg === null) return LOADING;
    undo?.();
    return msg; // "" = closed: nothing to say
  });
}

/** Adds the button (centred at x, y) and the line under it (its top at noteY). */
export function addLogin(s: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, noteY: number, pw: number, sc: number, bank?: () => () => void): void {
  const b = button(s, x, y, Math.min(pw - 40, 380 * sc), LOGIN_H * sc, "Log in", async () => {
    b.setEnabled(false);
    const line = await logIn(s, bank);
    if (!c.active) return; // the screen was rebuilt meanwhile
    if (line !== null) note.setText(line);
    b.setEnabled(!platform.loginOpen);
  }, { size: 20 * sc });
  const note = txt(s, x, noteY, platform.loginOpen ? LOADING : "", LOGIN_NOTE_SIZE * sc, "#4a4550", "600").setOrigin(0.5, 0);
  note.setWordWrapWidth(pw - 50);
  if (platform.loginOpen) b.setEnabled(false);
  c.add([b, note]);
}
