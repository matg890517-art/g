# Prepares the ChatGPT art for the game: trims empty space, shrinks to about 3x game size,
# writes public/art/*.png and public/art/art.json (sizes + feet anchors). Originals stay in art/src/.
#   python3 tools/art.py
import json, os
from PIL import Image
SRC, OUT = "art/src", "public/art"
os.makedirs(OUT, exist_ok=True)
# name: (mode, target)  mode "h" = trimmed height in px, "w" = trimmed width, "scale" = factor on trimmed
SPEC = {
  "pip-idle": ("scale", 0.25), "pip-run": ("scale", 0.25), "pip-jump": ("scale", 0.25),
  "rumble-idle": ("scale", 0.25), "rumble-run": ("scale", 0.25), "rumble-jump": ("scale", 0.25), "rumble-kick": ("scale", 0.25),
  "watchman-walk": ("scale", 0.25), "watchman-look": ("scale", 0.25), "watchman-asleep": ("scale", 0.25),
  "crate": ("w", 96), "crate-big": ("w", 192), "star": ("w", 64),
  # walls, background, gate, cracked wall, lift, buttons and exit are painted in code (src/render/paint.ts)
}
meta = {}
for name, (mode, t) in SPEC.items():
    im = Image.open(f"{SRC}/{name}.png").convert("RGBA")
    bb = im.getchannel("A").getbbox()
    pad = 2
    bb = (max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad))
    im = im.crop(bb)
    f = t if mode == "scale" else (t / im.height if mode == "h" else t / im.width)
    size = (max(1, round(im.width * f)), max(1, round(im.height * f)))
    im = im.resize(size, Image.LANCZOS)
    im.save(f"{OUT}/{name}.png", optimize=True)
    meta[name] = {"w": size[0], "h": size[1]}
im = Image.open("art/cover-src.png").convert("RGB")
im.save("art/cover.png", optimize=True)
json.dump(meta, open(f"{OUT}/art.json", "w"), indent=1)
tot = sum(os.path.getsize(f"{OUT}/{n}") for n in os.listdir(OUT))
print(json.dumps(meta)); print(f"public/art: {len(os.listdir(OUT))} files, {tot/1024:.0f} KB; cover {os.path.getsize('art/cover.png')/1024:.0f} KB")
