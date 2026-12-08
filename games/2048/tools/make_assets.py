#!/usr/bin/env python3
"""
make_assets.py: draws every SVG asset of our 2048 from code.

Look: glazed ceramic tiles on a deep sea-teal table. Each doubling gets its own glaze
colour; from 128 up the tiles carry painted corner motifs, from 4096 up they turn into
dark lacquer with gold. Nothing comes from the reference game.

Outputs (relative to the repo root):
  src/assets/svg/tiles/tile-<v>.svg          blank tile art for 2..131072 (the game adds the number)
  src/assets/svg/sheet/tile-<v>-numbered.svg same tiles with the number as outlines (sheet, store art)
  src/assets/svg/cell-empty.svg              empty board socket
  src/assets/svg/logo.svg                    "2048" logo as four tiles, digits as outlines
  src/assets/svg/bg-pattern.svg              quiet repeating background pattern
  src/assets/svg/icons/*.svg                 UI icons (stroke = currentColor, inlined by the game)
  src/assets/tiles.json                      palette table the game reads (text colour, sizes)
  public/cover.svg                           store cover (rendered to cover.png by tools/render_cover.py)

Digits are converted to paths from Baloo 2 ExtraBold (SIL OFL), so the files render the
same without the font. Run: python3 tools/make_assets.py
"""
import json
import os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SVG = os.path.join(ROOT, "src", "assets", "svg")
FONT = TTFont(os.path.join(ROOT, "src", "fonts", "baloo-2-latin-800-normal.woff2"))
GS = FONT.getGlyphSet()
CMAP = FONT.getBestCmap()
UPM = FONT["head"].unitsPerEm
NS = 'xmlns="http://www.w3.org/2000/svg"'


def glyph(ch):
    name = CMAP[ord(ch)]
    pen = SVGPathPen(GS)
    GS[name].draw(pen)
    bp = BoundsPen(GS)
    GS[name].draw(bp)
    return pen.getCommands(), GS[name].width, bp.bounds


def text_paths(s, cx, cy, max_w, max_h, fill, extra=""):
    """Number s as outline paths, centred on (cx, cy), fitted into max_w x max_h."""
    parts, x = [], 0
    top, bot = -1e9, 1e9
    for ch in s:
        d, adv, b = glyph(ch)
        parts.append((d, x))
        if b:
            top, bot = max(top, b[3]), min(bot, b[1])
        x += adv - 20  # slight tightening
    width = x + 20
    height = top - bot
    k = min(max_w / width, max_h / height)
    ox = cx - width * k / 2
    oy = cy + (top + bot) / 2 * k  # baseline so the ink box is centred
    out = []
    for d, px in parts:
        out.append(f'<path d="{d}" transform="translate({ox + px * k:.2f} {oy:.2f}) scale({k:.4f} {-k:.4f})"/>')
    return f'<g fill="{fill}"{extra}>' + "".join(out) + "</g>"


# value: base glaze, edge shade, number colour, motif colour, motif opacity, motif
TILES = {
    2: ("#EEF4F1", "#C3D3CD", "#24505E", None, 0, None),
    4: ("#D3EBDF", "#A9CDBC", "#24505E", None, 0, None),
    8: ("#A4DBC6", "#74B79F", "#1C4A4F", None, 0, None),
    16: ("#5DC4B2", "#3A9A89", "#FFFFFF", None, 0, None),
    32: ("#42A4D0", "#2A7DA4", "#FFFFFF", None, 0, None),
    64: ("#3A6EC3", "#274E93", "#FFFFFF", None, 0, None),
    128: ("#6B57C2", "#4A3A93", "#FFFFFF", "#FFFFFF", 0.32, "dots"),
    256: ("#A050A6", "#76357B", "#FFFFFF", "#FFFFFF", 0.32, "arcs"),
    512: ("#D95571", "#A73A53", "#FFFFFF", "#FFFFFF", 0.32, "petals"),
    1024: ("#EB7D3F", "#BB5B24", "#FFFFFF", "#FFFFFF", 0.34, "frame"),
    2048: ("#F4B740", "#C68A1D", "#4A2E05", "#FFF4C8", 0.75, "rosette"),
    4096: ("#1E7A64", "#11503F", "#FFE39A", "#F2C45A", 0.85, "gold-frame"),
    8192: ("#24418D", "#162A5F", "#FFE39A", "#F2C45A", 0.85, "gold-diamonds"),
    16384: ("#5E2D7B", "#3E1B53", "#FFE39A", "#F2C45A", 0.85, "gold-petals"),
    32768: ("#8B2239", "#5D1424", "#FFE39A", "#F2C45A", 0.85, "gold-rosette"),
    65536: ("#24333F", "#111C24", "#FFE39A", "#F2C45A", 0.9, "gold-stars"),
    131072: ("url(#prism)", "#3A2350", "#FFFFFF", "#FFE39A", 0.95, "prism"),
}

