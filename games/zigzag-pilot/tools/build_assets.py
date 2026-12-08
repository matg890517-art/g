"""Builds the runtime art from the art v2 pack (art/, boxes from art/manifest.md, scales from
art/scale_v2.py) into public/assets/:
  atlas.json + atlas-N.png   Phaser multi-atlas, MaxRects-packed pages of at most 2048 px
  logo.png                   the wordmark, loaded first for the Loading screen
  boot/*.png                 loading bar track/fill and tagline lines, also needed before the atlas
  bg-{landscape,portrait}.jpg  flat background (menus, low-end fallback)
  bg/*                       own playfield background (1.0.5): space_far_{L,P}.jpg, space_{stars,nebula,dust}.png
Run: npm run assets   (needs Pillow). Nothing is drawn here: every pixel comes from the pack."""
import importlib.util, json, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'art')
OUT = os.path.join(ROOT, 'public', 'assets')

spec = importlib.util.spec_from_file_location('scale_v2', os.path.join(ART, 'scale_v2.py'))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
SCALE = mod.SCALE_V2

# Frames the game does not use (optional loops and spare pieces), left out to keep the atlas small.
EXCLUDE = {
    # 1.0.5: replaced by our own neon walls, edges and spikes (art/own).
    'tile_block', 'tile_rampLR', 'tile_rampLL', 'tile_rampUL', 'tile_rampUR',
    'edge_straight', 'edge_diag', 'edge_faint', 'edge_faint_diag', 'spike_up', 'spike_down', 'spike_left', 'spike_right',
    'finish_gate', 'finish_gate_lit',  # 1.0.3: replaced by our own neon portal (owner: the gate image doesn't match)
    *[f'thorn_wheel_spin_{k}' for k in range(8)], *[f'neon_gear_spin_{k}' for k in range(8)],
    'engine_trail', 'zigzag_trail_segment', 'trail_up', 'trail_down', 'trail_zigzag',
    *[f'engine_flame_{c}_{k}' for c in ('cyan', 'magenta') for k in range(3)],
    'spike_row_3_up', 'spike_row_3_down',
    'confetti_rect_white', 'confetti_ribbon_white', 'glow_dot_white',
    'hold_cue', 'release_cue', 'ok_badge', 'no_badge', 'dash_arrow', 'howto_frame', 'preview_card_frame',
    'loading_bar_track', 'loading_bar_fill',   # boot/ files (needed before the atlas loads)
    'logo', 'zigzag_pilot_logo',               # logo.png
}
BOOT = ['loading_bar_track', 'loading_bar_fill', 'ui_line_cyan', 'ui_line_magenta']


def parse_manifest():
    sheets, cur = {}, None
    for line in open(os.path.join(ART, 'manifest.md'), encoding='utf-8'):
        m = re.match(r'## (\S+\.png)', line)
        if m:
            cur = m.group(1); sheets[cur] = []; continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if cur and len(cells) == 5 and re.match(r'^\d', cells[0]):
            sheets[cur].append((cells[2], [int(v) for v in cells[4].split(',')]))
    return sheets


class MaxRects:
    """MaxRects bin, best-short-side-fit."""
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.free = [(0, 0, w, h)]

    def insert(self, w, h):
        best, bs, bl = None, 1 << 30, 1 << 30
        for fx, fy, fw, fh in self.free:
            if w <= fw and h <= fh:
                s, l = min(fw - w, fh - h), max(fw - w, fh - h)
                if s < bs or (s == bs and l < bl):
                    best, bs, bl = (fx, fy), s, l
        if best is None:
            return None
        x, y = best
        nf = []
        for fx, fy, fw, fh in self.free:
            if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy:
                nf.append((fx, fy, fw, fh)); continue
            if x > fx: nf.append((fx, fy, x - fx, fh))
            if x + w < fx + fw: nf.append((x + w, fy, fx + fw - x - w, fh))
            if y > fy: nf.append((fx, fy, fw, y - fy))
            if y + h < fy + fh: nf.append((fx, y + h, fw, fy + fh - y - h))
        self.free = [a for a in nf if not any(a != b and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3] for b in nf)]
        return x, y


# 1.0.3: How to Play page 5 showed the pack's finish gate, which the owner had removed from the
# game. Paint it out with the picture's own clean background column, put back the gold sparkle,
# and composite our neon portal (art/own) in its place. Coordinates are in the 0.5-scaled images.
HOWTO_GATE = {  # name: (x0, x1, y0, y1, clean column, portal centre x, keep right border)
    'howto_5_L': (640, 976, 62, 374, 548, 792, False),
    'howto_5_P': (468, 838, 86, 526, 452, 660, True),
}


