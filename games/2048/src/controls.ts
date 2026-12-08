/*
 * controls.ts: turns keys and swipes into moves (pure functions, tested).
 * Keys: arrows, WASD, Vim keys H J K L, with no modifier held. Swipe: longer than 10 px,
 * the larger of dx and dy wins, gestures with more than one finger are ignored.
 */
import { DOWN, LEFT, RIGHT, UP, type Dir } from "./engine";

export const SWIPE_MIN_PX = 10;

const KEYS: Record<string, Dir> = {
  ArrowUp: UP, ArrowRight: RIGHT, ArrowDown: DOWN, ArrowLeft: LEFT,
  KeyW: UP, KeyD: RIGHT, KeyS: DOWN, KeyA: LEFT,
  KeyK: UP, KeyL: RIGHT, KeyJ: DOWN, KeyH: LEFT,
};

export interface KeyLike { code: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }

const plain = (e: KeyLike) => !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;

/** The move for a key, or null. */
export function keyDir(e: KeyLike): Dir | null {
  if (!plain(e)) return null;
  return KEYS[e.code] ?? null;
}

/** Other game keys: R new game, U / Z or Ctrl/Cmd+Z undo. */
export function keyAction(e: KeyLike): "restart" | "undo" | null {
  if (plain(e) && e.code === "KeyR") return "restart";
  if (plain(e) && (e.code === "KeyU" || e.code === "KeyZ")) return "undo";
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyZ") return "undo";
  return null;
}

/**
 * The move for a finished swipe, or null.
 * @param dx       horizontal distance in px (end − start)
 * @param dy       vertical distance in px (down is positive)
 * @param fingers  the most fingers on the screen during the gesture
 */
export function swipeDir(dx: number, dy: number, fingers = 1): Dir | null {
  if (fingers > 1) return null;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) <= SWIPE_MIN_PX) return null;
  if (ax > ay) return dx > 0 ? RIGHT : LEFT;
  return dy > 0 ? DOWN : UP;
}
