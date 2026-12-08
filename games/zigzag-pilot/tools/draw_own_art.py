"""
Draws the game's own neon art (1.0.3) into art/own/*.png, which build_assets.py packs into the atlas.

Owner, Dec 4: "you can create the blockers yourself, neon style, more beautiful than the original
images", "remove the portal image ... only create a pure portal that matches the atmosphere", and a
longer, bigger explosion. Everything here is drawn from shapes, gradients, noise and blurred glows
(no outside images). Colours are the designs' palette.

Run: python3 -I tools/draw_own_art.py   (deterministic: fixed seeds)
"""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'art', 'own')
SS = 4  # supersampling for shape masks

CYAN = (62, 230, 255)
MAGENTA = (255, 63, 208)
VIOLET = (123, 77, 255)
GOLD = (255, 200, 61)
ORANGE = (255, 122, 47)
WHITE = (255, 255, 255)


# ---------- layer helpers (premultiplied float RGBA, 0..1) ----------
def canvas(w, h):
    return np.zeros((h, w, 4), np.float32)


def mask_from(draw_fn, w, h):
    """Antialiased mask (0..1) from a PIL drawing function at SS× scale."""
    m = Image.new('L', (w * SS, h * SS), 0)
    draw_fn(ImageDraw.Draw(m), SS)
    return np.asarray(m.resize((w, h), Image.LANCZOS), np.float32) / 255.0


def blur(m, r):
    if r <= 0:
        return m
    im = Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255.0


def over(dst, rgb, a):
    """Composite colour rgb (HxWx3 or tuple 0..255) with alpha a (HxW) over dst."""
    a = np.clip(a, 0, 1)[..., None]
    c = (np.asarray(rgb, np.float32) / 255.0)
    if c.ndim == 1:
        c = c[None, None, :]
    dst[..., :3] = c * a + dst[..., :3] * (1 - a)
    dst[..., 3:] = a + dst[..., 3:] * (1 - a)


def glow(dst, m, rgb, r, k=1.0):
    """Soft additive-looking glow: blurred mask composited with its own strength as alpha."""
    over(dst, rgb, np.clip(blur(m, r) * k, 0, 1))


def save(arr, name):
    a = np.clip(arr[..., 3:], 1e-6, 1)
    rgb = np.where(arr[..., 3:] > 1e-4, np.clip(arr[..., :3] / a, 0, 1), 0)
    out = np.concatenate([rgb, np.clip(arr[..., 3:], 0, 1)], axis=2)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name + '.png'), optimize=True)


def grad(h, w, c0, c1, axis=0):
    t = np.linspace(0, 1, h if axis == 0 else w, dtype=np.float32)
    t = t[:, None] if axis == 0 else t[None, :]
    t = np.broadcast_to(t, (h, w))[..., None]
    return np.asarray(c0, np.float32) * (1 - t) + np.asarray(c1, np.float32) * t


def lerp_colors(t, stops):
    """t: array 0..1 → RGB via colour stops [(pos, (r,g,b)), ...]."""
    out = np.zeros(t.shape + (3,), np.float32)
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        sel = (t >= p0) & (t <= p1)
        u = ((t - p0) / max(p1 - p0, 1e-6))[..., None]
        out = np.where(sel[..., None], np.asarray(c0) * (1 - u) + np.asarray(c1) * u, out)
    out = np.where((t < stops[0][0])[..., None], np.asarray(stops[0][1], np.float32), out)
    out = np.where((t > stops[-1][0])[..., None], np.asarray(stops[-1][1], np.float32), out)
    return out


def value_noise(h, w, cells, rng):
    g = rng.random((cells + 1, cells + 1)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, np.float32) / 255.0


def fbm(h, w, rng, octaves=((4, .5), (8, .25), (16, .15), (32, .1))):
    return sum(value_noise(h, w, c, rng) * a for c, a in octaves) / sum(a for _, a in octaves)


def polar(h, w, cx, cy):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = x - cx, y - cy
    return np.hypot(dx, dy), np.arctan2(dy, dx), dx, dy


