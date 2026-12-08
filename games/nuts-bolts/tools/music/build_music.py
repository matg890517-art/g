"""Builds the game's background music from the MIDI sources in tools/music/src.

Each track is edited (tempo, instruments, softer percussion), rendered with FluidSynth and the
FluidR3_GM soundfont (MIT licence), turned into a seamless loop, levelled to the same loudness and
encoded as MP3 into assets/music/. Needs: python3 + mido, fluidsynth, ffmpeg.

Seamless loops: the MIDI is rendered once with a few seconds of silence after it, and everything
after the loop end (reverb, note tails) is added back onto the start, so the end flows into the start. 0.5 s of the end is kept before the loop and 0.5 s
of the start after it; the game loops from 0.5 s for exactly LOOP seconds (see src/audio.js), so the
MP3 encoder's extra silence at the edges never lands inside the loop.

Run: python3 tools/music/build_music.py
"""
import json, os, subprocess, sys
import mido

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
OUT = os.path.join(ROOT, 'assets', 'music')
TMP = '/tmp/nb-music'
PAD = 0.5

# General MIDI: 12 marimba, 13 xylophone, 33 finger bass; drums: 37 side stick, 42 closed hat,
# 75 claves, 76/77 wood blocks, 82 shaker.
TRACKS = {
    'menu':  dict(src='01_SunnyJump.mid',  bpm=112, programs={1: 12},
                  drums={42: (42, 0.5), 54: (82, 0.5)}),
    'play_a': dict(src='03_CloudHop.mid',  bpm=100, programs={0: 12}, vel={4: 0.6},
                  drums={42: (76, 0.45), 36: (36, 0.6), 38: (37, 0.6), 54: (82, 0.45), 49: None, 57: None}),
    'play_b': dict(src='08_SkySlide.mid',  bpm=100, programs={}, vel={1: 0.7},
                  drums={42: (77, 0.45), 36: (36, 0.6), 38: (37, 0.6), 51: (82, 0.4), 49: None, 57: None}),
    'hurry': dict(src='06_CandyRun.mid',   bpm=140, programs={2: 33},
                  drums={42: (42, 0.6), 49: None, 57: None}, tick=(75, 55)),
}

def edit(name, t):
    m = mido.MidiFile(os.path.join(HERE, 'src', t['src']))
    tpb = m.ticks_per_beat
    out = mido.MidiFile(ticks_per_beat=tpb, type=m.type)
    for tr in m.tracks:
        nt = mido.MidiTrack()
        for msg in tr:
            if msg.type == 'set_tempo':
                msg = msg.copy(tempo=mido.bpm2tempo(t['bpm']))
            elif msg.type == 'program_change' and msg.channel in t['programs']:
                msg = msg.copy(program=t['programs'][msg.channel])
            elif msg.type in ('note_on', 'note_off') and msg.channel == 9 and msg.note in t['drums']:
                d = t['drums'][msg.note]
                if d is None:                        # crash cymbals: dropped (kept as silent time)
                    msg = mido.Message('note_on', channel=9, note=msg.note, velocity=0, time=msg.time)
                else:
                    msg = msg.copy(note=d[0], velocity=max(1, round(msg.velocity * d[1])) if msg.type == 'note_on' and msg.velocity else msg.velocity)
            elif msg.type == 'note_on' and msg.velocity and msg.channel in t.get('vel', {}):
                msg = msg.copy(velocity=max(1, round(msg.velocity * t['vel'][msg.channel])))
            nt.append(msg)
        out.tracks.append(nt)
    length_ticks = max(sum(x.time for x in tr) for tr in m.tracks)
    bars = round(length_ticks / (tpb * 4))
    if t.get('tick'):                                # a ticking clock on every beat
        note, v = t['tick']; tk = mido.MidiTrack()
        for i in range(bars * 4):
            tk.append(mido.Message('note_on', channel=9, note=note, velocity=v, time=0 if i == 0 else tpb - 10))
            tk.append(mido.Message('note_off', channel=9, note=note, velocity=0, time=10))
        out.tracks.append(tk)
    # one copy, then 3 s of nothing so reverb and note tails are rendered too (folded into the start later)
    loop_ticks = bars * 4 * tpb
    pad = mido.MidiTrack()
    pad.append(mido.Message('control_change', channel=15, control=110, value=0, time=loop_ticks + 6 * tpb * t['bpm'] // 60))
    out.tracks.append(pad)
    tri = out
    path = os.path.join(TMP, name + '.mid'); tri.save(path)
    return path, bars * 4 * 60 / t['bpm']

def fold(src, dst, L):
    import numpy as np, wave
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    n = int(round(L * 44100))
    y = x[:n].copy()
    tail = x[n:]
    for k in range(0, len(tail), n):                        # tails (reverb, long notes) wrap into the start
        part = tail[k:k + n]; y[:len(part)] += part
    p = int(PAD * 44100)
    z = np.concatenate([y[-p:], y, y[:p]])                 # 0.5 s of the end before, 0.5 s of the start after
    z = (np.clip(z, -1, 1) * 32767).astype('<i2')
    with wave.open(dst, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes(z.tobytes())

def main():
    os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    meta = {}
    for name, t in TRACKS.items():
        mid, L = edit(name, t)
        wav = os.path.join(TMP, name + '.wav')
        subprocess.run(['fluidsynth', '-ni', '-C', '0', '-g', '0.5', '-r', '44100', '-F', wav, SF2, mid], check=True, capture_output=True)
        cut = os.path.join(TMP, name + '_cut.wav')
        fold(wav, cut, L)
        mp3 = os.path.join(OUT, name + '.mp3')
        # same loudness for all tracks (two-pass is overkill here: the loop is the whole file)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', cut, '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11:linear=true,alimiter=limit=0.84:level=false',
                        '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '112k', mp3], check=True)
        meta[name] = {'loop': round(L, 6), 'start': PAD, 'bpm': t['bpm'], 'source': t['src']}
        print(f'{name:7} {t["src"]:22} {t["bpm"]} BPM  loop {L:6.2f} s  {os.path.getsize(mp3) / 1024:5.0f} KB')
    with open(os.path.join(OUT, 'music.json'), 'w') as f: json.dump(meta, f, indent=1)

if __name__ == '__main__':
    main()
