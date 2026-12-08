"""
Turns the owner's MIDI tracks (music-src/*.mid, the "Jumper 3D" BGM pack) into small note lists
the game's own WebAudio synth plays (src/music/*.json). No samples or audio files.
Each note: [start beat, length in beats, MIDI note, velocity 0-1, voice]. Drums use voice "drum".
Run: python3 tools/midi2json.py
"""
import json, os, sys
import mido

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRACKS = {  # game track -> MIDI file
    'menu': '09_StarlightMenu.mid',
    'classic': '02_NeonBounce.mid',
    'hard': '07_TurboFever.mid',
    'endless': '04_RetroArcade.mid',
}


def voice(prog):
    """General MIDI program -> one of our synth voices."""
    if prog in (80, 82, 83, 84, 85, 86, 87): return 'square' if prog in (80, 84) else 'lead'
    if prog == 81: return 'saw'
    if 88 <= prog <= 95 or 48 <= prog <= 55: return 'pad'
    if 32 <= prog <= 39: return 'bass'
    if 16 <= prog <= 20: return 'organ'
    if 0 <= prog <= 7: return 'keys'
    if 8 <= prog <= 15: return 'bell'
    return 'lead'


def convert(path):
    m = mido.MidiFile(path)
    tpb = m.ticks_per_beat
    bpm, prog, notes, on, end = 120, {}, [], {}, 0
    for tr in m.tracks:
        t = 0
        for msg in tr:
            t += msg.time
            if msg.type == 'set_tempo': bpm = round(mido.tempo2bpm(msg.tempo))
            elif msg.type == 'program_change': prog[msg.channel] = msg.program
            elif msg.type == 'note_on' and msg.velocity > 0:
                on[(msg.channel, msg.note)] = (t, msg.velocity)
            elif msg.type in ('note_off', 'note_on'):
                k = (msg.channel, msg.note)
                if k in on:
                    t0, v = on.pop(k)
                    v_ = 'drum' if msg.channel == 9 else voice(prog.get(msg.channel, 0))
                    notes.append([round(t0 / tpb, 4), round(max(t - t0, 1) / tpb, 4), msg.note, round(v / 127, 2), v_])
            end = max(end, t)
    beats = round(end / tpb / 4) * 4  # whole bars
    notes.sort(key=lambda n: n[0])
    return {'bpm': bpm, 'beats': beats, 'notes': notes}


for name, file in TRACKS.items():
    d = convert(os.path.join(ROOT, 'music-src', file))
    out = os.path.join(ROOT, 'src', 'music', f'{name}.json')
    with open(out, 'w') as f: json.dump(d, f, separators=(',', ':'))
    voices = sorted({n[4] for n in d['notes']})
    print(f"{name:8s} {file:22s} {d['bpm']} bpm, {d['beats']} beats, {len(d['notes'])} notes, {os.path.getsize(out)//1024} KB, voices {voices}")
