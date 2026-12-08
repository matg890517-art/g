import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TRACK_FILE, trackForLevel } from "../../src/audio/sound";

describe("music (our own pieces)", () => {
  it("R-A1 the written music passes the composer's checks (beat-1 notes in the chord, no semitone clashes, instrument ranges)", () => {
    const out = execFileSync("node", ["tools/compose_music.mjs", "--check"], { encoding: "utf8" });
    expect(out.match(/checks ok/g)?.length).toBe(6);
  });

  it("R-A2 every track the game plays is rendered; loops are long (menu over 90 s, levels over 2 minutes)", () => {
    const info = JSON.parse(readFileSync("public/art/music/music.json", "utf8"));
    for (const [t, f] of Object.entries(TRACK_FILE)) {
      expect(existsSync(`public/art/music/${f}.mp3`), f).toBe(true);
      if (t.startsWith("jingle")) { expect(info[f].seconds).toBeLessThan(9); continue; }
      expect(info[f].loopEnd - info[f].loopStart).toBeGreaterThan(t === "menu" ? 90 : 120);
    }
  });

  it("R-A3 level themes take turns every 8 levels (one map page)", () => {
    expect([1, 8, 9, 16, 17, 24, 25, 120].map(trackForLevel)).toEqual(["garden1", "garden1", "garden2", "garden2", "garden3", "garden3", "garden1", "garden3"]);
  });
});