# ---------- blockers ----------
def blocker():
    """One-tile floating blocker: dark glass body, neon cyan→magenta rim, glowing core diamond."""
    T, P = 256, 48
    W = T + 2 * P
    c = canvas(W, W)
    x0, y0, x1, y1 = P + 6, P + 6, P + T - 6, P + T - 6
    R = 38
    rim = mask_from(lambda d, s: d.rounded_rectangle([x0 * s, y0 * s, x1 * s, y1 * s], R * s, outline=255, width=13 * s), W, W)
    body = mask_from(lambda d, s: d.rounded_rectangle([x0 * s, y0 * s, x1 * s, y1 * s], R * s, fill=255), W, W)
    # Outer halo (two radii) in magenta and violet.
    glow(c, rim, VIOLET, 34, 1.5)
    glow(c, rim, MAGENTA, 14, 1.7)
    # Body: deep violet glass, lighter at the top.
    over(c, grad(W, W, (78, 36, 170), (26, 10, 72)), body * 0.97)
    # Glass highlight: a soft diagonal band across the upper-left.
    yy, xx = np.mgrid[0:W, 0:W].astype(np.float32)
    band = np.clip(1 - np.abs((xx + yy) - (x0 + y0 + 120)) / 40, 0, 1) * body
    over(c, (200, 180, 255), blur(band, 6) * 0.22)
    # Inner cyan line just inside the rim.
    inner = mask_from(lambda d, s: d.rounded_rectangle([(x0 + 22) * s, (y0 + 22) * s, (x1 - 22) * s, (y1 - 22) * s], (R - 16) * s, outline=255, width=3 * s), W, W)
    glow(c, inner, CYAN, 5, 0.8)
    over(c, (170, 245, 255), inner * 0.7)
    # Inner sheen: a soft lighter band on the upper half.
    sheen = mask_from(lambda d, s: d.rounded_rectangle([(x0 + 14) * s, (y0 + 14) * s, (x1 - 14) * s, (y0 + T * 0.42) * s], (R - 12) * s, fill=255), W, W)
    over(c, (150, 120, 255), blur(sheen, 10) * 0.16)
    # Circuit lines: inner frame + diagonals to the core, faint cyan.
    def circuit(d, s):
        m = 46
        d.rounded_rectangle([(x0 + m) * s, (y0 + m) * s, (x1 - m) * s, (y1 - m) * s], 16 * s, outline=255, width=3 * s)
        cx, cy = W / 2, W / 2
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            d.line([((cx + sx * 34) * s, (cy + sy * 34) * s), ((cx + sx * 70) * s, (cy + sy * 70) * s)], fill=255, width=3 * s)
            d.ellipse([((cx + sx * 82) - 6) * s, ((cy + sy * 82) - 6) * s, ((cx + sx * 82) + 6) * s, ((cy + sy * 82) + 6) * s], fill=255)
    cm = mask_from(circuit, W, W)
    glow(c, cm, CYAN, 4, 0.9)
    over(c, (150, 240, 255), cm * 0.75)
    # Core diamond with a hot centre.
    def diamond(r):
        return lambda d, s: d.polygon([(W / 2 * s, (W / 2 - r) * s), ((W / 2 + r) * s, W / 2 * s), (W / 2 * s, (W / 2 + r) * s), ((W / 2 - r) * s, W / 2 * s)], fill=255)
    dm = mask_from(diamond(44), W, W)
    glow(c, dm, MAGENTA, 16, 1.0)
    over(c, grad(W, W, (255, 120, 230), (150, 40, 220)), dm)
    over(c, WHITE, blur(mask_from(diamond(16), W, W), 5) * 0.95)
    # Rim: gradient cyan (top-left) → magenta (bottom-right) with a white-hot centre line.
    y, x = np.mgrid[0:W, 0:W].astype(np.float32)
    t = np.clip((x + y - 2 * x0) / (2 * (x1 - x0)), 0, 1)
    rimc = lerp_colors(t, [(0, (40, 220, 255)), (0.5, (150, 90, 255)), (1, (255, 40, 200))])
    over(c, rimc, rim)
    core_line = mask_from(lambda d, s: d.rounded_rectangle([x0 * s, y0 * s, x1 * s, y1 * s], R * s, outline=255, width=3 * s), W, W)
    over(c, WHITE, core_line * 0.55)
    # Corner studs.
    studs = mask_from(lambda d, s: [d.ellipse([(px - 7) * s, (py - 7) * s, (px + 7) * s, (py + 7) * s], fill=255)
                                    for px in (x0 + 38, x1 - 38) for py in (y0 + 38, y1 - 38)], W, W)
    glow(c, studs, CYAN, 6, 1.0)
    over(c, (220, 250, 255), studs)
    save(c, 'blocker_neon')

    # Pulsing core glow, drawn over the blocker with ADD.
    g = canvas(W, W)
    glow(g, dm, MAGENTA, 30, 1.0)
    glow(g, blur(mask_from(diamond(26), W, W), 4), (255, 200, 250), 10, 1.0)
    save(g, 'blocker_neon_pulse')


# ---------- portal ----------
def portal():
    W, H = 360, 1080
    cx, cy, rx, ry = W / 2, H / 2, 128, 470
    # Core: a vertical oval of violet energy, bright in the middle.
    c = canvas(W, H)
    r, th, dx, dy = polar(H, W, cx, cy)
    e = np.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
    rng = np.random.default_rng(7)
    n = fbm(H, W, rng)
    col = lerp_colors(np.clip(e, 0, 1), [(0, (200, 245, 255)), (0.35, (90, 170, 255)), (0.7, (110, 60, 240)), (1, (60, 20, 140))])
    a = np.clip(1 - e, 0, 1) ** 0.6 * (0.55 + 0.45 * n) + np.clip(1 - e, 0, 1) * 0.15
    a *= (e < 1)
    over(c, col, a * 0.85)
    save(c, 'portal_core')

    # Ring: neon oval, cyan at the top → violet at the sides → magenta at the bottom.
    g = canvas(W, H)
    ring = mask_from(lambda d, s: d.ellipse([(cx - rx) * s, (cy - ry) * s, (cx + rx) * s, (cy + ry) * s], outline=255, width=14 * s), W, H)
    thin = mask_from(lambda d, s: d.ellipse([(cx - rx) * s, (cy - ry) * s, (cx + rx) * s, (cy + ry) * s], outline=255, width=4 * s), W, H)
    tt = (dy / ry + 1) / 2
    rc = lerp_colors(np.clip(tt, 0, 1), [(0, CYAN), (0.5, VIOLET), (1, MAGENTA)])
    glow(g, ring, VIOLET, 34, 0.9)
    over(g, rc, np.clip(blur(ring, 12) * 1.3, 0, 1))
    over(g, rc, ring)
    over(g, WHITE, thin * 0.9)
    # Little energy nodes on the ring.
    nodes = mask_from(lambda d, s: [d.ellipse([(cx + rx * math.cos(q) - 9) * s, (cy + ry * math.sin(q) - 9) * s,
                                               (cx + rx * math.cos(q) + 9) * s, (cy + ry * math.sin(q) + 9) * s], fill=255)
                                    for q in [k * math.pi / 4 + math.pi / 8 for k in range(8)]], W, H)
    glow(g, nodes, CYAN, 10, 1.0)
    over(g, WHITE, nodes)
    save(g, 'portal_ring')

    # Swirl: round spiral arms (squashed into the oval in code, then spun).
    S = 512
    sw = canvas(S, S)
    r, th, _, _ = polar(S, S, S / 2, S / 2)
    rr = r / (S / 2)
    arms = 3
    phase = (th * arms + np.log(np.maximum(rr, 1e-3)) * 9.0) % (2 * math.pi)
    band = np.clip(1 - np.abs(phase - math.pi) / 1.2, 0, 1) ** 2
    fade = np.clip(1 - rr, 0, 1) ** 0.8 * np.clip(rr * 5, 0, 1)
    m = band * fade
    over(sw, lerp_colors(np.clip(rr, 0, 1), [(0, WHITE), (0.4, (150, 235, 255)), (1, (140, 90, 255))]), np.clip(blur(m, 3) * 1.2, 0, 1))
    save(sw, 'portal_swirl')

    # Halo: wide soft oval for the light the portal throws around it (ADD).
    # Drawn on a wider canvas than the ring so the blur never meets the image edge.
    HW, HH = 560, 1300
    hx, hy, hrx, hry = HW / 2, HH / 2, rx * 1.25, ry * 1.08
    h = canvas(HW, HH)
    halo = mask_from(lambda d, s: d.ellipse([(hx - hrx) * s, (hy - hry) * s, (hx + hrx) * s, (hy + hry) * s], fill=255), HW, HH)
    glow(h, halo, (120, 90, 255), 40, 0.7)
    save(h, 'portal_halo')


