/**
 * Screens 01–12 in landscape (1920x1080) and portrait (1080x1920), reached through real taps.
 * Saves one screenshot per screen per orientation (24, like the design set) to test-results/screens/
 * and checks the doc's Acceptance checklist items that can be measured.
 */
import { expect, test, type Page } from "@playwright/test";
import { boot, click, isActive, LANDSCAPE, popupKind, PORTRAIT, tapCell, targets, texts, idle } from "./helpers";

// Every word the essential screens may show (doc: real, correctly spelled English; short copy).
const WORDS = new Set(("get coins loading play map level moves paused resume restart music sound how to swap two adjacent candies match three or more of the same kind " +
  "special pieces clear board striped candy garden bomb rainbow sphere complete next retry out no thanks free failed booster shop buy settings is muted by darehop " +
  // DareHop round notes (SDK guide: show the note when it is not null).
  "debug mode nothing recorded preview " +
  // Booster names and effects (defined Dec 6, 2026 at the owner's request).
  "trowel rake watering can breeze extra seed bulb whole row column piece blocker shuffle start with a tap one").split(" "));
// Doc: no lives, gems, ads, piggy bank, lucky wheel, daily rewards, events, premium currency; no Undo on the HUD.
const FORBIDDEN = /\b(lives?|gems?|ads?|advert|piggy|wheel|daily|rewards?|events?|premium|undo)\b/i;

