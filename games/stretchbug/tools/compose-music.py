r"""Stretchbug's original background music, written note by note to claude/stretchbug-music-brief.md (since 1.3.6).

  bgm_menu.mid  "Garden Morning"   96 BPM, F major, 32 bars (80 s). Kalimba melody, nylon-guitar picking, acoustic
                                   bass, a flute answering at phrase ends, a soft shaker from bar 9.
  bgm_play.mid  "Thinking Garden"  76 BPM, F major with D minor colour, 40 bars (~126 s). Warm pad, slow marimba
                                   arpeggios, acoustic bass, a few celesta notes. No drums, no hook.

Both are Type 1, 480 PPQ, one tempo, 4/4, programs at tick 0, end exactly on the last bar line (seamless loop),
notes between A1 and C7. Velocities get a small seeded variation so repeats don't sound mechanical.
Output: src/assets/music/. Run: python3 tools/compose-music.py
"""
import random
import mido

PPQ = 480
BAR = 4 * PPQ
OUT = 'src/assets/music/'
rnd = random.Random(20261206)


class Song:
    def __init__(self, name, bpm, bars):
        self.name, self.bpm, self.bars = name, bpm, bars
        self.tracks = {}   # ch -> (track name, program, [(tick, dur, key, vel)])

    def part(self, ch, name, program):
        self.tracks[ch] = (name, program, [])

    def note(self, ch, bar, beat, dur, key, vel, jitter=6):
        assert 33 <= key <= 96, (self.name, ch, bar, key)
        t = round((bar - 1) * BAR + beat * PPQ)
        d = round(dur * PPQ) - 12          # tiny gap so repeated notes re-strike
        v = max(1, min(127, vel + rnd.randint(-jitter, jitter)))
        self.tracks[ch][2].append((t, d, key, v))

    def save(self, path):
        end = self.bars * BAR
        mid = mido.MidiFile(type=1, ticks_per_beat=PPQ)
        meta = mido.MidiTrack()
        meta.append(mido.MetaMessage('track_name', name=self.name, time=0))
        meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(self.bpm), time=0))
        meta.append(mido.MetaMessage('time_signature', numerator=4, denominator=4, time=0))
        meta.append(mido.MetaMessage('end_of_track', time=end))
        mid.tracks.append(meta)
        for ch, (name, prog, notes) in sorted(self.tracks.items()):
            tr = mido.MidiTrack()
            tr.append(mido.MetaMessage('track_name', name=name, time=0))
            if ch != 9:
                tr.append(mido.Message('program_change', channel=ch, program=prog, time=0))
            ev = []
            for t, d, k, v in notes:
                assert t + d <= end, (self.name, name, t, d)
                ev.append((t, 1, k, v)); ev.append((t + d, 0, k, 0))
            ev.sort(key=lambda e: (e[0], e[1]))   # note-offs before note-ons at the same tick
            now = 0
            for t, on, k, v in ev:
                tr.append(mido.Message('note_on' if on else 'note_off', channel=ch, note=k, velocity=v if on else 0, time=t - now))
                now = t
            tr.append(mido.MetaMessage('end_of_track', time=end - now))
            mid.tracks.append(tr)
        mid.save(path)
        print(path, f'{mid.length:.1f}s', sum(len(n) for _, _, n in self.tracks.values()), 'notes')


