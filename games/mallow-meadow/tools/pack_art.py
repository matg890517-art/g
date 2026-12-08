"""Packs the Mallow Meadow asset pack into a few texture atlases for the game.

Run:  python3 -I tools/pack_art.py <asset-pack-dir> <added-art-dir> public/assets
  <asset-pack-dir>  the unzipped mallow-meadow-assets-v1 folder (the one with manifest.json)
  <added-art-dir>   rasters drawn for this build (tools/draw_missing_art.py)

Nothing is redrawn: every frame is a provided raster, only rescaled and packed.
Atlases (Phaser multiatlas JSON + lossy WebP pages with alpha):
  cells  board pieces, blockers, shimmer and per-cell effects, 0.5x (128 px cell, the pack's design cell)
  fx     board-wide and screen effects, 0.5x
  ui     buttons, panels, map nodes, booster slots, stars, coin, logo-free UI, 1.0x
Backgrounds and the logo are copied as single images.
"""
import json
import os
import shutil
import sys

from PIL import Image

SRC, ADDED, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
PAGE = 2048
PAD = 2  # transparent gap between frames (plus 1 px edge extrusion inside it)

man = json.load(open(os.path.join(SRC, "manifest.json")))
frames = man["frames"]

CELL_FX = ("fx-select", "fx-invalid-swap", "fx-match-clear", "fx-special-create", "fx-rainbow-target",
           "fx-refill-trail", "fx-cascade", "fx-blocker-destroy", "fx-collect")
UI_FX = ("fx-goal-update", "fx-move-update", "fx-goal-check", "fx-star-earned")


def group_of(f):
    c, n = f["category"], f["name"]
    if c in ("logo", "background"):
        return None
    if c in ("candy", "candy-shimmer", "special", "blocker"):
        return ("cells", 0.5)
    if c == "board":
        # board-cell-a/b live with the pieces; the backing 9-slice stays 1:1 in the UI atlas.
        return ("cells", 1.0) if n.startswith("board-cell") else ("ui", 1.0)
    if c in ("ui", "booster", "map"):
        return ("ui", 1.0)
    if c == "fx-particle":
        return ("ui", 0.5)
    if c == "fx":
        if n.startswith(UI_FX):
            return ("ui", 1.0) if not n.startswith("fx-star-earned") else ("ui", 1.0)
        if n.startswith(CELL_FX):
            return ("cells", 0.5)
        return ("fx", 0.5)
    raise SystemExit(f"unknown category {c} for {n}")


groups = {}
for f in frames:
    g = group_of(f)
    if g is None:
        continue
    img = Image.open(os.path.join(SRC, f["file"])).convert("RGBA")
    assert img.size == (f["w"], f["h"]), f["name"]
    name, scale = g
    if scale != 1.0:
        img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    groups.setdefault(name, []).append((f["name"], img, f.get("slice9"), scale))

# Rasters drawn for this build (listed in the README).
for fn in sorted(os.listdir(ADDED)):
    if fn.endswith(".png"):
        groups["ui"].append((fn[:-4], Image.open(os.path.join(ADDED, fn)).convert("RGBA"), None, 1.0))


def pack(items):
    """Shelf packer: tallest first, rows left to right, new page when full."""
    items = sorted(items, key=lambda t: (-t[1].height, -t[1].width))
    pages, cur, x, y, row_h = [], [], PAD, PAD, 0
    for it in items:
        w, h = it[1].width, it[1].height
        if w + 2 * PAD > PAGE or h + 2 * PAD > PAGE:
            raise SystemExit(f"{it[0]} too large")
        if x + w + PAD > PAGE:
            x, y, row_h = PAD, y + row_h + PAD, 0
        if y + h + PAD > PAGE:
            pages.append(cur)
            cur, x, y, row_h = [], PAD, PAD, 0
        cur.append((it, x, y))
        x += w + PAD
        row_h = max(row_h, h)
    if cur:
        pages.append(cur)
    return pages


def extrude(page, img, x, y):
    """Copies the frame's outer pixel ring 1 px outward so filtering never samples a neighbour."""
    w, h = img.size
    page.paste(img.crop((0, 0, w, 1)), (x, y - 1))
    page.paste(img.crop((0, h - 1, w, h)), (x, y + h))
    page.paste(img.crop((0, 0, 1, h)), (x - 1, y))
    page.paste(img.crop((w - 1, 0, w, h)), (x + w, y))
    page.paste(img, (x, y))


os.makedirs(OUT, exist_ok=True)
summary = {}
for gname, items in groups.items():
    pages = pack(items)
    textures = []
    for i, page_items in enumerate(pages):
        ph = max(y + it[1].height for it, x, y in page_items) + PAD
        ph = 1 << (ph - 1).bit_length()  # power of two height
        page = Image.new("RGBA", (PAGE, min(PAGE, ph)), (0, 0, 0, 0))
        fr = []
        for (name, img, s9, scale), x, y in page_items:
            extrude(page, img, x, y)
            fr.append({"filename": name, "rotated": False, "trimmed": False,
                       "sourceSize": {"w": img.width, "h": img.height},
                       "spriteSourceSize": {"x": 0, "y": 0, "w": img.width, "h": img.height},
                       "frame": {"x": x, "y": y, "w": img.width, "h": img.height}})
        fn = f"{gname}-{i}.webp"
        page.save(os.path.join(OUT, fn), "WEBP", quality=90, alpha_quality=100, method=6)
        textures.append({"image": fn, "format": "RGBA8888", "size": {"w": page.width, "h": page.height}, "scale": 1, "frames": fr})
    json.dump({"textures": textures, "meta": {"app": "tools/pack_art.py", "version": "1"}},
              open(os.path.join(OUT, f"{gname}.json"), "w"), separators=(",", ":"))
    summary[gname] = (len(items), len(pages))

for f in frames:
    if f["category"] in ("logo", "background"):
        dst = os.path.join(OUT, os.path.basename(f["file"]))
        if f["category"] == "logo":
            Image.open(os.path.join(SRC, f["file"])).save(dst[:-4] + ".webp", "WEBP", quality=92, alpha_quality=100, method=6)
        else:
            shutil.copyfile(os.path.join(SRC, f["file"]), dst)

# Small runtime data: animation sequences and the map layout, straight from the manifest.
json.dump({"sequences": man["sequences"], "map_layout": man["map_layout"],
           "slice9": {f["name"]: f["slice9"] for f in frames if f.get("slice9")},
           "origin": {f["name"]: f["origin"] for f in frames if f["origin"] != [0.5, 0.5]}},
          open(os.path.join(OUT, "art-data.json"), "w"), separators=(",", ":"))
print(summary)

# Store cover: made by tools/make_cover.py (square 1200 x 1200 cover.jpg), not here.
