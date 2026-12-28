/**
 * Co-op and duel: whole battles in Node, offline with computer players and "online" through a fake room
 * (referee + puppets), including the host leaving in the middle.
 */
import { describe, expect, it } from "vitest";
import { Battle, type HeroOpt } from "../src/core/battle";
import { Bot } from "../src/core/bot";
import { ARENAS } from "../src/data/arenas";
import { LEVELS } from "../src/data/levels";
import { FakeRoom, Session } from "../src/net/session";
import { STEP } from "../src/shared/physics/world";

const bots = (n: number, tanks = ["rookie", "bastion", "sapper", "skyhook"]): HeroOpt[] =>
  Array.from({ length: n }, (_, i) => ({ id: "p" + (i + 1), name: "P" + (i + 1), tank: tanks[i % 4] as HeroOpt["tank"], bot: true }));

function run(b: Battle, maxSec: number): Battle {
  for (let i = 0; i < maxSec / STEP && b.state === "play"; i++) b.step();
  return b;
}

describe("duel offline", () => {
  it.each([
    [2, 101],
    [2, 102],
    [4, 103],
    [4, 101],
  ])("%i computer tanks on arena %i: someone wins or the clock decides", (n, arena) => {
    const b = run(new Battle({ level: ARENAS.find((a) => a.n === arena)!, seed: 7, mode: "duel", heroes: bots(n) }), 200);
    expect(b.state).not.toBe("play");
    expect(b.winner).not.toBeNull();
    const top = Math.max(b.score.player, b.score.enemy);
    expect(top === b.duelTarget || b.timeLeft === 0).toBe(true);
    // the fight happened: both sides were wrecked or hurt
    expect(b.score.player + b.score.enemy).toBeGreaterThan(0);
    b.dispose();
  });
  it("teams: seats alternate left, right; team-mates start at the same end", () => {
    const b = new Battle({ level: ARENAS[0], seed: 1, mode: "duel", heroes: bots(4) });
    expect(b.heroes.map((h) => h.team)).toEqual(["player", "enemy", "player", "enemy"]);
    expect(b.heroes[0].tank.x).toBeLessThan(b.level.length / 2);
    expect(b.heroes[1].tank.x).toBeGreaterThan(b.level.length / 2);
    expect(b.heroes[1].tank.dir).toBe(-1);
    b.dispose();
  });
  it("a wrecked tank scores for the other team and comes back at its own end", () => {
    const b = new Battle({ level: ARENAS[0], seed: 1, mode: "duel", heroes: [{ id: "a", name: "A", tank: "rookie" }, { id: "b", name: "B", tank: "rookie" }] });
    for (let i = 0; i < 150; i++) b.step();
    b.damage(b.heroes[1].tank, 1e9, 0, 0);
    expect(b.heroes[1].down).toBe(true);
    expect(b.score.player).toBe(1);
    for (let i = 0; i < 4 / STEP; i++) b.step();
    expect(b.heroes[1].down).toBe(false);
    expect(b.heroes[1].tank.hp).toBe(b.heroes[1].tank.maxHp);
    expect(b.heroes[1].tank.maxHp).toBeGreaterThan(150);
    expect(b.heroes[1].tank.x).toBeGreaterThan(b.level.length - 12);
    b.dispose();
  });
});

describe("co-op offline", () => {
  it.each([1, 3, 5, 8, 10])("level %i with two computer players is won", (n) => {
    const b = run(new Battle({ level: LEVELS[n - 1], seed: 3, mode: "coop", heroes: bots(2) }), 400);
    expect(b.state).toBe("won");
    expect(b.heroes.every((h) => h.taken.length > 0)).toBe(true);
    b.dispose();
  });
  it("everyone wrecked at once is a loss; one wreck comes back", () => {
    const b = new Battle({ level: LEVELS[0], seed: 3, mode: "coop", heroes: [{ id: "a", name: "A", tank: "rookie" }, { id: "b", name: "B", tank: "rookie" }] });
    for (let i = 0; i < 30; i++) b.step();
    for (const h of b.heroes) if (h.offer) b.choose(0, h);
    for (let i = 0; i < 200; i++) b.step();
    b.damage(b.heroes[0].tank, 1e9, 0, 0);
    expect(b.heroes[0].down).toBe(true);
    expect(b.state).toBe("play");
    for (let i = 0; i < 7 / STEP; i++) b.step();
    expect(b.heroes[0].down).toBe(false);
    b.damage(b.heroes[0].tank, 1e9, 0, 0);
    b.damage(b.heroes[1].tank, 1e9, 0, 0);
    expect(b.state).toBe("lost");
    b.dispose();
  });
});

