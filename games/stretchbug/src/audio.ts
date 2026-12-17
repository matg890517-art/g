/**
 * Sound for Stretchbug — all original, synthesised with Web Audio (no sample files).
 * - Background music (1.3.6): our own MIDI songs (src/assets/music, written by tools/compose-music.py) played by
 *   MusicPlayer with the game's instruments. If a song can't load, the old 6-note loop plays instead.
 * - Sound effects: garden-style mallet, bell and wood sounds built from the same instruments.
 */
// inlined as data: URLs (8 KB together): the test-link host can't serve .mid files, and it saves two requests
import menuUrl from './assets/music/bgm_menu.mid?inline';
import playUrl from './assets/music/bgm_play.mid?inline';
import { MusicPlayer } from './music/player';
import { makeReverb, playNote } from './music/synth';

export const SONG_GAIN = { menu: 1, play: 1.55 };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let player: MusicPlayer | null = null;
let portalMuted = false;
let soundOn = true;
let musicOn = true;
let wanted: 'menu' | 'play' | null = null;   // the song the current screen asks for
let loading: Promise<void> | null = null;
const held = { portal: false, hidden: false };   // reasons all sound is suspended

function ac(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.knee.value = 12;
    comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = portalMuted ? 0 : 1; master.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    const verb = makeReverb(ctx, 1.4); const wet = ctx.createGain(); wet.gain.value = 0.18;
    sfxBus.connect(verb); verb.connect(wet); wet.connect(master);
    player = new MusicPlayer(ctx, master);
    if (held.portal || held.hidden) void ctx.suspend();
  }
  return ctx;
}

/** Load the songs (called once from Loading; safe to call again). */
export function loadMusic(): Promise<void> {
  if (loading) return loading;
  ac();
  loading = Promise.all([player!.load('menu', menuUrl, SONG_GAIN.menu), player!.load('play', playUrl, SONG_GAIN.play)])
    .then(() => { if (wanted) startMusic(wanted); })
    .catch((e) => { console.warn('[Stretchbug] music did not load, using the simple loop', e); });
  return loading;
}

/** For tests and the test console. */
export const audioState = () => ({ state: ctx?.state ?? null, level: master?.gain.value ?? null, muted: portalMuted, held: { ...held }, music: player?.playing ?? null });

export function setPortalMuted(m: boolean) {
  portalMuted = m;
  if (master) master.gain.value = m ? 0 : 1;   // at once; the music's own fade alone would be heard
  if (m) stopMusic(); else if (wanted) startMusic(wanted);
}
export function setSound(on: boolean) { soundOn = on; }
export function setMusic(on: boolean) {
  musicOn = on;
  if (!on || portalMuted) stopMusic(); else startMusic(wanted ?? 'menu');
}

/** Not while sound is held: the audio clock stands still then, and everything started meanwhile would play at once later. */
function ok(): boolean { return !portalMuted && soundOn && !held.portal && !held.hidden; }
function okMusic(): boolean { return !portalMuted && musicOn; }

// ------------------------------------------------------------------------------------------ sound effects
const F_PENTA = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];   // F major pentatonic, for rising slides

function note(program: number, key: number, vel: number, at = 0, dur = 0.2) {
  if (!ok()) return;
  const c = ac();
  playNote(c, sfxBus!, program, false, key, vel, c.currentTime + 0.005 + at, dur);
}

function thud(freq: number, to: number, gain: number, dur: number) {
  if (!ok()) return;
  const c = ac(); const t = c.currentTime + 0.005;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.setTargetAtTime(0, t + 0.01, dur / 3);
  o.connect(g); g.connect(sfxBus!); o.start(t); o.stop(t + dur + 0.2);
}

