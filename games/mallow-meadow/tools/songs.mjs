/**
 * Mallow Meadow's music, written for this game (see tools/compose_music.mjs for how it becomes MIDI).
 *
 * Melodies: "NOTE:beats", r = rest. Chords: one cell per bar; "Am7 D7" splits the bar in two.
 * GM programs (0-based): 8 Celesta, 9 Glockenspiel, 10 Music Box, 11 Vibraphone, 12 Marimba,
 * 24 Nylon Guitar, 32 Acoustic Bass, 45 Pizzicato Strings, 46 Harp, 48/49 Strings, 70 Bassoon,
 * 71 Clarinet, 73 Flute, 79 Ocarina, 108 Kalimba.
 *
 * Direction: a candy greenhouse. Gentle, warm and light; nothing fast or loud, so it can play behind
 * a whole level without tiring. Long loops (about 2 minutes) with changing sections, so a level does
 * not hear the same 30 seconds over and over.
 */

/* ------------------------------------------------------------------ Menu */

const greenhouseWaltz = {
  file: "mm_menu_greenhouse_waltz",
  name: "Greenhouse Waltz",
  bpm: 96, beatsPerBar: 3, seed: 11,
  parts: {
    box: { ch: 0, prog: 10, vol: 96, pan: 58, rev: 70, lead: true, playable: [60, 96] },
    flute: { ch: 1, prog: 73, vol: 88, pan: 70, rev: 64, lead: true, playable: [60, 93] },
    glock: { ch: 2, prog: 9, vol: 62, pan: 76, rev: 70, lead: true, playable: [67, 108] },
    harp: { ch: 3, prog: 46, vol: 84, pan: 50, rev: 60, range: [55, 72], vel: 66 },
    bass: { ch: 4, prog: 45, vol: 112, pan: 64, rev: 40, range: [38, 50], vel: 90 },
    strings: { ch: 5, prog: 49, vol: 70, pan: 64, rev: 72, range: [53, 74], vel: 48 },
    celesta: { ch: 6, prog: 8, vol: 70, pan: 84, rev: 72, range: [72, 88], vel: 56 },
    perc: { drums: true, vol: 70, rev: 50, vel: 34 },
  },
  sections: {
    intro: { chords: ["F", "Bb/F", "F", "C7"] },
    A: {
      chords: ["F", "F", "Bb", "F", "Gm", "C7", "F", "C", "F", "F/A", "Bb", "Bbm", "F/C", "C7", "F", "C7"],
      melody: `A4:2 C5:1 | F5:2 C5:1 | D5:2 F5:1 | C5:3 | Bb4:2 D5:1 | C5:1 E5:1 G5:1 | F5:2 A5:1 | G5:3 |
               A4:2 C5:1 | F5:2 A5:1 | Bb5:1 F5:1 G5:1 | F5:2 Db5:1 | C5:1 F5:1 A5:1 | G5:2 E5:1 | F5:3 | r:2 C5:1`,
    },
    B: {
      chords: ["Dm", "Bb", "F", "C", "Dm", "Bb", "Gm7", "C7", "Bb", "C", "Am", "Dm", "Gm", "C7", "F", "C7"],
      melody: `D5:1 E5:0.5 F5:0.5 A5:1 | Bb5:2 F5:1 | A5:1 G5:0.5 F5:0.5 C5:1 | E5:2 r:1 | F5:1 E5:0.5 D5:0.5 A4:1 | D5:2 F5:1 |
               G5:1 F5:1 D5:1 | E5:3 | D5:1 F5:1 Bb5:1 | C6:2 Bb5:1 | A5:1 G5:0.5 E5:0.5 C5:1 | F5:2 D5:1 | Bb4:1 D5:1 G5:1 |
               E5:1 G5:1 Bb5:1 | A5:3 | G5:1 E5:1 C5:1`,
    },
    tag: { chords: ["Bb", "Bbm", "F/C", "C7"], melody: `D5:3 | Db5:3 | C5:3 | r:3` },
  },
  form: [
    { use: "intro", layers: { harp: "waltz", bass: "bass-root" } },
    { use: "A", lead: { box: 0 }, layers: { harp: "waltz", bass: "bass-root" }, drums: { perc: "triangle" } },
    { use: "B", lead: { flute: 0 }, melodyVel: 84, layers: { harp: "arp-waltz", bass: "bass-root", strings: "pad" } },
    { use: "A", lead: { flute: 0, glock: 12 }, layers: { harp: "waltz", bass: "bass-root", strings: "pad", celesta: "bells" }, drums: { perc: "shaker-waltz" } },
    { use: "tag", lead: { flute: 0 }, melodyVel: 80, layers: { harp: "arp-waltz", bass: "bass-root", strings: "pad" } },
  ],
};

