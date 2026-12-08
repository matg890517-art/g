/** Card face for the "pick 1 of 3" overlay with the kit's card frames and ability badges. */
import type Phaser from "phaser";
import type { CardDef } from "../shared/cards/offer";
import { ICON, INSETS, nine } from "../art/art";
import { FONT } from "./kit";

export function drawArtCard(s: Phaser.Scene, c: Phaser.GameObjects.Container, card: CardDef<any>, w: number, h: number, badge: string | null): void {
  const tall = h > w;
  const icon = ICON[card.id] ?? "icons/big_shell";
  const ink = "#1a2240";
  if (tall) {
    const cs = w / 300;
    c.add(nine(s, 0, 0, "ui/card_tall", w, h, INSETS.card_tall, cs));
    const band = 117 * cs;
    c.add(s.add.image(0, -h / 2 + band, icon).setDisplaySize(84, 84));
    c.add(s.add.text(0, 18, card.name, { fontFamily: FONT, fontSize: "26px", color: ink, fontStyle: "800", align: "center" }).setOrigin(0.5));
    c.add(s.add.text(0, 66, card.text, { fontFamily: FONT, fontSize: "19px", color: "#3a4466", fontStyle: "600", align: "center", wordWrap: { width: w - 30 } }).setOrigin(0.5));
    if (badge) c.add(s.add.text(w / 2 - 14, -h / 2 + 12, badge, { fontFamily: FONT, fontSize: "18px", color: "#ffffff", fontStyle: "800" }).setOrigin(1, 0).setStroke(ink, 4));
  } else {
    const cs = h / 193;
    c.add(nine(s, 0, 0, "ui/card_wide", w, h, INSETS.card_wide, cs));
    const band = 56 * cs;
    const body = (h - band) / 2 + band - h / 2;
    c.add(s.add.image(-w / 2 + 52, body, icon).setDisplaySize(70, 70));
    c.add(s.add.text(-w / 2 + 100, body - 14, card.name, { fontFamily: FONT, fontSize: "24px", color: ink, fontStyle: "800" }).setOrigin(0, 0.5));
    c.add(s.add.text(-w / 2 + 100, body + 16, card.text, { fontFamily: FONT, fontSize: "17px", color: "#3a4466", fontStyle: "600", wordWrap: { width: w - 112 } }).setOrigin(0, 0.5));
    if (badge) c.add(s.add.text(w / 2 - 12, -h / 2 + band / 2 + 1, badge, { fontFamily: FONT, fontSize: "16px", color: "#ffffff", fontStyle: "800" }).setOrigin(1, 0.5).setStroke(ink, 4));
  }
}
