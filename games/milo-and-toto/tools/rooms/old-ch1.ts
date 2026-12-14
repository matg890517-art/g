// Chapter 1 rooms kept from 5.0.0 (renumbered).
import { Grid, type Source, doorOpen, liftAt, boxRests, star } from "../kit";
import { TILE } from "../../src/sim/types";

// ============================ 1-3 Over the Wall ============================
// Toto stands on Milo to get through the window, then holds the plate so the gate opens for Milo.
export const OverTheWall: Source = (() => {
  const g = new Grid();
  g.rect(11, 1, 11, 8) // wall above the window (rows 9–10 stay open)
    .rect(5, 11, 7, 11, "=") // high ledge, left
    .rect(22, 11, 24, 11, "="); // high ledge, right
  return {
    level: {
      id: "1-3", name: "Over the Wall", grid: g,
      spawns: { small: [3, 14], big: [5, 14] }, exit: { x: 25, y: 13, w: 3, h: 2 },
      stars: [{ x: 6, y: 10 }, { x: 11, y: 10 }, { x: 23, y: 10 }],
      doors: [{ id: "a", x: 11, y: 11, h: 4 }],
      buttons: [{ x: 15, y: 14, links: ["a"] }],
      posters: [{ x: 2, y: 7, who: 0 }, { x: 6, y: 7, who: 1 }],
      hint: "Toto can stand on Milo's head.",
      hints: ["The window in the wall is too high for Toto alone.", "Milo waits by the wall, Toto climbs onto his head and jumps through. The plate behind the wall opens the gate."],
      intro: "Two heads are higher than one.", first: 0,
    },
    bot: [
      [{ after: "m6" }, { jumpTo: 6 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 9 }, { signal: "t-down" },
        { after: "m10" }, { jumpTo: 10 }, { wait: 6 }, { jumpTo: 13, hold: 40 }, { go: 15 }, { signal: "open" },
        { after: "m-through" }, { go: 20 }, { after: "m23" }, { jumpTo: 23 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 25 }, { go: 25 }],
      [{ go: 6 }, { signal: "m6" }, { until: star(0) }, { after: "t-down" }, { go: 10 }, { signal: "m10" }, { after: "open" }, { until: doorOpen(0) },
        { go: 14 }, { signal: "m-through" }, { go: 23 }, { signal: "m23" }, { until: star(2) }, { wait: 10 }, { go: 26 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-5 Kick It In ============================
// The stone starts on the ledge plate, so the low gate is open. Toto must push it down and stand on
// the plate himself; then Milo kicks the stone through the tunnel onto the plate that opens the way out.
export const KickItIn: Source = (() => {
  const g = new Grid();
  g.rect(1, 13, 4, 13) // ledge over the low tunnel
    .rect(13, 1, 13, 10) // wall above the exit gate
    .rect(7, 11, 9, 11, "=") // high ledge in the yard
    .rect(26, 11, 28, 11, "="); // high ledge in the exit room
  return {
    level: {
      id: "1-5", name: "Kick It In", grid: g,
      spawns: { small: [6, 14], big: [9, 14] }, exit: { x: 24, y: 13, w: 3, h: 2 },
      stars: [{ x: 2, y: 14 }, { x: 8, y: 10 }, { x: 27, y: 10 }],
      breaks: [{ x: 4, y: 14, h: 1 }],
      doors: [{ id: "t", x: 3, y: 14, h: 1 }, { id: "g", x: 13, y: 11, h: 4 }],
      buttons: [{ x: 3, y: 12, links: ["t"] }, { x: 1, y: 14, links: ["g"] }],
      boxes: [{ x: 3, y: 12 }],
      hint: "Milo's kick breaks cracked stone and sends small stones sliding far.",
      hints: ["Someone has to stand on the ledge plate while the stone goes through the tunnel.", "Toto pushes the stone off the ledge and stands on the plate. Milo kicks the stone into the tunnel."],
      intro: "Some places only a stone can reach.", first: 1,
    },
    bot: [
      [{ after: "cracked" }, { go: 5 }, { go: 4, tol: 6 }, { go: 2 }, { go: 5 }, { signal: "gem" },
        { after: "m8" }, { jumpTo: 8 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 10 }, { go: 5 }, { signal: "t-yard" },
        { after: "clear" }, { jumpTo: 4 }, { wait: 4 }, { jumpTo: 1 }, { wait: 4 }, { goPx: 4 * TILE + 26 }, { until: boxRests(0) }, { go: 3 }, { signal: "on-plate" },
        { after: "kicked" }, { until: (w) => w.s.pressed[1] }, { go: 6 }, { until: doorOpen(1) }, { go: 20 }, { after: "m27" }, { go: 25 }, { jumpTo: 27 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 24 }, { go: 24 }],
      [{ goPx: 5 * TILE + 4 }, { face: -1 }, { kick: true }, { signal: "cracked" }, { after: "gem" }, { go: 8 }, { signal: "m8" }, { until: star(1) },
        { after: "t-yard" }, { go: 10 }, { signal: "clear" }, { after: "on-plate" }, { goPx: 6 * TILE + 20 }, { face: -1 }, { kick: true }, { signal: "kicked" },
        { until: (w) => w.s.pressed[1] }, { until: doorOpen(1) }, { go: 27 }, { signal: "m27" }, { until: star(2) }, { wait: 10 }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

