"""
Map UI pack and art fixes of 9 Dec 2026 (owner's ChatGPT images + "tumble_tanks_textless_map_assets").

Sources are kept in art/sources/2026-12-09/ (not shipped). This writes runtime images into public/assets/
and their sizes into src/data/art-sizes-extra.json, which overrides src/data/art-sizes.json.
Run it AFTER tools/prep_assets.py (that one rewrites the kit images, including the keys replaced here).

    python tools/prep_map_assets.py
"""
import json
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "art", "sources", "2026-12-09")
OUT = os.path.join(ROOT, "public", "assets")
SIZES_OUT = os.path.join(ROOT, "src", "data", "art-sizes-extra.json")

sizes: dict[str, list[int]] = {}


def load(name: str) -> Image.Image:
    return Image.open(os.path.join(SRC, name)).convert("RGBA")


def trim(im: Image.Image, pad: int = 2) -> Image.Image:
    bbox = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if not bbox:
        return im
    x0, y0, x1, y1 = bbox
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit(im: Image.Image, max_w: int, max_h: int | None = None) -> Image.Image:
    k = min(1.0, max_w / im.width, (max_h or 10**9) / im.height)
    if k < 1:
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    return im


def save(key: str, im: Image.Image, jpg: bool = False) -> None:
    path = os.path.join(OUT, key + (".jpg" if jpg else ".png"))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if jpg:
        im.convert("RGB").save(path, quality=85, optimize=True, progressive=True)
    else:
        im.save(path, optimize=True)
    sizes[key] = [im.width, im.height]


# ── tanks: four new turrets without the side socket (green Rookie, blue Bastion, orange Sapper, purple Skyhook)
sheet = load("turrets.webp")
h = sheet.width // 2
for i, tank in enumerate(["rookie", "bastion", "sapper", "skyhook"]):
    q = sheet.crop(((i % 2) * h, (i // 2) * h, (i % 2 + 1) * h, (i // 2 + 1) * h))
    save(f"tanks/{tank}/turret", fit(trim(q), 240))

# ── battle: muzzle flash (the kit's had a grey pipe end drawn on its left)
save("battle/muzzle_flash", fit(trim(load("muzzle_flash.webp")), 160))

# ── shared UI icons (map, garage, HUD, popups)
save("ui/star_filled", fit(trim(load("star_filled.webp")), 128))
save("ui/star_empty", fit(trim(load("star_empty.webp")), 128))
save("ui/padlock", fit(trim(load("padlock.webp")), 128))
save("ui/skull_boss_badge", fit(trim(load("skull.png")), 160))
P = lambda n: load(os.path.join("pack", n + ".png"))  # noqa: E731
save("ui/coin", fit(trim(P("coin")), 96))
save("ui/arrow_left_badge", fit(trim(P("arrow_left")), 96))
save("ui/arrow_right_badge", fit(trim(P("arrow_right")), 96))
save("ui/pause_badge", fit(trim(P("pause")), 96))
on = fit(trim(P("sound_on")), 96)
save("ui/sound_on_badge", on)
# sound off: the same button greyed, with a red slash
off = on.copy()
grey = off.convert("LA").convert("RGBA")
grey.putalpha(off.getchannel("A"))
off = Image.blend(off, grey, 0.75)
d = ImageDraw.Draw(off)
w, hh = off.size
d.line([(w * 0.24, hh * 0.76), (w * 0.76, hh * 0.24)], fill=(10, 22, 44, 255), width=round(w * 0.16))
d.line([(w * 0.24, hh * 0.76), (w * 0.76, hh * 0.24)], fill=(226, 58, 46, 255), width=round(w * 0.09))
save("ui/sound_off_badge", off)

# ── journey map
save("map/logo", fit(trim(load("logo.webp")), 900))
for n in ["cleared_green", "current_orange", "locked_grey", "plain_grey", "boss_node_grey"]:
    save(f"map/node_{n.split('_')[0]}", fit(trim(P(n)), 128, 150))
save("map/plus", fit(trim(P("plus")), 64))
save("map/coin_counter", fit(trim(P("coin_counter_blank")), 400))
save("map/star_counter", fit(trim(P("star_counter_blank")), 400))
bar = P("world_title_bar_blank")
save("map/title_bar", fit(trim(bar.crop((0, 80, bar.width, bar.height))), 400))

# world panoramas: three framed pictures stacked on a white sheet; cut inside each frame
worlds = Image.open(os.path.join(SRC, "worlds.webp")).convert("RGB")
W, H = worlds.size
gray = worlds.convert("L")
rows = [sum(1 for x in range(0, W, 8) if gray.getpixel((x, y)) < 235) > W // 16 for y in range(H)]
bands = []
y = 0
while y < H:
    if rows[y]:
        y0 = y
        while y < H and rows[y]:
            y += 1
        if bands and y0 - bands[-1][1] < 12:  # a bright snow row is not a gap between pictures
            bands[-1] = (bands[-1][0], y)
        elif y - y0 > 60:
            bands.append((y0, y))
    y += 1
assert len(bands) == 3, bands
for (y0, y1), name in zip(bands, ["green", "desert", "snow"]):
    mid = (y0 + y1) // 2
    cols = [x for x in range(W) if gray.getpixel((x, mid)) < 235]
    inset = 14
    pic = worlds.crop((cols[0] + inset, y0 + inset, cols[-1] - inset, y1 - inset))
    save(f"map/world_{name}", pic, jpg=True)

with open(SIZES_OUT, "w") as f:
    json.dump(dict(sorted(sizes.items())), f, indent=1)
    f.write("\n")
print(f"wrote {len(sizes)} images; sizes in {os.path.relpath(SIZES_OUT, ROOT)}")