SPARKLE = []  # the gold sparkle cut from howto_5_L, as RGBA (set while building howto_5_L)


def cut_sparkle(im):
    """Gold sparkle from the landscape picture: its pixels' brightness above the plain background."""
    import numpy as np
    box = (570, 76, 660, 166)
    c = np.asarray(im.convert('RGB').crop(box), np.float32)
    bg = np.asarray(im.convert('RGB').crop((548, box[1], 549, box[3])), np.float32)  # same rows, clean column
    d = np.clip((c - bg).max(axis=2) / 160, 0, 1)
    rgb = np.clip((c - bg * (1 - d[..., None])) / np.maximum(d[..., None], 1e-3), 0, 255)
    return Image.fromarray(np.dstack([rgb, d * 255]).astype(np.uint8), 'RGBA')


def patch_howto_gate(name, im):
    import numpy as np
    x0, x1, y0, y1, cx_src, pcx, border = HOWTO_GATE[name]
    orig = np.asarray(im.convert('RGBA')).copy()
    a = orig.copy()
    W = a.shape[1]
    xe = min(x1, W - 12) if border else x1
    a[y0:y1, x0:xe] = a[y0:y1, cx_src:cx_src + 1]
    if border:  # the gate covered the frame's right edge: mirror the left edge back
        a[y0:y1, W - 12:] = a[y0:y1, :12][:, ::-1]
    out = Image.fromarray(a, 'RGBA')
    if name == 'howto_5_L':  # the paint-out clips the sparkle's right arm: put the clean cut back
        out.alpha_composite(SPARKLE[0], (570, 76))
    if name == 'howto_5_P':
        # The portrait sparkle overlapped the gate; reuse the landscape one (on clean background).
        out.alpha_composite(SPARKLE[0].resize((78, 78), Image.LANCZOS), (518 - 39, 163 - 39))
    own = os.path.join(ROOT, 'art', 'own')
    h = (y1 - y0) * 0.9
    k = h / (2 * 470)  # portal art: ring half-height 470 px
    cy = (y0 + y1) / 2
    def put(fn, sx, sy):
        piece = Image.open(os.path.join(own, fn)).convert('RGBA')
        piece = piece.resize((max(1, round(piece.width * sx)), max(1, round(piece.height * sy))), Image.LANCZOS)
        out.alpha_composite(piece, (round(pcx - piece.width / 2), round(cy - piece.height / 2)))
    put('portal_halo.png', k, k)
    put('portal_core.png', k, k)
    r = (470 * 0.96) / 256 * k
    put('portal_swirl.png', r * 128 / 470, r)
    put('portal_ring.png', k, k)
    put('fx_spark.png', k * 1.4, k * 1.4)
    return out


