/** Player input from keyboard, mouse and touch, merged into one Input for the sim. */
import type { Input } from "../core/sim";

export const touch = { left: false, right: false, up: false, down: false, attack: false, kick: false, grab: false };
export const mouse = { attack: false };
const keys = new Set<string>();
const tapped = new Set<string>(); // pressed since the sim last read input (a tap shorter than a frame still counts)
const uiTaps = new Set<string>(); // pressed since the HUD last looked

const MAP: Record<string, keyof Input> = {
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  KeyW: "up", ArrowUp: "up", Space: "up",
  KeyS: "down", ArrowDown: "down",
  KeyJ: "attack", KeyX: "attack", // punch (or the held weapon)
  KeyK: "kick", KeyZ: "kick", // kick; in the air a dive kick
  KeyE: "grab", KeyL: "grab", KeyC: "grab",
};

let installed = false;
export function installKeyboard() {
  if (installed) return;
  installed = true;
  window.addEventListener("keydown", (e) => {
    if (!keys.has(e.code)) { tapped.add(e.code); uiTaps.add(e.code); }
    keys.add(e.code);
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => { keys.clear(); clearTouch(); mouse.attack = false; });
}

export function clearTouch() {
  for (const k of Object.keys(touch) as (keyof typeof touch)[]) touch[k] = false;
}

export function readInput(): Input {
  const inp: Input = { left: touch.left, right: touch.right, up: touch.up, down: touch.down, attack: touch.attack || mouse.attack, kick: touch.kick, grab: touch.grab };
  for (const k of keys) if (MAP[k]) inp[MAP[k]] = true;
  for (const k of tapped) if (MAP[k]) inp[MAP[k]] = true;
  tapped.clear();
  return inp;
}

export function keyDown(code: string): boolean {
  return keys.has(code);
}

/** True once per key press (for popups and menus). */
export function takeTap(code: string): boolean {
  if (!uiTaps.has(code)) return false;
  uiTaps.delete(code);
  return true;
}

export function clearTaps() {
  uiTaps.clear();
}
