"""Builds public/cover.jpg (1200x1200) for the DareHop store page from the game's own art.

DareHop shows the cover as a square tile on the portal and full-bleed behind the player
(cropped to 16:9 in landscape), so everything that matters sits in the middle band,
y 262..938. Run: python3 tools/make_cover.py
"""
import json
import os
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = os.path.join(os.path.dirname(__file__), '..')
A = os.path.join(ROOT, 'public', 'assets')
S = 1200

atlas = json.load(open(os.path.join(A, 'atlas.json')))
frames = {f['filename']: (t['image'], f['frame']) for t in atlas['textures'] for f in t['frames']}
sheets = {}


def sprite(name, w=None, rot=0):
    img, f = frames[name]
    if img not in sheets:
        sheets[img] = Image.open(os.path.join(A, img)).convert('RGBA')
    im = sheets[img].crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))
    if w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    if rot:
        im = im.rotate(rot, resample=Image.BICUBIC, expand=True)
    return im


def put(canvas, im, cx, cy):
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def glow_line(canvas, pts, color, width, blur):
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.line(pts, fill=color + (255,), width=width * 3, joint='curve')
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    canvas.alpha_composite(layer)
    core = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(core)
    d.line(pts, fill=color + (255,), width=width, joint='curve')
    d.line(pts, fill=(235, 255, 255, 255), width=max(2, width // 3), joint='curve')
    canvas.alpha_composite(core)


# Background: the game's own space backdrop, cropped square, a little darker so the art pops.
bg = Image.open(os.path.join(A, 'bg-landscape.jpg')).convert('RGBA')
bg = bg.resize((round(bg.width * S / bg.height), S), Image.LANCZOS)
x0 = 330
canvas = bg.crop((x0, 0, x0 + S, S))
canvas = ImageEnhance.Brightness(canvas).enhance(0.85)

# Neon floor and ceiling with spikes, like the corridor in play.
for y, spike, dy in ((205, 'spike_neon_down', 34), (1000, 'spike_neon_up', -34)):
    glow_line(canvas, [(0, y), (S, y)], (190, 70, 255), 6, 10)
    sp = sprite(spike, 74)
    for i in range(9):
        put(canvas, sp, 60 + i * 135, y + dy)

# The zigzag trail climbing into the ship.
step = 125
pts, x, up = [], -60, True
y = 860
while x < 760:
    pts.append((x, y))
    x += step
    y += -step if up else step
    up = not up
pts.append((x, y))
end = pts[-1]
glow_line(canvas, pts, (40, 220, 255), 14, 16)

# Coins along the way, a ring ahead, the ship on top.
coin = sprite('coin_big', 96)
for cx, cy in ((pts[2][0], pts[2][1] - 95), (pts[4][0], pts[4][1] - 95)):
    put(canvas, coin, cx, cy)
put(canvas, sprite('fx_flare', 460), 1050, 600)
put(canvas, sprite('ring_boost', 210), 1050, 600)
flare = sprite('fx_flare', 300)
put(canvas, flare, end[0] - 20, end[1] + 20)
put(canvas, sprite('comet_hold', 270), end[0] + 35, end[1] - 35)

# Logo across the top of the middle band.
logo = Image.open(os.path.join(A, 'logo.png')).convert('RGBA')
logo = logo.resize((860, round(logo.height * 860 / logo.width)), Image.LANCZOS)
shadow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
shadow.alpha_composite(logo, ((S - logo.width) // 2, 268))
alpha = shadow.split()[3].filter(ImageFilter.GaussianBlur(18))
canvas.alpha_composite(Image.merge('RGBA', (Image.new('L', (S, S), 10),) * 3 + (alpha.point(lambda v: v * 0.8),)))
canvas.alpha_composite(logo, ((S - logo.width) // 2, 262))

out = os.path.join(ROOT, 'public', 'cover.jpg')
canvas.convert('RGB').save(out, quality=90, optimize=True, progressive=True)
print(out, os.path.getsize(out), 'bytes')
