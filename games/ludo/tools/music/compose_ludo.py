#!/usr/bin/env python3
# Ludo's two original background loops, written note by note (Claude, Dec 2026). Writes MIDI next to this file:
#   ludo_home.mid  "Picnic Blanket"  88 BPM, C major, 32 bars (87.3 s) — ukulele, marimba, upright bass, shaker,
#                  glockenspiel; flute takes the middle section over marimba arpeggios and soft strings.
#   ludo_game.mid  "Pass the Dice"  100 BPM, F major, 48 bars (115.2 s) — pizzicato strings and marimba trading the
#                  tune, plucked bass, brushed drums, woodblock; a quiet flute breakdown in the middle.
# Form, harmony and melodies are fixed below; only timing/velocity humanisation is random (fixed seed), so the
# output is reproducible. Every note ends by the loop end, and an end marker pins the loop length.
# Usage: python3 tools/music/compose_ludo.py   (then render with build_music.py)
import itertools, os, random
import mido

HERE = os.path.dirname(os.path.abspath(__file__))
TPB = 480
LETTER = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUALITY = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11],
           'sus4': [0, 5, 7], '7sus4': [0, 5, 7, 10]}


def _split(name):
    semis, i = LETTER[name[0]], 1
    while i < len(name) and name[i] in '#b':
        semis += 1 if name[i] == '#' else -1
        i += 1
    return semis, name[i:]


def _pc(name):
    semis, rest = _split(name)
    return semis % 12, rest


def pitch(name):  # 'Bb5' -> 82 (C4 = 60)
    semis, rest = _split(name)
    return 12 * (int(rest) + 1) + semis


def chord(sym):
    base, _, bass = sym.partition('/')
    root, q = _pc(base)
    pcs = [(root + x) % 12 for x in QUALITY[q]]
    return {'root': root, 'pcs': pcs, 'bass': _pc(bass)[0] if bass else root, 'sym': sym, 'q': q}