# ---------- explosion ----------
FIRE = [(0, (255, 252, 235)), (0.25, (255, 226, 120)), (0.5, GOLD), (0.72, ORANGE), (0.9, (255, 60, 150)), (1, (170, 40, 200))]


def fireball(k):
    """A puffy fire cloud: a few overlapping soft blobs, white-hot inside, magenta at the rim."""
    S = 192
    c = canvas(S, S)
    rng = np.random.default_rng(100 + k)
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    field = np.zeros((S, S), np.float32)
    blobs = [(0, 0, 40)] + [(rng.uniform(-26, 26), rng.uniform(-26, 26), rng.uniform(20, 32)) for _ in range(6)]
    for ox, oy, rr in blobs:
        field += np.exp(-(((x - S / 2 - ox) ** 2 + (y - S / 2 - oy) ** 2) / (2 * rr * rr)))
    field /= field.max()
    n = fbm(S, S, rng)
    f = np.clip(field * (0.55 + 0.9 * n), 0, 1)
    t = np.clip(1 - f, 0, 1) ** 0.55
    a = np.clip((f - 0.1) / 0.25, 0, 1)
    over(c, lerp_colors(t, FIRE), a)
    save(c, f'fx_fire_{k}')


def smoke(k):
    S = 192
    c = canvas(S, S)
    rng = np.random.default_rng(200 + k)
    m = mask_from(lambda d, s: [d.ellipse([(S / 2 + ox - rr) * s, (S / 2 + oy - rr) * s, (S / 2 + ox + rr) * s, (S / 2 + oy + rr) * s], fill=255)
                                for ox, oy, rr in [(rng.uniform(-30, 30), rng.uniform(-24, 24), rng.uniform(26, 44)) for _ in range(7)]], S, S)
    m = blur(m, 9)
    n = fbm(S, S, rng)
    y = np.mgrid[0:S, 0:S][0].astype(np.float32) / S
    col = lerp_colors(np.clip(y + (n - .5) * .4, 0, 1), [(0, (104, 84, 150)), (0.5, (60, 44, 104)), (1, (30, 20, 62))])
    over(c, col, np.clip(m * (0.45 + 0.55 * n) * 0.8, 0, 1))
    save(c, f'fx_smoke_{k}')


def ring():
    S = 512
    c = canvas(S, S)
    m = mask_from(lambda d, s: d.ellipse([28 * s, 28 * s, (S - 28) * s, (S - 28) * s], outline=255, width=10 * s), S, S)
    glow(c, m, MAGENTA, 18, 0.9)
    glow(c, m, CYAN, 6, 1.0)
    over(c, WHITE, m * 0.9)
    save(c, 'fx_ring')


def flare():
    S = 512
    c = canvas(S, S)
    r, th, dx, dy = polar(S, S, S / 2, S / 2)
    core = np.clip(1 - r / (S * 0.2), 0, 1) ** 2
    rays = np.zeros_like(r)
    for k in range(8):
        q = k * math.pi / 4 + 0.2
        ang = np.abs(((th - q + math.pi) % (2 * math.pi)) - math.pi)
        length = 0.48 if k % 2 == 0 else 0.3
        rays += np.clip(1 - ang / 0.06, 0, 1) * np.clip(1 - r / (S * length), 0, 1)
    streak = np.clip(1 - np.abs(dy) / 5, 0, 1) * np.clip(1 - np.abs(dx) / (S * 0.5), 0, 1)
    over(c, MAGENTA, np.clip(blur(rays, 6) * 1.2, 0, 1) * 0.8)
    over(c, CYAN, np.clip(blur(streak, 3) * 1.2, 0, 1))
    over(c, (255, 230, 180), np.clip(blur(core, 10) * 1.4, 0, 1))
    over(c, WHITE, np.clip(rays, 0, 1) * 0.7 + core * 0.0)
    over(c, WHITE, core)
    save(c, 'fx_flare')