FACE = (4, 4, 112, 104, 20)  # x, y, w, h, radius of the glazed face inside a 120x120 box
FACE_CY = FACE[1] + FACE[3] / 2


def corners(inset):
    x0, y0, w, h = FACE[0], FACE[1], FACE[2], FACE[3]
    return [(x0 + inset, y0 + inset, 1, 1), (x0 + w - inset, y0 + inset, -1, 1),
            (x0 + inset, y0 + h - inset, 1, -1), (x0 + w - inset, y0 + h - inset, -1, -1)]


def star(cx, cy, r1, r2, n=4, rot=0):
    import math
    pts = []
    for i in range(n * 2):
        r = r1 if i % 2 == 0 else r2
        a = math.pi * i / n + rot
        pts.append(f"{cx + r * math.sin(a):.2f},{cy - r * math.cos(a):.2f}")
    return f'<polygon points="{" ".join(pts)}"/>'


def diamond(cx, cy, r):
    return f'<polygon points="{cx},{cy - r} {cx + r},{cy} {cx},{cy + r} {cx - r},{cy}"/>'


def motif(kind, col, op):
    if not kind:
        return ""
    g = []
    fx, fy, fw, fh, fr = FACE
    if kind == "dots":
        g += [f'<circle cx="{x}" cy="{y}" r="5"/>' for x, y, _, _ in corners(16)]
        return f'<g fill="{col}" opacity="{op}">' + "".join(g) + "</g>"
    if kind == "arcs":
        for x, y, sx, sy in corners(0):
            r = 22
            g.append(f'<path d="M{x + sx * r} {y} A{r} {r} 0 0 {1 if sx * sy > 0 else 0} {x} {y + sy * r}" />')
        return f'<g fill="none" stroke="{col}" stroke-width="5" opacity="{op}" stroke-linecap="round">' + "".join(g) + "</g>"
    if kind == "petals":
        for x, y, sx, sy in corners(15):
            ang = 45 if sx * sy > 0 else -45
            g.append(f'<ellipse cx="{x}" cy="{y}" rx="9" ry="4.5" transform="rotate({ang} {x} {y})"/>')
        return f'<g fill="{col}" opacity="{op}">' + "".join(g) + "</g>"
    if kind == "frame":
        g.append(f'<rect x="{fx + 9}" y="{fy + 9}" width="{fw - 18}" height="{fh - 18}" rx="{fr - 8}" fill="none" stroke="{col}" stroke-width="3"/>')
        g += [f'<circle cx="{x}" cy="{y}" r="3.5" fill="{col}" stroke="none"/>' for x, y, _, _ in corners(9)]
        return f'<g opacity="{op}">' + "".join(g) + "</g>"
    if kind == "rosette":
        for x, y, sx, sy in corners(0):
            g.append(f'<path d="M{x} {y} h{sx * 24} A24 24 0 0 {1 if sx * sy > 0 else 0} {x} {y + sy * 24} Z"/>')
        g.append(diamond(fx + fw / 2, fy + 8, 5))
        g.append(diamond(fx + fw / 2, fy + fh - 8, 5))
        g.append(diamond(fx + 8, FACE_CY, 5))
        g.append(diamond(fx + fw - 8, FACE_CY, 5))
        inner = f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" rx="{fr}"/>'
        return f'<g fill="{col}" opacity="{op}">' + "".join(g) + "</g>"
    # dark lacquer tiers: gold frame first
    frame = f'<rect x="{fx + 7}" y="{fy + 7}" width="{fw - 14}" height="{fh - 14}" rx="{fr - 6}" fill="none" stroke="{col}" stroke-width="2.5"/>'
    if kind == "gold-frame":
        g.append(frame)
        g += [f'<circle cx="{x}" cy="{y}" r="3" fill="{col}"/>' for x, y, _, _ in corners(15)]
    elif kind == "gold-diamonds":
        g.append(frame)
        g += [f'<g fill="{col}">{diamond(x, y, 6)}</g>' for x, y, _, _ in corners(16)]
    elif kind == "gold-petals":
        g.append(frame)
        g.append(f'<rect x="{fx + 12}" y="{fy + 12}" width="{fw - 24}" height="{fh - 24}" rx="{fr - 10}" fill="none" stroke="{col}" stroke-width="1.2" opacity=".7"/>')
        for x, y, sx, sy in corners(20):
            ang = 45 if sx * sy > 0 else -45
            g.append(f'<ellipse cx="{x}" cy="{y}" rx="7" ry="3.5" fill="{col}" transform="rotate({ang} {x} {y})"/>')
    elif kind == "gold-rosette":
        g.append(frame)
        for x, y, _, _ in corners(18):
            g.append(f'<g fill="{col}">{star(x, y, 8, 3, 4)}</g>')
        for x, y in [(fx + fw / 2, fy + 7), (fx + fw / 2, fy + fh - 7), (fx + 7, FACE_CY), (fx + fw - 7, FACE_CY)]:
            g.append(f'<g fill="{col}">{diamond(x, y, 4)}</g>')
    elif kind in ("gold-stars", "prism"):
        g.append(frame)
        g.append(f'<rect x="{fx + 11}" y="{fy + 11}" width="{fw - 22}" height="{fh - 22}" rx="{fr - 9}" fill="none" stroke="{col}" stroke-width="1.2" opacity=".75"/>')
        for x, y, _, _ in corners(18):
            g.append(f'<g fill="{col}">{star(x, y, 9, 2.6, 4)}{star(x, y, 5, 1.6, 4, 0.785)}</g>')
    return f'<g opacity="{op}">' + "".join(g) + "</g>"


