/**
 * Mallow Meadow's own music, written as MIDI (`npm run compose`, then `npm run music` renders it).
 *
 * The songs are in tools/songs.mjs: melodies written note by note, chords per bar, and an arrangement
 * per section (which instruments play). This file turns them into MIDI:
 *  - chords are voiced with smooth voice leading (each chord takes the inversion nearest the last one);
 *  - accompaniment patterns (waltz, arpeggio, fingerpicking, offbeat, pad, bass, light percussion)
 *    are built from the chords;
 *  - velocities get a gentle phrase shape and a small fixed-seed variation, so every build is the same.
 * It also checks the writing and stops on mistakes: section lengths that do not add up, melody notes
 * on beat 1 that are not in the chord, and melody notes a semitone away from an accompaniment note
 * struck at the same moment.
 *
 * Output: music-src/<file>.mid. Usage: node tools/compose_music.mjs [--check]  (--check: checks only, writes nothing)
 */
import { writeFileSync } from "node:fs";
import { SONGS } from "./songs.mjs";

const PPQ = 480;

/* ------------------------------------------------------------ note names */

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midiOf(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}

/** "A4:2 C5:1 r:1" -> [{ pitch|null, beats }] */
function parseLine(s) {
  return s.trim().split(/\s+/).filter((t) => t && t !== "|").map((tok) => {
    const [n, d] = tok.split(":");
    const beats = Number(d ?? 1);
    if (!(beats > 0)) throw new Error(`bad length in ${tok}`);
    return { pitch: n === "r" ? null : midiOf(n), beats };
  });
}

/* ------------------------------------------------------------- chords */