def ember():
    S = 48
    c = canvas(S, S)
    m = mask_from(lambda d, s: d.ellipse([18 * s, 18 * s, 30 * s, 30 * s], fill=255), S, S)
    glow(c, m, ORANGE, 8, 1.0)
    glow(c, m, GOLD, 3, 1.0)
    over(c, (255, 250, 220), m)
    save(c, 'fx_ember')


def spark():
    S = 64
    c = canvas(S, S)
    m = mask_from(lambda d, s: d.polygon([(32 * s, 2 * s), (36 * s, 28 * s), (62 * s, 32 * s), (36 * s, 36 * s), (32 * s, 62 * s), (28 * s, 36 * s), (2 * s, 32 * s), (28 * s, 28 * s)], fill=255), S, S)
    glow(c, m, CYAN, 6, 1.0)
    over(c, WHITE, m)
    save(c, 'fx_spark')


def shard(k):
    S = 96
    c = canvas(S, S)
    rng = np.random.default_rng(300 + k)
    n = rng.integers(4, 7)
    qs = np.sort(rng.uniform(0, 2 * math.pi, n))
    pts = [(S / 2 + math.cos(q) * rng.uniform(14, 34), S / 2 + math.sin(q) * rng.uniform(10, 26)) for q in qs]
    body = mask_from(lambda d, s: d.polygon([(x * s, y * s) for x, y in pts], fill=255), S, S)
    edge = mask_from(lambda d, s: d.polygon([(x * s, y * s) for x, y in pts], outline=255, width=3 * s), S, S)
    hot = mask_from(lambda d, s: d.line([(pts[0][0] * s, pts[0][1] * s), (pts[1][0] * s, pts[1][1] * s)], fill=255, width=5 * s), S, S)
    glow(c, edge, MAGENTA if k % 2 else VIOLET, 5, 0.9)
    metal = [((226, 218, 255), (130, 105, 210)), ((200, 240, 255), (70, 130, 220)), ((255, 215, 120), (200, 120, 40)), ((240, 230, 255), (160, 70, 220))][k % 4]
    over(c, grad(S, S, *metal), body)
    over(c, (255, 255, 255), edge * 0.6)
    glow(c, hot, ORANGE, 4, 1.0)
    over(c, (255, 220, 150), hot * body)
    save(c, f'fx_shard_{k}')


def preview_frame():
    """Home preview card (1.0.4): neon rounded border with a see-through middle (9-sliced in code),
    and the corner piece used to round off the live preview's corners (erased from it)."""
    S, G, R = 256, 28, 40
    c = canvas(S, S)
    box = [G, G, S - G, S - G]
    ring = mask_from(lambda d, s: d.rounded_rectangle([v * s for v in box], R * s, outline=255, width=7 * s), S, S)
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    t = np.clip((x + y - 2 * G) / (2 * (S - 2 * G)), 0, 1)
    col = lerp_colors(t, [(0, CYAN), (0.55, (150, 100, 255)), (1, MAGENTA)])
    glow(c, ring, VIOLET, 14, 1.0)
    glow(c, ring, CYAN, 5, 0.8)
    over(c, col, ring)
    thin = mask_from(lambda d, s: d.rounded_rectangle([v * s for v in box], R * s, outline=255, width=2 * s), S, S)
    over(c, WHITE, thin * 0.6)
    save(c, 'preview_border')
    # Corner eraser: opaque outside a quarter circle of radius 37 (top-left corner; rotated in code).
    r = 37
    m = mask_from(lambda d, s: d.ellipse([0, 0, 2 * r * s, 2 * r * s], fill=255), r + 1, r + 1)
    e = canvas(r + 1, r + 1)
    over(e, WHITE, 1 - m)
    save(e, 'preview_corner')


# ---------- 1.0.5: walls, ramps, edges, spikes ----------
WALL_BASE = (15, 8, 40)


def periodic_noise(h, w, cells_y, cells_x, rng):
    """Value noise that wraps in both directions (tile it 3 × 3, upsample, keep the middle)."""
    g = rng.random((cells_y, cells_x)).astype(np.float32)
    big = np.tile(g, (3, 3))
    im = Image.fromarray((big * 255).astype(np.uint8)).resize((w * 3, h * 3), Image.BICUBIC)
    return np.asarray(im, np.float32)[h:2 * h, w:2 * w] / 255.0


def periodic_fbm(h, w, rng, octaves=((2, .5), (4, .3), (8, .15), (16, .08))):
    ax = w / h
    return sum(periodic_noise(h, w, c, max(1, round(c * ax)), rng) * a for c, a in octaves) / sum(a for _, a in octaves)


def wall_pattern(T=128):
    """Seamless wall fill for one tile: deep indigo glass, faint neon grid on the tile lines, glowing
    nodes where the lines cross, and a soft noise sheen. Tiles side by side form one surface."""
    c = canvas(T, T)
    rng = np.random.default_rng(41)
    n = periodic_noise(T, T, 4, 4, rng)
    base = np.asarray(WALL_BASE, np.float32)[None, None, :] * (0.85 + 0.3 * n[..., None])
    over(c, base, np.ones((T, T), np.float32))
    y, x = np.mgrid[0:T, 0:T].astype(np.float32)
    # Grid lines on the tile border (half a line on each side, so neighbours join into one line).
    d = np.minimum(np.minimum(x + 0.5, T - 0.5 - x), np.minimum(y + 0.5, T - 0.5 - y))
    line = np.clip(1.6 - d, 0, 1)
    over(c, (120, 90, 255), np.clip(line * 0.5 + np.exp(-d / 7) * 0.12, 0, 1))
    # Inner diagonal circuit trace, very faint.
    diag = np.clip(1.2 - np.abs((x - y)) / 1.2, 0, 1) * (np.abs(x - T / 2) < T * 0.28)
    over(c, (90, 200, 255), diag * 0.08)
    # Nodes at the corners (quarter dots; four tiles make one round node).
    for cx, cy in ((0, 0), (T, 0), (0, T), (T, T)):
        r = np.hypot(x + 0.5 - cx, y + 0.5 - cy)
        over(c, (150, 120, 255), np.clip(1 - r / 9, 0, 1) ** 2 * 0.55)
        over(c, (220, 210, 255), np.clip(1 - r / 3, 0, 1) * 0.7)
    return c


