"""Cut the approved ChatGPT art into game textures in public/art/.

usage: python3 tools/prep_art.py <unzipped glossy art pack folder>

Every sprite is cropped to its visible pixels and resized to a sensible game size.
Bubble-like sprites are cropped to their circle so the texture width = the bubble diameter.
Also flags any PNG whose corners are not transparent (a painted checkerboard or box).
"""
import sys, os, json
from PIL import Image

src = sys.argv[1]
out = os.path.join(os.path.dirname(__file__), "..", "public", "art")
os.makedirs(out, exist_ok=True)

# key -> (file in pack, mode, size)
#   circle: square crop to the content box, resized to size x size
#   fit:    crop to content box, fit inside size (w, h)
JOBS = {
    "b0": ("sprites/bubbles/b1-red.png", "circle", 128),
    "b1": ("sprites/bubbles/b1-green.png", "circle", 128),
    "b2": ("sprites/bubbles/b1-blue.png", "circle", 128),
    "b3": ("sprites/bubbles/b1-yellow.png", "circle", 128),
    "b4": ("sprites/bubbles/b1-purple.png", "circle", 128),
    "stone": ("sprites/bubbles/b2-stone.png", "circle", 128),
    "ice": ("sprites/bubbles/b3-ice-block.png", "circle", 134),
    "trapped": ("sprites/characters/puffling-trapped.png", "circle", 134),
    "puffFly": ("sprites/characters/b6-puffling-flying.png", "fit", (200, 200)),
    "puffling": ("sprites/characters/b5-puffling.png", "fit", (200, 200)),
    "mama": ("sprites/characters/b7-mama.png", "fit", (300, 380)),
    "mamaHappy": ("sprites/characters/b8-mama-cheer.png", "fit", (300, 380)),
    "mamaSad": ("sprites/characters/b9-mama-sad.png", "fit", (300, 380)),
    "launcher": ("sprites/bubbles/b10-launcher.png", "fit", (300, 300)),
    "shard": ("sprites/effects/ice-shard-02.png", "fit", (64, 64)),
    "shard2": ("sprites/effects/ice-shard-05.png", "fit", (64, 64)),
    "coin": ("sprites/ui/coin.png", "fit", (128, 128)),
    "star": ("sprites/ui/star-filled.png", "fit", (128, 128)),
    "starEmpty": ("sprites/ui/star-empty.png", "fit", (128, 128)),
    "pillGreen": ("sprites/ui/button-green.png", "fit", (420, 160)),
    "pillBlue": ("sprites/ui/button-blue.png", "fit", (420, 160)),
    "pillGrey": ("sprites/ui/button-disabled.png", "fit", (420, 160)),
    "roundBlue": ("sprites/ui/round-blue.png", "fit", (192, 192)),
    "roundGrey": ("sprites/ui/round-disabled.png", "fit", (192, 192)),
    "icPause": ("sprites/ui/button-pause.png", "fit", (160, 160)),
    "icPlay": ("sprites/ui/button-play.png", "fit", (160, 160)),
    "icRestart": ("sprites/ui/button-restart.png", "fit", (160, 160)),
    "icHome": ("sprites/ui/button-home.png", "fit", (160, 160)),
    "icList": ("sprites/ui/button-level-select.png", "fit", (160, 160)),
    "icSoundOn": ("sprites/ui/button-sound-on.png", "fit", (160, 160)),
    "icSoundOff": ("sprites/ui/button-sound-off.png", "fit", (160, 160)),
    "icHint": ("sprites/ui/button-hint.png", "fit", (160, 160)),
    "icSwap": ("sprites/ui/button-swap.png", "fit", (160, 160)),
    "icClose": ("sprites/ui/button-close.png", "fit", (160, 160)),
    "icLock": ("sprites/ui/button-lock.png", "fit", (160, 160)),
    "icNext": ("sprites/ui/button-next.png", "fit", (160, 160)),
}


def content_box(im):
    a = im.split()[-1].point(lambda v: 255 if v > 8 else 0)
    return a.getbbox()


def corners_clear(im):
    w, h = im.size
    a = im.split()[-1]
    return all(a.getpixel(p) < 16 for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)])


report = {}
for key, (rel, mode, size) in JOBS.items():
    im = Image.open(os.path.join(src, rel)).convert("RGBA")
    if not corners_clear(im):
        print(f"WARNING {rel}: corners are not transparent (painted background?)")
    box = content_box(im)
    im = im.crop(box)
    if mode == "circle":
        side = max(im.size)
        sq = Image.new("RGBA", (side, side))
        sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        im = sq.resize((size, size), Image.LANCZOS)
    else:
        mw, mh = size
        s = min(mw / im.width, mh / im.height, 1.0)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    path = os.path.join(out, f"{key}.png")
    im.save(path, optimize=True)
    report[key] = {"file": f"art/{key}.png", "size": im.size, "kb": round(os.path.getsize(path) / 1024)}

total = sum(r["kb"] for r in report.values())
print(json.dumps({k: (v["size"], v["kb"]) for k, v in report.items()}))
print(f"{len(report)} textures, {total} KB")