const QUAL = {
  "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9],
  6: [0, 4, 7, 9], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], dim: [0, 3, 6], m7b5: [0, 3, 6, 10],
};
function parseChord(sym) {
  const m = /^([A-G])(#|b)?(maj7|m7b5|m7|m6|m|7|6|sus4|sus2|add9|dim)?(?:\/([A-G])(#|b)?)?$/.exec(sym);
  if (!m) throw new Error(`bad chord ${sym}`);
  const root = (PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  const iv = QUAL[m[3] ?? ""];
  const bass = m[4] ? (PC[m[4]] + (m[5] === "#" ? 1 : m[5] === "b" ? -1 : 0) + 12) % 12 : root;
  return { sym, root, bass, pcs: iv.map((x) => (root + x) % 12) };
}

/** All voicings of the chord's pitch classes (one note each) inside [lo, hi]. */
function voicings(pcs, lo, hi, size) {
  const uniq = [...new Set(pcs)];
  const use = uniq.length > size ? uniq.filter((p, i) => !(i === 2 && uniq.length === 4 && size === 3)) : uniq; // drop the 5th of 7th chords
  const out = [];
  for (let base = lo; base <= hi; base++) {
    if (base % 12 !== use[0] && !use.includes(base % 12)) continue;
    const v = [base];
    for (let p = base + 1; p <= hi && v.length < use.length; p++) if (use.includes(p % 12) && !v.some((q) => q % 12 === p % 12)) v.push(p);
    if (v.length === use.length) out.push(v);
  }
  return out;
}
function nearest(chord, prev, lo, hi, size = 3) {
  const vs = voicings(chord.pcs, lo, hi, size);
  if (!vs.length) throw new Error(`no voicing for ${chord.sym} in ${lo}-${hi}`);
  if (!prev) return vs[Math.floor(vs.length / 2)];
  const cost = (v) => v.reduce((s, p, i) => s + Math.abs(p - (prev[Math.min(i, prev.length - 1)] ?? p)), 0);
  return vs.slice().sort((a, b) => cost(a) - cost(b))[0];
}
function lowNote(pc, lo) { let p = lo; while (p % 12 !== pc) p++; return p; }

/* -------------------------------------------------------------- rng */

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------- arrangement */

/**
 * Builds note events for one song. Returns { events: Map<part, note[]>, beats } with notes as
 * { t (beats), d (beats), p (midi), v (velocity) }.
 */
function arrange(song) {
  const B = song.beatsPerBar, rnd = rng(song.seed ?? 7);
  const parts = new Map(Object.keys(song.parts).map((k) => [k, []]));
  const add = (part, t, d, p, v) => {
    if (!parts.has(part)) throw new Error(`${song.name}: unknown part ${part}`);
    const vel = Math.max(1, Math.min(127, Math.round(v + (rnd() - 0.5) * 8)));
    parts.get(part).push({ t, d, p, v: vel });
  };
  const harmony = []; // { t, d, chord }
  const melodyNotes = [];
  let bar0 = 0;
  const prevVoice = {};
  for (const sec of song.form) {
    const def = song.sections[sec.use];
    if (!def) throw new Error(`${song.name}: no section ${sec.use}`);
    const bars = def.chords.length;
    // Chords: "C" or "Am7 D7" (split the bar evenly).
    def.chords.forEach((cell, i) => {
      const syms = cell.split(/\s+/);
      syms.forEach((s, j) => harmony.push({ t: (bar0 + i) * B + (j * B) / syms.length, d: B / syms.length, chord: parseChord(s), barStart: j === 0 }));
    });
    // Melody (optional), doubled on any listed parts with an octave shift.
    const mel = sec.melody === false ? null : sec.melody ?? def.melody;
    if (mel) {
      const notes = parseLine(mel);
      const total = notes.reduce((s, n) => s + n.beats, 0);
      if (Math.abs(total - bars * B) > 1e-6) throw new Error(`${song.name}/${sec.use}: melody is ${total} beats, chords are ${bars * B}`);
      let t = bar0 * B;
      for (const [k, n] of notes.entries()) {
        if (n.pitch !== null) {
          const inBar = (t / B) % 1, phrase = ((t - bar0 * B) % (4 * B)) / (4 * B);
          const v = (sec.melodyVel ?? 92) - (inBar === 0 ? 0 : 6) + Math.sin(phrase * Math.PI) * 6;
          for (const [part, shift] of Object.entries(sec.lead ?? { lead: 0 })) add(part, t, n.beats * (sec.legato ?? 0.95), n.pitch + shift, v + (shift > 0 ? -10 : 0));
          melodyNotes.push({ t, d: n.beats, p: n.pitch, k });
        }
        t += n.beats;
      }
    }
    // Accompaniment layers.
    for (const [part, style] of Object.entries(sec.layers ?? {})) {
      const range = song.parts[part].range ?? [48, 72];
      for (const h of harmony.filter((x) => x.t >= bar0 * B && x.t < (bar0 + bars) * B)) {
        const c = h.chord, t0 = h.t, d = h.d;
        const v = song.parts[part].vel ?? 64;
        if (style === "pad") {
          const vc = nearest(c, prevVoice[part], range[0], range[1], 4); prevVoice[part] = vc;
          vc.forEach((p) => add(part, t0, d * 0.98, p, v));
        } else if (style === "bass" || style === "bass-walk" || style === "bass-root") {
          const root = lowNote(c.bass, range[0]);
          if (style === "bass-root" || d < 2) add(part, t0, Math.min(d, 2) * 0.9, root, v);
          else if (style === "bass") { add(part, t0, d / 2 * 0.85, root, v); add(part, t0 + d / 2, d / 2 * 0.85, lowNote((c.root + 7) % 12, root), v - 8); }
          else { // walk: root, 5th, octave-ish passing
            const fifth = lowNote((c.root + 7) % 12, root);
            [root, fifth, root + 12 <= range[1] ? root + 12 : fifth, fifth].slice(0, d).forEach((p, i) => add(part, t0 + i, 0.8, p, v - (i % 2) * 8));
          }
        } else if (style === "waltz") { // oom-pah-pah: bass on 1 (own part), chord on 2 and 3
          const vc = nearest(c, prevVoice[part], range[0], range[1]); prevVoice[part] = vc;
          for (let b = 1; b < d; b++) vc.forEach((p) => add(part, t0 + b, 0.45, p, v - 4));
        } else if (style === "offbeat") { // chord on the "and" of each beat
          const vc = nearest(c, prevVoice[part], range[0], range[1]); prevVoice[part] = vc;
          for (let b = 0; b < d; b++) vc.forEach((p) => add(part, t0 + b + 0.5, 0.3, p, v - 6));
        } else if (style.startsWith("arp")) { // arp, arp-up, arp-pick, arp-waltz; 8th notes
          const vc = nearest(c, prevVoice[part], range[0], range[1], 3); prevVoice[part] = vc;
          const top = vc[vc.length - 1] + 12 <= range[1] + 7 ? vc[0] + 12 : vc[1];
          const pats = {
            arp: [0, 1, 2, 1, 3, 1, 2, 1],
            "arp-up": [0, 1, 2, 3, 2, 1, 2, 3],
            "arp-pick": [0, 2, 1, 3, 0, 2, 1, 3],
            "arp-waltz": [0, 1, 2, 3, 2, 1],
          };
          const pat = pats[style];
          const tones = [...vc, top];
          for (let i = 0; i < d * 2; i++) add(part, t0 + i / 2, 0.48, tones[pat[i % pat.length] % tones.length], v - (i % 2 ? 8 : 0));
        } else if (style === "bells") { // a short chord-tone figure at the start of every other bar
          const bar = Math.round(t0 / B);
          if (!h.barStart || bar % 2) continue;
          const vc = nearest(c, null, range[0], range[1]);
          vc.forEach((p, i) => add(part, t0 + i * 0.5, 1.2, p, v));
        } else throw new Error(`${song.name}: unknown style ${style}`);
      }
    }
    // Percussion: GM drum notes on channel 10.
    for (const [part, style] of Object.entries(sec.drums ?? {})) {
      const v = song.parts[part].vel ?? 40;
      for (let bar = bar0; bar < bar0 + bars; bar++) {
        const t = bar * B;
        if (style === "shaker") for (let i = 0; i < B * 2; i++) add(part, t + i / 2, 0.2, 82, v - (i % 2 ? 10 : 0));
        else if (style === "shaker-waltz") for (let i = 0; i < B * 2; i++) add(part, t + i / 2, 0.2, 70, v - (i % 2 ? 10 : 2));
        else if (style === "soft") { // soft kick on 1, side stick on 2 and 4, shaker 8ths
          add(part, t, 0.3, 36, v + 6);
          if (B === 4) { add(part, t + 1, 0.2, 37, v - 6); add(part, t + 3, 0.2, 37, v - 6); add(part, t + 2, 0.3, 36, v - 4); }
          for (let i = 0; i < B * 2; i++) add(part, t + i / 2, 0.2, 82, v - 14 - (i % 2 ? 6 : 0));
        } else if (style === "triangle") { if ((bar - bar0) % 4 === 0) add(part, t, 1, 81, v); }
        else throw new Error(`${song.name}: unknown drum style ${style}`);
      }
    }
    bar0 += bars;
  }
  return { parts, beats: bar0 * B, harmony, melodyNotes };
}

/* ---------------------------------------------------------- checks */

function check(song, a) {
  const problems = [];
  const chordAt = (t) => a.harmony.find((h) => t >= h.t - 1e-9 && t < h.t + h.d - 1e-9)?.chord;
  // 1) Melody notes on beat 1 belong to the chord.
  for (const n of a.melodyNotes) {
    if (Math.abs((n.t / song.beatsPerBar) % 1) > 1e-9) continue;
    const c = chordAt(n.t);
    if (c && !c.pcs.includes(n.p % 12)) problems.push(`bar ${n.t / song.beatsPerBar + 1}: melody ${n.p} not in ${c.sym}`);
  }
  // 2) No semitone (or major 7th) clash between a melody note and an accompaniment note struck together.
  const acc = [...a.parts.entries()].filter(([k]) => !song.parts[k].lead && !song.parts[k].drums).flatMap(([, v]) => v);
  for (const n of a.melodyNotes) {
    const hits = acc.filter((x) => Math.abs(x.t - n.t) < 1e-6);
    for (const h of hits) { const ic = Math.abs(h.p - n.p) % 12; if (ic === 1 || ic === 11) problems.push(`beat ${n.t}: melody ${n.p} clashes with ${h.p}`); }
  }
  // 2b) Also while a melody note is held: an accompaniment note struck a semitone away.
  for (const n of a.melodyNotes) {
    const hits = acc.filter((x) => x.t > n.t + 1e-6 && x.t < n.t + n.d - 1e-6);
    for (const h of hits) { const ic = Math.abs(h.p - n.p) % 12; if (ic === 1 || ic === 11) problems.push(`beat ${h.t}: ${h.p} struck under held melody ${n.p}`); }
  }
  // 3) Instrument ranges.
  for (const [k, notes] of a.parts) {
    const r = song.parts[k].playable; if (!r) continue;
    for (const n of notes) if (n.p < r[0] || n.p > r[1]) problems.push(`${k}: note ${n.p} outside ${r[0]}-${r[1]}`);
  }
  return problems;
}

/* --------------------------------------------------------- MIDI file */

const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
function track(events) { // events: [tick, bytes[]]
  events.sort((x, y) => x[0] - y[0] || x[2] - y[2]);
  const out = []; let last = 0;
  for (const [tick, bytes] of events) { out.push(...vlq(tick - last), ...bytes); last = tick; }
  out.push(0, 0xff, 0x2f, 0);
  return [0x4d, 0x54, 0x72, 0x6b, ...[24, 16, 8, 0].map((s) => (out.length >>> s) & 0xff), ...out];
}
function toMidi(song, a) {
  const tick = (beats) => Math.round(beats * PPQ);
  const us = Math.round(60_000_000 / song.bpm);
  const end = tick(a.beats);
  const tracks = [track([
    [0, [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255], 0],
    [0, [0xff, 0x58, 4, song.beatsPerBar, 2, 24, 8], 0],
    [end, [0xff, 0x01, 4, 0x6c, 0x6f, 0x6f, 0x70], 0], // "loop" marker at the end
  ])];
  for (const [k, notes] of a.parts) {
    const p = song.parts[k], ch = p.drums ? 9 : p.ch;
    const ev = [];
    if (!p.drums) ev.push([0, [0xc0 | ch, p.prog], 0]);
    ev.push([0, [0xb0 | ch, 7, p.vol ?? 100], 0], [0, [0xb0 | ch, 10, p.pan ?? 64], 0], [0, [0xb0 | ch, 91, p.rev ?? 60], 0], [0, [0xb0 | ch, 93, p.cho ?? 10], 0]);
    for (const n of notes) {
      const on = tick(n.t), off = Math.min(end, Math.max(on + 1, tick(n.t + n.d)));
      ev.push([on, [0x90 | ch, n.p, n.v], 2], [off, [0x80 | ch, n.p, 0], 1]);
    }
    ev.push([end, [0xb0 | ch, 123, 0], 3]);
    tracks.push(track(ev));
  }
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255];
  return new Uint8Array([...head, ...tracks.flat()]);
}

/* -------------------------------------------------------------- main */

let failed = false;
const checkOnly = process.argv.includes("--check");
for (const song of SONGS) {
  const a = arrange(song);
  const problems = check(song, a);
  const secs = (a.beats * 60) / song.bpm;
  if (problems.length) { failed = true; console.error(`${song.file}: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`); }
  const bytes = toMidi(song, a);
  if (!checkOnly) writeFileSync(`music-src/${song.file}.mid`, bytes);
  const notes = [...a.parts.values()].reduce((s, v) => s + v.length, 0);
  console.log(`${song.file}: ${song.name}, ${a.beats / song.beatsPerBar} bars, ${secs.toFixed(1)} s, ${notes} notes${problems.length ? "" : ", checks ok"}`);
}
if (failed) process.exit(1);