/* ---------------------------------------------------------- Level theme 1 */

const gardenPath = {
  file: "mm_level1_garden_path",
  name: "Garden Path",
  bpm: 104, beatsPerBar: 4, seed: 21,
  parts: {
    flute: { ch: 0, prog: 73, vol: 86, pan: 60, rev: 60, lead: true, playable: [60, 96] },
    clarinet: { ch: 1, prog: 71, vol: 86, pan: 70, rev: 58, lead: true, playable: [50, 91] },
    celesta: { ch: 2, prog: 8, vol: 70, pan: 80, rev: 70, lead: true, range: [72, 88], vel: 58 },
    marimba: { ch: 3, prog: 12, vol: 86, pan: 48, rev: 48, range: [55, 74], vel: 66 },
    guitar: { ch: 4, prog: 24, vol: 74, pan: 78, rev: 50, range: [55, 69], vel: 58 },
    bass: { ch: 5, prog: 32, vol: 108, pan: 64, rev: 30, range: [36, 50], vel: 84 },
    strings: { ch: 6, prog: 49, vol: 62, pan: 64, rev: 72, range: [55, 76], vel: 46 },
    perc: { drums: true, vol: 64, rev: 40, vel: 40 },
  },
  sections: {
    intro: { chords: ["G", "Em", "C", "D"] },
    A: {
      chords: ["G", "Em", "C", "D", "G", "Em", "Am7 D7", "G"],
      melody: `B4:1 D5:1 G5:2 | E5:2 r:1 B4:1 | C5:1 E5:1 G5:1.5 E5:0.5 | F#5:3 r:1 |
               D5:1 G5:1 B5:1.5 A5:0.5 | G5:1 E5:1 B4:2 | A4:1 C5:1 D5:1 F#5:1 | G5:3 r:1`,
    },
    A2: {
      chords: ["G", "Em", "C", "D", "G", "Em", "Am7 D7", "G"],
      melody: `B4:1 D5:1 G5:2 | E5:2 r:1 B4:1 | C5:1 E5:1 G5:1.5 E5:0.5 | F#5:3 r:1 |
               B5:1 A5:0.5 G5:0.5 D5:2 | E5:1 G5:1 B5:2 | A5:1 G5:1 F#5:1 A5:1 | G5:2 r:2`,
    },
    B: {
      chords: ["C", "D", "Bm", "Em", "Am7", "D", "C", "D7"],
      melody: `E5:2 G5:1 E5:1 | F#5:2 A5:2 | D5:2 F#5:1 D5:1 | E5:3 r:1 | C5:1 E5:1 G5:1 A5:1 | F#5:2 D5:2 | E5:1 G5:1 C6:2 | A5:2 F#5:1 D5:1`,
    },
    rest: { chords: ["Em", "C", "G", "D", "Em", "C", "Am7", "D7"] },
  },
  form: [
    { use: "intro", layers: { marimba: "arp", bass: "bass" } },
    { use: "A", lead: { flute: 0 }, layers: { marimba: "arp", bass: "bass" }, drums: { perc: "shaker" } },
    { use: "A2", lead: { flute: 0 }, layers: { marimba: "arp", bass: "bass", guitar: "offbeat" }, drums: { perc: "soft" } },
    { use: "B", lead: { clarinet: 0 }, melodyVel: 86, layers: { marimba: "arp-up", bass: "bass", strings: "pad" }, drums: { perc: "shaker" } },
    { use: "A", lead: { flute: 0, celesta: 12 }, layers: { marimba: "arp", bass: "bass", guitar: "offbeat" }, drums: { perc: "soft" } },
    { use: "rest", layers: { marimba: "arp-up", bass: "bass", strings: "pad", celesta: "bells" } },
    { use: "B", lead: { clarinet: 0, flute: 0 }, melodyVel: 84, layers: { marimba: "arp", bass: "bass", strings: "pad" }, drums: { perc: "shaker" } },
    { use: "A2", lead: { flute: 0 }, layers: { marimba: "arp", bass: "bass", guitar: "offbeat" }, drums: { perc: "soft" } },
  ],
};