# ---------------------------------------------------------------- 1. Garden Morning (menu)
def garden_morning():
    s = Song('Garden Morning', 96, 32)
    s.part(0, 'kalimba melody', 108)
    s.part(1, 'nylon guitar', 24)
    s.part(2, 'acoustic bass', 32)
    s.part(3, 'flute answers', 73)
    s.part(9, 'shaker', 0)
    # chords per bar: one name, or two names for half bars
    A = ['F', 'Bb', 'C', 'F', 'Dm', 'Bb', ('Gm7', 'C'), 'F']
    A2 = ['F', 'Bb', 'C', 'F', 'Dm', 'Bb', ('Gm7', 'C'), 'C7']
    B = ['Bb', 'C', 'Am', 'Dm', 'Gm', 'C', ('F/A', 'Bb'), 'C7']
    A3 = ['F', 'Bb', 'C', 'F', 'Dm', 'Bb', ('Gm7', 'C'), ('F', 'C7')]
    chords = A + A2 + B + A3
    ARP = {'F': [53, 60, 65, 69], 'Bb': [58, 65, 70, 74], 'C': [55, 60, 64, 67], 'Dm': [57, 62, 65, 69],
           'Gm': [55, 62, 67, 70], 'Gm7': [55, 62, 65, 70], 'Am': [57, 64, 69, 72], 'C7': [55, 60, 64, 70],
           'F/A': [57, 65, 69, 72]}
    ROOT = {'F': 41, 'Bb': 46, 'C': 48, 'Dm': 50, 'Gm': 43, 'Gm7': 43, 'Am': 45, 'C7': 48, 'F/A': 45}
    for i, c in enumerate(chords):
        bar = i + 1
        halves = c if isinstance(c, tuple) else (c, c)
        # guitar: gentle eighth-note picking, low-high-mid-high
        for h, name in enumerate(halves):
            tones = ARP[name]
            for j, idx in enumerate((0, 1, 3, 2)):          # low, mid, top, high-mid
                s.note(1, bar, h * 2 + j * 0.5, 0.5, tones[idx], 58 if j == 0 else 46)
        # bass: root on 1, fifth (or the second chord's root) on 3
        if halves[0] == halves[1]:
            r = ROOT[halves[0]]
            s.note(2, bar, 0, 1.75, r, 84)
            s.note(2, bar, 2, 1.75, r + 7 if r + 7 <= 55 else r - 5, 72)
        else:
            s.note(2, bar, 0, 1.75, ROOT[halves[0]], 84)
            s.note(2, bar, 2, 1.75, ROOT[halves[1]], 80)
    # melody: (bar, [(beat, dur, key)])
    mA = {1: [(0, 1, 72), (1, 1, 77), (2, 1, 81), (3, 1, 79)],
          2: [(0, 1, 74), (1, 1, 77), (2, 2, 82)],
          3: [(0, 1, 81), (1, 1, 79), (2, 2, 76)],
          4: [(0, .5, 76), (.5, .5, 77), (1, 1, 79), (2, 2, 77)],
          5: [(0, 1, 74), (1, 1, 77), (2, 1.5, 81), (3.5, .5, 79)],
          6: [(0, 1, 77), (1, 1, 74), (2, 2, 70)],
          7: [(0, 1, 79), (1, 1, 82), (2, 1, 81), (3, 1, 79)],
          8: [(0, 3, 77)]}
    mA2_end = {15: [(0, 1, 79), (1, 1, 76), (2, 1, 79), (3, 1, 82)],
               16: [(0, 2, 81), (2, 2, 79)]}
    mB = {17: [(0, .5, 74), (.5, .5, 77), (1, 1, 82), (2, .5, 81), (2.5, .5, 79), (3, 1, 77)],
          18: [(0, 1.5, 79), (1.5, .5, 76), (2, 2, 72)],
          19: [(0, .5, 72), (.5, .5, 76), (1, 1, 81), (2, 1, 79), (3, 1, 76)],
          20: [(0, 3, 77), (3, 1, 74)],
          21: [(0, .5, 74), (.5, .5, 79), (1, 1, 82), (2, 1, 81), (3, 1, 79)],
          22: [(0, 1, 76), (1, 1, 79), (2, 2, 84)],
          23: [(0, 1, 81), (1, 1, 77), (2, 1, 82), (3, 1, 81)],
          24: [(0, 2, 79), (2, 2, 76)]}
    mel = {}
    for b, ns in mA.items():
        mel[b] = ns; mel[b + 8] = ns; mel[b + 24] = ns
    mel.update(mA2_end); mel.update(mB)
    mel[32] = [(0, 2, 77), (2.5, .5, 74), (3, 1, 72)]          # walks down into bar 1's C
    for b, ns in mel.items():
        for beat, dur, k in ns:
            s.note(0, b, beat, dur, k, 92 if beat in (0, 2) else 82)
    # flute answers where the melody rests
    for b, ns in {8: [(1, .5, 69), (1.5, .5, 67), (2, .5, 65), (2.5, .5, 64), (3, 1, 65)],
                  16: [(2, .5, 72), (2.5, .5, 74), (3, 1, 76)],
                  20: [(1, 1, 69), (2, 2, 72)],
                  24: [(2, .5, 70), (2.5, .5, 69), (3, 1, 67)],
                  28: [(1, .5, 72), (1.5, .5, 74), (2, 2, 77)]}.items():
        for beat, dur, k in ns:
            s.note(3, b, beat, dur, k, 70)
    # shaker: from bar 9, soft off-beats with a lighter on-beat
    for bar in range(9, 33):
        for e in range(8):
            s.note(9, bar, e * 0.5, 0.25, 82, 40 if e % 2 else 24, jitter=4)
    s.save(OUT + 'bgm_menu.mid')


