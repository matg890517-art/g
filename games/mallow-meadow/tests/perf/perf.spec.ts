/**
 * Phone speed check (not part of `npm run test:e2e`; run with `npm run test:perf`).
 *
 * Plays real levels with the CPU slowed 4x (Chrome DevTools throttling, roughly a mid-range phone)
 * and times the game's own work each frame: input, game logic, tweens, particles and building the
 * draw list. Drawing itself runs on the GPU, which this cloud machine does not have, so it is not
 * counted here. 60 fps leaves 16.7 ms per frame. Our part must fit in that on the slowed CPU for 95% of
 * frames; a real phone's CPU does the same work about 4x faster, leaving the rest of the frame for the GPU.
 * Last run (v1.2.0): typical frame 4-6 ms slowed, 95% of frames 11.5-15.6 ms. A CPU profile of the
 * same run shows the game's own code under 1% of samples; the rest is the browser's software drawing.
 */
import { expect, test } from "@playwright/test";
import { boot, idle, LANDSCAPE, PORTRAIT, startLevel } from "../e2e/helpers";

const BUDGET_P95_MS = 16.7;

for (const [name, size] of [["portrait", PORTRAIT], ["landscape", LANDSCAPE]] as const) {
  test(`P1 frame work stays inside the 60 fps budget on a 4x slower CPU (${name})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(size);
    await boot(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const results: Record<string, unknown>[] = [];
    for (const level of [1, 47, 96]) {
      await startLevel(page, level);
      await page.waitForTimeout(800);
      await page.evaluate(() => {
        const mm = (window as any).__mm; const loop = mm.game.loop;
        const w = window as any; w.__perf = [];
        if (!w.__perfOrig) w.__perfOrig = loop.callback;
        loop.callback = (t: number, d: number) => { const s = performance.now(); w.__perfOrig(t, d); w.__perf.push(performance.now() - s); };
      });
      // Play six moves, biggest cascades first (the busiest frames).
      for (let i = 0; i < 6; i++) {
        const done = await page.evaluate(() => {
          const sc = (window as any).__mm.game.scene.getScene("Game");
          if (sc.ended) return true;
          const m = sc.g.findMove(); if (!m) return true;
          void sc.trySwap(m[0], m[1]); return false;
        });
        if (done) break;
        await page.waitForTimeout(300); await idle(page); await page.waitForTimeout(200);
      }
      const t: number[] = await page.evaluate(() => (window as any).__perf.slice(5));
      t.sort((a, b) => a - b);
      const q = (p: number) => +t[Math.min(t.length - 1, Math.floor(p * t.length))].toFixed(2);
      results.push({ level, frames: t.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) });
    }
    console.log(name, JSON.stringify(results));
    test.info().annotations.push({ type: "perf", description: `${name} ${JSON.stringify(results)}` });
    for (const r of results) expect(r.p95 as number).toBeLessThan(BUDGET_P95_MS);
  });
}
