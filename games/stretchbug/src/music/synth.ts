/**
 * The game's own instruments, synthesised with Web Audio (no sample files, nothing loaded from outside).
 * Each General MIDI program is mapped to a family: bell (kalimba, celesta, music box), mallet (marimba,
 * xylophone, vibraphone), pluck (guitar, pizzicato, harp), bass, pad (pads, strings), flute (flutes, whistles),
 * keys (pianos), and a soft shaker for drum channel 10. Works on an AudioContext or an OfflineAudioContext.
 */

type Ctx = BaseAudioContext;
type Family = 'bell' | 'mallet' | 'pluck' | 'bass' | 'pad' | 'flute' | 'keys';

export function family(program: number): Family {
  if ([8, 9, 10, 14, 108, 112].includes(program)) return 'bell';
  if ([11, 12, 13, 15].includes(program)) return 'mallet';
  if (program >= 24 && program <= 31) return 'pluck';
  if (program === 45 || program === 46 || program === 104 || program === 105 || program === 107) return 'pluck';
  if (program >= 32 && program <= 39) return 'bass';
  if ((program >= 88 && program <= 95) || (program >= 48 && program <= 51) || program === 89) return 'pad';
  if (program >= 72 && program <= 79) return 'flute';
  return 'keys';
}

const hz = (key: number) => 440 * Math.pow(2, (key - 69) / 12);

let noiseBuf: AudioBuffer | null = null;
let noiseCtx: Ctx | null = null;
function noise(ctx: Ctx): AudioBuffer {
  if (noiseBuf && noiseCtx === ctx) return noiseBuf;
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
  const ch = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < ch.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; ch[i] = (s / 0x3fffffff) - 1; }
  noiseBuf = b; noiseCtx = ctx;
  return b;
}

/** A soft room: a generated decaying-noise impulse response. */
export function makeReverb(ctx: Ctx, seconds = 2.2): ConvolverNode {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = ir.getChannelData(c);
    let s = 777 + c * 31;
    for (let i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const n = (s / 0x3fffffff) - 1;
      ch[i] = n * Math.pow(1 - i / len, 3.2) * (i < ctx.sampleRate * 0.01 ? i / (ctx.sampleRate * 0.01) : 1);
    }
  }
  const cv = ctx.createConvolver();
  cv.buffer = ir;
  return cv;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number, sustain: number, end: number, release: number) {
  const p = g.gain;
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  if (sustain > 0) p.setTargetAtTime(peak * sustain, t + attack, decay / 3);
  else p.setTargetAtTime(0.0001, t + attack, decay / 4);
  const e = Math.max(end, t + attack + 0.01);
  p.cancelScheduledValues(e);
  p.setTargetAtTime(0, e, release / 4);
}

function osc(ctx: Ctx, type: OscillatorType, f: number, t: number, stop: number, out: AudioNode, gain = 1, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.value = f; o.detune.value = detune;
  let node: AudioNode = o;
  if (gain !== 1) { const g = ctx.createGain(); g.gain.value = gain; o.connect(g); node = g; }
  node.connect(out);
  o.start(t); o.stop(stop);
  return o;
}

/**
 * Play one note. `out` is where the dry sound goes; `send` (optional) receives a copy for the reverb.
 * `dur` is the written length; plucked and struck sounds ring on by themselves.
 */
