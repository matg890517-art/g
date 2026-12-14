// Chapter 1 · Jungle Edge: the basics. Each room adds one thing: kicking and tunnels, plates,
// standing on Milo's head, trapdoors, kicking a stone where nobody can go.
import { Grid, type Source, doorOpen, star } from "../kit";
import { TILE } from "../../src/sim/types";
import { OverTheWall, KickItIn } from "./old-ch1";

// ============================ 1-1 Meet Up ============================
// The two start apart. Toto runs along the top and slips through a low tunnel; Milo kicks the
// cracked wall on the ground floor. They meet at the treasure.
const MeetUp: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 22, 9) // Toto's floor
    .rect(10, 1, 13, 7) // block over the low tunnel (row 8 stays open)
    .rect(14, 10, 14, 12) // wall above the cracked stone
    .rect(19, 14, 20, 14) // step
    .rect(25, 11, 27, 11, "="); // ledge over the treasure
  return {
    level: {
      id: "1-1", name: "Meet Up", grid: g,
      spawns: { small: [3, 8], big: [3, 14] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 6, y: 6 }, { x: 18, y: 5 }, { x: 20, y: 11 }],
      breaks: [{ x: 14, y: 13, h: 2 }],
      posters: [{ x: 2, y: 5, who: 0 }, { x: 6, y: 11, who: 1 }],
      hint: "Milo's kick breaks cracked stone. Toto fits through low gaps.",
      hints: ["Toto takes the top path, Milo the bottom one.", "Milo walks up to the cracked wall and kicks it. Toto runs through the low tunnel and jumps down at the end."],
      intro: "Two explorers, two paths.", first: 0,
    },
    bot: [
      [{ go: 6 }, { jump: 0 }, { wait: 4 }, { go: 18 }, { jump: 0 }, { wait: 4 }, { go: 26 }, { go: 26 }],
      [{ goPx: 14 * TILE + 4 - 20 }, { face: 1 }, { kick: true }, { wait: 10 }, { go: 18 }, { jumpTo: 19 }, { wait: 4 }, { go: 20 }, { jump: 0 }, { wait: 4 }, { go: 25 }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-2 Hold the Gate ============================
// A plate holds its gate open only while someone stands on it. Toto lets Milo out; Milo holds the
// next gate for Toto; Toto holds it from the inside for Milo.
const HoldTheGate: Source = (() => {
  const g = new Grid();
  g.rect(13, 9, 28, 9) // Milo's floor
    .rect(14, 1, 14, 5) // wall above Milo's gate
    .rect(21, 10, 21, 11) // wall above the treasure gate
    .rect(4, 13, 6, 13, "="); // ledge
  return {
    level: {
      id: "1-2", name: "Hold the Gate", grid: g,
      spawns: { small: [3, 14], big: [25, 8] }, exit: { x: 24, y: 13, w: 4, h: 2 },
      stars: [{ x: 5, y: 11 }, { x: 27, y: 6 }, { x: 27, y: 12 }],
      doors: [{ id: "a", x: 14, y: 6, h: 3 }, { id: "b", x: 21, y: 12, h: 3 }],
      buttons: [{ x: 8, y: 14, links: ["a"] }, { x: 17, y: 14, links: ["b"] }, { x: 23, y: 14, links: ["b"] }],
      hint: "A plate keeps its gate open only while someone stands on it.",
      hints: ["The lamp colour tells you which plate works which gate.", "Toto opens Milo's gate. Then Milo holds the treasure gate, and Toto holds it from the inside."],
      intro: "Hold it for me!", first: 1,
    },
    bot: [
      [{ go: 3 }, { jumpTo: 5 }, { wait: 4 }, { jump: 0 }, { wait: 4 }, { go: 8 }, { signal: "a" }, { after: "m-down" }, { go: 16 }, { after: "b" }, { until: doorOpen(1) },
        { go: 27 }, { jump: 0 }, { wait: 4 }, { go: 23 }, { signal: "c" }, { after: "m-in" }, { go: 26 }],
      [{ go: 27 }, { jump: 0 }, { wait: 4 }, { after: "a" }, { until: doorOpen(0) }, { go: 11 }, { signal: "m-down" }, { go: 17 }, { signal: "b" },
        { after: "c" }, { until: doorOpen(1) }, { go: 25 }, { signal: "m-in" }],
    ],
    minStars: 3,
  };
})();

// ============================ 1-4 Trapdoor ============================
// The way to the treasure is down through a trapdoor. The plate below is heavy: Milo has to go
// down first and hold it, or Toto is stuck down there with nobody to let Milo through.
const Trapdoor: Source = (() => {
  const g = new Grid();
  g.rect(1, 9, 28, 9) // upper floor
    .rect(13, 9, 14, 9, ".") // the trapdoor's hole
    .rect(9, 12, 10, 12, "="); // ledge below
  return {
    level: {
      id: "1-4", name: "Trapdoor", grid: g,
      spawns: { small: [3, 8], big: [22, 8] }, exit: { x: 23, y: 13, w: 5, h: 2 },
      stars: [{ x: 2, y: 13 }, { x: 27, y: 4 }, { x: 20, y: 12 }],
      doors: [{ id: "h", x: 13, y: 9, h: 1, w: 2 }],
      buttons: [{ x: 20, y: 8, links: ["h"] }, { x: 5, y: 14, heavy: true, links: ["h"] }],
      hint: "A trapdoor opens under whoever stands on it.",
      hints: ["The plate downstairs is a heavy one.", "Milo stands on the trapdoor and Toto opens it. Downstairs, Milo holds the heavy plate so Toto can follow."],
      intro: "The only way is down.", first: 0,
    },
    bot: [
      [{ after: "m27" }, { go: 25 }, { jumpTo: 27 }, { wait: 6 }, { jump: 0 }, { wait: 4 }, { go: 24 }, { signal: "t-off" }, { after: "on-hatch" }, { go: 20 }, { signal: "open" },
        { after: "q" }, { until: doorOpen(0) }, { go: 12 }, { go: 25 }, { go: 25 }],
      [{ go: 27 }, { signal: "m27" }, { until: star(1) }, { after: "t-off" }, { goPx: 14 * TILE }, { signal: "on-hatch" }, { after: "open" },
        { until: (w) => w.s.chars[1].y > 10 * TILE }, { until: (w) => w.s.chars[1].grounded }, { go: 20 }, { jump: 0 }, { wait: 4 }, { go: 2 }, { go: 5 }, { signal: "q" },
        { until: (w) => w.s.chars[0].y > 10 * TILE && w.s.chars[0].grounded }, { go: 24 }],
    ],
    minStars: 3,
  };
})();

export const ch1: Source[] = [MeetUp, HoldTheGate, OverTheWall, Trapdoor, KickItIn];
