import { tester, testerBar } from "../tester";
import { sound } from "../audio/sound";
import { LEVEL_COUNT } from "../engine/levels";
import { fmt, store } from "../state/store";
import { coinPill, iconButton, pressable, text } from "../ui/widgets";
import { BaseScene } from "./BaseScene";
import { openPopup } from "./PopupScene";

interface MapNode { level?: number; x: number; y: number }
interface MapLayout { sprite_px: number; star_px: number; stars_row: { dx: number[]; dy_above_node: number }; nodes: MapNode[] }

const PER_PAGE = 8;

/**
 * Portrait node positions traced on bg-map-portrait (the pack's manifest put them in a straight line
 * that misses the winding path). Bottom to top: the start of the path, then each bend, then the
 * greenhouse door. Landscape keeps the manifest positions, which sit on its path.
 */
const PORTRAIT_NODES: MapNode[] = [
  { x: 450, y: 1830 }, { x: 790, y: 1450 }, { x: 370, y: 1180 }, { x: 750, y: 950 },
  { x: 360, y: 770 }, { x: 745, y: 590 }, { x: 355, y: 450 }, { x: 650, y: 310 },
];

/**
 * Screen 03 — Level Map: winding path, numbered nodes, earned stars, current level highlighted,
 * future levels locked. Built only from the pack's node, marker, star and padlock rasters; numbers
 * in Fredoka. The path holds 8 nodes per screen; later levels are on the next pages of the path.
 */
export class MapScene extends BaseScene {
  private page = 0;
  private coinText?: Phaser.GameObjects.Text;
  private refresh = () => this.coinText?.setText(fmt(store.p.coins));

  constructor() { super("Map"); }

  init(data: { openLevel?: number; page?: number }) {
    const target = data.openLevel ?? store.p.unlocked;
    this.page = data.page ?? Math.floor((Math.min(target, LEVEL_COUNT) - 1) / PER_PAGE);
    if (data.openLevel) this.time.delayedCall(60, () => openPopup(this, { kind: "levelStart", level: data.openLevel! }));
  }

  create() {
    sound.setTrack("menu");
    this.build();
    store.coinListeners.add(this.refresh);
    this.events.once("shutdown", () => store.coinListeners.delete(this.refresh));
    this.input.on("wheel", (_p: unknown, _o: unknown, _dx: number, dy: number) => this.turn(dy < 0 ? 1 : -1));
  }

  private get pages() { return Math.ceil(LEVEL_COUNT / PER_PAGE); }

  private turn(d: number) {
    const np = Math.max(0, Math.min(this.pages - 1, this.page + d));
    if (np === this.page) return;
    this.page = np;
    this.relayout();
  }

  build() {
    const P = this.portrait;
    this.bg("bg-map");
    const art = this.cache.json.get("art-data") as { map_layout: Record<string, MapLayout> };
    const L = art.map_layout[P ? "portrait_1080x1920" : "landscape_1920x1080"];
    const unlocked = store.p.unlocked;
    for (let i = 0; i < PER_PAGE; i++) {
      const level = this.page * PER_PAGE + i + 1;
      if (level > LEVEL_COUNT) break;
      const n = P ? PORTRAIT_NODES[i] : L.nodes[i];
      const stars = store.p.stars[level] ?? 0;
      // Tester mode: every level is open; ones not yet beaten look like the current level (no marker).
      const state = stars > 0 ? "completed" : level === unlocked ? "current" : level < unlocked ? "completed" : tester() ? "open" : "locked";
      const node = this.add.image(n.x, n.y, "ui", `ui-map-node-${state === "open" ? "current" : state}`);
      node.setScale(L.sprite_px / 256);
      if (state === "locked") {
        const lock = this.add.image(n.x, n.y - L.sprite_px * 0.03, "ui", "booster-glyph-padlock");
        lock.setScale((L.sprite_px * 0.36) / lock.width);
        pressable(node, () => this.tweens.add({ targets: [node, lock], x: "+=8", duration: 50, yoyo: true, repeat: 2 }));
        continue;
      }
      text(this, n.x, n.y - L.sprite_px * 0.04, String(level), { size: L.sprite_px * 0.36, weight: 700, color: "#fffaf0", shadow: state !== "completed" ? "rgba(150,40,70,0.6)" : "rgba(30,90,60,0.6)", shadowY: 4 });
      pressable(node, () => openPopup(this, { kind: "levelStart", level }));
      if (state === "completed") {
        L.stars_row.dx.forEach((dx, k) => {
          const st = this.add.image(n.x + dx, n.y + L.stars_row.dy_above_node + (k === 1 ? -4 : 0), "ui", k < stars ? "ui-star-filled" : "ui-star-empty");
          st.setScale(L.star_px / 191);
        });
      } else if (state === "current") {
        const m = this.add.image(n.x, n.y - L.sprite_px * 0.5 - 8, "ui", "ui-map-current-marker").setOrigin(0.5, 1);
        m.setScale((P ? 50 : 52) / 160);
        this.tweens.add({ targets: m, y: m.y - 6, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      }
    }
    const pill = coinPill(this, P ? 183 : 182, P ? 100 : 86, 86, fmt(store.p.coins), () => openPopup(this, { kind: "shop" }));
    this.coinText = pill.t;
    iconButton(this, P ? 990 : 1824, P ? 100 : 86, "ui-btn-settings", P ? 108 : 106, () => openPopup(this, { kind: "settings" }));
    iconButton(this, P ? 106 : 131, P ? 1797 : 950, "ui-btn-home", P ? 150 : 150, () => this.scene.start("Home"));
    // Page arrows along the path (slot frame + the pack's marker triangle).
    if (this.page < this.pages - 1) this.arrow(P ? 990 : 1824, P ? 250 : 236, true);
    if (this.page > 0) this.arrow(P ? 990 : 1824, P ? 1797 : 950, false);
    if (tester()) {
      const first = this.page * PER_PAGE + 1, last = Math.min(LEVEL_COUNT, first + PER_PAGE - 1);
      testerBar(this, P ? 540 : 960, P ? 1890 : 1046, [
        { label: "First", onClick: () => this.turn(-this.pages) },
        { label: "« 5 pages", onClick: () => this.turn(-5) },
        { label: `Levels ${first}–${last}`, onClick: () => undefined },
        { label: "5 pages »", onClick: () => this.turn(5) },
        { label: "Last", onClick: () => this.turn(this.pages) },
      ], P ? 32 : 26);
    }
  }

  private arrow(x: number, y: number, up: boolean) {
    const base = this.add.image(0, 0, "ui", "booster-slot-inlevel-2").setScale(118 / 256);
    const tri = this.add.image(0, up ? -4 : 4, "ui", "ui-map-current-marker").setScale(0.36);
    if (up) tri.setAngle(180);
    const c = this.add.container(x, y, [base, tri]);
    pressable(c, () => this.turn(up ? 1 : -1), { w: 118, h: 118 });
  }
}