async function check(page: Page, name: string, orient: "landscape" | "portrait", topScene: string) {
  const size = await page.evaluate(() => ({ w: (window as any).__mm.game.scale.width, h: (window as any).__mm.game.scale.height }));
  expect(size).toEqual(orient === "landscape" ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 });
  for (const t of await texts(page)) {
    expect(t, `${name}: forbidden label`).not.toMatch(FORBIDDEN);
    for (const w of t.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean)) expect(WORDS.has(w), `${name}: "${w}" in "${t}"`).toBe(true);
  }
  const tg = await targets(page, topScene);
  for (const b of tg) {
    // No clipped or off-screen controls; touch targets large enough.
    expect(b.x, `${name} ${b.name}`).toBeGreaterThanOrEqual(-1);
    expect(b.y, `${name} ${b.name}`).toBeGreaterThanOrEqual(-1);
    expect(b.x + b.w, `${name} ${b.name}`).toBeLessThanOrEqual(size.w + 1);
    expect(b.y + b.h, `${name} ${b.name}`).toBeLessThanOrEqual(size.h + 1);
    expect(Math.min(b.w, b.h), `${name} ${b.name} touch size`).toBeGreaterThanOrEqual(64);
  }
  // No overlapping controls.
  for (let i = 0; i < tg.length; i++) for (let j = i + 1; j < tg.length; j++) {
    const a = tg[i], b = tg[j];
    const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    expect(ox * oy, `${name}: ${a.name} overlaps ${b.name}`).toBeLessThan(0.05 * Math.min(a.w * a.h, b.w * b.h));
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/screens/${name}-${orient}.png` });
}

for (const [orient, vp] of [["landscape", LANDSCAPE], ["portrait", PORTRAIT]] as const) {
  test.describe(`screens ${orient}`, () => {
    test.use({ viewport: vp });

    test(`01 Loading (${orient})`, async ({ page }) => {
      // Keep the loading screen up long enough to look at.
      await page.goto("/?mm_hold_loading=1");
      await expect.poll(() => isActive(page, "Loading"), { timeout: 30_000 }).toBe(true);
      await page.waitForTimeout(800);
      const t = await texts(page);
      expect(t).toContain("Loading...");
      expect(await targets(page, "Loading")).toHaveLength(0); // no menu controls
      await check(page, "01-loading", orient, "Loading");
    });

    test(`02–12 (${orient})`, async ({ page }) => {
      const { errors, requests } = await boot(page);
      await check(page, "02-home", orient, "Home");
      expect(await texts(page)).toContain("Play");

      await click(page, "Home", { frame: "ui-btn-map" });
      await expect.poll(() => isActive(page, "Map")).toBe(true);
      await check(page, "03-level-map", orient, "Map");

      await click(page, "Map", { text: "1" });
      await expect.poll(() => popupKind(page)).toBe("levelStart");
      await page.waitForTimeout(500);
      await check(page, "04-level-start", orient, "Popup");
      // Exactly three pre-game booster slots.
      const pre = await page.evaluate(() => { const p = (window as any).__mm.game.scene.getScene("Popup"); let n = 0; const w = (l: any[]) => { for (const o of l) { if (o.frame?.name?.startsWith("booster-slot-pregame")) n++; if (o.list) w(o.list); } }; w(p.children.list); return n; });
      expect(pre).toBe(3);

      await click(page, "Popup", { text: "Play" });
      await expect.poll(() => popupKind(page)).toBe("tutorial");
      await page.waitForTimeout(500);
      await check(page, "07-tutorial", orient, "Popup");
      await click(page, "Popup", { text: "Play" });
      await expect.poll(() => popupKind(page)).toBe(null);

      await page.waitForTimeout(600);
      await check(page, "05-gameplay", orient, "Game");
      const hud = await page.evaluate(() => { const g = (window as any).__mm.game.scene.getScene("Game"); let slots = 0; const w = (l: any[]) => { for (const o of l) { if (o.frame?.name?.startsWith("booster-slot-inlevel")) slots++; if (o.list) w(o.list); } }; w(g.children.list); return slots; });
      expect(hud).toBe(4); // exactly four in-level boosters

      await click(page, "Game", { frame: "ui-btn-pause" });
      await expect.poll(() => popupKind(page)).toBe("pause");
      await page.waitForTimeout(500);
      await check(page, "06-pause", orient, "Popup");
      await click(page, "Popup", { text: "Resume" });
      await expect.poll(() => popupKind(page)).toBe(null);

      // 09: one move left, then a real move that does not finish the goals.
      await page.evaluate(() => { const mm = (window as any).__mm; const g = mm.game.scene.getScene("Game"); g.g.movesLeft = 1; mm.store.p.freeChanceDay = new Date().toISOString(); });
      await page.evaluate(() => { const mm = (window as any).__mm; const d = new Date(); mm.store.p.freeChanceDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
      const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
      await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
      await expect.poll(() => popupKind(page), { timeout: 60_000 }).toBe("outOfMoves");
      await page.waitForTimeout(500);
      await check(page, "09-out-of-moves", orient, "Popup");
      expect(await texts(page)).toContain("300");

      await click(page, "Popup", { text: "No thanks" });
      await expect.poll(() => popupKind(page)).toBe("failed");
      await page.waitForTimeout(500);
      await check(page, "10-level-failed", orient, "Popup");

      await click(page, "Popup", { text: "Retry" });
      await expect.poll(() => isActive(page, "Game")).toBe(true);
      await page.waitForTimeout(600);
      await idle(page);
      await page.evaluate(() => { const g = (window as any).__mm.game.scene.getScene("Game"); g.g.progress = g.g.level.objectives.map((o: any) => o.count); g.checkEnd(); });
      await expect.poll(() => popupKind(page), { timeout: 60_000 }).toBe("complete");
      await page.waitForTimeout(4000);
      await check(page, "08-level-complete", orient, "Popup");

      await click(page, "Popup", { text: "Map" });
      await expect.poll(() => isActive(page, "Map")).toBe(true);
      await click(page, "Map", { frame: "ui-btn-home" });
      await expect.poll(() => isActive(page, "Home")).toBe(true);
      await click(page, "Home", { frame: "ui-pill-counter" });
      await expect.poll(() => popupKind(page)).toBe("shop");
      await page.waitForTimeout(500);
      await check(page, "11-booster-shop", orient, "Popup");
      await click(page, "Popup", { frame: "ui-btn-close" });
      await expect.poll(() => popupKind(page)).toBe(null);

      await click(page, "Home", { frame: "ui-btn-settings" });
      await expect.poll(() => popupKind(page)).toBe("settings");
      await page.waitForTimeout(500);
      await check(page, "12-settings", orient, "Popup");

      expect(errors).toEqual([]);
      // No outside network: every request stays on this origin (DareHop serves the SDK from the same origin).
      for (const u of requests) expect(u.startsWith("http://localhost:4173/") || u.startsWith("data:") || u.startsWith("blob:"), u).toBe(true);
    });
  });
}
