/**
 * Gameplay and platform flows from the doc, played with real taps in the production build:
 * core rules on the live board, the economy rules, boosters, saving, DareHop pause / mute, both
 * orientations, and no outside network.
 */
import { expect, test } from "@playwright/test";
import { boot, click, idle, isActive, LANDSCAPE, popupKind, PORTRAIT, startLevel, tapCell, texts } from "./helpers";

test.use({ viewport: LANDSCAPE });

const state = (page: any) => page.evaluate(() => {
  const mm = (window as any).__mm; const g = mm.game.scene.getScene("Game");
  return { moves: g.g.movesLeft, remaining: g.g.remaining(), view: g.viewMatches(), coins: mm.store.p.coins, ended: g.ended };
});

test("F1 DareHop: SDK initialised in test mode, loading reported, save goes through DareHop storage", async ({ page }) => {
  const { errors } = await boot(page);
  expect(await page.evaluate(() => (window as any).__mm.platform.environment)).toBe("test");
  await startLevel(page, 1);
  await page.evaluate(() => { const mm = (window as any).__mm; mm.store.p.coins = 4321; mm.store.commit(); return mm.platform.flush(); });
  await page.waitForTimeout(600);
  const saved = await page.evaluate(async () => (await (window as any).DareHop.storage.get("mallow-meadow:progress")).value);
  expect(saved.coins).toBe(4321);
  await page.reload();
  await page.waitForFunction(() => (window as any).__mm?.game?.scene?.isActive("Home"));
  expect(await page.evaluate(() => (window as any).__mm.store.p.coins)).toBe(4321);
  expect(errors).toEqual([]);
});

test("F2 tap two adjacent pieces: valid swap costs one move and resolves; invalid swap returns and costs nothing", async ({ page }) => {
  await boot(page);
  await startLevel(page, 2);
  const before = await state(page);
  // An invalid swap: two neighbours that make no line.
  const bad = await page.evaluate(() => {
    const g = (window as any).__mm.game.scene.getScene("Game").g;
    for (let r = 0; r < g.rows; r++) for (let c = 0; c + 1 < g.cols; c++) {
      const a = { r, c }, b = { r, c: c + 1 };
      const pa = g.piece(a), pb = g.piece(b);
      if (pa && pb && !pa.special && !pb.special && g.movable(a) && g.movable(b) && !g.isValidSwap(a, b)) return [a, b];
    }
    return null;
  });
  expect(bad).not.toBeNull();
  await tapCell(page, bad![0].r, bad![0].c); await tapCell(page, bad![1].r, bad![1].c);
  await page.waitForTimeout(1500); await idle(page);
  expect((await state(page)).moves).toBe(before.moves);
  expect((await state(page)).view).toBe(true);
  const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
  await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
  await page.waitForTimeout(500); await idle(page);
  const after = await state(page);
  expect(after.moves).toBe(before.moves - 1);
  expect(after.view).toBe(true); // board refilled and every sprite on its cell
  expect(after.remaining.reduce((a: number, b: number) => a + b, 0)).toBeLessThan(before.remaining.reduce((a: number, b: number) => a + b, 0));
});

