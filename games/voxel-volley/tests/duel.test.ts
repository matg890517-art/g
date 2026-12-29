/** Duel arenas: the same from both ends, and a practice duel on each one comes to an end. */
import { describe, expect, it } from "vitest";
import { Battle } from "../src/core/battle";
import { ARENAS, DUEL_HP, duelMission } from "../src/core/duel";
import { wallsFor } from "../src/core/missions";

const make = (i: number, autoplayError = 4) =>
  new Battle(duelMission(ARENAS[i], "Rusty"), { seed: 5 + i, upgrades: { armor: 0, damage: 0, fuel: 0 }, unlockedShells: ["shell", "rocket", "cluster"], autoplay: true, autoplayError });

describe.each(ARENAS.map((a, i) => [a.name, i] as const))("%s", (_name, i) => {
  it("has the same walls, props, height and health at both ends", () => {
    const a = ARENAS[i];
    const m = duelMission(a, "Rusty");
    const key = (o: { x: number; z: number }) => `${o.x},${o.z}`;
    const walls = wallsFor(m).map(key).sort();
    expect(walls).toEqual(wallsFor(m).map((w) => key({ x: -w.x || 0, z: a.distance - w.z })).sort());
    expect(m.playerRise).toBe(m.enemyRise);
    const b = make(i);
    expect(b.player.maxHp).toBe(DUEL_HP);
    expect(b.enemy.maxHp).toBe(DUEL_HP);
    expect(b.player.y).toBeCloseTo(b.enemy.y, 1);
  });
  it("a practice duel ends with a winner", () => {
    const b = make(i);
    for (let t = 0; t < 60 * 600 && !b.result; t++) b.update(1 / 60);
    expect(b.result).not.toBeNull();
  });
});
