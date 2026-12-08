/**
 * Tester mode: for the owner and QA to check every level quickly. Never on in the DareHop upload.
 *
 * Test switches work everywhere except for real players on DareHop (SDK environment "portal"): locally,
 * on the monorepo's test site (fake DareHop host, environment "preview"), and without the SDK.
 *
 *  - ?unlock   every level open on the map, a TEST bar (Win 3★ / 2★ / 1★, Lose, +5 moves, Next level)
 *              and buttons to jump 5 map pages at a time. The save is not changed.
 *  - ?level=N  opens level N's start popup right after loading.
 *  - ?tester   (or a build made with VITE_TESTER=1, `pnpm build:tester`): ?unlock plus 99,999 coins once,
 *              so every booster can be bought and tried (coins kept in the browser only).
 */
import Phaser from "phaser";
import { platform } from "./platform/darehop";
import { FONT } from "./ui/widgets";

const params = new URLSearchParams(location.search);
const testerBuild = import.meta.env.VITE_TESTER === "1";

/** Off only for real players on DareHop. Read after platform.init(), when the environment is known. */
export const switchesOn = (): boolean => platform.environment !== "portal";

/** ?unlock, ?tester or a tester build: every level open and the TEST bar. */
export const tester = (): boolean => switchesOn() && (testerBuild || params.has("tester") || params.has("unlock"));

/** ?tester or a tester build only: the one-time 99,999 coins (?unlock leaves the save alone). */
export const testerCoins = (): boolean => switchesOn() && (testerBuild || params.has("tester"));

/** ?level=N: the level to open after loading. */
export const testerLevel = (): number | null => {
  if (!switchesOn()) return null;
  const n = Math.floor(Number(params.get("level")));
  return n > 0 ? n : null;
};

export const TESTER_COINS = 99_999;

/** A row of small dark buttons with white text. Test-only UI, kept plain on purpose. */
export function testerBar(scene: Phaser.Scene, x: number, y: number, items: { label: string; onClick: () => void }[], size = 30) {
  const pad = size * 0.6, gap = size * 0.35;
  const parts: { bg: Phaser.GameObjects.Rectangle; t: Phaser.GameObjects.Text; w: number }[] = [];
  const tag = scene.add.text(0, 0, "TEST", { fontFamily: FONT, fontSize: `${Math.round(size * 0.8)}px`, fontStyle: "700", color: "#ffd84d" }).setOrigin(0.5);
  let total = tag.width + gap;
  for (const it of items) {
    const t = scene.add.text(0, 0, it.label, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "600", color: "#ffffff" }).setOrigin(0.5);
    const w = t.width + pad * 2;
    const bg = scene.add.rectangle(0, 0, w, size * 1.9, 0x2a1838, 0.86).setStrokeStyle(2, 0xffffff, 0.5);
    parts.push({ bg, t, w });
    total += w + gap;
  }
  total -= gap;
  const c = scene.add.container(x, y).setDepth(60);
  let cx = -total / 2;
  tag.setX(cx + tag.width / 2); c.add(tag); cx += tag.width + gap;
  parts.forEach((p, i) => {
    p.bg.setX(cx + p.w / 2); p.t.setX(cx + p.w / 2);
    p.bg.setInteractive({ useHandCursor: true }).on("pointerdown", (_p: unknown, _x: unknown, _y: unknown, e: { stopPropagation(): void }) => {
      e.stopPropagation();
      scene.tweens.add({ targets: [p.bg, p.t], scale: 0.92, duration: 60, yoyo: true });
      items[i].onClick();
    });
    c.add([p.bg, p.t]);
    cx += p.w + gap;
  });
  return c;
}