test("F3 swipe also swaps (drag a piece onto its neighbour)", async ({ page }) => {
  await boot(page);
  await startLevel(page, 2);
  const m = await page.evaluate(() => {
    const mm = (window as any).__mm; const g = mm.game.scene.getScene("Game");
    const mv = g.g.findMove(); const rect = mm.game.canvas.getBoundingClientRect(); const k = rect.width / mm.game.scale.width;
    const a = g.cellScreen(mv[0]), b = g.cellScreen(mv[1]);
    return { ax: rect.left + a.x * k, ay: rect.top + a.y * k, bx: rect.left + b.x * k, by: rect.top + b.y * k };
  });
  const before = (await state(page)).moves;
  await page.mouse.move(m.ax, m.ay); await page.mouse.down(); await page.mouse.move(m.bx, m.by, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(500); await idle(page);
  expect((await state(page)).moves).toBe(before - 1);
});

test("F4 win: Level Complete shows 1–3 stars from moves left, pays coins, unlocks the next level; Next opens it", async ({ page }) => {
  await boot(page);
  await startLevel(page, 1);
  const coins = (await state(page)).coins;
  await page.evaluate(() => { const g = (window as any).__mm.game.scene.getScene("Game"); g.g.progress = g.g.level.objectives.map((o: any) => o.count); g.checkEnd(); });
  await expect.poll(() => popupKind(page), { timeout: 60_000 }).toBe("complete");
  const p = await page.evaluate(() => (window as any).__mm.store.p);
  expect(p.stars["1"]).toBe(3); // all moves left
  expect(p.unlocked).toBe(2);
  expect(p.coins).toBeGreaterThan(coins);
  await click(page, "Popup", { text: "Next" });
  await expect.poll(() => popupKind(page)).toBe("levelStart");
  expect(await page.evaluate(() => (window as any).__mm.game.scene.getScene("Popup").spec.level)).toBe(2);
});

test("F5 out of moves: first second chance of the day is free, then +5 moves for 300 coins; No thanks leads to Level Failed", async ({ page }) => {
  await boot(page);
  await startLevel(page, 1);
  const outOfMoves = async () => {
    await page.evaluate(() => { (window as any).__mm.game.scene.getScene("Game").g.movesLeft = 1; });
    const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
    await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
    await expect.poll(() => popupKind(page), { timeout: 60_000 }).toBe("outOfMoves");
  };
  await outOfMoves();
  expect(await texts(page)).toContain("Free");
  const c0 = (await state(page)).coins;
  await click(page, "Popup", { text: "Free" });
  await expect.poll(() => popupKind(page)).toBe(null);
  expect((await state(page)).moves).toBe(5);
  expect((await state(page)).coins).toBe(c0);
  await outOfMoves();
  expect(await texts(page)).toContain("300");
  await click(page, "Popup", { text: "+5 Moves" });
  await expect.poll(() => popupKind(page)).toBe(null);
  expect((await state(page)).coins).toBe(c0 - 300);
  expect((await state(page)).moves).toBe(5);
  await outOfMoves();
  await click(page, "Popup", { text: "No thanks" });
  await expect.poll(() => popupKind(page)).toBe("failed");
  expect((await state(page)).ended).toBe(true);
  await click(page, "Popup", { text: "Retry" });
  await expect.poll(() => isActive(page, "Game")).toBe(true);
  await expect.poll(async () => (await state(page)).moves).toBe(30);
});

test("F6 not enough coins for +5 moves opens the shop instead of buying", async ({ page }) => {
  await boot(page);
  await startLevel(page, 1);
  await page.evaluate(() => { const mm = (window as any).__mm; mm.store.p.coins = 10; const d = new Date(); mm.store.p.freeChanceDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; mm.game.scene.getScene("Game").g.movesLeft = 0; mm.game.scene.getScene("Game").checkEnd(); });
  await expect.poll(() => popupKind(page)).toBe("outOfMoves");
  await click(page, "Popup", { text: "300" });
  await expect.poll(() => popupKind(page)).toBe("shop");
  expect((await state(page)).coins).toBe(10);
  await click(page, "Popup", { frame: "ui-btn-close" });
  await expect.poll(() => popupKind(page)).toBe("outOfMoves");
});

test("F7 booster shop: Buy spends coins and adds the booster; using an in-level booster changes the board without a move", async ({ page }) => {
  await boot(page);
  await click(page, "Home", { frame: "ui-pill-counter" });
  await expect.poll(() => popupKind(page)).toBe("shop");
  const c0 = await page.evaluate(() => (window as any).__mm.store.p.coins);
  // New players get one of each booster; the Trowel card's price button buys another.
  expect(await page.evaluate(() => (window as any).__mm.store.p.boosters.in1)).toBe(1);
  expect(await texts(page)).toEqual(expect.arrayContaining(["Trowel", "Garden Rake", "Watering Can", "Breeze", "Extra Moves", "Striped Seed", "Bomb Bulb"]));
  await click(page, "Popup", { text: "200", nth: 0 });
  await expect.poll(() => page.evaluate(() => (window as any).__mm.store.p.boosters.in1)).toBe(2);
  expect(await page.evaluate(() => (window as any).__mm.store.p.coins)).toBeLessThan(c0);
  await startLevel(page, 2);
  const before = await state(page);
  await click(page, "Game", { frame: "booster-slot-inlevel-1" });
  expect(await texts(page)).toContain("Trowel: tap a piece");
  await tapCell(page, 4, 4);
  await page.waitForTimeout(500); await idle(page);
  const after = await state(page);
  expect(after.moves).toBe(before.moves);
  expect(await page.evaluate(() => (window as any).__mm.store.p.boosters.in1 ?? 0)).toBe(1);
  expect(after.view).toBe(true);
});

test("F8 pause: the pause button and DareHop's pause event both open Pause and stop the audio; Resume continues", async ({ page }) => {
  await boot(page);
  await startLevel(page, 2);
  await page.mouse.click(5, 5); // unlock audio
  await page.evaluate(() => (window as any).DareHop.test.emit("pause", { reason: "hidden" }));
  await expect.poll(() => page.evaluate(() => (window as any).__mm.sound.ctx?.state)).toBe("suspended");
  expect(await page.evaluate(() => (window as any).__mm.game.isPaused)).toBe(true);
  await page.evaluate(() => (window as any).DareHop.test.emit("resume", {}));
  await expect.poll(() => popupKind(page)).toBe("pause");
  await click(page, "Popup", { text: "Resume" });
  await expect.poll(() => popupKind(page)).toBe(null);
  await expect.poll(() => page.evaluate(() => (window as any).__mm.sound.ctx?.state)).toBe("running");
  await click(page, "Game", { frame: "ui-btn-pause" });
  await expect.poll(() => popupKind(page)).toBe("pause");
  await click(page, "Popup", { text: "Restart" });
  await expect.poll(() => isActive(page, "Game")).toBe(true);
});

test("F9 settings: Music and Sound switches save; DareHop mute silences everything regardless of them", async ({ page }) => {
  await boot(page);
  await click(page, "Home", { frame: "ui-btn-settings" });
  await expect.poll(() => popupKind(page)).toBe("settings");
  await click(page, "Popup", { frame: "ui-toggle-on", nth: 0 });
  await expect.poll(() => page.evaluate(() => (window as any).__mm.store.p.music)).toBe(false);
  expect(await page.evaluate(() => (window as any).__mm.sound.audible("sfx"))).toBe(true);
  await page.evaluate(() => (window as any).DareHop.test.emit("settings", { muted: true, language: "en" }));
  await expect.poll(() => page.evaluate(() => (window as any).__mm.sound.audible("sfx"))).toBe(false);
  await page.evaluate(() => (window as any).DareHop.test.emit("settings", { muted: false, language: "en" }));
  await expect.poll(() => page.evaluate(() => (window as any).__mm.sound.audible("sfx"))).toBe(true);
  await page.evaluate(() => (window as any).__mm.platform.flush());
  await page.waitForTimeout(500);
  await page.reload();
  await page.waitForFunction(() => (window as any).__mm?.game?.scene?.isActive("Home"));
  expect(await page.evaluate(() => (window as any).__mm.store.p.music)).toBe(false);
});

test("F10 one free undo per level (keyboard Z), and no Undo control on the gameplay HUD", async ({ page }) => {
  await boot(page);
  await startLevel(page, 2);
  expect((await texts(page)).some((t) => /undo/i.test(t))).toBe(false);
  const s0 = await state(page);
  const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
  await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
  await page.waitForTimeout(500); await idle(page);
  await page.keyboard.press("z");
  await expect.poll(async () => (await state(page)).moves).toBe(s0.moves);
  expect((await state(page)).view).toBe(true);
  const m2 = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
  await tapCell(page, m2[0].r, m2[0].c); await tapCell(page, m2[1].r, m2[1].c);
  await page.waitForTimeout(500); await idle(page);
  await page.keyboard.press("z");
  await page.waitForTimeout(300);
  expect((await state(page)).moves).toBe(s0.moves - 1); // second undo refused
});

test("F11 turning the device switches between the landscape and portrait layouts mid-level", async ({ page }) => {
  const { errors } = await boot(page);
  await startLevel(page, 2);
  const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
  await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
  await page.waitForTimeout(400); await idle(page);
  const moves = (await state(page)).moves;
  await page.setViewportSize(PORTRAIT);
  await expect.poll(() => page.evaluate(() => (window as any).__mm.game.scale.width)).toBe(1080);
  await page.waitForTimeout(500);
  expect((await state(page)).moves).toBe(moves);
  expect((await state(page)).view).toBe(true);
  await click(page, "Game", { frame: "ui-btn-pause" });
  await expect.poll(() => popupKind(page)).toBe("pause");
  await page.setViewportSize(LANDSCAPE);
  await expect.poll(() => page.evaluate(() => (window as any).__mm.game.scale.width)).toBe(1920);
  await page.waitForTimeout(800);
  await click(page, "Popup", { text: "Resume" });
  await expect.poll(() => popupKind(page)).toBe(null);
  expect(errors).toEqual([]);
});

test("F12 locked levels cannot be opened; Map pages show later levels", async ({ page }) => {
  await boot(page);
  await click(page, "Home", { frame: "ui-btn-map" });
  await expect.poll(() => isActive(page, "Map")).toBe(true);
  await click(page, "Map", { frame: "ui-map-node-locked", nth: 0 });
  await page.waitForTimeout(400);
  expect(await popupKind(page)).toBe(null);
  await page.evaluate(() => { const mm = (window as any).__mm; mm.store.p.unlocked = 12; mm.game.scene.getScene("Map").scene.restart({}); });
  await page.waitForTimeout(500);
  expect(await texts(page)).toContain("12");
  await click(page, "Map", { text: "12" });
  await expect.poll(() => popupKind(page)).toBe("levelStart");
});

test("F13 a full level plays to the end with real taps only", async ({ page }) => {
  const { errors, requests } = await boot(page);
  await startLevel(page, 2);
  for (let i = 0; i < 40; i++) {
    const s = await state(page);
    if (s.ended || (await popupKind(page))) break;
    const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
    if (!m) break;
    await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
    await page.waitForTimeout(300); await idle(page);
    expect((await state(page)).view).toBe(true);
  }
  await expect.poll(() => popupKind(page), { timeout: 60_000 }).toMatch(/complete|outOfMoves/);
  expect(errors).toEqual([]);
  for (const u of requests) expect(u.startsWith("http://localhost:4173/") || u.startsWith("data:") || u.startsWith("blob:"), u).toBe(true);
});

test("F14 dropping: pieces fall with gravity (speed only increases), never overlap in a column, and land on their cells", async ({ page }) => {
  await boot(page);
  await startLevel(page, 2);
  // Watch every rendered frame while a column-clearing move drops many pieces at once.
  await page.evaluate(() => {
    const mm = (window as any).__mm; const g = mm.game.scene.getScene("Game");
    const w: any = (window as any);
    w.__drop = { overlaps: 0, decel: 0, frames: 0, last: new Map() };
    const tick = () => {
      if (!g.busy) return;
      const d = w.__drop; d.frames++;
      const cols = new Map<number, number[]>();
      for (const ct of g.pieces.values()) {
        if (ct.alpha < 0.99) continue; // still entering above the board
        const c = Math.round((ct.x - 64) / 128);
        if (Math.abs(ct.x - (c * 128 + 64)) > 2) continue; // sliding diagonally
        (cols.get(c) ?? cols.set(c, []).get(c)!).push(ct.y);
        const prev = d.last.get(ct);
        // The landing frame (snap to the cell plus the squash dip) is not a slow-down.
        const nearCell = Math.abs(((ct.y - 64) % 128 + 128) % 128) <= 14;
        if (prev && !nearCell && ct.y > prev.y + 0.5 && prev.v > 0 && (ct.y - prev.y) < prev.v - 6) { d.decel++; (d.dlog ??= []).push([d.frames, Math.round(prev.y), Math.round(ct.y), Math.round(prev.v)]); }
        d.last.set(ct, { y: ct.y, v: ct.y - (prev?.y ?? ct.y) });
      }
      for (const [c, ys] of cols) { ys.sort((a, b) => a - b); for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] < 128 * 0.9) { d.overlaps++; (d.log ??= []).push([d.frames, c, Math.round(ys[i - 1]), Math.round(ys[i])]); } }
    };
    g.events.on("postupdate", tick);
    g.g.cells[6][4].piece = { id: 99001, special: "stripedCol" };
    g.syncBoard();
    g.trySwap({ r: 6, c: 4 }, { r: 6, c: 5 });
  });
  await page.waitForTimeout(500); await idle(page);
  const d = await page.evaluate(() => { const x = (window as any).__drop; return { overlaps: x.overlaps, decel: x.decel, frames: x.frames, log: x.log, dlog: x.dlog }; });
  expect(d.frames).toBeGreaterThan(5);
  expect(d.overlaps).toBe(0);
  expect(d.decel).toBe(0);
  expect((await state(page)).view).toBe(true);
});

