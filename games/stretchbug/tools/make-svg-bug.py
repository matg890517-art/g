r"""Draw Stretchbug's head as separate SVG parts so the game can animate it (since 1.3.5).

The head is the mascot without its green block (the board's green head tile is the block now). Parts:
  bug_head          cream dome, dark outline, pink cheeks
  bug_eye_open      purple eye, black pupil, two glints      (the right eye is the same picture, flipped)
  bug_eye_closed    blink line
  bug_eye_happy     ^ arc
  bug_eye_sad       open eye with a worried slanted lid
  bug_mouth_smile   open smile with tongue (normal face)
  bug_mouth_big     wide open smile (happy)
  bug_mouth_sad     small frown
  bug_antenna       stalk + ball, drawn for the left side; its base is the pivot

All parts share one coordinate space: 200 units = one board cell, head centre at (0, 0). Each file is rasterised
at 2x (`S`), so BugHead.ts shows every part at scale 0.5 inside a container scaled to the cell.
The table at the end (PARTS) is copied into src/game/BugHead.ts as the parts' origins.
Run: python3 tools/make-svg-bug.py
"""
OUT = 'src/assets/bug/'
S = 2
INK = '#3b1f4f'          # outlines (the mascot's dark purple)
CREAM_T, CREAM_B = '#fff1dc', '#f3c9a0'
PURPLE_T, PURPLE_B = '#b06ae6', '#6a2fa3'


def svg(key, box, body, defs=''):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    open(OUT + key + '.svg', 'w').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w * S:.0f}" height="{h * S:.0f}" viewBox="{x0} {y0} {w} {h}">'
        f'<defs>{defs}</defs>{body}</svg>')
    # origin of (0,0) inside the picture, as fractions, for Phaser's setOrigin
    return key, round(-x0 / w, 4), round(-y0 / h, 4)


DOME = 'M-80 6 C-80 -52 -44 -80 0 -80 C44 -80 80 -52 80 6 C80 54 46 76 0 76 C-46 76 -80 54 -80 6 Z'

parts = []
parts.append(svg('bug_head', (-88, -88, 88, 84), (
    f'<path d="{DOME}" transform="translate(0,4)" fill="#000" opacity="0.18"/>'
    f'<path d="{DOME}" fill="url(#cr)" stroke="{INK}" stroke-width="6"/>'
    f'<ellipse cx="-52" cy="28" rx="17" ry="10" fill="url(#ck)"/><ellipse cx="52" cy="28" rx="17" ry="10" fill="url(#ck)"/>'
    f'<path d="M-46 -58 C-30 -70 -10 -72 6 -70" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="7" stroke-linecap="round"/>'),
    f'<radialGradient id="cr" cx="0.45" cy="0.3" r="0.75"><stop offset="0" stop-color="{CREAM_T}"/><stop offset="1" stop-color="{CREAM_B}"/></radialGradient>'
    f'<radialGradient id="ck"><stop offset="0" stop-color="#ff7d8e" stop-opacity="0.85"/><stop offset="1" stop-color="#ff7d8e" stop-opacity="0"/></radialGradient>'))

EYE = (f'<circle r="21" fill="url(#ey)" stroke="{INK}" stroke-width="3"/>'
       f'<circle cx="1" cy="3" r="12.5" fill="#140a1c"/>'
       f'<circle cx="-7" cy="-8" r="6.5" fill="#fff"/><circle cx="7" cy="7" r="2.8" fill="#fff" opacity="0.9"/>')
EYE_DEFS = (f'<radialGradient id="ey" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#7b3fb0"/>'
            f'<stop offset="1" stop-color="#3a1458"/></radialGradient>')
parts.append(svg('bug_eye_open', (-25, -25, 25, 25), EYE, EYE_DEFS))
parts.append(svg('bug_eye_closed', (-25, -25, 25, 25),
                 f'<path d="M-18 0 Q0 12 18 0" fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>'))
parts.append(svg('bug_eye_happy', (-25, -25, 25, 25),
                 f'<path d="M-18 8 Q0 -16 18 8" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>'))
# sad: the eye, with a cream lid over the top that is low on the outer side and high on the inner side (left eye)
parts.append(svg('bug_eye_sad', (-25, -25, 25, 25),
                 f'<clipPath id="c"><circle r="22.5"/></clipPath>{EYE}'
                 f'<path d="M-30 -30 H30 V-17 L-30 -1 Z" fill="{CREAM_B}" clip-path="url(#c)"/>'
                 f'<path d="M-22 -2 L22 -14" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>', EYE_DEFS))

MOUTH_DEFS = '<clipPath id="m"><path d="{d}"/></clipPath>'
def mouth(key, d, tongue):
    return svg(key, (-34, -18, 34, 38),
               f'<path d="{d}" fill="#7a1f35"/>'
               f'<g clip-path="url(#m)"><ellipse cx="{tongue[0]}" cy="{tongue[1]}" rx="{tongue[2]}" ry="{tongue[3]}" fill="#ff8396"/></g>'
               f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="4.5" stroke-linejoin="round"/>',
               MOUTH_DEFS.format(d=d))
parts.append(mouth('bug_mouth_smile', 'M-19 -6 Q0 -10 19 -6 Q17 20 0 22 Q-17 20 -19 -6 Z', (0, 22, 12, 9)))
parts.append(mouth('bug_mouth_big', 'M-27 -9 Q0 -14 27 -9 Q24 30 0 33 Q-24 30 -27 -9 Z', (0, 31, 16, 11)))
parts.append(svg('bug_mouth_sad', (-34, -18, 34, 38),
                 f'<path d="M-15 12 Q0 -2 15 12" fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>'))

# antenna (left): base at (0,0), curving up and out to a ball
STALK = 'M0 0 C0 -28 -14 -48 -22 -66'
parts.append(svg('bug_antenna', (-46, -96, 12, 8), (
    f'<path d="{STALK}" fill="none" stroke="{INK}" stroke-width="15" stroke-linecap="round"/>'
    f'<path d="{STALK}" fill="none" stroke="url(#st)" stroke-width="9" stroke-linecap="round"/>'
    f'<circle cx="-23" cy="-72" r="18" fill="url(#ba)" stroke="{INK}" stroke-width="4"/>'
    f'<ellipse cx="-29" cy="-79" rx="6" ry="4.5" fill="#fff" opacity="0.75"/>'),
    f'<linearGradient id="st" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#5a2687"/><stop offset="1" stop-color="#8a45c4"/></linearGradient>'
    f'<radialGradient id="ba" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="{PURPLE_T}"/><stop offset="1" stop-color="{PURPLE_B}"/></radialGradient>'))

if __name__ == '__main__':
    print('PARTS (key, originX, originY):')
    for p in parts:
        print(' ', p)
