r"""Vector (SVG) versions of the art families whose painted PNGs were cut off (1.3.3 asset audit):

  src/assets/board/tray.svg          the board tray: rock rim, mossy top, cream lip, tan hole (was tray.png, whose
                                     outer frame was clipped flat: moss sliced off along the top, rock cut straight
                                     on the right and bottom). Same 984x926 canvas and the same hole (x 76-893,
                                     y 48-850, 18 px corners) so BoardView's TRAY_GRID / TRAY_SLICE still fit.
  src/assets/ui/loading_track.svg    loading bar track (748x85) \  the fill PNG had a hard-cut end and dirty
  src/assets/ui/loading_fill.svg     loading bar fill (749x81)  /  pixels along its bottom edge
  src/assets/ui/howto_arrow.svg      the white "slide" arrow of How to Play page 1 (the How to Play pictures,
                                     which had the cut tray baked in, are now drawn live from board states)

Colours are sampled from the old art. Random details (stones, moss tufts) use a fixed seed, so every run gives
the same files. Run: python3 tools/make-svg-art.py   (preview: rsvg-convert file.svg -o file.png)
"""
import math
import random

R = random.Random(20261205)

MOSS_DARK, MOSS, MOSS_LIGHT, MOSS_TIP = '#6c9a1e', '#93c434', '#bfdf48', '#e4f27e'
MOSS_EDGE = '#4e7a14'
ROCK_DARK, ROCK, ROCK_LIGHT, ROCK_LINE = '#6b5e44', '#8e8262', '#b5a37e', '#4a3d2c'
LIP_LIGHT, LIP, LIP_DARK, LIP_RIM = '#f9d6ab', '#f1c6a0', '#d4a785', '#a17e75'
HOLE = '#d2a88d'


def rrect_points(x, y, w, h, r, step):
    """Points along a rounded rectangle's outline, clockwise from the top-left straight edge, with outward normals."""
    pts = []
    segs = [((x + r, y), (x + w - r, y), (0, -1)), (None, (x + w - r, y + r), 'tr'),
            ((x + w, y + r), (x + w, y + h - r), (1, 0)), (None, (x + w - r, y + h - r), 'br'),
            ((x + w - r, y + h), (x + r, y + h), (0, 1)), (None, (x + r, y + h - r), 'bl'),
            ((x, y + h - r), (x, y + r), (-1, 0)), (None, (x + r, y + r), 'tl')]
    arcs = {'tr': (-90, 0), 'br': (0, 90), 'bl': (90, 180), 'tl': (180, 270)}
    for a, b, n in segs:
        if a is not None:
            L = math.dist(a, b)
            k = max(1, int(L / step))
            for i in range(k):
                t = i / k
                pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, n[0], n[1]))
        else:
            c = b
            a0, a1 = arcs[n]
            k = max(2, int(r * math.pi / 2 / step))
            for i in range(k):
                ang = math.radians(a0 + (a1 - a0) * i / k)
                pts.append((c[0] + r * math.cos(ang), c[1] + r * math.sin(ang), math.cos(ang), math.sin(ang)))
    return pts