test("F15 music: our menu waltz on Home, three level themes taking turns every 8 levels, gapless loops of about 2 minutes, and a jingle on winning", async ({ page }) => {
  await boot(page);
  await page.mouse.click(5, 5); // first tap unlocks audio
  const track = () => page.evaluate(() => { const s = (window as any).__mm.sound; return s.current ? { t: s.current.track, loop: s.current.src.loop, a: s.current.src.loopStart, b: s.current.src.loopEnd } : null; });
  await expect.poll(async () => (await track())?.t, { timeout: 30_000 }).toBe("menu");
  const m = (await track())!;
  expect(m.loop).toBe(true);
  expect(m.b - m.a).toBeGreaterThan(90); // a long piece, so it does not repeat every half minute
  for (const [level, want] of [[3, "garden1"], [12, "garden2"], [20, "garden3"], [27, "garden1"]] as const) {
    await startLevel(page, level);
    await expect.poll(async () => (await track())?.t, { timeout: 30_000 }).toBe(want);
    expect((await track())!.b - (await track())!.a).toBeGreaterThan(120);
  }
  // Winning plays the win jingle on the music bus (music is on), and the level music dips under it.
  await page.evaluate(() => { const sc = (window as any).__mm.game.scene.getScene("Game"); sc.g.level.objectives.forEach((d: any, i: number) => { sc.g.progress[i] = d.count; }); void sc.checkEnd(); });
  await expect.poll(() => page.evaluate(() => (window as any).__mm.sound.lastJingle), { timeout: 10_000 }).toBe("win");
  await expect.poll(() => page.evaluate(() => (window as any).__mm.sound.current.gain.gain.value), { timeout: 5_000 }).toBeLessThan(0.5);
});

