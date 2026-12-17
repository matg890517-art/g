import { expect, type Page } from "@playwright/test";

export const LANDSCAPE = { width: 1920, height: 1080 };
export const PORTRAIT = { width: 1080, height: 1920 };

/** Opens the game, records errors and requests, waits for Home. */
export async function boot(page: Page, opts: { fresh?: boolean; query?: string } = {}) {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("favicon")) errors.push(m.text()); });
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(`/${opts.query ?? "?darehop_player=guest"}`); // the SDK's test player is signed in without it
  if (opts.fresh !== false) {
    await page.evaluate(() => { window.DareHop?.test?.clearStorage(); localStorage.clear(); });
    await page.reload();
  }
  await page.bringToFront();
  await page.waitForFunction(() => (window as any).__mm?.game?.scene?.isActive("Home"), null, { timeout: 60_000 });
  return { errors, requests };
}

/** Page coordinates of an object in a scene, found by its text or by its image frame. */
async function locate(page: Page, scene: string, what: { text?: string; frame?: string; nth?: number }) {
  return page.evaluate(({ scene, what }) => {
    const mm = (window as any).__mm;
    const sc = mm.game.scene.getScene(scene);
    const found: any[] = [];
    const walk = (list: any[]) => {
      for (const o of list) {
        if (!o.visible) continue;
        if (what.text !== undefined && o.type === "Text" && o.text === what.text) found.push(o);
        if (what.frame !== undefined && o.frame?.name === what.frame && o.type !== "Text") found.push(o);
        if (o.list) walk(o.list);
      }
    };
    walk(sc.children.list);
    const o = found[what.nth ?? 0];
    if (!o) return null;
    const b = o.getBounds();
    const rect = mm.game.canvas.getBoundingClientRect();
    const k = rect.width / mm.game.scale.width;
    return { x: rect.left + b.centerX * k, y: rect.top + b.centerY * k };
  }, { scene, what });
}

export async function click(page: Page, scene: string, what: { text?: string; frame?: string; nth?: number }) {
  await expect.poll(() => locate(page, scene, what), { message: `${scene} ${JSON.stringify(what)}` }).not.toBeNull();
  const p = (await locate(page, scene, what))!;
  await page.mouse.click(p.x, p.y);
}

export const isActive = (page: Page, key: string) => page.evaluate((k) => (window as any).__mm.game.scene.isActive(k), key);
export const popupKind = (page: Page) => page.evaluate(() => { const mm = (window as any).__mm; return mm.game.scene.isActive("Popup") ? mm.game.scene.getScene("Popup").spec.kind : null; });

/** Waits until the board is idle (no move animating). */
export async function idle(page: Page) {
  await expect.poll(() => page.evaluate(() => { const g = (window as any).__mm.game.scene.getScene("Game"); return !g.busy; }), { timeout: 60_000 }).toBe(true);
}

/** Taps a cell of the board (real pointer input). */
export async function tapCell(page: Page, r: number, c: number) {
  const p = await page.evaluate(({ r, c }) => {
    const mm = (window as any).__mm;
    const g = mm.game.scene.getScene("Game");
    const s = g.cellScreen({ r, c });
    const rect = mm.game.canvas.getBoundingClientRect();
    const k = rect.width / mm.game.scale.width;
    return { x: rect.left + s.x * k, y: rect.top + s.y * k };
  }, { r, c });
  await page.mouse.click(p.x, p.y);
}

/** Every visible text on the scenes that are showing. */
export async function texts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const mm = (window as any).__mm;
    const out: string[] = [];
    for (const sc of mm.game.scene.getScenes(true)) {
      if (!sc.sys.settings.visible) continue;
      const walk = (list: any[]) => { for (const o of list) { if (!o.visible) continue; if (o.type === "Text") out.push(o.text); if (o.list) walk(o.list); } };
      walk(sc.children.list);
    }
    return out;
  });
}

/** Interactive objects of the top scene with their bounds in design pixels. */
export async function targets(page: Page, scene: string) {
  return page.evaluate((scene) => {
    const mm = (window as any).__mm;
    const sc = mm.game.scene.getScene(scene);
    const out: { x: number; y: number; w: number; h: number; name: string }[] = [];
    const walk = (list: any[]) => {
      for (const o of list) {
        if (!o.visible) continue;
        if (o.input?.enabled) { const b = o.getBounds(); out.push({ x: b.x, y: b.y, w: b.width, h: b.height, name: o.frame?.name ?? o.type }); }
        if (o.list) walk(o.list);
      }
    };
    walk(sc.children.list);
    return out;
  }, scene);
}

/** Starts a level directly (Level Start skipped) and dismisses nothing. */
export async function startLevel(page: Page, level: number, tutorialSeen = true) {
  await page.evaluate(({ level, tutorialSeen }) => {
    const mm = (window as any).__mm;
    mm.store.p.tutorialSeen = tutorialSeen;
    for (const s of mm.game.scene.getScenes(true)) if (s.scene.key !== "Game") s.scene.stop();
    mm.game.scene.start("Game", { level });
  }, { level, tutorialSeen });
  await expect.poll(() => isActive(page, "Game")).toBe(true);
  await page.waitForTimeout(300);
}