/* ---------------------------------------------------------- Level theme 2 */

const sugarBloom = {
  file: "mm_level2_sugar_bloom",
  name: "Sugar Bloom",
  bpm: 92, beatsPerBar: 4, seed: 33,
  parts: {
    vibes: { ch: 0, prog: 11, vol: 92, pan: 58, rev: 66, lead: true, playable: [53, 89] },
    ocarina: { ch: 1, prog: 79, vol: 84, pan: 70, rev: 62, lead: true, playable: [60, 91] },
    guitar: { ch: 2, prog: 24, vol: 86, pan: 46, rev: 52, range: [50, 69], vel: 64 },
    pizz: { ch: 3, prog: 45, vol: 74, pan: 80, rev: 50, range: [62, 76], vel: 56 },
    bass: { ch: 4, prog: 32, vol: 108, pan: 64, rev: 32, range: [38, 50], vel: 84 },
    strings: { ch: 5, prog: 48, vol: 60, pan: 64, rev: 74, range: [57, 78], vel: 44 },
    celesta: { ch: 6, prog: 8, vol: 66, pan: 84, rev: 72, range: [74, 88], vel: 54 },
    perc: { drums: true, vol: 58, rev: 40, vel: 36 },
  },
  sections: {
    intro: { chords: ["D", "A/C#"] },
    A: {
      chords: ["D", "A/C#", "Bm", "G", "D/F#", "G", "Em7 A7", "D"],
      melody: `F#5:1.5 E5:0.5 D5:1 A4:1 | E5:1.5 F#5:0.5 E5:1 C#5:1 | D5:1 B4:1 D5:1 F#5:1 | G5:3 r:1 |
               A5:2 F#5:1 D5:1 | B4:1 D5:1 G5:2 | E5:1 G5:1 E5:1 C#5:1 | D5:3 r:1`,
    },
    B: {
      chords: ["Bm", "G", "D", "A", "Bm", "G", "Em", "A7"],
      melody: `F#5:2 D5:1 F#5:1 | G5:2 D5:2 | A5:2 F#5:1 A5:1 | E5:3 r:1 | D5:1 F#5:1 B5:2 | B5:1 A5:1 G5:2 | G5:1 E5:1 B4:2 | E5:2 G5:1 E5:1`,
    },
    rest: { chords: ["G", "D/F#", "Em", "A", "G", "D/F#", "Em7", "A7"] },
  },
  form: [
    { use: "intro", layers: { guitar: "arp-pick", bass: "bass" } },
    { use: "A", lead: { vibes: 0 }, layers: { guitar: "arp-pick", bass: "bass" }, drums: { perc: "shaker" } },
    { use: "A", lead: { vibes: 0 }, layers: { guitar: "arp-pick", bass: "bass", pizz: "offbeat" }, drums: { perc: "soft" } },
    { use: "B", lead: { ocarina: 0 }, melodyVel: 84, layers: { guitar: "arp-pick", bass: "bass", strings: "pad" }, drums: { perc: "shaker" } },
    { use: "A", lead: { vibes: 0, ocarina: 0 }, melodyVel: 88, layers: { guitar: "arp-pick", bass: "bass", pizz: "offbeat" }, drums: { perc: "soft" } },
    { use: "rest", layers: { guitar: "arp-pick", bass: "bass", strings: "pad", celesta: "bells" } },
    { use: "B", lead: { ocarina: 0 }, melodyVel: 84, layers: { guitar: "arp-pick", bass: "bass", strings: "pad", pizz: "offbeat" }, drums: { perc: "shaker" } },
    { use: "A", lead: { vibes: 0 }, layers: { guitar: "arp-pick", bass: "bass" }, drums: { perc: "soft" } },
  ],
};