export const sfx = {
  /** button: a small wooden tick */
  click() { note(13, 84, 70, 0, 0.1); },
  /** each block filled by a slide: marimba climbing the pentatonic scale */
  slide(i = 0) { note(12, F_PENTA[Math.min(i, F_PENTA.length - 1)], 64, 0, 0.15); },
  /** slide into a wall: a soft wooden knock */
  bump() { thud(170, 80, 0.4, 0.14); note(12, 53, 50, 0, 0.1); },
  /** level done: a celesta run up the F chord, then a kalimba sparkle */
  win() {
    [72, 77, 81, 84].forEach((k, i) => note(8, k, 92, i * 0.09, 0.4));
    note(108, 89, 80, 0.4, 0.8); note(108, 96, 60, 0.52, 0.8);
  },
  /** boxed in: two drooping notes */
  stuck() { note(108, 74, 90, 0, 0.3); note(108, 69, 84, 0.2, 0.5); thud(130, 70, 0.25, 0.3); },
  /** one slide back: marimba stepping down */
  undo() { note(12, 81, 70, 0, 0.1); note(12, 76, 62, 0.07, 0.12); },
  /** hint step: a bright bell pair */
  hint() { note(8, 84, 80, 0, 0.3); note(8, 91, 70, 0.08, 0.4); },
  /** coins earned */
  coin() { note(9, 88, 70, 0, 0.2); note(9, 93, 64, 0.07, 0.3); },
};

// ------------------------------------------------------------------------------------------ music
let fallbackTimer: number | null = null;
let fallbackMode: string | null = null;

function stopFallback() {
  if (fallbackTimer != null) { clearInterval(fallbackTimer); fallbackTimer = null; }
  fallbackMode = null;
}

/** The pre-1.3.6 loop, kept only for when the songs can't load. */
function fallback(mode: 'menu' | 'play') {
  if (fallbackMode === mode) return;
  stopFallback();
  fallbackMode = mode;
  const c = ac();
  const notes = mode === 'menu' ? [262, 294, 330, 392, 330, 294] : [196, 247, 294, 330, 294, 247];
  let i = 0;
  const tick = () => {
    if (!okMusic()) { stopFallback(); return; }
    if (held.portal || held.hidden) return;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.value = notes[i++ % notes.length];
    g.gain.value = 0.025; g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.35);
    o.connect(g); g.connect(master!); o.start(); o.stop(c.currentTime + 0.4);
  };
  tick();
  fallbackTimer = window.setInterval(tick, 480) as unknown as number;
}

function stopMusic() {
  player?.stop();
  stopFallback();
}

/** Ask for a screen's song. The level song keeps playing from level to level; menus share the menu song. */
export function startMusic(mode: 'menu' | 'play') {
  wanted = mode;
  if (!okMusic()) { stopMusic(); return; }
  ac();
  if (player!.has(mode)) { stopFallback(); player!.play(mode); return; }
  if (!loading) loadMusic();
  loading?.then(() => { if (wanted === mode && okMusic() && !player!.has(mode)) fallback(mode); });
}

/** Music level under popups: 1 = full. Pause and the Coins popup hold 0.4. */
export function musicDuck(level: number) { player?.duck(level); }
/** A short dip so a sound effect (win, stuck) stands out. */
export function musicDip(level = 0.3, ms = 1500) { player?.pulse(level, ms); }

export function resumeAudio() {
  if (held.portal || held.hidden) return;
  try { ac().resume(); } catch { /* */ }
}

/** Stop and start all sound with DareHop's pause or a hidden tab (music keeps its place in the song). */
export function suspendAudio(s: boolean, why: keyof typeof held = 'portal') {
  held[why] = s;
  if (!ctx) return;
  // No look at ctx.state first: it lags behind, and the browser runs these in order, so the last one wins.
  try { if (held.portal || held.hidden) ctx.suspend(); else ctx.resume(); } catch { /* */ }
}
if (typeof document !== 'undefined') {
  // browsers only start sound after a tap or key: wake the AudioContext on the first one (music then starts)
  const wake = () => { resumeAudio(); if (ctx?.state === 'running') { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); } };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
  document.addEventListener('visibilitychange', () => suspendAudio(document.hidden, 'hidden'));
}