def tile_svg(v, numbered=False):
    base, shade, text, mcol, mop, kind = TILES[v]
    fx, fy, fw, fh, fr = FACE
    defs = [
        '<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#fff" stop-opacity=".38"/>'
        '<stop offset=".55" stop-color="#fff" stop-opacity=".06"/>'
        '<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
        '<linearGradient id="prism" x1="0" y1="0" x2="1" y2="1">'
        '<stop offset="0" stop-color="#2FB3A3"/><stop offset=".35" stop-color="#4E62C9"/>'
        '<stop offset=".7" stop-color="#B0469C"/><stop offset="1" stop-color="#F0A03A"/></linearGradient>',
        f'<clipPath id="fc"><rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" rx="{fr}"/></clipPath>',
    ]
    body = [
        # fired clay edge below the glaze
        f'<rect x="{fx}" y="{fy + 8}" width="{fw}" height="{fh + 4}" rx="{fr}" fill="{shade}"/>',
        f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" rx="{fr}" fill="{base}"/>',
        f'<g clip-path="url(#fc)">{motif(kind, mcol, mop)}</g>' if kind else "",
        # glaze highlight: a soft band across the top, and a thin bright rim
        f'<rect x="{fx + 6}" y="{fy + 4}" width="{fw - 12}" height="{fh * 0.5}" rx="{fr - 6}" fill="url(#gloss)"/>',
        f'<rect x="{fx + 1.5}" y="{fy + 1.5}" width="{fw - 3}" height="{fh - 3}" rx="{fr - 1.5}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>',
    ]
    if numbered:
        s = str(v)
        mw = {1: 44, 2: 66, 3: 80, 4: 84, 5: 88, 6: 92}[len(s)]
        mh = {1: 60, 2: 58, 3: 46, 4: 38, 5: 30, 6: 26}[len(s)]
        body.append(text_paths(s, 60, FACE_CY, mw, mh, text))
    return (f'<svg {NS} viewBox="0 0 120 120" width="120" height="120">'
            f'<defs>{"".join(defs)}</defs>{"".join(body)}</svg>\n')


# Theme colours for the empty cell and the page pattern (light is the default look).
CELL = {
    "light": {"fill": "#A6CCC4", "shade": "#1E4A55", "shade_op": ".22", "rim": "#C9E2DC"},
    "dark": {"fill": "#1A4C5B", "shade": "#06222B", "shade_op": ".55", "rim": "#2C6577"},
}
PATTERN = {"light": ("#2E8C86", ".09", ".1"), "dark": ("#9FE0D4", ".06", ".07")}


