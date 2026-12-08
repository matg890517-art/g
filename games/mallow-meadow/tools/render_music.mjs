/**
 * Renders the music MIDI files (music-src/*.mid, written by tools/compose_music.mjs) with the GeneralUser GS
 * sound bank (free for commercial music, see node_modules/generaluser/LICENSE.txt) and spessasynth_core.
 * Files in subfolders (music-src/owner-jumper3d/) are not rendered.
 *
 * Jingles (names containing "jingle") are played once with a 2.5 s tail and a short fade; no loop.
 *
 * Each song is played twice and the second pass is kept, so reverb and note tails from the end wrap
 * into the start. PAD seconds of wrap-around audio are added before and after, so the game can loop the
 * window [PAD, PAD + length] gaplessly whatever MP3 decoder delay a browser has.
 * Usage: node tools/render_music.mjs [names...]   -> public/art/music/<name>.mp3 + music.json
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
/** Integrated loudness (LUFS) of a WAV file, measured by ffmpeg's EBU R128 filter. */
function lufs(wav) {
  const r = spawnSync("ffmpeg", ["-nostats", "-i", wav, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  return m ? Number(m[1]) : null;
}
/** Encodes a WAV to MP3, turned up or down to the target loudness so every track plays at the same level. */
function encode(wav, mp3, target) {
  const now = lufs(wav);
  const db = now === null ? 0 : target - now;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-af", `volume=${db.toFixed(2)}dB`, "-codec:a", "libmp3lame", "-b:a", KBPS, mp3]);
  return { from: now, gainDb: +db.toFixed(2) };
}
import { audioToWav, BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } from "spessasynth_core";

const RATE = 44100, PAD = 0.5, TAIL = 2.5, KBPS = "96k", LOOP_LUFS = -16, JINGLE_LUFS = -15, SRC = "music-src", OUT = "public/art/music";
const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const sf = readFileSync("node_modules/generaluser/GeneralUser.sf2");
const info = {};
for (const f of readdirSync(SRC).filter((x) => x.endsWith(".mid")).sort()) {
  const name = f.replace(/\.mid$/, "");
  if (only.length && !only.some((o) => name.includes(o))) continue;
  const raw = readFileSync(`${SRC}/${f}`); // small files share Node's buffer pool, so copy out exactly this file
  const midi = BasicMIDI.fromArrayBuffer(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const synth = new SpessaSynthProcessor(RATE, { eventsEnabled: false });
  synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(sf.buffer), "main");
  await synth.ready;
  synth.setSystemParameter("autoAllocateVoices", true);
  const seq = new SpessaSynthSequencer(synth);
  seq.loopCount = 1;
  seq.loadNewSongList([midi]);
  seq.play();
  const L = midi.duration;
  const jingle = name.includes("jingle");
  if (jingle) seq.loopCount = 0;
  const n = Math.ceil(RATE * (jingle ? L + TAIL : 2 * L));
  const left = new Float32Array(n), right = new Float32Array(n);
  for (let done = 0; done < n; ) { seq.processTick(); const b = Math.min(128, n - done); synth.process(left, right, done, b); done += b; }
  if (jingle) {
    const fade = Math.round(0.6 * RATE);
    for (const ch of [left, right]) for (let i = 0; i < fade; i++) ch[n - 1 - i] *= i / fade;
    let pk = 0; for (const ch of [left, right]) for (const v of ch) pk = Math.max(pk, Math.abs(v));
    for (const ch of [left, right]) for (let i = 0; i < n; i++) ch[i] *= 0.89 / pk;
    const wav = `/tmp/${name}.wav`;
    writeFileSync(wav, new Uint8Array(audioToWav([left, right], RATE)));
    const e = encode(wav, `${OUT}/${name}.mp3`, JINGLE_LUFS);
    rmSync(wav);
    info[name] = { seconds: +(n / RATE).toFixed(3) };
    console.log(`${name}: ${(n / RATE).toFixed(2)} s jingle, ${e.from} -> ${JINGLE_LUFS} LUFS`);
    continue;
  }
  // Second pass [L, 2L) is one clean period; add PAD of wrap-around on both sides.
  const len = Math.round(L * RATE), p = Math.round(PAD * RATE), s0 = n - len;
  const out = [new Float32Array(len + 2 * p), new Float32Array(len + 2 * p)];
  [left, right].forEach((src, ch) => {
    for (let i = 0; i < len + 2 * p; i++) out[ch][i] = src[s0 + ((i - p + len) % len)];
  });
  let peak = 0; for (const ch of out) for (const v of ch) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.89 / peak : 1;
  for (const ch of out) for (let i = 0; i < ch.length; i++) ch[i] *= gain;
  const wav = `/tmp/${name}.wav`;
  writeFileSync(wav, new Uint8Array(audioToWav(out, RATE)));
  const e = encode(wav, `${OUT}/${name}.mp3`, LOOP_LUFS);
  rmSync(wav);
  info[name] = { loopStart: PAD, loopEnd: PAD + len / RATE, seconds: +L.toFixed(3) };
  console.log(`${name}: ${L.toFixed(2)} s loop, ${e.from} -> ${LOOP_LUFS} LUFS`);
}
const prev = (() => { try { return JSON.parse(readFileSync(`${OUT}/music.json`, "utf8")); } catch { return {}; } })();
const all = { ...prev, ...info };
// Keep only entries whose MP3 still exists.
for (const k of Object.keys(all)) if (!readdirSync(OUT).includes(`${k}.mp3`)) delete all[k];
writeFileSync(`${OUT}/music.json`, JSON.stringify(all, null, 1));
