"""
Imports the owner's v3 asset set (art/assets-v3, 7 Dec 2026) into the game:
- UI: SVG masters (buttons, panels, meters, badges, icons, logo) → src/assets/ui/<folder>/
- Painted tanks and portraits: PNG, scaled down → src/assets/ui/tanks/
- The 2D effect art (explosion, muzzle flash, trajectory dot) is NOT imported: the world is all
  3D voxels (owner rule), so effects are built from cubes in src/render/effects.ts.
Run: python3 tools/import-ui-v3.py   (commit the script; never hand-edit the outputs)
"""
import os, shutil, glob
from PIL import Image

SRC = "art/assets-v3"
UI = "src/assets/ui"

shutil.rmtree(UI, ignore_errors=True)
for folder in ["buttons", "panels", "meters", "badges", "icons"]:
    os.makedirs(f"{UI}/{folder}", exist_ok=True)
    for f in glob.glob(f"{SRC}/{folder}/*.svg"):
        shutil.copy(f, f"{UI}/{folder}/")
os.makedirs(f"{UI}/branding", exist_ok=True)
shutil.copy(f"{SRC}/branding/logo.svg", f"{UI}/branding/")

def png(src, dst, size):
    im = Image.open(src).convert("RGBA")
    bbox = im.getchannel("A").getbbox()
    im = im.crop(bbox)
    im.thumbnail((size, size), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, optimize=True)

png(f"{SRC}/tanks/player_green_front.png", f"{UI}/tanks/player_green_front.png", 480)
png(f"{SRC}/tanks/enemy_red_front.png", f"{UI}/tanks/enemy_red_front.png", 480)
png(f"{SRC}/icons/player_tank_portrait.png", f"{UI}/tanks/player_tank_portrait.png", 200)
png(f"{SRC}/icons/enemy_tank_portrait.png", f"{UI}/tanks/enemy_tank_portrait.png", 200)

n = sum(len(fs) for _, _, fs in os.walk(UI))
print("imported", n, "files")

# Health cards: a thicker track (as in the HUD design, the % sits inside a fat bar).
for side in ("player", "enemy"):
    p = f"{UI}/panels/health_card_{side}.svg"
    t = open(p).read().replace('<rect x="88" y="47" width="177" height="25" rx="11"', '<rect x="98" y="43" width="167" height="32" rx="14"')
    open(p, "w").write(t)