def walls():
    T = 128
    pat = wall_pattern(T)
    save(pat, 'wall_block')
    # Ramps: the same pattern inside the solid triangle (orientations match the collision shapes:
    # image y points down; LR solid bottom-right, LL bottom-left, UL top-left, UR top-right).
    tris = {
        'LR': [(0, T), (T, T), (T, 0)], 'LL': [(0, 0), (0, T), (T, T)],
        'UL': [(0, 0), (T, 0), (0, T)], 'UR': [(0, 0), (T, 0), (T, T)],
    }
    for k, pts in tris.items():
        m = mask_from(lambda d, s: d.polygon([(px * s, py * s) for px, py in pts], fill=255), T, T)
        r = pat.copy()
        r *= m[..., None]
        save(r, f'wall_ramp{k}')
    # Neon edge tube: capsule with a white-hot core, cyan body and violet glow. The core runs
    # exactly 128 px (one tile) between the cap centres; 181 px for the diagonal.
    for name, L in (('neon_edge', 128), ('neon_edge_diag', 181)):
        P = 44
        W, H = L + 2 * P, 2 * P
        e = canvas(W, H)
        tube = mask_from(lambda d, s: d.line([(P * s, P * s), ((P + L) * s, P * s)], fill=255, width=9 * s), W, H)
        caps = mask_from(lambda d, s: [d.ellipse([(cx - 4.5) * s, (P - 4.5) * s, (cx + 4.5) * s, (P + 4.5) * s], fill=255) for cx in (P, P + L)], W, H)
        tube = np.maximum(tube, caps)
        core = mask_from(lambda d, s: d.line([(P * s, P * s), ((P + L) * s, P * s)], fill=255, width=2 * s), W, H)
        glow(e, tube, VIOLET, 20, 1.6)
        glow(e, tube, CYAN, 8, 1.6)
        over(e, (120, 235, 255), tube)
        over(e, WHITE, core * 0.95)
        save(e, name)


def spikes():
    """Neon spike: magenta crystal with a bright rim, inner facets and a glow. Geometry as the pack
    spike (manifest): 180 px frame, base midpoint at (90, 153.5), half base 59 px, height 110 px."""
    S = 180
    bx, by, hb, ht = 90, 153.5, 59, 110
    tip = (bx, by - ht)
    pts = [(bx - hb, by), (bx + hb, by), tip]
    c = canvas(S, S)
    body = mask_from(lambda d, s: d.polygon([(x * s, y * s) for x, y in pts], fill=255), S, S)
    rim = mask_from(lambda d, s: d.polygon([(x * s, y * s) for x, y in pts], outline=255, width=5 * s), S, S)
    glow(c, body, MAGENTA, 12, 1.3)
    glow(c, body, VIOLET, 24, 0.9)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    t = np.clip((yy - tip[1]) / ht, 0, 1)
    col = lerp_colors(t, [(0, (255, 160, 240)), (0.5, (230, 50, 200)), (1, (120, 30, 170))])
    over(c, col, body)
    # Facet: the right half a little darker, like a lit crystal.
    right = body * (xx > bx + (yy - tip[1]) * 0.0)
    over(c, (90, 20, 140), right * 0.28)
    hl = mask_from(lambda d, s: d.line([(tip[0] * s, (tip[1] + 6) * s), ((bx - hb * 0.55) * s, (by - 6) * s)], fill=255, width=3 * s), S, S)
    over(c, (255, 225, 250), hl * 0.7)
    over(c, (255, 120, 230), rim)
    over(c, WHITE, rim * 0.35)
    im = c
    save(im, 'spike_neon_up')
    # Other directions: rotate the up spike about the frame centre.
    for name, k in (('left', 1), ('down', 2), ('right', 3)):
        save(np.rot90(im, k).copy(), f'spike_neon_{name}')


# ---------- 1.0.5: space background ----------
BG = os.path.join(OUT, 'bg')


def stars_into(c, rng, n, rmax, wrap=True):
    H, W = c.shape[:2]
    for _ in range(n):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        r = rng.uniform(0.6, rmax) if rng.random() < 0.9 else rng.uniform(rmax, rmax * 2.2)
        col = [WHITE, (190, 230, 255), (255, 200, 245), (210, 200, 255)][rng.integers(0, 4)]
        R = int(r * 6 + 4)
        x0, y0 = int(x) - R, int(y) - R
        yy, xx = np.mgrid[0:2 * R, 0:2 * R].astype(np.float32)
        d = np.hypot(xx + x0 - x, yy + y0 - y)
        a = np.clip(1 - d / r, 0, 1) + np.exp(-d / (r * 1.8)) * 0.35
        if r > rmax:  # bright star: four-point glint
            a += (np.exp(-np.abs(xx + x0 - x) / 1.2) * np.exp(-np.abs(yy + y0 - y) / (r * 3)) + np.exp(-np.abs(yy + y0 - y) / 1.2) * np.exp(-np.abs(xx + x0 - x) / (r * 3))) * 0.5
        a = np.clip(a * rng.uniform(0.5, 1.0), 0, 1)
        for ox in ((-W, 0, W) if wrap else (0,)):
            for oy in ((-H, 0, H) if wrap else (0,)):
                X0, Y0 = x0 + ox, y0 + oy
                sx0, sy0 = max(0, X0), max(0, Y0)
                sx1, sy1 = min(W, X0 + 2 * R), min(H, Y0 + 2 * R)
                if sx1 <= sx0 or sy1 <= sy0:
                    continue
                sub = c[sy0:sy1, sx0:sx1]
                aa = a[sy0 - Y0:sy1 - Y0, sx0 - X0:sx1 - X0]
                over(sub, col, aa)