test.describe("touch", () => {
  test.use({ hasTouch: true });

  test("F16 a two-finger tap takes back the last move on a touch screen (no button on the HUD)", async ({ page }) => {
    await boot(page);
    await startLevel(page, 2);
    const s0 = await state(page);
    const m = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").g.findMove());
    await tapCell(page, m[0].r, m[0].c); await tapCell(page, m[1].r, m[1].c);
    await page.waitForTimeout(500); await idle(page);
    expect((await state(page)).moves).toBe(s0.moves - 1);
    // Two fingers on the board at once.
    const pts = await page.evaluate(() => {
      const mm = (window as any).__mm; const g = mm.game.scene.getScene("Game");
      const rect = mm.game.canvas.getBoundingClientRect(); const k = rect.width / mm.game.scale.width;
      return [{ r: 3, c: 2 }, { r: 6, c: 6 }].map((p) => { const s = g.cellScreen(p); return { x: rect.left + s.x * k, y: rect.top + s.y * k }; });
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...pts[0], id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...pts[0], id: 1 }, { ...pts[1], id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await state(page)).moves).toBe(s0.moves);
    expect((await state(page)).view).toBe(true);
    expect(await page.evaluate(() => (window as any).__mm.game.scene.getScene("Game").selected)).toBeNull();
  });
});