# ---------------------------------------------------------------- 2. Thinking Garden (play)
def thinking_garden():
    s = Song('Thinking Garden', 76, 40)
    s.part(0, 'warm pad', 89)
    s.part(1, 'marimba', 12)
    s.part(2, 'acoustic bass', 32)
    s.part(3, 'celesta', 8)
    plan = ['Fmaj7', 'Dm7', 'Bbmaj7', 'Csus', 'Am7', 'Dm7', 'Gm7', 'C',
            'Bbmaj7', 'Am7', 'Gm7', 'F/A', 'Dm7', 'Bbmaj7', 'Gm7', 'Csus',
            'Fmaj7', 'Dm9', 'Bbmaj7', 'C']                     # 20 chords x 2 bars = 40 bars
    PAD = {'Fmaj7': [57, 60, 64, 65], 'Dm7': [57, 60, 62, 65], 'Dm9': [57, 60, 64, 65], 'Bbmaj7': [57, 58, 62, 65],
           'Csus': [55, 60, 65, 67], 'C': [55, 60, 64, 67], 'Am7': [55, 60, 64, 69], 'Gm7': [55, 58, 62, 65],
           'F/A': [57, 60, 65, 69]}
    MAR = {'Fmaj7': [65, 69, 72, 76], 'Dm7': [62, 65, 69, 72], 'Dm9': [64, 65, 69, 72], 'Bbmaj7': [65, 69, 70, 74],
           'Csus': [65, 67, 72, 74], 'C': [64, 67, 72, 76], 'Am7': [64, 67, 69, 72], 'Gm7': [62, 65, 67, 70],
           'F/A': [65, 69, 72, 77]}
    ROOT = {'Fmaj7': 41, 'Dm7': 38, 'Dm9': 38, 'Bbmaj7': 46, 'Csus': 48, 'C': 48, 'Am7': 45, 'Gm7': 43, 'F/A': 45}
    # sparse marimba patterns: (beat, index into the chord tones); None = a bar of rest
    PATS = [[(0, 0), (1, 1), (2, 2), (3, 1)],
            [(0, 2), (1.5, 1), (2.5, 0)],
            [(0, 0), (.5, 1), (2, 3), (3, 2)],
            [(1, 1), (2, 2), (3, 3)],
            [(0, 1), (2, 2)],
            [(0, 3), (1, 2), (2.5, 1)]]
    order = [0, 4, 1, 3, 2, 4, 5, 1, 0, 3, 4, 2, 1, 5, 3, 4, 0, 2, 5, 4,
             1, 4, 3, 0, 2, 5, 4, 1, 3, 2, 0, 4, 5, 1, 4, 3, 2, 0, 1, 4]
    for i, c in enumerate(plan):
        b1 = i * 2 + 1
        for k in PAD[c]:
            s.note(0, b1, 0, 8, k, 52, jitter=3)                 # pad holds the whole 2 bars
        r = ROOT[c]
        s.note(2, b1, 0, 3.5, r, 78)
        s.note(2, b1 + 1, 0, 2, r, 62)
        s.note(2, b1 + 1, 2, 2, r + 7 if r + 7 <= 55 else r - 5, 58)
        for bar in (b1, b1 + 1):
            for beat, idx in PATS[order[bar - 1]]:
                tones = MAR[c]
                s.note(1, bar, beat, 1 if beat % 1 == 0 else .5, tones[idx % len(tones)], 54 if beat == 0 else 46)
    # celesta: a few drifting notes, never a tune you'd hum
    cel = {4: [(1, 1, 81), (2, 2, 79)], 8: [(2, 1, 79), (3, 1, 76)], 11: [(1, 2, 77)],
           14: [(0, 1, 82), (1, 1, 81), (2, 2, 77)], 18: [(2, 2, 76)], 20: [(1, 1, 79), (2, 2, 81)],
           24: [(2, 1, 77), (3, 1, 81)], 27: [(0, 2, 82)], 30: [(1, 1, 79), (2, 1, 77), (3, 1, 74)],
           34: [(2, 2, 76)], 36: [(0, 1, 77), (1, 1, 79), (2, 2, 84)], 39: [(2, 1, 79), (3, 1, 76)]}
    for b, ns in cel.items():
        for beat, dur, k in ns:
            s.note(3, b, beat, dur, k, 56)
    s.save(OUT + 'bgm_play.mid')


if __name__ == '__main__':
    import os
    os.makedirs(OUT, exist_ok=True)
    garden_morning()
    thinking_garden()