export function playNote(ctx: Ctx, out: AudioNode, program: number, drum: boolean, key: number, vel: number, t: number, dur: number) {
  const v = Math.pow(vel / 127, 1.5);
  const g = ctx.createGain();
  g.connect(out);
  if (drum) {   // a soft shaker for anything on channel 10
    const src = ctx.createBufferSource(); src.buffer = noise(ctx);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6500;
    const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 9000; bp.gain.value = 6;
    src.connect(hp); hp.connect(bp); bp.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.012); g.gain.setTargetAtTime(0, t + 0.02, 0.025);
    src.start(t, Math.random() * 0.3); src.stop(t + 0.15);
    return;
  }
  const f = hz(key);
  const fam = family(program);
  const end = t + dur;
  switch (fam) {
    case 'bell': {   // kalimba / celesta: sine + a soft inharmonic overtone that dies fast
      const ring = program === 108 ? 1.3 : 2.0;
      env(g, t, 0.48 * v, 0.004, ring, 0, t + ring + 0.2, 0.3);
      osc(ctx, 'sine', f, t, t + ring + 0.5, g);
      const g2 = ctx.createGain(); g2.connect(g);
      g2.gain.setValueAtTime(0.32, t); g2.gain.setTargetAtTime(0, t, program === 108 ? 0.06 : 0.12);
      osc(ctx, 'sine', f * (program === 108 ? 5.4 : 4.0), t, t + 0.6, g2);
      const g3 = ctx.createGain(); g3.connect(g);
      g3.gain.setValueAtTime(0.18, t); g3.gain.setTargetAtTime(0, t, 0.25);
      osc(ctx, 'sine', f * 2, t, t + 1.2, g3);
      break;
    }
    case 'mallet': {   // marimba: round sine, a quick 4th-partial knock
      const ring = program === 11 ? 1.8 : 0.9;
      env(g, t, 0.6 * v, 0.003, ring, 0, t + ring, 0.2);
      osc(ctx, 'sine', f, t, t + ring + 0.3, g);
      const g2 = ctx.createGain(); g2.connect(g);
      g2.gain.setValueAtTime(0.4, t); g2.gain.setTargetAtTime(0, t, 0.025);
      osc(ctx, 'sine', f * 3.93, t, t + 0.25, g2);
      break;
    }
    case 'pluck': {   // nylon guitar / pizzicato / harp: bright attack that mellows quickly
      const ring = program === 46 ? 1.8 : program === 45 ? 0.45 : 1.1;
      env(g, t, 0.26 * v, 0.003, ring, 0, Math.max(end + 0.25, t + ring * 0.6), 0.35);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8;
      lp.frequency.setValueAtTime(Math.min(12000, f * 9), t);
      lp.frequency.setTargetAtTime(f * 1.6, t, 0.08);
      lp.connect(g);
      osc(ctx, 'sawtooth', f, t, t + ring + 0.6, lp, 0.6);
      osc(ctx, 'triangle', f, t, t + ring + 0.6, lp, 0.8, 4);
      break;
    }
    case 'bass': {   // acoustic bass: warm, a little thump, rings while held
      env(g, t, 0.15 * v, 0.006, 0.9, 0.45, end, 0.18);   // mixed ~-27 dB: under the melody
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 0.7;
      lp.connect(g);
      osc(ctx, 'triangle', f, t, end + 0.4, lp);
      osc(ctx, 'sine', f, t, end + 0.4, lp, 0.8);
      osc(ctx, 'sine', f * 2, t, end + 0.4, lp, 0.18);
      break;
    }
    case 'pad': {   // warm pad: detuned saws through a soft filter, slow swell
      env(g, t, 0.1 * v, Math.min(0.9, dur * 0.4), 1.5, 0.85, end, 1.2);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.4;
      lp.connect(g);
      for (const dt of [-7, 0, 7]) osc(ctx, 'sawtooth', f, t, end + 1.5, lp, 0.5, dt);
      osc(ctx, 'triangle', f / 2, t, end + 1.5, lp, 0.5);
      break;
    }
    case 'flute': {   // breathy sine with delayed vibrato
      env(g, t, 0.26 * v, 0.07, 0.4, 0.85, end, 0.15);
      const o = osc(ctx, 'sine', f, t, end + 0.3, g);
      osc(ctx, 'triangle', f * 2, t, end + 0.3, g, 0.08);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
      const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + 0.4);
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(end + 0.3);
      const src = ctx.createBufferSource(); src.buffer = noise(ctx);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.05, t); ng.gain.setTargetAtTime(0.015, t + 0.08, 0.1);
      src.connect(bp); bp.connect(ng); ng.connect(g);
      src.start(t, Math.random() * 0.2); src.stop(Math.min(end + 0.2, t + 0.48));
      break;
    }
    default: {   // keys
      env(g, t, 0.26 * v, 0.004, 1.6, 0, Math.max(end, t + 0.3), 0.3);
      osc(ctx, 'triangle', f, t, t + 2, g);
      osc(ctx, 'sine', f * 2, t, t + 1, g, 0.2);
    }
  }
}
