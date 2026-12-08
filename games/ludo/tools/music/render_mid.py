# render_mid.py <in.mid> <out.wav> <sf2> [bpm|orig] [nocrash]
# Renders 2 passes of the loop and keeps the 2nd, so reverb/release tails wrap into the start (seamless loop).
import sys, mido, numpy as np, fluidsynth, wave
src, out, sf2 = sys.argv[1], sys.argv[2], sys.argv[3]
bpm_over = None if len(sys.argv) < 5 or sys.argv[4] == 'orig' else float(sys.argv[4])
nocrash = 'nocrash' in sys.argv
SR = 44100
mf = mido.MidiFile(src)
tpb = mf.ticks_per_beat
events = []  # (tick, msg)
tempo = 500000
for tr in mf.tracks:
    t = 0
    for m in tr:
        t += m.time
        if m.type == 'set_tempo': tempo = m.tempo
        if m.type in ('note_on', 'note_off', 'program_change', 'control_change', 'pitchwheel'):
            if nocrash and m.type in ('note_on', 'note_off') and m.channel == 9 and m.note in (49, 57, 52, 55): continue
            events.append((t, m))
bpm = bpm_over or mido.tempo2bpm(tempo)
spt = 60.0 / bpm / tpb  # seconds per tick
last = max(t for t, _ in events)
beats = last / tpb
loop_beats = int(np.ceil(beats / 4 - 1e-6)) * 4
loop_len = loop_beats * 60.0 / bpm
loop_samples = int(round(loop_len * SR))
order = {'program_change': 0, 'control_change': 1, 'note_off': 2, 'note_on': 3, 'pitchwheel': 1}
# Bank select (CC0) goes before the program change at the same tick, so bank-8 presets like Ukulele load.
events.sort(key=lambda e: (e[0], -1 if e[1].type == 'control_change' and e[1].control == 0 else order[e[1].type]))
bank = {ch: (128 if ch == 9 else 0) for ch in range(16)}
fs = fluidsynth.Synth(samplerate=SR, gain=0.5)
sfid = fs.sfload(sf2)
for ch in range(16): fs.program_select(ch, sfid, 128 if ch == 9 else 0, 0)
buf = []
pos = 0
def render_to(sample):
    global pos
    n = sample - pos
    if n > 0:
        buf.append(np.array(fs.get_samples(n), dtype=np.int16).reshape(-1, 2) if False else np.frombuffer(fluidsynth.raw_audio_string(fs.get_samples(n)), dtype=np.int16).reshape(-1, 2))
        pos = sample
for p in range(2):
    base = p * loop_samples
    for t, m in events:
        render_to(base + int(round(t * spt * SR)))
        if m.type == 'note_on': (fs.noteon(m.channel, m.note, m.velocity) if m.velocity else fs.noteoff(m.channel, m.note))
        elif m.type == 'note_off': fs.noteoff(m.channel, m.note)
        elif m.type == 'program_change': fs.program_select(m.channel, sfid, bank[m.channel], m.program)
        elif m.type == 'control_change' and m.control == 0: bank[m.channel] = 128 if m.channel == 9 else m.value
        elif m.type == 'control_change': fs.cc(m.channel, m.control, m.value)
        elif m.type == 'pitchwheel': fs.pitch_bend(m.channel, m.pitch)
render_to(2 * loop_samples)
audio = np.concatenate(buf)[loop_samples:2 * loop_samples]
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(audio.tobytes())
print(f'{src.split("/")[-1]}: {bpm:.0f} BPM, {loop_beats//4} bars, loop {loop_len:.2f}s')
