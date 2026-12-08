"""Compose public/cover.png (1280x720): garden background, wordmark, a board drawn like the game draws it, mascot.

The board is rendered here the way BoardView draws it (SVG tray rasterised with rsvg-convert at the board's size,
warm bed, tiles with the same variant choice, start block, mascot as the head, a few flowers), so the cover needs
no painted board picture or mascot picture (the old home_board.png had the cut-off tray; it is in art/archive/).
Shows level 7 after the first 5 moves of its solution. Needs rsvg-convert. Run: python3 tools/make-cover.py"""
import json, re, subprocess, tempfile, random
from PIL import Image

A = 'src/assets/'
W, H = 1280, 720
PITCH = 114.8                                         # BoardView DESIGN_PITCH
GRID = {'l': 80, 'r': 94, 't': 52, 'b': 79}           # BoardView TRAY_GRID
VAR = {'wall': ['wall_block'] + [f'wall_block_{i}' for i in range(1, 7)],
       'body': ['body_block'] + [f'body_block_{i}' for i in range(1, 7)],
       'floor': ['floor_tile'] + [f'floor_tile_{i}' for i in range(1, 6)]}
DIRS = {'U': (-1, 0), 'D': (1, 0), 'L': (0, -1), 'R': (0, 1)}


def svg_part(key, k):
    """one head part (src/assets/bug, 200 units = 1 cell, drawn at 2x) at k px per unit; returns image and its (0,0) pixel"""
    path = f'{A}bug/{key}.svg'
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', open(path).read()).group(1).split()]
    w, h = max(1, round(vb[2] * k)), max(1, round(vb[3] * k))
    with tempfile.NamedTemporaryFile(suffix='.png') as f:
        subprocess.run(['rsvg-convert', '-w', str(w), '-h', str(h), path, '-o', f.name], check=True)
        im = Image.open(f.name).convert('RGBA')
    return im, (-vb[0] * k, -vb[1] * k)


def head_on(img, cx, cy, cell, happy=False):
    """BugHead's normal (or happy) face, as the game draws it, centred on (cx, cy) for a cell of `cell` px"""
    k = cell / 188   # BugHead HEAD_UNITS
    eye, mouth = ('bug_eye_happy', 'bug_mouth_big') if happy else ('bug_eye_open', 'bug_mouth_smile')
    for key, x, y, flip in (('bug_antenna', -28, -72, False), ('bug_antenna', 28, -72, True), ('bug_head', 0, 0, False),
                            (eye, -34, -8, False), (eye, 34, -8, True), (mouth, 0, 34, False)):
        im, (ox, oy) = svg_part(key, k)
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT); ox = im.width - ox
        img.alpha_composite(im, (round(cx + x * k - ox), round(cy + y * k - oy)))


def level(id_):
    src = open('src/rules/levels-base.ts').read()
    m = re.search(r'id: %d,\s*pack: \d+,\s*rows: (\[[^\]]*\]),\s*shortest: \d+,\s*solution: (\[[^\]]*\])' % id_, src)
    return json.loads(m.group(1)), json.loads(m.group(2))


def tile(key, size):
    return Image.open(f'{A}board/{key}.png').convert('RGBA').resize((size, size), Image.LANCZOS)


def board_image(rows, moves, cell):
    h, w = len(rows), len(rows[0])
    s = cell / PITCH
    tw, th = round((w * PITCH + GRID['l'] + GRID['r']) * s), round((h * PITCH + GRID['t'] + GRID['b']) * s)
    with tempfile.NamedTemporaryFile(suffix='.png') as f:
        subprocess.run(['rsvg-convert', '-w', str(tw), '-h', str(th), '--keep-aspect-ratio',
                        f'{A}board/tray.svg', '-o', f.name], check=True)
        tray = Image.open(f.name).convert('RGBA').resize((tw, th), Image.LANCZOS)
    img = Image.new('RGBA', (tw, th + cell), (0, 0, 0, 0))   # room above for the antennae
    top = cell
    img.alpha_composite(tray, (0, top))
    ox, oy = round(GRID['l'] * s), top + round(GRID['t'] * s)
    m = round(cell * 6 / 160)
    img.alpha_composite(Image.new('RGBA', (w * cell - 2 * m, h * cell - 2 * m), (210, 168, 141, 255)), (ox + m, oy + m))
    # play the moves
    start = next((r, c) for r in range(h) for c in range(w) if rows[r][c] == 'S')
    filled = {start}; head = start
    for d in moves:
        dr, dc = DIRS[d]
        while True:
            n = (head[0] + dr, head[1] + dc)
            if not (0 <= n[0] < h and 0 <= n[1] < w) or rows[n[0]][n[1]] == '#' or n in filled:
                break
            filled.add(n); head = n
    for r in range(h):
        for c in range(w):
            v = lambda k: VAR[k][((r * 7 + c * 13 + r * c) & 0xffffffff) % len(VAR[k])]
            key = (v('wall') if rows[r][c] == '#' else 'current_block' if (r, c) == head else
                   'start_block' if (r, c) == start else v('body') if (r, c) in filled else v('floor'))
            img.alpha_composite(tile(key, cell), (ox + c * cell, oy + r * cell))
    # a few flowers on the trail
    rnd = random.Random(7)
    for (r, c) in sorted(filled - {head, start})[::2]:
        fl = Image.open(f'{A}fx/fx_flower_{rnd.choice(["pink", "lilac", "white", "yellow", "sky"])}.png').convert('RGBA')
        sz = round(cell * rnd.uniform(0.42, 0.55)); fl = fl.resize((sz, sz), Image.LANCZOS).rotate(rnd.uniform(-40, 40), expand=True)
        img.alpha_composite(fl, (ox + c * cell + cell // 2 - fl.width // 2 + rnd.randint(-8, 8), oy + r * cell + cell // 2 - fl.height // 2 + rnd.randint(-8, 8)))
    # the head: BugHead's face on the green head tile (already painted above)
    head_on(img, ox + head[1] * cell + cell / 2, oy + head[0] * cell + cell / 2, cell)
    return img


bg = Image.open(A + 'bg/garden_landscape_1920x1080.jpg').convert('RGBA').resize((W, H), Image.LANCZOS)
def place(im, cx, cy, width):
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    bg.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))

rows, sol = level(7)
place(board_image(rows, sol[:5], 120), 430, 418, 570)
big = Image.new('RGBA', (420, 520), (0, 0, 0, 0))   # the bug on its block, happy, as on Level Complete
big.alpha_composite(tile('current_block', 400), (10, 110))
head_on(big, 210, 310, 400, happy=True)
place(big, 1010, 470, 316)
place(Image.open(A + 'ui/wordmark_stretchbug.png').convert('RGBA'), 640, 96, 740)
bg.convert('RGB').save('public/cover.png', optimize=True)
print('public/cover.png', bg.size)