class Song:
    def __init__(self, bpm, bars, swing, seed, scale):
        self.bpm, self.bars, self.swing = bpm, bars, swing
        self.rng = random.Random(seed)
        self.scale = scale  # pitch classes of the key
        self.tracks = {}
        self.notes = []  # (track, start_beat, end_beat, pitch, vel, offset_seconds)
        self.harmony = []  # (start_beat, end_beat, chord)
        self.melody = []  # (start_beat, dur, pitch) for the consonance check

    @property
    def total(self):
        return self.bars * 4

    def track(self, name, ch, program, bank=0, vol=100, pan=64, reverb=40, chorus=0):
        self.tracks[name] = dict(ch=ch, program=program, bank=bank, vol=vol, pan=pan, reverb=reverb, chorus=chorus)

    # --- harmony -------------------------------------------------------------------------------------------
    def harm(self, bar, text):
        for i, cell in enumerate(text.split('|')):
            syms = cell.split()
            for j, sym in enumerate(syms):
                b0 = (bar + i) * 4 + j * 4 / len(syms)
                self.harmony.append((b0, b0 + 4 / len(syms), chord(sym)))

    def chord_at(self, beat):
        for b0, b1, c in self.harmony:
            if b0 <= beat + 1e-9 < b1:
                return c
        raise ValueError(f'no chord at beat {beat}')

    def chords_in(self, bar0, bar1):
        return [(b0, b1, c) for b0, b1, c in self.harmony if bar0 * 4 <= b0 < bar1 * 4]

    # --- notes ---------------------------------------------------------------------------------------------
    def add(self, name, start, dur, p, vel, offset=0.0, human=True):
        if human:
            offset += max(-0.012, min(0.012, self.rng.gauss(0, 0.006)))
            vel += self.rng.randint(-4, 4)
        self.notes.append((name, start, start + dur, p, max(1, min(127, int(vel))), offset))

    def line(self, name, bar, text, vel=80, gate=0.92, lead=True):
        """Melody text: bars split by '|', tokens 'E5:1.5' (pitch:beats) or 'r:1'."""
        for i, cell in enumerate(text.split('|')):
            pos = 0.0
            for tok in cell.split():
                n, d = tok.split(':')
                d = float(d)
                if n != 'r':
                    beat = (bar + i) * 4 + pos
                    accent = 6 if pos % 4 == 0 else 3 if pos % 2 == 0 else 0 if pos % 1 == 0 else -4
                    self.add(name, beat, d * gate, pitch(n), vel + accent + min(4, d * 2))
                    if lead:
                        self.melody.append((beat, d, pitch(n)))
                pos += d
            assert abs(pos - 4) < 1e-6, f'{name} bar {bar + i + 1}: {pos} beats'

    # --- voicing helpers -----------------------------------------------------------------------------------
    def voicing(self, c, lo, hi, n, prev):
        pcs = c['pcs']
        cand = [p for p in range(lo, hi + 1) if p % 12 in pcs]
        best, score = None, 1e9
        for combo in itertools.combinations(cand, n):
            have = {p % 12 for p in combo}
            if len(have) < min(n, len(pcs)):
                continue
            third = (c['root'] + (3 if c['q'] in ('m', 'm7') else 4)) % 12
            s = 0.0
            if third in pcs and [p % 12 for p in combo].count(third) > 1:
                s += 6  # don't double the third
            if (c['root'] in pcs) and c['root'] not in have:
                s += 8
            if prev:
                s += sum(abs(a - b) for a, b in zip(combo, prev))
            else:
                s += abs(sum(combo) / n - (lo + hi) / 2) * n
            if s < score:
                best, score = combo, s
        if best is None:
            return self.voicing(c, lo, hi + 2, n, prev)
        return list(best)

    def near(self, pc, ref, lo, hi):
        opts = [p for p in range(lo, hi + 1) if p % 12 == pc]
        return min(opts, key=lambda p: abs(p - ref))

    def step_to(self, target, last):
        """Approach note into target: the scale step on the side nearer the last note, or the other side (or a
        chromatic step from below) when that would just repeat the last note."""
        up = next(p for p in range(target + 1, target + 3) if p % 12 in self.scale)
        down = next(p for p in range(target - 1, target - 3, -1) if p % 12 in self.scale)
        first, second = (up, down) if abs(up - last) < abs(down - last) else (down, up)
        if first != last:
            return first
        return second if second != last else target - 1

    # --- output --------------------------------------------------------------------------------------------
    def tm(self, beat):  # swing: off-beat eighths land a little late
        whole = int(beat // 1)
        f = beat - whole
        return whole + (f / 0.5 * self.swing if f <= 0.5 else self.swing + (f - 0.5) / 0.5 * (1 - self.swing))

    def write(self, path):
        end_tick = self.total * TPB
        per_ch = {}
        for name, b0, b1, p, vel, off in self.notes:
            ch = self.tracks[name]['ch']
            t0 = round((self.tm(b0) + off * self.bpm / 60) * TPB)
            t1 = round((self.tm(b1) + off * self.bpm / 60) * TPB)
            t0 = max(0, min(t0, end_tick - 1))
            t1 = max(t0 + 1, min(t1, end_tick))
            per_ch.setdefault(ch, []).append([t0, t1, p, vel])
        mf = mido.MidiFile(ticks_per_beat=TPB)
        meta = mido.MidiTrack()
        meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(self.bpm), time=0))
        meta.append(mido.MetaMessage('time_signature', numerator=4, denominator=4, time=0))
        mf.tracks.append(meta)
        for name, t in self.tracks.items():
            ch = t['ch']
            ev = [(0, 0, mido.Message('control_change', channel=ch, control=0, value=t['bank'])),
                  (0, 1, mido.Message('program_change', channel=ch, program=t['program'])),
                  (0, 2, mido.Message('control_change', channel=ch, control=7, value=t['vol'])),
                  (0, 2, mido.Message('control_change', channel=ch, control=10, value=t['pan'])),
                  (0, 2, mido.Message('control_change', channel=ch, control=91, value=t['reverb'])),
                  (0, 2, mido.Message('control_change', channel=ch, control=93, value=t['chorus']))]
            notes = sorted(per_ch.get(ch, []))
            last_end = {}
            for n in notes:  # a repeated pitch cuts the previous one instead of overlapping it
                prev = last_end.get(n[2])
                if prev is not None and prev[1] > n[0]:
                    prev[1] = max(prev[0] + 1, n[0])
                last_end[n[2]] = n
            for t0, t1, p, vel in notes:
                ev.append((t0, 4, mido.Message('note_on', channel=ch, note=p, velocity=vel)))
                ev.append((t1, 3, mido.Message('note_off', channel=ch, note=p, velocity=0)))
            ev.sort(key=lambda e: (e[0], e[1]))
            tr = mido.MidiTrack()
            tr.append(mido.MetaMessage('track_name', name=name, time=0))
            now = 0
            for tick, _, msg in ev:
                tr.append(msg.copy(time=tick - now))
                now = tick
            mf.tracks.append(tr)
        marker = mido.MidiTrack()  # pins the loop length for the renderer (a harmless CC on channel 16)
        marker.append(mido.Message('control_change', channel=15, control=110, value=0, time=end_tick))
        mf.tracks.append(marker)
        mf.save(path)

    def check(self, label):
        """Report melody notes on strong beats that clash with the chord (anything but chord tones and 9ths/6ths)."""
        issues = []
        for beat, dur, p in self.melody:
            if beat % 2 or dur < 1:
                continue
            c = self.chord_at(beat)
            iv = (p - c['root']) % 12
            ok = p % 12 in c['pcs'] or iv in (2, 9) or (iv == 5 and c['q'] in ('m', 'm7', 'sus4', '7sus4'))
            if not ok:
                issues.append(f'bar {int(beat // 4) + 1} beat {beat % 4 + 1:g}: {p} over {c["sym"]}')
        return issues