/* ---------------------------------------------------------- Level theme 3 */

const honeybeeHop = {
  file: "mm_level3_honeybee_hop",
  name: "Honeybee Hop",
  bpm: 108, beatsPerBar: 4, seed: 47,
  parts: {
    clarinet: { ch: 0, prog: 71, vol: 88, pan: 60, rev: 58, lead: true, playable: [50, 91] },
    glock: { ch: 1, prog: 9, vol: 58, pan: 74, rev: 70, lead: true, playable: [67, 108] },
    kalimba: { ch: 2, prog: 108, vol: 86, pan: 46, rev: 56, range: [58, 75], vel: 66 },
    bassoon: { ch: 3, prog: 70, vol: 100, pan: 64, rev: 40, range: [34, 48], vel: 80 },
    pizz: { ch: 4, prog: 45, vol: 74, pan: 80, rev: 48, range: [58, 72], vel: 56 },
    strings: { ch: 5, prog: 49, vol: 60, pan: 64, rev: 72, range: [55, 75], vel: 44 },
    flute: { ch: 6, prog: 73, vol: 82, pan: 68, rev: 62, lead: true, playable: [60, 96] },
    upright: { ch: 7, prog: 32, vol: 100, pan: 64, rev: 30, range: [34, 46], vel: 80 },
    perc: { drums: true, vol: 60, rev: 40, vel: 38 },
  },
  sections: {
    intro: { chords: ["Bb", "Gm", "Eb", "F"] },
    A: {
      chords: ["Bb", "Gm", "Eb", "F", "Bb", "Gm", "Cm7 F7", "Bb"],
      melody: `D5:0.5 F5:0.5 Bb5:1 A5:0.5 G5:0.5 F5:1 | G5:2 D5:2 | Eb5:0.5 G5:0.5 Bb5:1 G5:1 Eb5:1 | F5:3 r:1 |
               F5:0.5 G5:0.5 F5:0.5 D5:0.5 Bb4:2 | D5:1 G5:1 Bb5:2 | C5:1 Eb5:1 F5:1 A5:1 | Bb5:3 r:1`,
    },
    B: {
      chords: ["Eb", "F", "Dm", "Gm", "Cm", "F", "Eb", "F7"],
      melody: `G5:2 Bb5:2 | A5:2 F5:2 | F5:1 D5:1 A4:2 | Bb4:1 D5:1 G5:2 | Eb5:1 G5:1 C6:2 | A5:2 F5:2 | G5:1 F5:1 Eb5:1 G5:1 | F5:2 Eb5:1 C5:1`,
    },
    rest: { chords: ["Gm", "Eb", "Bb", "F", "Gm", "Eb", "Cm7", "F7"] },
  },
  form: [
    { use: "intro", layers: { kalimba: "arp", bassoon: "bass", upright: "bass-root" } },
    { use: "A", lead: { clarinet: 0 }, layers: { kalimba: "arp", bassoon: "bass", upright: "bass-root" }, drums: { perc: "shaker" } },
    { use: "A", lead: { clarinet: 0, glock: 12 }, layers: { kalimba: "arp", bassoon: "bass", upright: "bass-root", pizz: "offbeat" }, drums: { perc: "soft" } },
    { use: "B", lead: { flute: 0 }, melodyVel: 84, layers: { kalimba: "arp-up", bassoon: "bass", upright: "bass-root", strings: "pad" }, drums: { perc: "shaker" } },
    { use: "A", lead: { clarinet: 0 }, layers: { kalimba: "arp", bassoon: "bass", upright: "bass-root", pizz: "offbeat" }, drums: { perc: "soft" } },
    { use: "rest", layers: { kalimba: "arp-up", bassoon: "bass", upright: "bass-root", strings: "pad" }, drums: { perc: "triangle" } },
    { use: "B", lead: { flute: 0, clarinet: -12 }, melodyVel: 84, layers: { kalimba: "arp", bassoon: "bass", upright: "bass-root", strings: "pad" }, drums: { perc: "shaker" } },
    { use: "A", lead: { clarinet: 0, glock: 12 }, layers: { kalimba: "arp", bassoon: "bass", upright: "bass-root", pizz: "offbeat" }, drums: { perc: "soft" } },
  ],
};

