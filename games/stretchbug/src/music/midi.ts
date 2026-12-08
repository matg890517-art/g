/** Minimal Standard MIDI File reader: notes, programs, the first tempo and the loop length. Enough for the game's
 *  background music (claude/stretchbug-music-brief.md: one tempo, 4/4, programs at tick 0). */

export interface MidiNote { t: number; dur: number; ch: number; key: number; vel: number }
export interface MidiSong {
  notes: MidiNote[];          // sorted by start time, times in seconds
  programs: Record<number, number>;
  length: number;             // loop length in seconds (the latest end-of-track)
  bpm: number;
}

export function parseMidi(buf: ArrayBuffer): MidiSong {
  const d = new DataView(buf);
  let p = 0;
  const str = (n: number) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p + i)); p += n; return s; };
  const u32 = () => { const v = d.getUint32(p); p += 4; return v; };
  const u16 = () => { const v = d.getUint16(p); p += 2; return v; };
  const vlq = () => { let v = 0, b = 0; do { b = d.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };

  if (str(4) !== 'MThd') throw new Error('not a MIDI file');
  const hl = u32();
  u16(); const ntr = u16(); const ppq = u16();
  p += hl - 6;
  if (ppq & 0x8000) throw new Error('SMPTE time not supported');

  let tempo = 500000;   // µs per quarter
  let tempoSet = false;
  const raw: { tick: number; off: boolean; ch: number; key: number; vel: number }[] = [];
  const programs: Record<number, number> = {};
  let endTick = 0;

  for (let t = 0; t < ntr; t++) {
    const id = str(4); const len = u32(); const end = p + len;
    if (id !== 'MTrk') { p = end; continue; }
    let tick = 0; let status = 0;
    while (p < end) {
      tick += vlq();
      let b = d.getUint8(p);
      if (b & 0x80) { status = b; p++; } else b = status;   // running status
      if (status === 0xff) {
        const type = d.getUint8(p++); const l = vlq();
        if (type === 0x51 && !tempoSet) { tempo = (d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2); tempoSet = true; }
        if (type === 0x2f) endTick = Math.max(endTick, tick);
        p += l;
      } else if (status === 0xf0 || status === 0xf7) {
        p += vlq();
      } else {
        const hi = status & 0xf0; const ch = status & 0x0f;
        const a = d.getUint8(p++);
        const two = hi !== 0xc0 && hi !== 0xd0;
        const c = two ? d.getUint8(p++) : 0;
        if (hi === 0x90 && c > 0) raw.push({ tick, off: false, ch, key: a, vel: c });
        else if (hi === 0x80 || (hi === 0x90 && c === 0)) raw.push({ tick, off: true, ch, key: a, vel: 0 });
        else if (hi === 0xc0 && programs[ch] === undefined) programs[ch] = a;
      }
    }
    p = end;
  }

  const sec = (tick: number) => (tick / ppq) * (tempo / 1e6);
  raw.sort((x, y) => x.tick - y.tick || (x.off === y.off ? 0 : x.off ? -1 : 1));
  const open = new Map<string, { tick: number; vel: number }[]>();
  const notes: MidiNote[] = [];
  for (const e of raw) {
    const k = `${e.ch}:${e.key}`;
    if (!e.off) { (open.get(k) ?? open.set(k, []).get(k)!).push({ tick: e.tick, vel: e.vel }); continue; }
    const st = open.get(k)?.shift();
    if (st) notes.push({ t: sec(st.tick), dur: Math.max(0.02, sec(e.tick - st.tick)), ch: e.ch, key: e.key, vel: st.vel });
  }
  notes.sort((x, y) => x.t - y.t);
  const length = sec(Math.max(endTick, ...raw.map((e) => e.tick)));
  return { notes, programs, length, bpm: 60e6 / tempo };
}