def cell_svg(theme="light"):
    fx, fy, fw, fh, fr = FACE
    c = CELL[theme]
    return (f'<svg {NS} viewBox="0 0 120 120" width="120" height="120">'
            '<defs><linearGradient id="sh" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{c["shade"]}" stop-opacity="{c["shade_op"]}"/><stop offset=".3" stop-color="{c["shade"]}" stop-opacity="0"/></linearGradient></defs>'
            f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh + 8}" rx="{fr}" fill="{c["fill"]}"/>'
            f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh + 8}" rx="{fr}" fill="url(#sh)"/>'
            f'<rect x="{fx + .75}" y="{fy + .75}" width="{fw - 1.5}" height="{fh + 6.5}" rx="{fr}" fill="none" stroke="{c["rim"]}" stroke-width="1.5"/>'
            '</svg>\n')


def logo_svg():
    tiles = [("2", "#5DC4B2", "#3A9A89", -4), ("0", "#3A6EC3", "#274E93", 3),
             ("4", "#D95571", "#A73A53", -2), ("8", "#F4B740", "#C68A1D", 4)]
    g = []
    for i, (ch, base, shade, rot) in enumerate(tiles):
        x = 10 + i * 104
        cx, cy = x + 46, 54
        text = "#4A2E05" if ch == "8" else "#FFFFFF"
        g.append(f'<g transform="rotate({rot} {cx} {cy})">'
                 f'<rect x="{x}" y="14" width="92" height="88" rx="18" fill="{shade}"/>'
                 f'<rect x="{x}" y="8" width="92" height="86" rx="18" fill="{base}"/>'
                 f'<rect x="{x + 6}" y="12" width="80" height="40" rx="12" fill="url(#lg)"/>'
                 + text_paths(ch, cx, 51, 52, 58, text) + '</g>')
    return (f'<svg {NS} viewBox="0 0 436 116" width="436" height="116">'
            '<defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".36"/>'
            '<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' + "".join(g) + '</svg>\n')


def bg_pattern_svg(theme="light"):
    # 96px repeat: quarter circles meeting in the middle, a small diamond where four tiles meet
    col, line_op, dot_op = PATTERN[theme]
    return (f'<svg {NS} viewBox="0 0 96 96" width="96" height="96">'
            f'<g fill="none" stroke="{col}" stroke-opacity="{line_op}" stroke-width="2">'
            '<path d="M0 30 A30 30 0 0 0 30 0"/><path d="M66 0 A30 30 0 0 0 96 30"/>'
            '<path d="M96 66 A30 30 0 0 0 66 96"/><path d="M30 96 A30 30 0 0 0 0 66"/>'
            '<circle cx="48" cy="48" r="12"/></g>'
            f'<g fill="{col}" fill-opacity="{dot_op}"><polygon points="48,42 54,48 48,54 42,48"/></g></svg>\n')


