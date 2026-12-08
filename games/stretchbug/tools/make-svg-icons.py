r"""Draw the game's navy icon family and the page dots as SVG (since 1.3.4).

Why: several painted icons were cut (Restart's ring and arrow tip, Undo's tip and tail, Hint's top ray, Sound off's
speaker and slash), and a few were small and blurry. Redrawing only the cut ones would leave two styles side by side,
so the whole family is redrawn here in one style: rounded shapes, purple-navy body with a soft top-to-bottom
gradient, a thin dark rim and a small drop shadow, all on the same 112-unit canvas so icons share one visual size.

Output: src/assets/ui/<key>.svg with the same keys as the old PNGs (old PNGs go to art/archive/ui/).
Run: python3 tools/make-svg-icons.py
"""
import math, os

OUT = 'src/assets/ui/'
PX = 192                       # raster size Phaser loads the SVG at (icons show at up to ~110 px in 1920 design)
VB = (-6, -6, 112, 112)        # every icon is drawn in 0..100 with room for rim and shadow
TOP, BOT = '#55407f', '#34244f'   # body gradient (old icons: flat #3a2a57 with a lighter top rim)
RIM = '#24163a'
SHADOW = '#1b0e2e'
O = 2.6                        # rim width (each side)


def F(d, w=6):
    """filled shape with rounded corners (stroke of width w in the same paint)"""
    return ('fill', d, w)


def S(d, w):
    """thick line with round caps"""
    return ('line', d, w)


def layer(els, paint, extra, opacity=None):
    out = []
    for kind, d, w in els:
        if kind == 'fill':
            out.append(f'<path d="{d}" fill="{paint}" stroke="{paint}" stroke-width="{w + extra:.2f}" '
                       f'stroke-linejoin="round" fill-rule="evenodd"/>')
        else:
            out.append(f'<path d="{d}" fill="none" stroke="{paint}" stroke-width="{w + extra:.2f}" '
                       f'stroke-linecap="round" stroke-linejoin="round"/>')
    g = ''.join(out)
    op = f' opacity="{opacity}"' if opacity else ''
    return f'<g{op}>{g}</g>'


def icon(key, els, slash=None, mirror=False, marks=()):
    """els: shapes; slash: (x1,y1,x2,y2) cut through the shapes with a gap, then drawn on top;
    marks: (d, width, colour) thin lines drawn on top of the body (a highlight or a groove), no rim or shadow"""
    x, y, w, h = VB
    tf = ' transform="translate(100,0) scale(-1,1)"' if mirror else ''
    defs = (f'<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">'
            f'<stop offset="0" stop-color="{TOP}"/><stop offset="1" stop-color="{BOT}"/></linearGradient>')
    body = ''
    base_mask = ''
    if slash:
        x1, y1, x2, y2 = slash
        defs += (f'<mask id="m" maskUnits="userSpaceOnUse" x="{x}" y="{y}" width="{w}" height="{h}">'
                 f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>'
                 f'<path d="M{x1} {y1} L{x2} {y2}" stroke="#000" stroke-width="{8 + 2 * O + 7}" stroke-linecap="round"/></mask>')
        base_mask = ' mask="url(#m)"'
    sl = [S(f'M{slash[0]} {slash[1]} L{slash[2]} {slash[3]}', 8)] if slash else []
    body += f'<g transform="translate(0,3.2)"><g{base_mask}>{layer(els, SHADOW, 2 * O, 0.35)}</g>{layer(sl, SHADOW, 2 * O, 0.35)}</g>'
    body += f'<g{base_mask}>{layer(els, RIM, 2 * O)}{layer(els, "url(#g)", 0)}</g>'
    body += layer(sl, RIM, 2 * O) + layer(sl, 'url(#g)', 0)
    body += ''.join(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{mw}" stroke-linecap="round"/>' for d, mw, col in marks)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{PX}" height="{PX}" viewBox="{x} {y} {w} {h}">'
           f'<defs>{defs}</defs><g{tf}>{body}</g></svg>')
    open(OUT + key + '.svg', 'w').write(svg)


def pt(cx, cy, r, deg):
    a = math.radians(deg)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def gear():
    cx, cy, ro, ri, n = 50, 50, 46, 35, 8
    pts = []
    for i in range(n):
        c = i * 360 / n
        for a, r in ((c - 22, ri), (c - 13, ro), (c + 13, ro), (c + 22, ri)):
            pts.append(pt(cx, cy, r, a))
    d = 'M' + ' L'.join(f'{px:.2f} {py:.2f}' for px, py in pts) + ' Z'
    d += f' M{cx + 18} {cy} A18 18 0 1 0 {cx - 18} {cy} A18 18 0 1 0 {cx + 18} {cy} Z'
    return [F(d, 4)]