def smooth_path(pts):
    """Closed smooth path through points (quadratic curves through midpoints)."""
    n = len(pts)
    mid = lambda i: ((pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2)
    m0 = mid(n - 1)
    d = [f'M{m0[0]:.1f},{m0[1]:.1f}']
    for i in range(n):
        m = mid(i)
        d.append(f'Q{pts[i][0]:.1f},{pts[i][1]:.1f} {m[0]:.1f},{m[1]:.1f}')
    return ' '.join(d) + 'Z'


def rrect(x, y, w, h, r):
    return (f'M{x + r},{y}H{x + w - r}A{r},{r} 0 0 1 {x + w},{y + r}V{y + h - r}A{r},{r} 0 0 1 {x + w - r},{y + h}'
            f'H{x + r}A{r},{r} 0 0 1 {x},{y + h - r}V{y + r}A{r},{r} 0 0 1 {x + r},{y}Z')


def tray():
    W, H = 984, 926
    HX, HY, HW, HH, HR = 76, 48, 818, 803, 18          # the hole (must match BoardView TRAY_GRID / TRAY_SLICE)
    LIP_W = 15
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
           '<defs>',
           f'<linearGradient id="rock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{ROCK_LIGHT}"/>'
           f'<stop offset="0.6" stop-color="{ROCK}"/><stop offset="1" stop-color="{ROCK_DARK}"/></linearGradient>',
           f'<linearGradient id="moss" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="{MOSS_LIGHT}"/>'
           f'<stop offset="0.45" stop-color="{MOSS}"/><stop offset="1" stop-color="{MOSS_DARK}"/></linearGradient>',
           f'<linearGradient id="lip" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{LIP_LIGHT}"/>'
           f'<stop offset="0.55" stop-color="{LIP}"/><stop offset="1" stop-color="{LIP_DARK}"/></linearGradient>',
           '<filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="5"/></filter>',
           '</defs>']
    # 1) soft ground shadow and the rock rim
    out.append(f'<path d="{rrect(10, 22, W - 20, H - 26, 56)}" fill="#2b2016" opacity="0.28" filter="url(#soft)"/>')
    out.append(f'<path d="{rrect(4, 12, W - 8, H - 16, 58)}" fill="url(#rock)" stroke="{ROCK_LINE}" stroke-width="4"/>')
    # 2) stones along the rim: irregular rounded polygons, lit from the top-left
    for (px, py, nx, ny) in rrect_points(13, 22, W - 26, H - 34, 50, 19):
        if R.random() < 0.1:
            continue
        rad = R.uniform(10, 17)
        k = R.randint(6, 8)
        poly = []
        for i in range(k):
            a = i / k * 2 * math.pi + R.uniform(-0.25, 0.25)
            rr = rad * R.uniform(0.72, 1.0) * (1.0 if abs(math.cos(a)) > 0.5 else 0.78)
            poly.append((px + rr * math.cos(a), py + rr * math.sin(a)))
        fill = R.choice([ROCK_LIGHT, ROCK, ROCK, '#a08f6c', '#7d7152'])
        out.append(f'<path d="{smooth_path(poly)}" fill="{fill}" stroke="{ROCK_LINE}" stroke-opacity="0.7" stroke-width="2"/>')
        out.append(f'<path d="M{poly[k * 5 // 8][0]:.1f},{poly[k * 5 // 8][1]:.1f} Q{px - rad * 0.2:.1f},{py - rad * 0.9:.1f} {poly[k * 7 // 8][0]:.1f},{poly[k * 7 // 8][1]:.1f}" '
                   f'fill="none" stroke="#e2d3ad" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round"/>')
    # 3) moss: fluffy edge made of overlapping leaf clumps (an outline layer first, then the fill on top),
    #    thick on top, thinner on the sides, leaving rock showing at the bottom
    clumps = []
    for (px, py, nx, ny) in rrect_points(31, 16, W - 62, H - 72, 50, 11):
        r = R.uniform(9, 15)
        out_by = R.uniform(-2, 5)
        clumps.append((px + nx * out_by, py + ny * out_by, r))
    for (cx, cy, r) in clumps:
        out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r + 2.6:.1f}" fill="{MOSS_EDGE}"/>')
    out.append(f'<path d="{rrect(31, 16, W - 62, H - 72, 50)}" fill="url(#moss)"/>')
    for (cx, cy, r) in clumps:
        shade = MOSS_LIGHT if cy < 40 or (cx < 60 and R.random() < 0.5) else R.choice([MOSS, MOSS, MOSS_LIGHT, '#86b62c'])
        out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{shade}"/>')
    # moss texture: thousands of small pointed leaves, lighter toward the top-left, kept off the lip
    lip_out = (HX - LIP_W, HY - LIP_W, HW + 2 * LIP_W, HH + 2 * LIP_W)
    def in_lip(x, y, pad=4):
        x0, y0, w, h = lip_out
        return x0 - pad < x < x0 + w + pad and y0 - pad < y < y0 + h + pad
    def leaf(x, y, L, wid, ang, col, op):
        return (f'<path d="M{-L:.1f},0 Q0,{-wid:.1f} {L:.1f},0 Q0,{wid:.1f} {-L:.1f},0Z" '
                f'transform="translate({x:.1f} {y:.1f}) rotate({ang:.0f})" fill="{col}" opacity="{op:.2f}"/>')
    placed = 0
    while placed < 2000:
        x, y = R.uniform(10, W - 10), R.uniform(4, H - 50)
        if in_lip(x, y):
            continue
        # inside the moss shape (its rounded rect grown by the clump radius)
        qx = abs(x - W / 2) - (W / 2 - 31 - 50); qy = abs(y - (16 + (H - 72) / 2)) - ((H - 72) / 2 - 50)
        if math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - 50 > 6:
            continue
        light = (y < 40) or (x < 72 and R.random() < 0.4)
        col = R.choice([MOSS_TIP, MOSS_LIGHT, MOSS_LIGHT, '#a9d43a']) if (light and R.random() < 0.7) else \
            R.choice([MOSS_DARK, MOSS_DARK, '#7fae26', MOSS, MOSS_LIGHT, '#5f8a19'])
        out.append(leaf(x, y, R.uniform(3.5, 7.5), R.uniform(1.6, 3.2), R.uniform(0, 180), col, R.uniform(0.6, 0.95)))
        placed += 1
    # 4) the lip: a cream ring around the hole, with a shadow onto the moss and a darker inner rim
    x0, y0, w, h = lip_out
    out.append(f'<path d="{rrect(x0 - 2, y0 + 3, w + 4, h + 4, HR + LIP_W + 2)}" fill="#3d3010" opacity="0.30" filter="url(#soft)"/>')
    out.append(f'<path d="{rrect(x0, y0, w, h, HR + LIP_W)} {rrect(HX, HY, HW, HH, HR)}" fill="url(#lip)" fill-rule="evenodd" '
               f'stroke="#c99a78" stroke-width="1.5"/>')
    out.append(f'<path d="{rrect(x0 + 3, y0 + 3, w - 6, h - 6, HR + LIP_W - 3)}" fill="none" stroke="#fff1d8" stroke-opacity="0.7" stroke-width="2"/>')
    # 5) the hole
    out.append(f'<path d="{rrect(HX, HY, HW, HH, HR)}" fill="{HOLE}"/>')
    out.append(f'<path d="{rrect(HX + 1.5, HY + 1.5, HW - 3, HH - 3, HR - 1.5)}" fill="none" stroke="{LIP_RIM}" stroke-width="3"/>')
    out.append('</svg>')
    return '\n'.join(out)