ICON_HEAD = f'<svg {NS} viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'
ICONS = {
    "undo": '<path d="M18 12 8 22l10 10"/><path d="M8 22h20a11 11 0 0 1 0 22h-6"/>',
    "restart": '<path d="M39 24a15 15 0 1 1-4.4-10.6"/><path d="M36 6v8h-8"/>',
    "home": '<path d="M7 22 24 8l17 14"/><path d="M12 19v20h9V29h6v10h9V19"/>',
    "sound-on": '<path d="M8 19v10h8l10 8V11l-10 8z" fill="currentColor"/><path d="M32 18a8 8 0 0 1 0 12"/><path d="M37 13a15 15 0 0 1 0 22"/>',
    "sound-off": '<path d="M8 19v10h8l10 8V11l-10 8z" fill="currentColor"/><path d="m33 19 10 10M43 19 33 29"/>',
    "settings": '<polygon points="20.49,9.93 20.97,3.73 27.03,3.73 27.51,9.93 31.47,11.57 36.19,7.52 40.48,11.81 36.43,16.53 38.07,20.49 44.27,20.97 44.27,27.03 38.07,27.51 36.43,31.47 40.48,36.19 36.19,40.48 31.47,36.43 27.51,38.07 27.03,44.27 20.97,44.27 20.49,38.07 16.53,36.43 11.81,40.48 7.52,36.19 11.57,31.47 9.93,27.51 3.73,27.03 3.73,20.97 9.93,20.49 11.57,16.53 7.52,11.81 11.81,7.52 16.53,11.57"/><circle cx="24" cy="24" r="6"/>',
    "close": '<path d="M13 13l22 22M35 13 13 35"/>',
    "play": '<path d="M16 10v28l22-14z" fill="currentColor"/>',
    "trophy": '<path d="M15 8h18v10a9 9 0 0 1-18 0z"/><path d="M15 12H8a7 7 0 0 0 7 9M33 12h7a7 7 0 0 1-7 9M24 27v8M16 40h16"/>',
    "crown": '<path d="M8 36 6 14l10 9 8-13 8 13 10-9-2 22z" fill="currentColor" fill-opacity=".2"/>',
    "grid": '<rect x="7" y="7" width="34" height="34" rx="6"/><path d="M18.3 7v34M29.6 7v34M7 18.3h34M7 29.6h34"/>',
    "swipe": '<circle cx="14" cy="30" r="6" fill="currentColor"/><path d="M22 30h18"/><path d="m34 24 6 6-6 6"/><path d="M10 16h10" opacity=".45"/><path d="M8 22h6" opacity=".45"/>',
    "keys": '<rect x="18" y="6" width="12" height="12" rx="3"/><rect x="4" y="22" width="12" height="12" rx="3"/><rect x="18" y="22" width="12" height="12" rx="3"/><rect x="32" y="22" width="12" height="12" rx="3"/><path d="m22 13 2-3 2 3" stroke-width="2.5"/>',
    "pause": '<path d="M17 12v24M31 12v24"/>',
    "plus": '<path d="M24 10v28M10 24h28"/>',
    "chance": '<path d="M24 41s-15-8.6-15-20a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 11.4-15 20-15 20z"/><path d="M24 17v14M17 24h14" stroke-width="3.5"/>',
    "timer": '<circle cx="24" cy="27" r="15"/><path d="M24 27v-8M19 5h10M24 5v7M37 14l3-3"/>',
    "chart": '<path d="M8 40h32"/><rect x="11" y="24" width="7" height="12" rx="2"/><rect x="21" y="14" width="7" height="22" rx="2"/><rect x="31" y="19" width="7" height="17" rx="2"/>',
    "help": '<circle cx="24" cy="24" r="18"/><path d="M18.5 19.5a5.5 5.5 0 1 1 8 4.9c-1.6.8-2.5 2-2.5 3.6v1"/><circle cx="24" cy="34.5" r="1.4" fill="currentColor"/>',
    "sun": '<circle cx="24" cy="24" r="8"/><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M10.6 37.4l3.5-3.5M33.9 14.1l3.5-3.5"/>',
    "moon": '<path d="M38 30A15 15 0 0 1 18 10a15 15 0 1 0 20 20z"/>',
    "check": '<path d="m11 25 9 9 17-19"/>',
    "star": '<path d="m24 6 5.3 11.4 12.4 1.5-9.2 8.5 2.4 12.3L24 33.6l-10.9 6.1 2.4-12.3-9.2-8.5 12.4-1.5z" fill="currentColor"/>',
}


def cover_svg():
    # 1200x900 store cover: logo, a 4x4 board in play, a 2048 tile glowing
    W, H = 1200, 900
    import random
    rnd = random.Random(7)
    board_vals = [[2, 4, 8, 2], [16, 32, 64, 4], [1024, 512, 256, 128], [2048, 0, 4, 2]]
    bx, by, cs, gap = 360, 300, 112, 14
    g = []
    g.append(f'<rect width="{W}" height="{H}" fill="#E6F2EF"/>')
    g.append(f'<rect width="{W}" height="{H}" fill="url(#pat)"/>')
    g.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
    bw = cs * 4 + gap * 5
    g.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bw}" rx="28" fill="#B9D9D2"/>')
    tiles_inner = {}
    for r in range(4):
        for c in range(4):
            v = board_vals[r][c]
            x, y = bx + gap + c * (cs + gap), by + gap + r * (cs + gap)
            g.append(f'<g transform="translate({x} {y}) scale({cs / 120})">{strip(cell_svg(), "c%d%d" % (r, c))}</g>')
            if v:
                g.append(f'<g transform="translate({x} {y}) scale({cs / 120})">{strip(tile_svg(v, True), "t%d" % v)}</g>')
    g.append(f'<g transform="translate({(W - 436 * 1.35) / 2} 70) scale(1.35)">{strip(logo_svg(), "logo")}</g>')
    return (f'<svg {NS} viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>'
            '<pattern id="pat" width="96" height="96" patternUnits="userSpaceOnUse">' + strip(bg_pattern_svg(), "bg") + '</pattern>'
            '<radialGradient id="vig" cx=".5" cy=".55" r=".75"><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#9CC9C0" stop-opacity=".45"/></radialGradient>'
            '</defs>' + "".join(g) + '</svg>\n')