/** Players with their own Battle each, joined by a fake room; a Bot plays for every "human". */
function online(mode: "duel" | "coop", n: number, level = mode === "duel" ? ARENAS[0] : LEVELS[2], cpu = 0) {
  const room = new FakeRoom();
  const heroes: HeroOpt[] = Array.from({ length: n + cpu }, (_, i) => ({ id: "p" + (i + 1), name: "P" + (i + 1), tank: (["rookie", "bastion", "sapper", "skyhook"] as const)[i % 4], bot: i >= n }));
  const seats = heroes.slice(0, n).map((h, i) => {
    const link = room.join(h.id);
    const battle = new Battle({ level, seed: 11, mode, heroes, me: h.id, puppet: i > 0, online: true });
    return { id: h.id, battle, session: new Session(battle, link), bot: new Bot(true) };
  });
  return { room, seats };
}
type Table = ReturnType<typeof online>;
function playOnline(t: Table, maxSec: number, each?: (sec: number) => void): void {
  let live = t.seats;
  for (let i = 0; i < maxSec / STEP; i++) {
    t.room.now = i * STEP;
    each?.(i * STEP);
    live = t.seats.filter((s) => !(s as { left?: boolean }).left);
    if (live.every((s) => s.battle.state !== "play")) break;
    for (const s of live) {
      const b = s.battle;
      if (b.state === "play") {
        if (b.offer) b.choose(0);
        if (!b.hero.down) s.bot.update(b, STEP);
        b.step();
      }
      s.session.tick(STEP);
    }
    t.room.flush();
  }
  for (const s of live) s.session.flush();
  t.room.flush();
}
function limits(room: FakeRoom): { longest: number; perSec: number } {
  const per = new Map<string, number>();
  for (const l of room.log) per.set(`${l.from}@${Math.floor(l.at)}`, (per.get(`${l.from}@${Math.floor(l.at)}`) ?? 0) + 1);
  return { longest: Math.max(...room.log.map((l) => l.size)), perSec: Math.max(...per.values()) };
}

describe("online", () => {
  it("duel 1v1: both games agree on the score and the winner, inside the room limits", () => {
    const t = online("duel", 2);
    playOnline(t, 200);
    const [a, b] = t.seats.map((s) => s.battle);
    expect(a.winner).not.toBeNull();
    expect(b.winner).toBe(a.winner);
    expect([b.score.player, b.score.enemy]).toEqual([a.score.player, a.score.enemy]);
    expect(a.state === "won").toBe(b.state !== "won" || a.winner === "draw");
    const lim = limits(t.room);
    expect(lim.longest).toBeLessThan(4096);
    expect(lim.perSec).toBeLessThanOrEqual(20);
  });
  it("duel 2v2 with two computer tanks: the puppet's tanks stay close to the referee's", () => {
    const t = online("duel", 2, ARENAS[1], 2);
    let worst = 0;
    playOnline(t, 200, (sec) => {
      if (sec < 2 || Math.round(sec / STEP) % 30) return;
      const [a, b] = t.seats.map((s) => s.battle);
      a.heroes.forEach((h, i) => {
        if (!h.down && !b.heroes[i].down) worst = Math.max(worst, Math.abs(h.tank.x - b.heroes[i].tank.x));
      });
    });
    expect(t.seats[1].battle.winner).toBe(t.seats[0].battle.winner);
    expect(worst).toBeLessThan(4);
  });
  it("co-op, three players: the level is won on every screen with the same kills and cards", () => {
    const t = online("coop", 3);
    playOnline(t, 400);
    const [a, b, c] = t.seats.map((s) => s.battle);
    expect(a.state).toBe("won");
    expect(b.state).toBe("won");
    expect(c.state).toBe("won");
    expect(b.kills).toBe(a.kills);
    expect(b.heroes.map((h) => h.taken.join())).toEqual(a.heroes.map((h) => h.taken.join()));
    expect(b.enemiesLeft).toBe(0);
    const lim = limits(t.room);
    expect(lim.longest).toBeLessThan(4096);
    expect(lim.perSec).toBeLessThanOrEqual(20);
  });
  it("the host leaves in the middle: the next player is the referee, the computer drives the empty tank, the battle ends", () => {
    for (const mode of ["duel", "coop"] as const) {
      const t = online(mode, 3, undefined, mode === "duel" ? 1 : 0);
      let gone = false;
      playOnline(t, 400, (sec) => {
        if (sec > 6 && !gone) {
          gone = true;
          (t.seats[0] as { left?: boolean }).left = true;
          t.room.leave("p1");
          for (const s of t.seats.slice(1)) s.session.left("p1");
        }
      });
      const [, b, c] = t.seats.map((s) => s.battle);
      expect(t.room.hostId).toBe("p2");
      expect(b.puppet).toBe(false);
      expect(b.state).not.toBe("play");
      expect(c.state).not.toBe("play");
      if (mode === "duel") {
        expect(c.winner).toBe(b.winner);
        expect(b.heroes[0].gone).toBe(true);
      } else expect(c.state).toBe(b.state);
    }
  });
});