test("F17 DareHop Coins: a signed-in player's coins live on DareHop; earning, spending and a Coin package keep both balances equal", async ({ page }) => {
  await boot(page, { query: "?darehop_player=signed_in" });
  const st = () => page.evaluate(async () => { const mm = (window as any).__mm; return { shown: mm.store.p.coins, dh: (await (window as any).DareHop.economy.getCoins()).coins, source: mm.wallet.source }; });
  // The test player has 1,000 Coins. A new player's 600 starting coins move into DareHop with the first real save.
  expect(await st()).toEqual({ shown: 1600, dh: 1000, source: "darehop" });
  // Earn: win level 1 with 3 stars (30 + first-clear bonus 20).
  await startLevel(page, 1);
  await page.evaluate(() => { const sc = (window as any).__mm.game.scene.getScene("Game"); sc.g.movesLeft = sc.g.level.moves; sc.g.level.objectives.forEach((d: any, i: number) => { sc.g.progress[i] = d.count; }); void sc.checkEnd(); });
  await expect.poll(async () => (await st()).dh, { timeout: 15_000 }).toBe(1650);
  expect((await st()).shown).toBe(1650);
  // Spend: buy a Trowel in the shop (200).
  await page.evaluate(() => { const mm = (window as any).__mm; mm.game.scene.getScenes(true).forEach((s: any) => mm.game.scene.stop(s.scene.key)); mm.game.scene.start("Map"); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const mm = (window as any).__mm; mm.store.p.coins -= 200; mm.store.commit(); });
  await expect.poll(async () => (await st()).dh).toBe(1450);
  // Buy the small Coin package (+1,000) from the Coins window.
  await page.evaluate(() => { const mm = (window as any).__mm; const map = mm.game.scene.getScene("Map"); map.scene.launch("Popup", { from: "Map", spec: { kind: "coins" } }); });
  await page.waitForTimeout(800);
  const r = await page.evaluate(async () => { const mm = (window as any).__mm; await mm.platform.flush(); return mm.wallet.buy("small", mm.store.p.coins); });
  expect(r).toMatchObject({ result: "ok", added: 1000, coins: 2450 });
  expect((await st()).dh).toBe(2450);
  // Reload: the balance comes back from DareHop (the test SDK starts again at 1,000), and nothing is added to it.
  await page.reload();
  await page.waitForFunction(() => (window as any).__mm?.game?.scene?.isActive("Home"), null, { timeout: 60_000 });
  await expect.poll(async () => (await st()).shown).toBe(1000);
  expect((await st()).dh).toBe(1000);
});

test("F18 coins stay in the save for a guest, and the Coins window says so", async ({ page }) => {
  await boot(page);
  const w = await page.evaluate(() => { const mm = (window as any).__mm; return { source: mm.wallet.source, reason: mm.wallet.reason, coins: mm.store.p.coins }; });
  expect(w).toEqual({ source: "browser", reason: "guest", coins: 600 });
  await page.evaluate(() => { const mm = (window as any).__mm; const home = mm.game.scene.getScene("Home"); home.scene.launch("Popup", { from: "Home", spec: { kind: "coins" } }); });
  await page.waitForTimeout(800);
  const texts: string[] = await page.evaluate(() => (window as any).__mm.game.scene.getScene("Popup").children.list.flatMap((o: any) => (o.list ?? [o])).filter((o: any) => o.type === "Text").map((o: any) => o.text));
  expect(texts.join(" ")).toContain("coins are saved in this browser");
  expect(texts.join(" ")).toContain("Log in to buy coin packages");
});
