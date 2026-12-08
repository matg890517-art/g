/* Background music score (1.6.0): our own chords and melodies, deterministic per bar. */
import { describe, expect, it } from "vitest";
import { MOODS, barNotes } from "../src/music";
import { emptySave, normalizeSave } from "../src/store";

describe("music", () => {
  it("each bar is the same every time it plays (no random drift)", () => {
    for (const mood of ["calm", "rush"] as const) {
      for (let bar = 0; bar < 40; bar++) expect(barNotes(mood, bar)).toEqual(barNotes(mood, bar));
    }
  });

  it("calm: chords loop every 4 bars, melody stays in the scale, a rest bar every 4th", () => {
    const m = MOODS.calm;
    for (let bar = 0; bar < 32; bar++) {
      const notes = barNotes("calm", bar);
      const keys = notes.filter((n) => n.inst === "keys" && n.step === 0).map((n) => n.midi);
      expect(keys).toEqual(m.chords[bar % 4]);
      const tinks = notes.filter((n) => n.inst === "tink");
      tinks.forEach((n) => expect(m.scale).toContain(n.midi));
      if (bar % 4 === 3) expect(tinks.length).toBe(0);
      notes.forEach((n) => { expect(n.step).toBeGreaterThanOrEqual(0); expect(n.step).toBeLessThan(16); });
    }
    expect(m.bpm).toBe(78);
  });

  it("calm melody changes across bars (not one short loop)", () => {
    const phrases = new Set<string>();
    for (let bar = 0; bar < 32; bar++) phrases.add(JSON.stringify(barNotes("calm", bar).filter((n) => n.inst === "tink")));
    expect(phrases.size).toBeGreaterThan(10);
  });

  it("rush: kick on every beat; intensity adds sixteenth hats and a high arpeggio", () => {
    const calm = barNotes("rush", 5, 0), hot = barNotes("rush", 5, 1);
    expect(calm.filter((n) => n.inst === "kick").map((n) => n.step)).toEqual([0, 4, 8, 12]);
    expect(calm.filter((n) => n.inst === "hat").length).toBe(8);
    expect(hot.filter((n) => n.inst === "hat").length).toBe(16);
    expect(hot.filter((n) => n.inst === "arp").length).toBeGreaterThan(calm.filter((n) => n.inst === "arp").length);
    expect(MOODS.rush.bpm).toBe(120);
  });

  it("music is on by default and the choice is saved", () => {
    expect(emptySave().music).toBe(true);
    expect(normalizeSave({ music: false }).music).toBe(false);
    expect(normalizeSave({}).music).toBe(true);
  });
});