def loading_track():
    W, H = 748, 85
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe8cc"/><stop offset="1" stop-color="#efd2ab"/></linearGradient></defs>
<path d="{rrect(3, 4, W - 6, H - 8, (H - 8) / 2)}" fill="#7a3a46" opacity="0.35" transform="translate(0 2)"/>
<path d="{rrect(3, 3, W - 6, H - 8, (H - 8) / 2)}" fill="url(#t)" stroke="#e9c79e" stroke-width="3"/>
<path d="{rrect(14, 13, W - 28, H - 28, (H - 28) / 2)}" fill="#f2d7b2" stroke="#dcb68e" stroke-width="2.5"/>
<path d="{rrect(16, 15, W - 32, 10, 5)}" fill="#c8a07c" opacity="0.18"/>
</svg>'''


def loading_fill():
    W, H = 749, 81
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9f75a"/><stop offset="0.5" stop-color="#9bd60c"/><stop offset="1" stop-color="#78c018"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient></defs>
<path d="{rrect(2, 2, W - 4, H - 4, (H - 4) / 2)}" fill="url(#f)" stroke="#4f8a12" stroke-width="3"/>
<path d="{rrect(14, 7, W - 28, 22, 11)}" fill="url(#g)"/>
<path d="{rrect(10, H - 18, W - 20, 9, 4.5)}" fill="#5d9e12" opacity="0.35"/>
</svg>'''


def howto_arrow():
    W, H = 150, 110
    d = 'M14,40 H78 V14 L136,55 L78,96 V70 H14 Z'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<path d="{d}" fill="#2e1a48" opacity="0.30" transform="translate(4 6)" stroke="#2e1a48" stroke-width="8" stroke-linejoin="round"/>
<path d="{d}" fill="#ffffff" stroke="#2e1a48" stroke-width="7" stroke-linejoin="round"/>
<path d="M22,46 H84 V30" fill="none" stroke="#ffffff" stroke-width="0"/>
</svg>'''


if __name__ == '__main__':
    files = {
        'src/assets/board/tray.svg': tray(),
        'src/assets/ui/loading_track.svg': loading_track(),
        'src/assets/ui/loading_fill.svg': loading_fill(),
        'src/assets/ui/howto_arrow.svg': howto_arrow(),
    }
    for path, svg in files.items():
        open(path, 'w').write(svg)
        print(path, f'{len(svg) // 1024} KB')