/* --------------------------------------------------------------- Jingles */

const winJingle = {
  file: "mm_jingle_win",
  name: "Level Complete",
  bpm: 120, beatsPerBar: 4, seed: 5, jingle: true,
  parts: {
    box: { ch: 0, prog: 10, vol: 100, pan: 60, rev: 72, lead: true },
    flute: { ch: 1, prog: 73, vol: 90, pan: 70, rev: 66, lead: true },
    harp: { ch: 2, prog: 46, vol: 90, pan: 50, rev: 66, range: [58, 77], vel: 72 },
    strings: { ch: 3, prog: 49, vol: 78, pan: 64, rev: 76, range: [53, 74], vel: 56 },
    bass: { ch: 4, prog: 45, vol: 112, pan: 64, rev: 46, range: [41, 53], vel: 90 },
    glock: { ch: 5, prog: 9, vol: 70, pan: 80, rev: 74, range: [77, 96], vel: 64 },
    perc: { drums: true, vol: 70, rev: 60, vel: 44 },
  },
  sections: {
    main: { chords: ["F Bb", "F"], melody: `C5:0.5 F5:0.5 A5:0.5 C6:1.5 A5:0.5 Bb5:0.5 | C6:3 r:1` },
  },
  form: [{ use: "main", lead: { box: 0, flute: -12 }, legato: 0.9, melodyVel: 100, layers: { harp: "arp-up", strings: "pad", bass: "bass-root", glock: "bells" }, drums: { perc: "triangle" } }],
};

const failJingle = {
  file: "mm_jingle_fail",
  name: "Level Failed",
  bpm: 84, beatsPerBar: 4, seed: 9, jingle: true,
  parts: {
    clarinet: { ch: 0, prog: 71, vol: 92, pan: 60, rev: 64, lead: true },
    harp: { ch: 1, prog: 46, vol: 80, pan: 50, rev: 64, range: [53, 70], vel: 60 },
    strings: { ch: 2, prog: 49, vol: 76, pan: 64, rev: 74, range: [53, 72], vel: 50 },
    bass: { ch: 3, prog: 45, vol: 110, pan: 64, rev: 44, range: [38, 50], vel: 84 },
  },
  sections: {
    main: { chords: ["Bb Bbm", "F"], melody: `D5:2 Db5:2 | C5:3 r:1` },
  },
  form: [{ use: "main", lead: { clarinet: 0 }, melodyVel: 80, layers: { harp: "arp-up", strings: "pad", bass: "bass-root" } }],
};

export const SONGS = [greenhouseWaltz, gardenPath, sugarBloom, honeybeeHop, winJingle, failJingle];