def background():
    os.makedirs(BG, exist_ok=True)
    # Far: deep violet space, soft nebula, distant stars (static, covers the screen).
    for o, (W, H) in (('L', (1920, 1080)), ('P', (1080, 1920))):
        rng = np.random.default_rng(500 + (o == 'P'))
        c = canvas(W, H)
        over(c, grad(H, W, (10, 4, 40), (30, 12, 78)), np.ones((H, W), np.float32))
        n1, n2 = fbm(H, W, rng), fbm(H, W, rng)
        cloud = np.clip((n1 - 0.45) * 2.4, 0, 1) ** 1.5
        col = lerp_colors(n2, [(0, (60, 140, 255)), (0.5, (130, 60, 230)), (1, (240, 60, 190))])
        over(c, col, cloud * 0.42)
        # A low glow along the bottom, like a horizon of light.
        y = np.mgrid[0:H, 0:W][0].astype(np.float32) / H
        over(c, (120, 50, 220), np.clip((y - 0.6) / 0.4, 0, 1) ** 2 * 0.35)
        stars_into(c, rng, int(W * H / 2600), 1.6, wrap=False)
        rgb = (np.clip(c[..., :3], 0, 1) * 255).astype(np.uint8)
        Image.fromarray(rgb, 'RGB').save(os.path.join(BG, f'space_far_{o}.jpg'), quality=88, optimize=True)
    # Stars: seamless 1024 tile, small stars (slow parallax).
    rng = np.random.default_rng(601)
    st = canvas(1024, 1024)
    stars_into(st, rng, 260, 1.3)
    save_to(st, os.path.join(BG, 'space_stars.png'))
    # Nebula: seamless 2048 × 1024 colour wisps (mid parallax).
    rng = np.random.default_rng(602)
    W, H = 2048, 1024
    nb = canvas(W, H)
    n1, n2 = periodic_fbm(H, W, rng), periodic_fbm(H, W, rng)
    wisp = np.clip((n1 - 0.5) * 3.0, 0, 1) ** 1.6
    col = lerp_colors(n2, [(0, (40, 200, 255)), (0.45, (120, 70, 255)), (1, (255, 60, 200))])
    over(nb, col, wisp * 0.5)
    save_to(nb, os.path.join(BG, 'space_nebula.png'))
    # Dust: seamless 1024 tile of soft neon bokeh (fast parallax, drawn with ADD).
    rng = np.random.default_rng(603)
    du = canvas(1024, 1024)
    yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32)
    for _ in range(26):
        x, y, r = rng.uniform(0, 1024), rng.uniform(0, 1024), rng.uniform(3, 11)
        col = [CYAN, MAGENTA, VIOLET, (180, 160, 255)][rng.integers(0, 4)]
        for ox in (-1024, 0, 1024):
            for oy in (-1024, 0, 1024):
                d = np.hypot(xx - x - ox, yy - y - oy)
                if d.min() > r * 4:
                    continue
                over(du, col, np.clip(1 - d / r, 0, 1) ** 0.8 * 0.55 + np.exp(-d / (r * 1.5)) * 0.18)
    save_to(du, os.path.join(BG, 'space_dust.png'))


def save_to(arr, path):
    a = np.clip(arr[..., 3:], 1e-6, 1)
    rgb = np.where(arr[..., 3:] > 1e-4, np.clip(arr[..., :3] / a, 0, 1), 0)
    out = np.concatenate([rgb, np.clip(arr[..., 3:], 0, 1)], axis=2)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(path, optimize=True)


# ---------- 1.0.7 rings and mine ----------
RING_STYLE = {  # kind → (outer, inner, glyph colour)
    'reverse': ((255, 63, 208), (255, 150, 60), (255, 230, 250)),
    'boost': ((255, 200, 61), (255, 122, 47), (255, 250, 220)),
    'calm': ((40, 230, 170), (40, 200, 255), (220, 255, 245)),
    # 1.0.9
    'steep': ((255, 64, 64), (255, 140, 60), (255, 235, 230)),
    'bonus': ((255, 214, 64), (255, 160, 40), (255, 246, 200)),
    'checkpoint': ((120, 255, 90), (30, 210, 120), (235, 255, 225)),
    'warpIn': ((170, 110, 255), (80, 200, 255), (240, 230, 255)),
    'warpOut': ((40, 235, 255), (40, 140, 255), (225, 250, 255)),  # 1.0.10: cyan, unlike the violet entry
    # 1.0.10: the second ring of a pair has its own look
    'reverseOff': ((80, 170, 255), (150, 225, 255), (230, 245, 255)),
    'steepOff': ((205, 215, 240), (140, 160, 230), (255, 255, 255)),
}