def drums(s, bar0, bar1, hits):
    """hits: list of (beat_in_bar, note, vel); applied to every bar in [bar0, bar1)."""
    for bar in range(bar0, bar1):
        for b, n, v in hits:
            s.add('drums', bar * 4 + b, 0.25, n, v)


KICK, SIDE, TAP, SLAP, SWIRL, TRI, SHAKER, WB_HI, WB_LO = 36, 37, 38, 39, 40, 81, 82, 76, 77


# =================================================================================================================
# HOME — "Picnic Blanket": 88 BPM, C major. Intro 2 | A 8 | A' 8 | B 8 (flute) | A'' 6. Warm, sunny, unhurried.
# =================================================================================================================
def home():
    s = Song(bpm=88, bars=32, swing=0.54, seed=11, scale=[0, 2, 4, 5, 7, 9, 11])
    s.track('uke', 0, 24, bank=8, vol=100, pan=42, reverb=45, chorus=18)
    s.track('marimba', 1, 12, vol=104, pan=82, reverb=55)
    s.track('bass', 2, 32, vol=82, pan=64, reverb=18)
    s.track('glock', 3, 9, vol=100, pan=96, reverb=70)
    s.track('flute', 4, 73, vol=60, pan=74, reverb=62)
    s.track('strings', 5, 49, vol=58, pan=58, reverb=75, chorus=25)
    s.track('drums', 9, 40, vol=92, reverb=38)  # Brush kit

    s.harm(0, 'Fmaj7 | G7sus4 G7')
    s.harm(2, 'C | G/B | Am | Em/G | F | C/E | Dm7 | G7')
    s.harm(10, 'C | G/B | Am | Em/G | F | G | Dm7 G7 | C')
    s.harm(18, 'Fmaj7 | G | Em7 | Am7 | Dm7 | Em7 | F | G7')
    s.harm(26, 'C | G/B | Am | Em/G | F G7 | C')

    hook = 'E5:1.5 G5:.5 A5:.5 G5:.5 E5:1 | D5:1 D5:.5 E5:.5 D5:2 | C5:1.5 E5:.5 A5:.5 G5:.5 E5:1'
    s.line('marimba', 2, hook + ' | G5:3 r:1 | A5:1.5 C6:.5 A5:.5 G5:.5 F5:1 | E5:1 G5:.5 E5:.5 C5:2 '
                             '| D5:.5 E5:.5 F5:.5 A5:.5 C6:1 A5:1 | G5:1 F5:.5 E5:.5 D5:2', vel=80)
    s.line('marimba', 10, hook + ' | G5:2 r:.5 G5:.5 A5:.5 B5:.5 | C6:1.5 A5:.5 F5:.5 A5:.5 C6:1 '
                              '| B5:1.5 A5:.5 G5:.5 F5:.5 D5:1 | F5:1 E5:1 D5:1 B4:1 | C5:3 r:1', vel=84)
    s.line('flute', 18, 'A5:3 G5:.5 A5:.5 | B5:2 A5:1 G5:1 | G5:2 E5:1 D5:1 | E5:4 | F5:3 E5:.5 F5:.5 '
                        '| G5:2 B5:1 G5:1 | A5:3 G5:.5 A5:.5 | B5:2 G5:.5 A5:.5 B5:.5 D6:.5', vel=70, gate=0.97)
    s.line('marimba', 26, hook + ' | G5:3 r:1 | A5:1.5 G5:.5 F5:1 D5:1 | E5:1.5 D5:.5 C5:2', vel=82)

    # glockenspiel: a twinkle into the first A, then doubling the tune's downbeats an octave up in A' and A''
    s.line('glock', 1, 'r:2 D6:.5 E6:.5 G6:1', vel=52, lead=False)
    for b0, dur, p in list(s.melody):
        if b0 % 4 == 0 and (10 * 4 <= b0 < 18 * 4 or b0 >= 26 * 4):
            s.add('glock', b0, min(dur, 1.5), p + 12, 54)

    # ukulele: island strum (D, D U, U D U) in the A sections; open half-note strums under the flute
    island = [(0, 'D', 1.0), (1, 'D', .8), (1.5, 'U', .62), (2.5, 'U', .62), (3, 'D', .85), (3.5, 'U', .62)]
    open_ = [(0, 'D', .9), (2, 'D', .75), (3.5, 'U', .5)]
    prev = None
    for bar in range(32):
        pat = open_ if 18 <= bar < 26 else island
        for i, (b, d, m) in enumerate(pat):
            beat = bar * 4 + b
            c = s.chord_at(beat)
            v = s.voicing(c, 60, 72, 4, prev)
            prev = v
            nxt = pat[i + 1][0] if i + 1 < len(pat) else 4
            order = v if d == 'D' else v[::-1]
            for k, p in enumerate(order):
                s.add('uke', beat, nxt - b + 0.15, p, 60 * m + (4 if d == 'D' else 0) - k, offset=k * (0.011 if d == 'D' else 0.008))

    # bass: two-feel with a walk into each bar (A sections); long roots and fifths under the flute
    def upper(c, r):  # the chord tone a fourth to a sixth above the bass note (a fifth for root-position chords)
        if c['bass'] == c['root']:
            return s.near((c['root'] + 7) % 12, r + 5, 36, 55)
        return min((p for p in range(r + 2, r + 10) if p % 12 in c['pcs'] and p % 12 != c['bass']), key=lambda p: abs(p - r - 5))
    r = 48
    for bar in range(2, 32):
        cells = s.chords_in(bar, bar + 1)
        c = cells[0][2]
        if 18 <= bar < 26:
            s.add('bass', bar * 4, 2.0, r, 76)
            s.add('bass', bar * 4 + 2, 1.9, upper(c, r), 66)
            last = r
        elif len(cells) == 1:
            s.add('bass', bar * 4, 1.45, r, 80)
            last = upper(c, r)
            s.add('bass', bar * 4 + 2, 0.95, last, 68)
        else:
            s.add('bass', bar * 4, 1.9, r, 80)
            last = s.near(cells[1][2]['bass'], r, 36, 52)
            s.add('bass', bar * 4 + 2, 0.95, last, 72)
        nb = s.chords_in(bar + 1, bar + 2) or s.chords_in(0, 1)
        target = s.near(nb[0][2]['bass'], r, 38, 52)
        if bar != 31 and not 18 <= bar < 25:
            s.add('bass', bar * 4 + 3, 0.9, s.step_to(target, last), 62)
        r = target

    # marimba arpeggios under the flute
    for b0, b1, c in s.chords_in(18, 26):
        tones = sorted(p for p in range(67, 81) if p % 12 in c['pcs'])[:4]  # above the ukulele
        seq = tones + tones[-2:0:-1]
        k = 0
        b = b0
        while b < b1 - 1e-9:
            s.add('marimba', b, 0.5, seq[k % len(seq)], 42 if k % 2 == 0 else 34)
            k += 1
            b += 0.5

    # soft strings under the flute and the last A
    prev = None
    for b0, b1, c in s.chords_in(18, 32):
        v = s.voicing(c, 47, 60, 3 if len(c['pcs']) == 3 else 4, prev)  # below the ukulele
        prev = v
        for p in v:
            s.add('strings', b0, b1 - b0, p, 50 if b0 < 26 * 4 else 42, human=False)

    # percussion: shaker eighths throughout; soft kick and side-stick from A'
    drums(s, 0, 32, [(x / 2, SHAKER, 44 if x % 2 else 28) for x in range(8)])
    drums(s, 10, 18, [(0, KICK, 50), (2, KICK, 36), (1, SIDE, 30), (3, SIDE, 32)])
    drums(s, 18, 26, [(0, KICK, 42)])
    drums(s, 26, 32, [(0, KICK, 50), (2, KICK, 36), (1, SIDE, 30), (3, SIDE, 32)])
    for bar in (18, 26):
        s.add('drums', bar * 4, 1, TRI, 34)
    return s


