/**
 * Booster slot view: the pack's coloured slot frame with the booster's icon (drawn for this build),
 * a glossy count badge, a glossy "+" badge when none are owned (tap to buy), or the pack's padlock
 * when the slot is locked.
 */
import Phaser from "phaser";
import { BOOSTERS } from "../config/rules";
import type { BoosterSlot } from "../state/progress";
import { text } from "./widgets";

export function boosterInfo(slot: BoosterSlot) {
  const n = Number(slot.slice(-1));
  return slot.startsWith("in") ? BOOSTERS.inLevel[n - 1] : BOOSTERS.preGame[n - 1];
}

export interface SlotView { c: Phaser.GameObjects.Container; setOwned(n: number): void }

export function boosterSlot(scene: Phaser.Scene, slot: BoosterSlot, x: number, y: number, size: number, opts: { locked?: boolean } = {}): SlotView {
  const info = boosterInfo(slot);
  const n = Number(slot.slice(-1));
  const frame = scene.add.image(0, 0, "ui", `booster-slot-${slot.startsWith("in") ? "inlevel" : "pregame"}-${n}`).setScale((size * 1.08) / 256);
  const icon = scene.add.image(0, -size * 0.03, `bst-${info.icon}`).setScale((size * 0.86) / 256);
  const kids: Phaser.GameObjects.GameObject[] = [frame, icon];
  // Glossy corner badges: a mint "+" when none are owned, a strawberry count when some are.
  const bx = size * 0.36, by = size * 0.34, bs = size * 0.44;
  const plus = scene.add.image(bx, by, "bst-badge-plus").setScale(bs / 256);
  const badge = scene.add.image(bx, by, "bst-badge-count").setScale(bs / 256);
  const count = text(scene, bx, by - bs * 0.04, "", { size: bs * 0.42, weight: 700, color: "#ffffff", stroke: "#a8344f", strokeW: Math.max(3, bs * 0.05) });
  kids.push(plus, badge, count);
  if (opts.locked) {
    icon.setAlpha(0.35);
    const lock = scene.add.image(0, 0, "ui", "booster-glyph-padlock");
    lock.setScale((size * 0.42) / Math.max(lock.width, lock.height));
    kids.push(lock);
  }
  const c = scene.add.container(x, y, kids);
  const setOwned = (k: number) => {
    if (opts.locked) { plus.setVisible(false); badge.setVisible(false); count.setText(""); return; }
    icon.setAlpha(k > 0 ? 1 : 0.7);
    plus.setVisible(k <= 0);
    badge.setVisible(k > 0);
    count.setText(k > 0 ? String(Math.min(k, 99)) : "");
  };
  return { c, setOwned };
}
