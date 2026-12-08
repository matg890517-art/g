#!/usr/bin/env python3
"""
Art pipeline: the ChatGPT production kit → public/assets/ at the size the game draws it.

  python3 tools/prep_assets.py <path to tumble_tanks_production_assets>

- Resizes every runtime PNG to the kit's suggested maximum render size (half the delivered pixels),
  or the sizes below, and strips near-invisible matte pixels.
- Fixes found in review (7 Dec 2026):
  * tanks/lobber/barrel: a stray red line under the barrel is cleared.
  * icons/thick_armor was the same blue shield as icons/force_shield: recoloured to gold here.
    (Ask ChatGPT for a distinct Thick Armor badge later; this keeps the two cards apart meanwhile.)
- Makes recoloured variants the kit has only in one colour:
  * popup panel title band: blue (kit) + green, red, orange, gold
  * health fills: red for the boss bar and enemy bars
- Writes the store cover to store/cover.jpg (zip root cover for DareHop); skies ship as JPEG.
"""
import colorsys, json, os, shutil, sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else "art-src/tumble_tanks_production_assets"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "assets")
manifest = json.load(open(os.path.join(SRC, "manifest.json")))["assets"]

# Max width (px) per asset group, when the kit's suggestion is not what we want.
WIDTH = {
    "world/sky_day": 1280,
    "world/sky_night": 1280,
    "world/grass_edge": 1366,
    "world/dirt_fill": 256,
    "world/far_hills_day": 1382,
    "world/far_hills_night": 1382,
    "world/near_hills_day": 1382,
    "world/near_hills_night": 1382,
    "branding/logo": 520,
    "ui/panel_title_band": 520,
    "ui/card_tall": 300,
    "ui/card_wide": 480,
}
SKIP = {"branding/store_cover_1280x720"}


def clean(im: Image.Image) -> Image.Image:
    """Drops alpha below 8 (invisible matte that still costs bytes and makes fringes)."""
    if im.mode != "RGBA":
        return im
    r, g, b, a = im.split()
    a = a.point(lambda v: 0 if v < 8 else v)
    return Image.merge("RGBA", (r, g, b, a))


def recolor(im: Image.Image, hue_from: tuple, hue_to: float, sat_mul=1.0, val_mul=1.0) -> Image.Image:
    """Moves pixels whose hue is in [hue_from] (degrees) and saturation > 0.25 to hue_to."""
    im = im.convert("RGBA")
    px = im.load()
    lo, hi = hue_from
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            hd = h * 360
            if s > 0.25 and v > 0.45 and lo <= hd <= hi:
                nr, ng, nb = colorsys.hsv_to_rgb(hue_to / 360, min(1, s * sat_mul), min(1, v * val_mul))
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return im


# Opaque pictures ship as JPEG (much smaller); keep this list in step with JPG_KEYS in src/art/art.ts.
JPG = {"world/sky_day", "world/sky_night"}


def save(im: Image.Image, key: str) -> None:
    ext = ".jpg" if key in JPG else ".png"
    path = os.path.join(OUT, key + ext)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if ext == ".jpg":
        im.convert("RGB").save(path, quality=86, optimize=True, progressive=True)
    else:
        im.save(path, optimize=True)


def main() -> None:
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    sizes = {}
    for key, a in sorted(manifest.items()):
        if key in SKIP or key.startswith("sheets/"):
            continue
        im = clean(Image.open(os.path.join(SRC, a["file"])).convert("RGBA"))
        if key == "tanks/lobber/barrel":
            px = im.load()
            for y in range(196, im.height):
                for x in range(0, min(im.width, 270)):
                    px[x, y] = (0, 0, 0, 0)
        if key == "icons/thick_armor":
            im = recolor(im, (180, 250), 42, 1.0, 1.0)
        tw = WIDTH.get(key, a["suggested_max_render_px"][0])
        if im.width > tw:
            im = im.resize((tw, max(1, round(im.height * tw / im.width))), Image.LANCZOS)
        save(im, key)
        sizes[key] = im.size
        if key == "ui/panel_title_band":
            for name, hue, sm, vm in (("green", 108, 0.72, 0.82), ("red", 8, 0.9, 1.0), ("orange", 30, 0.95, 1.05), ("gold", 45, 0.95, 1.1)):
                v = recolor(im, (190, 240), hue, sm, vm)
                save(v, f"ui/panel_title_band_{name}")
                sizes[f"ui/panel_title_band_{name}"] = v.size
        if key in ("ui/health_fill", "battle/enemy_health_fill"):
            v = recolor(im, (70, 160), 6, 1.1, 1.05)
            save(v, key + "_red")
            sizes[key + "_red"] = v.size
    # store cover for the DareHop zip root
    os.makedirs(os.path.join(ROOT, "store"), exist_ok=True)
    for old in ("cover.png", "cover.jpg"):
        if os.path.exists(os.path.join(ROOT, "store", old)):
            os.remove(os.path.join(ROOT, "store", old))
    Image.open(os.path.join(SRC, "branding/store_cover_1280x720.png")).convert("RGB").save(
        os.path.join(ROOT, "store", "cover.jpg"), quality=88, optimize=True, progressive=True)
    with open(os.path.join(ROOT, "src", "data", "art-sizes.json"), "w") as f:
        json.dump({k: list(v) for k, v in sorted(sizes.items())}, f, indent=0)
    total = sum(os.path.getsize(os.path.join(dp, fn)) for dp, _, fs in os.walk(OUT) for fn in fs)
    print(f"{len(sizes)} images → public/assets ({total / 1048576:.1f} MB)")


if __name__ == "__main__":
    main()