# =================================================================================================================
# GAME — "Pass the Dice": 100 BPM, F major. Intro 4 | A 8 (pizz) | A' 8 (marimba) | B 8 (call and answer)
#        | C 8 (flute, light) | A'' 8 (pizz then marimba) | Tag 4. Playful, never tense; rests leave room for the SFX.
# =================================================================================================================
def game():
    s = Song(bpm=100, bars=48, swing=0.57, seed=23, scale=[5, 7, 9, 10, 0, 2, 4])
    s.track('pizz', 0, 45, vol=112, pan=50, reverb=50)
    s.track('marimba', 1, 12, vol=96, pan=82, reverb=50)
    s.track('comp', 2, 45, vol=78, pan=76, reverb=45)
    s.track('bass', 3, 32, vol=84, pan=64, reverb=15)
    s.track('flute', 4, 73, vol=58, pan=64, reverb=65)
    s.track('drums', 9, 40, vol=84, reverb=35)  # Brush kit

    A = 'F | Am7 | Bb | C7 | F | Dm7 | Gm7 C7 | F'
    s.harm(0, 'F | Dm7 | Gm7 | C7')
    s.harm(4, A)
    s.harm(12, A)
    s.harm(20, 'Bb | C | Am7 | Dm7 | Gm7 | C | Bbmaj7 | C7sus4 C7')
    s.harm(28, 'Dm7 | Bbmaj7 | F | C | Dm7 | Bbmaj7 | Gm7 | C7')
    s.harm(36, A)
    s.harm(44, 'Bb | C | F | C7')

    a1 = 'C5:.5 F5:.5 A5:.5 F5:.5 C6:1 A5:1 | G5:.5 A5:.5 G5:.5 E5:.5 C5:2 | D5:.5 F5:.5 Bb5:.5 D6:.5 C6:1 Bb5:1'
    a5 = 'C5:.5 F5:.5 A5:.5 F5:.5 C6:1 A5:1 | D6:.5 C6:.5 A5:.5 F5:.5 D5:2 | Bb5:.5 A5:.5 G5:1 E5:.5 F5:.5 G5:1'
    s.line('marimba', 3, 'r:2 Bb5:.5 G5:.5 E5:.5 D5:.5', vel=70)  # pick-up into the tune
    s.line('pizz', 4, a1 + ' | G5:.5 A5:.5 G5:.5 E5:.5 C5:1 r:1 | ' + a5 + ' | A5:.5 G5:.5 F5:1 r:2', vel=88, gate=0.6)
    s.line('marimba', 12, a1 + ' | G5:.5 A5:.5 Bb5:.5 G5:.5 E5:.5 C5:.5 D5:.5 E5:.5 | ' + a5 + ' | F5:1 A5:.5 C6:.5 F6:1 r:1', vel=84)
    s.line('pizz', 12, 'r:4 | r:2 E5:.5 F5:.5 G5:1 | r:4 | r:4 | r:4 | r:2 F5:.5 G5:.5 A5:1 | r:4 | r:4', vel=66, gate=0.6, lead=False)
    # B: the strings ask, the marimba answers; both together in bar 7
    s.line('pizz', 20, 'D5:.5 F5:.5 Bb5:1 r:2 | E5:.5 G5:.5 C6:1 r:2 | E5:.5 A5:.5 C6:1 r:2 | F5:.5 A5:.5 D6:1 r:2 '
                       '| Bb4:.5 D5:.5 G5:1 r:2 | C5:.5 E5:.5 G5:1 r:2 | D5:1 F5:1 A5:1 F5:1 | r:4', vel=86, gate=0.6)
    s.line('marimba', 20, 'r:2 A5:.5 Bb5:.5 D6:1 | r:2 D6:.5 C6:.5 G5:1 | r:2 G5:.5 E5:.5 C5:1 | r:2 C6:1 A5:.5 F5:.5 '
                          '| r:2 F5:.5 D5:.5 Bb4:1 | r:2 Bb5:.5 G5:.5 E5:.5 C5:.5 | F5:1 A5:1 C6:1 A5:1 | F5:2 E5:2', vel=82, lead=False)
    # C: a quiet flute tune over soft marimba and long bass notes
    s.line('flute', 28, 'A5:1.5 G5:.5 F5:1 A5:1 | Bb5:1.5 A5:.5 F5:2 | C6:2 A5:1 C6:1 | G5:4 | A5:1.5 G5:.5 F5:1 A5:1 '
                        '| D6:2 C6:1 Bb5:1 | A5:1.5 Bb5:.5 G5:2 | C6:2 Bb5:1 G5:1', vel=72, gate=0.96)
    # A'': strings take the first half, marimba the second; flute holds long notes under the marimba
    s.line('pizz', 36, a1 + ' | G5:.5 A5:.5 G5:.5 E5:.5 C5:1 r:1 | r:4 | r:2 F5:.5 G5:.5 A5:1 | r:4 | r:4', vel=88, gate=0.6)
    s.line('marimba', 36, 'r:4 | r:2 E5:.5 F5:.5 G5:1 | r:4 | r:4 | ' + a5 + ' | F5:1 A5:.5 C6:.5 F6:1 r:1', vel=84)
    s.line('flute', 40, 'A5:4 | F5:4 | G5:2 E5:2 | F5:3 r:1', vel=40, gate=0.97, lead=False)
    # Tag: question and answer, then a woodblock fill back to the intro
    s.line('pizz', 44, 'D5:.5 F5:.5 Bb5:1 r:2 | E5:.5 G5:.5 C6:1 r:2 | A5:.5 G5:.5 F5:1 r:2 | r:4', vel=84, gate=0.6)
    s.line('marimba', 44, 'r:2 F5:.5 D5:.5 Bb4:1 | r:2 G5:.5 E5:.5 C5:1 | r:2 C6:.5 A5:.5 F5:1 | G5:.5 E5:.5 C5:1 r:2', vel=78, lead=False)

    # string comp ("chk, ch-chk" on 2, 3& and 4) everywhere but the flute section
    prev = None
    for bar in list(range(0, 28)) + list(range(36, 48)):
        for b, v in ((1, 48), (2.5, 34), (3, 46)):
            c = s.chord_at(bar * 4 + b)
            vc = s.voicing(c, 55, 67, 3, prev)
            prev = vc
            for p in vc:
                s.add('comp', bar * 4 + b, 0.3, p, v)

    # marimba broken chords in quarters under the flute
    for b0, b1, c in s.chords_in(28, 36):
        tones = sorted(p for p in range(57, 72) if p % 12 in c['pcs'])
        seq = [tones[0], tones[2], tones[1], tones[3 % len(tones)]]
        for k in range(int(b1 - b0)):
            s.add('marimba', b0 + k, 0.9, seq[k % 4], 40 if k % 2 == 0 else 34)

    # bass: plucked roots and fifths on 1 and 3, a pick-up into every other bar; long notes under the flute
    r = 41
    for bar in range(48):
        cells = s.chords_in(bar, bar + 1)
        c = cells[0][2]
        if 28 <= bar < 36:
            s.add('bass', bar * 4, 1.9, r, 60)
            last = s.near((c['root'] + 7) % 12, r + 5, 36, 53)
            s.add('bass', bar * 4 + 2, 1.9, last, 52)
        else:
            s.add('bass', bar * 4, 0.7, r, 82)
            last = s.near((c['root'] + 7) % 12, r + 5, 36, 53) if len(cells) == 1 else s.near(cells[1][2]['root'], r, 38, 50)
            s.add('bass', bar * 4 + 2, 0.7, last, 72)
        nb = s.chords_in(bar + 1, bar + 2) or s.chords_in(0, 1)
        target = s.near(nb[0][2]['root'], r, 38, 50)
        if bar % 2 == 1 and not 28 <= bar < 35:
            s.add('bass', bar * 4 + 3.5, 0.4, s.step_to(target, last), 58)
        r = target

    # brushed drums
    groove = [(0, KICK, 50), (2, KICK, 40), (1, TAP, 50), (3, TAP, 52), (3.5, TAP, 20), (0, SWIRL, 26), (2, SWIRL, 24)]
    drums(s, 0, 20, groove)
    drums(s, 20, 28, groove + [(2.5, KICK, 28)] + [(x / 2, SHAKER, 30 if x % 2 else 20) for x in range(8)])
    drums(s, 28, 36, [(0, KICK, 34), (0, SWIRL, 22), (3, TAP, 30)])
    drums(s, 36, 48, groove)
    drums(s, 12, 20, [(1.5, WB_LO, 34), (3.5, WB_HI, 30)])
    drums(s, 36, 44, [(1.5, WB_LO, 34), (3.5, WB_HI, 30)])
    for bar in (28, 32):
        s.add('drums', bar * 4, 1, TRI, 30)
    for b, n, v in ((2, WB_HI, 40), (2.5, WB_HI, 34), (3, WB_LO, 44), (3.5, WB_HI, 38)):
        s.add('drums', 47 * 4 + b, 0.25, n, v)
    return s


if __name__ == '__main__':
    for name, fn in (('ludo_home', home), ('ludo_game', game)):
        song = fn()
        path = os.path.join(HERE, f'{name}.mid')
        song.write(path)
        issues = song.check(name)
        print(f'{name}: {song.bars} bars at {song.bpm} BPM = {song.bars * 240 / song.bpm:.1f} s, '
              f'{len(song.notes)} notes; clashes: {issues or "none"}')