def ring_gate(kind):
    """A neon ring the ship flies through (about 2 tiles across), with its sign in the middle."""
    W = 320
    cx = cy = W / 2
    R0 = 104
    oc, ic, gc = RING_STYLE[kind]
    c = canvas(W, W)
    ring = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], outline=255, width=12 * s), W, W)
    thin = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], outline=255, width=3 * s), W, W)
    inner = mask_from(lambda d, s: d.ellipse([(cx - R0 + 20) * s, (cy - R0 + 20) * s, (cx + R0 - 20) * s, (cy + R0 - 20) * s], outline=255, width=3 * s), W, W)
    disc = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], fill=255), W, W)
    _, th, dx, dy = polar(W, W, cx, cy)
    t = (np.sin(th) + 1) / 2
    col = lerp_colors(t, [(0, oc), (1, ic)])
    over(c, oc, blur(disc, 30) * 0.18)  # faint field inside
    glow(c, ring, oc, 22, 1.2)
    over(c, col, np.clip(blur(ring, 8) * 1.3, 0, 1))
    over(c, col, ring)
    over(c, WHITE, thin * 0.85)
    glow(c, inner, ic, 4, 0.7)
    over(c, ic, inner * 0.55)
    # Ticks around the ring (8, like a dial).
    ticks = mask_from(lambda d, s: [d.line([((cx + (R0 + 12) * math.cos(q)) * s, (cy + (R0 + 12) * math.sin(q)) * s),
                                            ((cx + (R0 + 26) * math.cos(q)) * s, (cy + (R0 + 26) * math.sin(q)) * s)], fill=255, width=6 * s)
                                    for q in [k * math.pi / 4 for k in range(8)]], W, W)
    glow(c, ticks, oc, 6, 1.0)
    over(c, col, ticks)

    def glyph(d, s):
        if kind == 'reverse':  # an up arrow on the left and a down arrow on the right: the swap
            for gx, up in ((cx - 26, True), (cx + 26, False)):
                sg = -1 if up else 1
                d.line([(gx * s, (cy - sg * 40) * s), (gx * s, (cy + sg * 26) * s)], fill=255, width=11 * s)
                tip = cy + sg * 44
                d.polygon([((gx - 22) * s, (tip - sg * 26) * s), ((gx + 22) * s, (tip - sg * 26) * s), (gx * s, (tip + sg * 4) * s)], fill=255)
        elif kind == 'boost':  # two chevrons pointing forward
            for ox in (-22, 18):
                d.line([((cx + ox - 16) * s, (cy - 34) * s), ((cx + ox + 16) * s, cy * s), ((cx + ox - 16) * s, (cy + 34) * s)], fill=255, width=12 * s, joint='curve')
        elif kind == 'calm':  # two level bars
            for oy in (-15, 15):
                d.rounded_rectangle([(cx - 34) * s, (cy + oy - 6) * s, (cx + 34) * s, (cy + oy + 6) * s], 6 * s, fill=255)
        elif kind == 'reverseOff':  # an "undo" arrow: back to normal controls
            d.arc([(cx - 34) * s, (cy - 32) * s, (cx + 34) * s, (cy + 36) * s], 200, 500, fill=255, width=11 * s)
            tip = (cx - 32, cy - 4)
            d.polygon([((tip[0] - 20) * s, (tip[1] - 22) * s), ((tip[0] + 18) * s, (tip[1] - 16) * s), ((tip[0] - 4) * s, (tip[1] + 18) * s)], fill=255)
        elif kind == 'steepOff':  # a gentle 45° zigzag: back to the normal angle
            pts = [(cx - 42, cy + 12), (cx - 21, cy - 12), (cx, cy + 12), (cx + 21, cy - 12), (cx + 42, cy + 12)]
            d.line([(x * s, y * s) for x, y in pts], fill=255, width=11 * s, joint='curve')
        elif kind == 'steep':  # a steep zigzag
            pts = [(cx - 36, cy + 34), (cx - 12, cy - 34), (cx + 12, cy + 34), (cx + 36, cy - 34)]
            d.line([(x * s, y * s) for x, y in pts], fill=255, width=11 * s, joint='curve')
        elif kind == 'bonus':  # a coin with a star
            d.ellipse([(cx - 40) * s, (cy - 40) * s, (cx + 40) * s, (cy + 40) * s], outline=255, width=8 * s)
            star = []
            for k in range(10):
                r = 24 if k % 2 == 0 else 10
                q = -math.pi / 2 + k * math.pi / 5
                star.append(((cx + r * math.cos(q)) * s, (cy + 2 + r * math.sin(q)) * s))
            d.polygon(star, fill=255)
        elif kind == 'checkpoint':  # a flag
            d.line([((cx - 22) * s, (cy - 40) * s), ((cx - 22) * s, (cy + 42) * s)], fill=255, width=9 * s)
            d.polygon([((cx - 18) * s, (cy - 40) * s), ((cx + 36) * s, (cy - 22) * s), ((cx - 18) * s, (cy - 4) * s)], fill=255)
        elif kind == 'warpIn':  # a spiral going in
            pts = []
            for k in range(120):
                q = k / 119 * 2.6 * math.pi
                r = 42 - 34 * k / 119
                pts.append(((cx + r * math.cos(q)) * s, (cy + r * math.sin(q)) * s))
            d.line(pts, fill=255, width=8 * s, joint='curve')
        else:  # warpOut: a burst going out
            d.ellipse([(cx - 9) * s, (cy - 9) * s, (cx + 9) * s, (cy + 9) * s], fill=255)
            for k in range(8):
                q = k * math.pi / 4
                d.line([((cx + 20 * math.cos(q)) * s, (cy + 20 * math.sin(q)) * s), ((cx + 42 * math.cos(q)) * s, (cy + 42 * math.sin(q)) * s)], fill=255, width=8 * s)
    gm = mask_from(glyph, W, W)
    glow(c, gm, oc, 10, 1.1)
    over(c, gc, gm)
    save(c, f'ring_{kind}')
    # Pulse layer (ADD): the glow of ring and glyph, flashed when the ship flies through.
    g = canvas(W, W)
    glow(g, ring, oc, 18, 1.0)
    glow(g, gm, ic, 12, 1.0)
    save(g, f'ring_{kind}_pulse')


