"""Clean leftover background out of Stretchbug art (run from the project root: python3 tools/clean-art.py).

Two kinds of leftovers:
  1. Rounded tiles (board blocks, level cells) carry a semi-transparent shadow square behind their rounded corners.
     The script fits the tile's rounded rectangle (inset + corner radius) and cuts everything outside it, with a
     one-pixel anti-aliased edge.
  2. Large framed pictures (tray, home board, How to Play pictures) still have opaque sky around the mossy frame.
     The script flood-fills from the transparent outside into connected sky-coloured pixels and clears them,
     then softens the sky-tinted fringe left on the frame's edge.

Safe to run more than once: both steps leave already-clean art unchanged.
"""
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = 'src/assets/'
TILES = [
    *[f'board/body_block{s}.png' for s in ['', '_1', '_2', '_3', '_4', '_5', '_6']],
    *[f'board/wall_block{s}.png' for s in ['', '_1', '_2', '_3', '_4', '_5', '_6']],
    *[f'board/floor_tile{s}.png' for s in ['', '_1', '_2', '_3', '_4', '_5']],
    'board/start_block.png', 'board/current_block.png',
    'ui/level_cell_cleared.png', 'ui/level_cell_locked.png',
]
FRAMED = ['board/tray.png', 'howto/home_board.png', 'howto/howto_1.png', 'howto/howto_2.png',
          'howto/howto_3.png', 'howto/howto_4.png']