def restart():
    cx, cy, r = 50, 55, 31
    a0, a1 = -28, -90 + 360          # clockwise from upper right, round the bottom, to the top
    x0, y0 = pt(cx, cy, r, a0); x1, y1 = pt(cx, cy, r, a1)
    arc = f'M{x0:.2f} {y0:.2f} A{r} {r} 0 1 1 {x1:.2f} {y1:.2f}'
    # arrowhead at the top end, pointing clockwise
    tx, ty = -math.sin(math.radians(a1)), math.cos(math.radians(a1))      # tangent
    nx, ny = math.cos(math.radians(a1)), math.sin(math.radians(a1))       # outward
    tip = (x1 + tx * 22, y1 + ty * 22)
    b1 = (x1 + nx * 17 - tx * 3, y1 + ny * 17 - ty * 3); b2 = (x1 - nx * 17 - tx * 3, y1 - ny * 17 - ty * 3)
    head = f'M{tip[0]:.2f} {tip[1]:.2f} L{b1[0]:.2f} {b1[1]:.2f} L{b2[0]:.2f} {b2[1]:.2f} Z'
    return [S(arc, 14), F(head, 4)]


SPEAKER = F('M10 38 H27 L50 17 V83 L27 62 H10 Z', 8)
NOTES = [F('M23 70 a13 10 -20 1 0 26 -8 a13 10 -20 1 0 -26 8 Z', 3),
         F('M61 62 a13 10 -20 1 0 26 -8 a13 10 -20 1 0 -26 8 Z', 3),
         S('M45 66 V22', 7), S('M83 58 V14', 7),
         F('M45 18 L83 10 V23 L45 31 Z', 4)]

ICONS = {
    'icon_back': [F('M10 50 L44 17 V83 Z', 10), F('M42 38 H88 V62 H42 Z', 8)],
    'icon_play': [F('M28 15 L84 50 L28 85 Z', 12)],
    'icon_close': [S('M22 22 L78 78 M78 22 L22 78', 22)],
    'icon_gear': gear(),
    'icon_book': [F('M42 25 C34 18 22 16 12 20 V72 C22 68 34 70 42 77 Z', 4),
                  F('M58 25 C66 18 78 16 88 20 V72 C78 68 66 70 58 77 Z', 4),
                  S('M3 30 V85 C22 80 38 82 50 90 C62 82 78 80 97 85 V30', 6)],
    'icon_home': [F('M50 10 L92 46 H79 V88 H59 V65 H41 V88 H21 V46 H8 Z', 8)],
    'icon_levels': [F(f'M{x} {y} H{x + 32} V{y + 32} H{x} Z', 8) for x in (8, 60) for y in (8, 60)],
    'icon_lock': [S('M31 44 V33 A19 19 0 0 1 69 33 V44', 11),
                  F('M16 44 H84 V92 H16 Z M42 63 A11 11 0 1 1 58 63 L61 82 H39 Z', 4)],
    'icon_restart': restart(),
    'icon_undo': [S('M32 34 H58 A24 24 0 0 1 58 82 H48', 14), F('M8 34 L36 12 V56 Z', 7)],
    'icon_sound_on': [SPEAKER, S('M62 37 A17 17 0 0 1 62 63', 8), S('M73 24 A32 32 0 0 1 73 76', 8)],
    'icon_music_on': NOTES,
}

if __name__ == '__main__':
    for k, els in ICONS.items():
        icon(k, els)
    icon('icon_next', ICONS['icon_back'], mirror=True)
    # Hint (1.3.5 redraw): one clean bulb + screw base silhouette, a light glint and a groove so it reads as a bulb
    # even at 50 px, and five thin rays well clear of the bulb (the 1.3.4 one read as a dark blob)
    rays = [pt(50, 42, 33, a) + pt(50, 42, 41, a) for a in (-90, -140, -40, 180, 0)]
    icon('icon_hint', [F('M50 18 A24 24 0 0 1 64 61 L62 67 H38 L36 61 A24 24 0 0 1 50 18 Z', 5),
                       F('M38 66 H62 V80 Q62 89 50 90 Q38 89 38 80 Z', 4)]
         + [S(f'M{a:.1f} {b:.1f} L{c:.1f} {d:.1f}', 5.5) for a, b, c, d in rays],
         marks=[('M38 40 A13 13 0 0 1 46 29', 4.5, '#a58ad6'), ('M39 75 H61', 2.6, RIM), ('M41 82 H59', 2.6, RIM)])
    icon('icon_sound_off', [F('M22 38 H39 L62 17 V83 L39 62 H22 Z', 8)], slash=(14, 88, 86, 12))
    icon('icon_music_off', NOTES, slash=(12, 90, 88, 10))
    # page dots (How to Play): whole circles with room to spare (the old ones touched the picture edge)
    for key, top, bot, rim in (('dot_active', '#8a64c2', '#5a3a8e', '#3a2460'), ('dot_inactive', '#fffaf0', '#e6d6bf', '#b9a58b')):
        open(OUT + key + '.svg', 'w').write(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 40 40"><defs>'
            f'<radialGradient id="g" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="{top}"/>'
            f'<stop offset="1" stop-color="{bot}"/></radialGradient></defs>'
            f'<circle cx="20" cy="21" r="16" fill="#000" opacity="0.18"/>'
            f'<circle cx="20" cy="20" r="16" fill="url(#g)" stroke="{rim}" stroke-width="2"/>'
            f'<ellipse cx="15" cy="13.5" rx="6" ry="3.5" fill="#fff" opacity="0.45"/></svg>')
    print('wrote', len(ICONS) + 3 + 2, 'SVGs')
