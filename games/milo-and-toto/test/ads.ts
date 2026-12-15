// The break ad between levels: asked once, never after a very short try, and the game always goes on.
import { readFileSync } from "node:fs";
import { breakAd, BREAK_MIN_FRAMES } from "../src/shell/break-ad";
import { platform } from "../src/shell/platform";

type Check = (name: string, ok: boolean, info?: string) => void;

export async function adTests(check: Check) {
  const g = globalThis as unknown as Record<string, unknown>;
  let calls: string[] = [], plays: string[] = [];
  let on: Record<string, (d: unknown) => void> = {};
  /** Connects the real platform to a fake DareHop with these ads. */
  const connect = async (ads: unknown) => {
    calls = []; plays = []; on = {};
    g.window = { DareHop: {
      mode: "host", ads,
      init: async () => ({ environment: "portal", player: { status: "guest" }, capabilities: [], settings: { muted: false } }),
      on: (n: string, f: (d: unknown) => void) => { on[n] = f; },
      game: { gameplayStart: () => plays.push("start"), gameplayStop: () => plays.push("stop") },
      analytics: { event: async () => ({}) },
    } };
    await platform.init();
  };
  const ads = (answer: unknown) => ({ enabled: true, break: async (p: string) => { calls.push(p); return answer; } });
  const locks: boolean[] = [];
  const ask = (frames = BREAK_MIN_FRAMES, autoplay = false) => breakAd({ level: "1", frames, autoplay, lock: (v) => locks.push(v) });

  for (const status of ["viewed", "dismissed", "too_soon", "no_fill", "disabled", "busy", "error"]) {
    await connect(ads({ shown: status === "viewed", status }));
    check(`break ad "${status}": asked once, and the next level starts`, (await ask()) && calls.join() === "level_end");
  }
  await connect({ enabled: true, break: async () => { throw new Error("x"); } });
  check("a failing ad call never stops the game", await ask());
  await connect(ads({ shown: true, status: "viewed" }));
  check("no ad after a very short try, and none with ?autoplay", (await ask(BREAK_MIN_FRAMES - 1)) && (await ask(99999, true)) && calls.length === 0);

  await connect({ ...ads({ shown: true, status: "viewed" }), enabled: false });
  check("ads turned off: not asked, the game goes on", (await ask()) && calls.length === 0 && (await platform.adBreak("level_end")).status === "disabled");
  await connect(undefined);
  check("an older DareHop without ads: the game goes on", (await ask()) && (await platform.adBreak("level_end")).status === "disabled");

  let answer!: (r: unknown) => void;
  await connect({ enabled: true, break: (p: string) => { calls.push(p); return new Promise((r) => { answer = r; }); } });
  locks.length = 0;
  const first = ask();
  check("a double click asks for one ad and starts one level; the card is locked meanwhile", (await ask()) === false && calls.length === 1 && locks.join() === "true");
  answer({ shown: true, status: "viewed" });
  check("after the ad the card is free again", (await first) && locks.join() === "true,false");

  await connect(undefined);
  platform.gameplayStop(); plays = [];
  on.pause({}); platform.gameplayStart();
  check("no gameplayStart while DareHop pauses the game", plays.length === 0);
  on.resume({}); platform.gameplayStart();
  check("and one when play goes on after it resumes", plays.join() === "start");
  platform.gameplayStop();

  g.window = {}; g.document = { addEventListener() {}, hidden: false };
  await platform.init();
  check("without the SDK (the test site): the game goes on", (await ask()) && (await platform.adBreak("level_end")).status === "disabled");

  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  check("only the two buttons of the level-complete card lead to a break ad", (main.match(/void afterBreak\(/g) ?? []).length === 2 && (main.match(/await breakAd\(/g) ?? []).length === 1);
}