def rrect_sdf(h, w, inset, radius):
    """Signed distance (px, negative inside) of pixel centres to a rounded rectangle."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float64) + 0.5
    cx, cy = w / 2, h / 2
    hx, hy = w / 2 - inset, h / 2 - inset
    qx = np.abs(x - cx) - (hx - radius)
    qy = np.abs(y - cy) - (hy - radius)
    outside = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0))
    inside = np.minimum(np.maximum(qx, qy), 0)
    return outside + inside - radius


def clean_tile(path):
    im = Image.open(path).convert('RGBA')
    px = np.array(im).astype(np.float64)
    a = px[:, :, 3]
    h, w = a.shape
    plateau = float(np.median([a[0, w // 2], a[h // 2, 0], a[h - 1, w // 2], a[h // 2, w - 1]]))
    if a[0, 0] < 3:
        return False  # already clean (the shadow square filled the corners)
    thr = (max(plateau, a[0, 0]) + 255) / 2
    solid = a >= thr
    corner = np.zeros_like(solid)
    k = max(8, int(min(h, w) * 0.2))
    for ys in (slice(0, k), slice(h - k, h)):
        for xs in (slice(0, k), slice(w - k, w)):
            corner[ys, xs] = True
    best = None
    for inset in np.arange(0.0, 3.01, 0.25):
        for radius in np.arange(4.0, min(h, w) * 0.25, 0.25):
            err = np.count_nonzero(((rrect_sdf(h, w, inset, radius) < 0) != solid) & corner)
            if best is None or err < best[0]:
                best = (err, inset, radius)
    _, inset, radius = best
    cov = np.clip(0.5 - rrect_sdf(h, w, inset, radius), 0, 1)
    px[:, :, 3] = np.minimum(a, 255 * cov)
    px[:, :, 3][cov >= 1] = np.maximum(a[cov >= 1], 255)  # the pillow itself is fully opaque
    Image.fromarray(px.round().astype(np.uint8), 'RGBA').save(path, optimize=True)
    print(f'{path}: tile {w}x{h} inset {inset:.2f} radius {radius:.2f} (shadow plateau {plateau:.0f})')
    return True


def skyness(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # painted sky: strong blue/cyan, blue well above red and not below green (moss is green, rock and lip are warm)
    s = np.clip((b - r - 35) / 50, 0, 1) * np.clip((b - 150) / 50, 0, 1) * np.clip((b - g + 30) / 25, 0, 1)
    return s


def clean_framed(path):
    im = Image.open(path).convert('RGBA')
    px = np.array(im).astype(np.float64)
    rgb, a = px[:, :, :3], px[:, :, 3]
    h, w = a.shape
    sky = skyness(rgb)
    removable = (sky > 0.35) | (a < 128)
    gone = np.zeros((h, w), bool)
    q = deque()
    for y in range(h):
        for x in (0, w - 1):
            if removable[y, x] and not gone[y, x]:
                gone[y, x] = True; q.append((y, x))
    for x in range(w):
        for y in (0, h - 1):
            if removable[y, x] and not gone[y, x]:
                gone[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not gone[ny, nx] and removable[ny, nx]:
                gone[ny, nx] = True; q.append((ny, nx))
    cleared = np.count_nonzero(gone & (a >= 128))
    if cleared == 0:
        return False
    a2 = a.copy()
    a2[gone] = 0
    # soften the fringe: pixels within 2px of the cleared area lose alpha in proportion to their sky tint
    ring = np.zeros_like(gone)
    g = gone.copy()
    for _ in range(2):
        n = np.zeros_like(g)
        n[1:, :] |= g[:-1, :]; n[:-1, :] |= g[1:, :]; n[:, 1:] |= g[:, :-1]; n[:, :-1] |= g[:, 1:]
        ring |= n & ~gone
        g = g | n
    a2[ring] = a2[ring] * (1 - 0.9 * sky[ring])
    # pull remaining sky tint out of fringe colours so no blue halo is left on the moss
    fr = ring & (sky > 0)
    rgb[fr] = rgb[fr] * (1 - sky[fr, None] * 0.5) + np.array([120, 150, 70]) * (sky[fr, None] * 0.5)
    px[:, :, :3], px[:, :, 3] = rgb, a2
    Image.fromarray(px.round().clip(0, 255).astype(np.uint8), 'RGBA').save(path, optimize=True)
    print(f'{path}: framed {w}x{h}, cleared {cleared} sky pixels')
    return True


if __name__ == '__main__':
    only = sys.argv[1:]
    for f in TILES:
        if not only or f in only:
            clean_tile(ROOT + f)
    for f in FRAMED:
        if (not only or f in only) and __import__('os').path.exists(ROOT + f):
            clean_framed(ROOT + f)


# ---------------------------------------------------------------------------------------------------------------
# Tray hole and lip. The tray art had its inner area pasted over as a square-cornered tan patch (hiding the lip's
# rounded inner corners), and leftover tile edges along the hole (purple rows on top, a dark line on the right, a
# dark band at the bottom). This rebuilds the hole as one tan rounded rectangle and redraws the lip corners from
# each side's own colour profile. BoardView's TRAY_SLICE / TRAY_GRID must match HOLE and HOLE_R below.
TAN = (210, 168, 141)
HOLE = (76, 48, 893, 850)   # left, top, right, bottom (inclusive) of the rebuilt hole in tray.png
HOLE_R = 18                 # hole corner radius (px); the corner 9-slices must hold the whole arc
LIP_W = 15                  # width of the redrawn lip ring around the hole (px)


def fix_tray(path=ROOT + 'board/tray.png'):
    im = Image.open(path).convert('RGBA')
    px = np.array(im).astype(np.float64)
    H, W = px.shape[:2]
    L, T, R, B = HOLE
    if np.abs(px[H // 2, R, :3] - TAN).sum() < 6 and np.abs(px[B, W // 2, :3] - TAN).sum() < 6:
        return False  # already rebuilt
    # lip colour by depth from the hole edge: the median across the straight left side (17 px deep in this art),
    # resampled to the ring width. Single rows still carry leftover tile edges; the median does not.
    src = np.array([np.median([px[y, L - 1 - d, :3] for y in range(T + 40, B - 40)], axis=0) for d in range(17)])
    WL = LIP_W
    prof = np.array([src[min(16, int(round(i * 16 / (WL - 1))))] for i in range(WL)])
    out = px.copy()
    hx, hy = (R - L) / 2, (B - T) / 2
    cx0, cy0 = (L + R) / 2, (T + B) / 2
    for y in range(T - WL - 3, B + WL + 4):
        for x in range(L - WL - 3, R + WL + 4):
            if not (0 <= x < W and 0 <= y < H):
                continue
            # signed distance from the pixel to the hole's rounded rectangle (pixel edges at +-0.5)
            qx = abs(x - cx0) - (hx + 0.5 - HOLE_R)
            qy = abs(y - cy0) - (hy + 0.5 - HOLE_R)
            sd = (max(qx, 0) ** 2 + max(qy, 0) ** 2) ** 0.5 + min(max(qx, qy), 0) - HOLE_R
            if sd > WL + 0.5:
                continue
            if sd <= -0.5:
                out[y, x, :3] = TAN; out[y, x, 3] = 255; continue
            # outward normal, for soft top-left light: top/left edges a little lighter, bottom/right darker
            sx = 1 if x >= cx0 else -1
            sy = 1 if y >= cy0 else -1
            if qx > 0 and qy > 0:      # round corner: normal along the arc
                ln = (qx * qx + qy * qy) ** 0.5; nx, ny = sx * qx / ln, sy * qy / ln
            elif qx > qy:              # left or right side
                nx, ny = sx, 0
            else:                      # top or bottom side
                nx, ny = 0, sy
            shade = 1 - 0.07 * (nx + ny)
            k = min(WL - 1, max(0, int(sd)))
            col = np.clip(prof[k] * shade, 0, 255)
            if sd < 0.5:  # anti-aliased inner edge
                a = sd + 0.5; col = col * a + np.array(TAN) * (1 - a)
            if sd > WL - 0.5:  # anti-aliased outer edge onto the original grass and rock
                a = WL + 0.5 - sd; col = col * a + px[y, x, :3] * (1 - a)
            out[y, x, :3] = col; out[y, x, 3] = 255
    Image.fromarray(out.round().clip(0, 255).astype(np.uint8), 'RGBA').save(path, optimize=True)
    print(f'{path}: hole rebuilt {HOLE}, corner radius {HOLE_R}, lip ring {WL}px')
    return True


def fix_bed(path=ROOT + 'board/grout_bed.png'):
    im = Image.new('RGBA', (8, 8), TAN + (255,))
    im.save(path)
    print(f'{path}: bed colour = tray hole tan {TAN}')


# ---------------------------------------------------------------------------------------------------------------
# Head (head_face.png, one cell wide). The face was drawn 8 px right of the cell centre and the image cut it off
# flat on the right; two stray specks sat beside the antennae. This drops the specks, finds the face's mirror
# axis, moves the face to the cell centre and rebuilds the cut-off right edge from the mirrored left edge.
def fix_head(path=ROOT + 'board/head_face.png'):
    im = Image.open(path).convert('RGBA')
    px = np.array(im).astype(np.float64)
    h, w = px.shape[:2]
    a = px[:, :, 3]
    # keep only the largest connected shape (face + antennae)
    lab = np.zeros((h, w), int); n = 0; sizes = {}
    for y in range(h):
        for x in range(w):
            if a[y, x] > 20 and lab[y, x] == 0:
                n += 1; q = deque([(y, x)]); lab[y, x] = n; s = 0
                while q:
                    cy, cx = q.popleft(); s += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and a[ny, nx] > 20 and lab[ny, nx] == 0:
                            lab[ny, nx] = n; q.append((ny, nx))
                sizes[n] = s
    keep = max(sizes, key=sizes.get)
    px[(lab != keep) & (lab != 0)] = 0
    px[(lab == 0) & (a <= 20)] = 0
    a = px[:, :, 3]
    # mirror axis: the column that best mirrors the alpha mask left of the cut
    cut = int(np.where(a.max(0) > 128)[0].max()) - 2
    best = None
    for c2 in range(2 * 70, 2 * 100):  # axis = c2 / 2
        c = c2 / 2
        xs = [x for x in range(0, w) if c < x < cut and 0 <= round(2 * c - x) < w]
        if len(xs) < 20:
            continue
        err = sum(np.abs(a[:, x] - a[:, int(round(2 * c - x))]).sum() for x in xs) / len(xs)
        if best is None or err < best[0]:
            best = (err, c)
    c = best[1]
    if abs(c - (w - 1) / 2) < 1:
        return False  # already centred (and rebuilt)
    shift = int(round(c - (w - 1) / 2))
    seam = cut - 12   # source column where the mirrored left side takes over (inside the face, past the eye)
    feather = 6
    out = np.zeros_like(px)
    for x in range(w):
        src = x + shift
        orig = px[:, src] if 0 <= src < w else np.zeros_like(px[:, 0])
        m = int(round(2 * c - src))
        mirr = px[:, m] if 0 <= m < w else np.zeros_like(px[:, 0])
        k = min(1.0, max(0.0, (src - seam) / feather))  # 0 = original, 1 = mirrored
        out[:, x] = orig * (1 - k) + mirr * k
    Image.fromarray(out.round().clip(0, 255).astype(np.uint8), 'RGBA').save(path, optimize=True)
    print(f'{path}: face axis {c:.1f} moved to {(w - 1) / 2:.1f} (shift {shift}px), right edge rebuilt from column {cut}')
    return True


# ---------------------------------------------------------------------------------------------------------------
# Pictures with the old head baked in (How to Play 1-4, the old Home board used by the cover). The old head was
# drawn off-centre with its right side cut flat. Each picture gets the game's head instead: the mascot (the same
# bug as on Level Complete) on a current block. The head is found by its two purple antenna balls; in all these
# pictures the block is 1.846x the ball spread, its bottom 2.222x spread below the balls, its centre 0.089x spread
# left of them. The cell above (where the old antennae poke in) is repainted with the tile it holds.
PICTURES = ['howto/howto_1.png', 'howto/howto_2.png', 'howto/howto_3.png', 'howto/howto_4.png', 'howto/home_board.png']
PATCHED = 'tools/art-patched.json'   # pictures already given the new head (so a rerun leaves them alone)


def _balls(px):
    r, g, b, a = px[..., 0], px[..., 1], px[..., 2], px[..., 3]
    ball = (a > 200) & (b > 150) & (r > 100) & (g < 90) & (b - g > 110)
    H, W = ball.shape
    lab = np.zeros((H, W), int); comps = []
    for y, x in zip(*np.where(ball)):
        if lab[y, x]:
            continue
        lab[y, x] = len(comps) + 1; q = deque([(y, x)]); pts = []
        while q:
            cy, cx = q.popleft(); pts.append((cy, cx))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < H and 0 <= nx < W and ball[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = len(comps) + 1; q.append((ny, nx))
        comps.append(pts)
    comps = sorted(comps, key=len, reverse=True)[:2]
    cs = [(np.mean([p[0] for p in c]), np.mean([p[1] for p in c])) for c in comps]
    return np.mean([c[1] for c in cs]), np.mean([c[0] for c in cs]), abs(cs[0][1] - cs[1][1])


def fix_pictures():
    import json, os
    done = json.load(open(PATCHED)) if os.path.exists(PATCHED) else []
    mascot = Image.open(ROOT + 'ui/mascot.png').convert('RGBA')
    MX0, MX1, MY0, MY1 = 8, 383, 106, 480                         # mascot's green block (see BoardView MASCOT)
    for f in PICTURES:
        if f in done:
            continue
        im = Image.open(ROOT + f).convert('RGBA')
        px = np.array(im).astype(int)
        mx, my, spread = _balls(px)
        S = 1.846 * spread
        bottom = my + 2.222 * spread
        cx = mx - 0.089 * spread
        x0, y0 = cx - S / 2, bottom - S
        P = S * 96 / 89                                             # tile pitch (block + grout) in these pictures
        size = int(round(S))
        # the cell above: repaint with the tile it holds
        ax, ay = int(round(cx)), int(round(y0 - P / 2))
        cr, cg, cb = px[ay, ax + int(S * 0.3), :3]                  # sample off-centre (the leaf emboss is central)
        kind = 'board/wall_block.png' if cb > cr and cb > cg + 30 else 'board/body_block.png' if cg > cr + 20 and cg > cb + 60 else 'board/floor_tile.png'
        tile = Image.open(ROOT + kind).convert('RGBA').resize((size, size), Image.LANCZOS)
        im.alpha_composite(tile, (int(round(x0)), int(round(y0 - P))))
        # the head's cell: current block, then the mascot with its block over the cell
        block = Image.open(ROOT + 'board/current_block.png').convert('RGBA').resize((size, size), Image.LANCZOS)
        im.alpha_composite(block, (int(round(x0)), int(round(y0))))
        k = S * 0.98 / (MX1 - MX0)
        m = mascot.resize((round(mascot.width * k), round(mascot.height * k)), Image.LANCZOS)
        im.alpha_composite(m, (int(round(cx - (MX0 + MX1) / 2 * k)), int(round(y0 + S / 2 - (MY0 + MY1) / 2 * k))))
        im.save(ROOT + f, optimize=True)
        done.append(f)
        print(f'{f}: new head at ({cx:.0f}, {y0 + S / 2:.0f}), block {S:.0f}px, cell above repainted as {kind.split("/")[-1]}')
    json.dump(done, open(PATCHED, 'w'), indent=1)


if __name__ == '__main__' and not sys.argv[1:]:
    import os
    # since 1.3.3 the tray is SVG (tools/make-svg-art.py) and the head and How to Play pictures are gone from the
    # bundle (art/archive/); these steps only run on files that still exist
    if os.path.exists(ROOT + 'board/tray.png'):
        fix_tray()
    fix_bed()
    if os.path.exists(ROOT + 'board/head_face.png'):
        fix_head()
    PICTURES[:] = [f for f in PICTURES if os.path.exists(ROOT + f)]
    fix_pictures()
