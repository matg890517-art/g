/*
 * editor.test.ts — the ?edit editor's pure helpers: painting, resizing, export and import.
 */
import { describe, expect, it } from "vitest";
import { LEVEL_TEXTS } from "../src/core/levels";
import { parseLevel } from "../src/core/parse";
import { blankLevel, paint, padded, readLevelSource, resize, toLevelSource, trim } from "../src/editor/format";
import { solve } from "../src/core/solver";

const plain = (l: ReturnType<typeof parseLevel>) => JSON.parse(JSON.stringify({ ...l, tiles: [...l.tiles], switchAt: [...l.switchAt], bridgeAt: [...l.bridgeAt] }));

describe("level editor helpers", () => {
  it("export → import gives back the same level, for every level", () => {
    for (const t of LEVEL_TEXTS) {
      const back = readLevelSource(toLevelSource(t));
      expect(plain(parseLevel(back))).toEqual(plain(parseLevel(trim(t))));
      expect(back.best).toBe(t.best);
      expect(back.tip).toBe(t.tip);
    }
  });

  it("import reads JSON, comments, trailing commas and a colon inside a string", () => {
    const t = readLevelSource(`{
      id: 7, name: "A: B", best: 3, // a comment
      tip: "Careful, tip: stand up",
      map: ["@oG",],
    },`);
    expect(t).toMatchObject({ id: 7, name: "A: B", best: 3, tip: "Careful, tip: stand up", map: ["@oG"] });
    expect(readLevelSource(JSON.stringify({ id: 1, name: "j", best: 2, map: ["@oG"] })).map).toEqual(["@oG"]);
    expect(() => readLevelSource(`{ id: 1 }`)).toThrow();
  });

  it("painting a start, hole, pad or cube spot moves it; switches get a definition", () => {
    let t = blankLevel();
    t = paint(t, 0, 0, "@");
    expect(padded(t).join("").split("@").length - 1).toBe(1);
    expect(padded(t)[0][0]).toBe("@");
    expect(padded(t)[1][1]).toBe("o");
    t = paint(t, 3, 0, "b");
    t = paint(t, 2, 0, "1");
    expect(t.sw).toEqual({ "1": "soft toggle b" });
    t = paint(t, 2, 0, "o");
    expect(t.sw).toBeUndefined();
  });

  it("resize keeps the top-left part and stays within limits; trim removes empty sky", () => {
    const t = blankLevel();
    const big = resize(t, 14, 9);
    expect(big.map.length).toBe(9);
    expect(big.map.every((r) => r.length === 14)).toBe(true);
    expect(big.map[1].slice(0, 3)).toBe("o@o");
    expect(resize(t, 99, 1).map.length).toBe(3);
    expect(trim(big).map).toEqual(trim(t).map);
  });

  it("the blank level can be finished", () => {
    expect(solve(parseLevel(blankLevel()))).not.toBeNull();
  });
});