def strip(svg, prefix=None):
    """Inner content of an svg, with ids prefixed so several copies can share one document."""
    inner = svg[svg.index(">") + 1: svg.rindex("</svg>")]
    if prefix:
        for idv in ("gloss", "prism", "fc", "sh", "lg", "cg", "ci"):
            inner = inner.replace(f'id="{idv}"', f'id="{prefix}-{idv}"').replace(f"url(#{idv})", f"url(#{prefix}-{idv})")
    return inner


def coin_svg(size=100):
    # gold coin with a thick edge below, a raised rim and the tiles' four-point star
    return (f'<svg {NS} viewBox="0 0 100 100" width="{size}" height="{size}">'
            '<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#F0A93A"/></linearGradient>'
            '<linearGradient id="ci" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4B740"/><stop offset="1" stop-color="#FFD76E"/></linearGradient></defs>'
            '<circle cx="50" cy="55" r="44" fill="#B87A16"/>'
            '<circle cx="50" cy="49" r="44" fill="url(#cg)"/>'
            '<circle cx="50" cy="49" r="33" fill="url(#ci)" stroke="#D99A2B" stroke-width="3"/>'
            + '<g fill="#FFF4C8">' + star(50, 49, 21, 6.5, 4) + '</g>'
            + '<g fill="#E9A33A" opacity=".55">' + star(50, 51.5, 21, 6.5, 4) + '</g>'
            + '<g fill="#FFF8DC">' + star(50, 48, 19, 5.5, 4) + '</g>'
            '<path d="M18 38 A34 34 0 0 1 44 15" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5" stroke-linecap="round"/>'
            '</svg>\n')


def coin_stack_svg():
    coins = []
    for i, (x, y) in enumerate([(30, 70), (30, 58), (30, 46), (62, 70), (62, 58)]):
        coins.append(f'<ellipse cx="{x}" cy="{y + 5}" rx="24" ry="9" fill="#B87A16"/>'
                     f'<ellipse cx="{x}" cy="{y}" rx="24" ry="9" fill="#F4B740" stroke="#FFE08A" stroke-width="2"/>')
    front = strip(coin_svg(), "f")
    return (f'<svg {NS} viewBox="0 0 100 100" width="100" height="100">' + "".join(coins)
            + f'<g transform="translate(44 30) scale(.5)">{front}</g></svg>\n')


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(text)


def main():
    table = {}
    for v in TILES:
        write(os.path.join(SVG, "tiles", f"tile-{v}.svg"), tile_svg(v))
        write(os.path.join(SVG, "sheet", f"tile-{v}-numbered.svg"), tile_svg(v, True))
        table[v] = {"text": TILES[v][2], "glow": v >= 2048}
    write(os.path.join(SVG, "cell-empty.svg"), cell_svg())
    write(os.path.join(SVG, "cell-empty-dark.svg"), cell_svg("dark"))
    write(os.path.join(SVG, "logo.svg"), logo_svg())
    write(os.path.join(SVG, "bg-pattern.svg"), bg_pattern_svg())
    write(os.path.join(SVG, "bg-pattern-dark.svg"), bg_pattern_svg("dark"))
    write(os.path.join(SVG, "coin.svg"), coin_svg())
    write(os.path.join(SVG, "coin-stack.svg"), coin_stack_svg())
    for name, body in ICONS.items():
        write(os.path.join(SVG, "icons", f"{name}.svg"), ICON_HEAD + body + "</svg>\n")
    write(os.path.join(ROOT, "src", "assets", "tiles.json"), json.dumps(table, indent=1) + "\n")
    write(os.path.join(ROOT, "tools", "cover.svg"), cover_svg())
    print("tiles", len(TILES), "icons", len(ICONS))


if __name__ == "__main__":
    main()
