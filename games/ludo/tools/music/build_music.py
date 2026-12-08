# Builds the two background-music loops of Ludo from the team's MIDI pack (jumper3d_bgm_10):
#   music_home = 09_StarlightMenu at 96 BPM, music_game = 03_CloudHop at 100 BPM without crash cymbals.
# Needs FluidSynth (libfluidsynth + `pip install pyfluidsynth`), ffmpeg, and the GeneralUser GS soundfont
# (github.com/mrbumpy409/GeneralUser-GS; its licence allows commercial use of recordings made with it).
# Usage: python3 tools/music/build_music.py /path/to/GeneralUser-GS.sf2
#
# Each loop is rendered twice in a row and the second pass kept, so release and reverb tails wrap into the
# start. The file then gets PAD seconds of the loop's own end before it and its start after it, so any window
# of exactly the loop length inside it is seamless: src/audio.ts loops [PAD, PAD + length], which hides MP3
# encoder delay in every browser. Loudness -18 LUFS (plain gain, so the seam is untouched), MP3 112 kbps.
import json, os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src', 'assets', 'music')
SF2 = sys.argv[1]
PAD = 0.5
TRACKS = [
    ('music_home', '09_StarlightMenu.mid', '96', []),
    ('music_game', '03_CloudHop.mid', '100', ['nocrash']),
]
info = {}
for name, mid, bpm, opts in TRACKS:
    loop_wav = f'/tmp/{name}_loop.wav'
    subprocess.run([sys.executable, os.path.join(HERE, 'render_mid.py'), os.path.join(HERE, mid), loop_wav, SF2, bpm, *opts], check=True)
    with wave.open(loop_wav) as w:
        sr = w.getframerate()
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, 2)
    n = int(round(PAD * sr))
    padded = np.concatenate([a[-n:], a, a[:n]])
    pad_wav = f'/tmp/{name}_padded.wav'
    with wave.open(pad_wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(padded.tobytes())
    meas = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', loop_wav, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    lufs = float([l for l in meas.splitlines() if l.strip().startswith('I:')][-1].split()[1])
    gain = -18.0 - lufs
    mp3 = os.path.join(OUT, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', pad_wav, '-af', f'volume={gain:.2f}dB',
                    '-c:a', 'libmp3lame', '-b:a', '112k', '-ar', '44100', mp3], check=True)
    info[name] = {'loopStart': PAD, 'loopLength': round(len(a) / sr, 6), 'source': mid, 'bpm': int(bpm)}
    print(f'{name}: loop {len(a)/sr:.3f}s, gain {gain:+.1f} dB, {os.path.getsize(mp3)/1048576:.2f} MB')
with open(os.path.join(OUT, 'music.json'), 'w') as f:
    json.dump(info, f, indent=2)
print(json.dumps(info, indent=2))