def main():
    os.makedirs(os.path.join(OUT, 'boot'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'bg'), exist_ok=True)
    for f in os.listdir(OUT):
        if re.match(r'atlas-\d+\.png$', f): os.remove(os.path.join(OUT, f))
    images = {}      # (sheet, box, scale) -> Image   (aliases share one image)
    names = {}       # frame name -> key
    for sheet, items in parse_manifest().items():
        src = Image.open(os.path.join(ART, sheet)).convert('RGBA')
        for name, (x, y, w, h) in items:
            if name not in SCALE:
                raise SystemExit(f'{name} is in the manifest but not in SCALE_V2')
            s = SCALE[name]
            key = (sheet, x, y, w, h, s)
            if key not in images:
                im = src.crop((x, y, x + w, y + h))
                if s != 1:
                    im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
                if name == 'howto_5_L' and not SPARKLE:
                    SPARKLE.append(cut_sparkle(im))
                if name in HOWTO_GATE:
                    if name == 'howto_5_P' and not SPARKLE:
                        raise SystemExit('howto_5_L must be built before howto_5_P')
                    im = patch_howto_gate(name, im)
                images[key] = im
            if name == 'logo':
                images[key].save(os.path.join(OUT, 'logo.png'), optimize=True)
            if name in BOOT:
                images[key].save(os.path.join(OUT, 'boot', f'{name}.png'), optimize=True)
            if name not in EXCLUDE:
                names[name] = key
    # 1.0.3: our own neon art (tools/draw_own_art.py) — blockers, portal, explosion pieces.
    own = os.path.join(ROOT, 'art', 'own')
    for fn in sorted(os.listdir(own)):
        if fn.endswith('.png'):
            key = ('own', fn)
            images[key] = Image.open(os.path.join(own, fn)).convert('RGBA')
            names[fn[:-4]] = key
    # Pack each unique image once, largest first.
    PAD, SIZE = 3, 2048
    uniq = sorted({k for k in names.values()}, key=lambda k: -(images[k].size[0] * images[k].size[1]))
    pages, place = [], {}
    for k in uniq:
        w, h = images[k].size
        for pi, bin_ in enumerate(pages):
            p = bin_.insert(w + PAD * 2, h + PAD * 2)
            if p: place[k] = (pi, p[0] + PAD, p[1] + PAD); break
        else:
            bin_ = MaxRects(SIZE, SIZE); pages.append(bin_)
            p = bin_.insert(w + PAD * 2, h + PAD * 2)
            if not p: raise SystemExit(f'{k} does not fit in {SIZE}px')
            place[k] = (len(pages) - 1, p[0] + PAD, p[1] + PAD)
    # Re-pack the last page into the smallest power-of-two page that holds it.
    last = [k for k in uniq if place[k][0] == len(pages) - 1]
    for pw, ph in ((512, 512), (1024, 512), (1024, 1024), (2048, 1024)):
        b, trial = MaxRects(pw, ph), {}
        for k in last:
            w, h = images[k].size
            p = b.insert(w + PAD * 2, h + PAD * 2)
            if not p: break
            trial[k] = (len(pages) - 1, p[0] + PAD, p[1] + PAD)
        else:
            place.update(trial)
            break
    textures = []
    for pi in range(len(pages)):
        keys = [k for k in uniq if place[k][0] == pi]
        pw = max(place[k][1] + images[k].size[0] + PAD for k in keys)
        ph = max(place[k][2] + images[k].size[1] + PAD for k in keys)
        pw, ph = 1 << (pw - 1).bit_length(), 1 << (ph - 1).bit_length()
        img = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
        for k in keys:
            img.paste(images[k], place[k][1:])
        fn = f'atlas-{pi}.png'
        img.save(os.path.join(OUT, fn), optimize=True)
        frames = []
        for name, k in sorted(names.items()):
            if place[k][0] != pi: continue
            w, h = images[k].size
            _, x, y = place[k]
            frames.append({'filename': name, 'rotated': False, 'trimmed': False, 'frame': {'x': x, 'y': y, 'w': w, 'h': h},
                           'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h}})
        textures.append({'image': fn, 'format': 'RGBA8888', 'size': {'w': pw, 'h': ph}, 'scale': 1, 'frames': frames})
        print(f'{fn}: {pw}x{ph}, {len(frames)} frames, {os.path.getsize(os.path.join(OUT, fn)) // 1024} KB')
    # Body (alpha > 200) box of every frame, so UI code sizes panels by their solid body; 1.0.4: was
    # alpha > 60, which counted the soft outer glow and drew every panel, button and pill ~5-10 % small.
    solid = {}
    for name, k in sorted(names.items()):
        a = images[k].split()[3].point(lambda v: 255 if v > 200 else 0)
        bb = a.getbbox() or (0, 0) + images[k].size
        solid[name] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]
    json.dump(solid, open(os.path.join(ROOT, 'src', 'render', 'solid.json'), 'w'), separators=(',', ':'))
    json.dump({'textures': textures, 'meta': {'app': 'zigzag-pilot build_assets.py', 'version': 'art-v2'}},
              open(os.path.join(OUT, 'atlas.json'), 'w'), separators=(',', ':'))
    # Backgrounds: the flat menu pictures from the pack; the playfield uses our own space art (1.0.5).
    import shutil
    for o in ('landscape', 'portrait'):
        Image.open(os.path.join(ART, f'07-background-{o}.png')).convert('RGB').save(os.path.join(OUT, f'bg-{o}.jpg'), quality=86, optimize=True)
    own_bg = os.path.join(ROOT, 'art', 'own', 'bg')
    for fn in os.listdir(os.path.join(OUT, 'bg')):  # drop layers from older builds
        os.remove(os.path.join(OUT, 'bg', fn))
    for fn in sorted(os.listdir(own_bg)):
        shutil.copyfile(os.path.join(own_bg, fn), os.path.join(OUT, 'bg', fn))
    print(f'{len(names)} frame names ({len(uniq)} images), excluded {len(EXCLUDE)}')


main()