def mine():
    """Neon mine: dark orb with a hot red-orange rim, eight spikes and a blinking core."""
    W = 200
    cx = cy = W / 2
    R0 = 40
    c = canvas(W, W)
    def spikes(d, s):
        for k in range(8):
            q = k * math.pi / 4 + math.pi / 8
            ux, uy = math.cos(q), math.sin(q)
            px, py = -uy, ux
            b = R0 - 4
            d.polygon([((cx + ux * b + px * 11) * s, (cy + uy * b + py * 11) * s), ((cx + ux * b - px * 11) * s, (cy + uy * b - py * 11) * s),
                       ((cx + ux * (R0 + 26)) * s, (cy + uy * (R0 + 26)) * s)], fill=255)
    sp = mask_from(spikes, W, W)
    orb = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], fill=255), W, W)
    rim = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], outline=255, width=7 * s), W, W)
    glow(c, np.maximum(sp, orb), (255, 50, 90), 16, 1.0)
    over(c, lerp_colors(np.clip((polar(W, W, cx, cy)[0] - R0) / 26, 0, 1), [(0, (255, 170, 60)), (1, (255, 40, 110))]), sp)
    over(c, grad(W, W, (90, 20, 50), (30, 5, 25)), orb)
    over(c, (255, 120, 60), rim)
    hi = mask_from(lambda d, s: d.ellipse([(cx - R0 + 6) * s, (cy - R0 + 6) * s, (cx + R0 - 6) * s, (cy + R0 - 6) * s], outline=255, width=2 * s), W, W)
    over(c, (255, 220, 200), hi * 0.6)
    core = mask_from(lambda d, s: d.ellipse([(cx - 13) * s, (cy - 13) * s, (cx + 13) * s, (cy + 13) * s], fill=255), W, W)
    glow(c, core, (255, 60, 60), 8, 1.2)
    over(c, (255, 90, 80), core)
    over(c, WHITE, blur(mask_from(lambda d, s: d.ellipse([(cx - 5) * s, (cy - 5) * s, (cx + 5) * s, (cy + 5) * s], fill=255), W, W), 2))
    save(c, 'mine_neon')
    g = canvas(W, W)
    glow(g, core, (255, 70, 70), 22, 1.2)
    glow(g, rim, (255, 80, 60), 12, 0.8)
    save(g, 'mine_neon_pulse')


def big_coin():
    """1.1 bonus: one big gold coin (spins in the game by squeezing it), with a glow layer."""
    W = 220
    cx = cy = W / 2
    R0 = 74
    c = canvas(W, W)
    disc = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], fill=255), W, W)
    rim = mask_from(lambda d, s: d.ellipse([(cx - R0) * s, (cy - R0) * s, (cx + R0) * s, (cy + R0) * s], outline=255, width=13 * s), W, W)
    inner = mask_from(lambda d, s: d.ellipse([(cx - R0 + 22) * s, (cy - R0 + 22) * s, (cx + R0 - 22) * s, (cy + R0 - 22) * s], outline=255, width=5 * s), W, W)
    glow(c, disc, (255, 200, 60), 18, 1.0)
    r, th, dx, dy = polar(W, W, cx, cy)
    shade = np.clip((dx + dy) / (2 * R0) * 0.5 + 0.5, 0, 1)
    over(c, lerp_colors(shade, [(0, (255, 236, 140)), (0.55, (255, 196, 40)), (1, (214, 120, 10))]), disc)
    over(c, lerp_colors(shade, [(0, (255, 250, 210)), (1, (190, 100, 0))]), rim)
    over(c, (255, 240, 170), inner * 0.8)
    star = []
    for k in range(10):
        rr = 34 if k % 2 == 0 else 15
        q = -math.pi / 2 + k * math.pi / 5
        star.append((cx + rr * math.cos(q), cy + 2 + rr * math.sin(q)))
    sm = mask_from(lambda d, s: d.polygon([(x * s, y * s) for x, y in star], fill=255), W, W)
    over(c, (170, 90, 0), blur(sm, 2) * 0.6)
    over(c, (255, 252, 225), sm)
    shine = mask_from(lambda d, s: d.ellipse([(cx - 52) * s, (cy - 60) * s, (cx - 8) * s, (cy - 34) * s], fill=255), W, W)
    over(c, WHITE, blur(shine, 6) * 0.55 * disc)
    save(c, 'coin_big')
    g = canvas(W, W)
    glow(g, disc, (255, 210, 80), 26, 1.0)
    save(g, 'coin_big_glow')


def main():
    os.makedirs(OUT, exist_ok=True)
    preview_frame()
    walls()
    spikes()
    background()
    blocker()
    portal()
    for k in RING_STYLE:
        ring_gate(k)
    mine()
    big_coin()
    for k in range(3):
        fireball(k)
        smoke(k)
    for k in range(4):
        shard(k)
    ring()
    flare()
    ember()
    spark()
    print('drew', len([f for f in os.listdir(OUT) if f.endswith('.png')]), 'atlas images into art/own/ and', len(os.listdir(BG)), 'backgrounds into art/own/bg/')


if __name__ == '__main__':
    main()
