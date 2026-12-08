"""
Store cover for DareHop: public/cover.jpg (1200 x 1200, in the zip root) and release/cover.jpg (to upload
on the store page). Made only from the game's own art: the pack's home background, logo and candies.

How DareHop shows a cover (darehop-dev: packages/ui Tile, apps/portal-web GamePlayer):
  - game grid: a square tile (the developer console asks for "square, 512 x 512 or more"), with a NEW/HOT
    badge at the top left and, on hover, the title along the bottom;
  - game page: the cover fills the player area (about 16:9) behind the title and the Play button.
So the logo and candies sit in the middle band (y 262-937, the 16:9 crop of the square), clear of the
top-left badge and the bottom edge.

Usage: python3 tools/make_cover.py
"""
import json
import os

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "public", "art")
S = 1200


def sprite(name, size):
    """A frame from the cells atlas, scaled to `size` pixels square."""
    atlas = json.load(open(os.path.join(ART, "cells.json")))
    for tex in atlas["textures"]:
        for f in tex["frames"]:
            if f["filename"] == name:
                sheet = Image.open(os.path.join(ART, tex["image"])).convert("RGBA")
                r = f["frame"]
                return sheet.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"])).resize((size, size), Image.LANCZOS)
    raise KeyError(name)


def shadow(img, blur, offset, alpha):
    """A soft drop shadow the shape of `img`."""
    a = img.split()[3].point(lambda v: int(v * alpha))
    sh = Image.new("RGBA", img.size, (60, 20, 50, 0))
    sh.putalpha(a)
    pad = blur * 3
    big = Image.new("RGBA", (img.width + pad * 2, img.height + pad * 2), (0, 0, 0, 0))
    big.paste(sh, (pad, pad))
    return big.filter(ImageFilter.GaussianBlur(blur)), (offset[0] - pad, offset[1] - pad)


def place(canvas, img, cx, cy, sh=(10, (0, 10), 0.45)):
    x, y = int(cx - img.width / 2), int(cy - img.height / 2)
    if sh:
        s, (dx, dy) = shadow(img, sh[0], sh[1], sh[2])
        canvas.alpha_composite(s, (x + dx, y + dy))
    canvas.alpha_composite(img, (x, y))


def glow(canvas, cx, cy, r, color, strength):
    """A soft round light."""
    pad = r  # room for the blur, so no box edge shows
    g = Image.new("RGBA", (r * 2 + pad * 2, r * 2 + pad * 2), color + (0,))
    ImageDraw.Draw(g).ellipse((pad, pad, pad + r * 2, pad + r * 2), fill=color + (int(255 * strength),))
    g = g.filter(ImageFilter.GaussianBlur(r / 3))
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    layer.paste(g, (cx - r - pad, cy - r - pad))
    canvas.alpha_composite(layer)


def sparkle(canvas, cx, cy, r, alpha=230):
    """A four-point twinkle, drawn (the pack's sparkles are animation frames)."""
    s = Image.new("RGBA", (r * 8, r * 8), (255, 252, 235, 0))
    d = ImageDraw.Draw(s)
    c = r * 4
    d.polygon([(c, c - 2 * r), (c + r * 0.28, c - r * 0.28), (c + 2 * r, c), (c + r * 0.28, c + r * 0.28),
               (c, c + 2 * r), (c - r * 0.28, c + r * 0.28), (c - 2 * r, c), (c - r * 0.28, c - r * 0.28)], fill=(255, 252, 235, alpha))
    halo = s.filter(ImageFilter.GaussianBlur(r * 0.6))  # the canvas is 8r wide, so the blur never reaches its edge
    canvas.alpha_composite(halo, (cx - c, cy - c))
    canvas.alpha_composite(s, (cx - c, cy - c))


def main():
    # Background: the home greenhouse, centre square, a touch softer and warmer so the art in front reads.
    bg = Image.open(os.path.join(ART, "bg-home-landscape.webp")).convert("RGB")
    side = bg.height
    left = (bg.width - side) // 2
    bg = bg.crop((left, 0, left + side, side)).resize((S, S), Image.LANCZOS)
    bg = bg.filter(ImageFilter.GaussianBlur(3))
    bg = ImageEnhance.Color(bg).enhance(1.12)
    canvas = bg.convert("RGBA")

    # Warm light behind the middle band, a gentle vignette at the edges.
    glow(canvas, S // 2, 560, 520, (255, 236, 205), 0.55)
    vig = Image.new("L", (S, S), 0)
    ImageDraw.Draw(vig).ellipse((-260, -220, S + 260, S + 300), fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(160))
    dark = Image.new("RGBA", (S, S), (70, 25, 60, 150))
    dark.putalpha(Image.eval(vig, lambda v: int((255 - v) * 0.62)))
    canvas.alpha_composite(dark)

    # Logo, upper half of the middle band.
    logo = Image.open(os.path.join(ART, "logo.webp")).convert("RGBA")
    lw = 940
    logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
    place(canvas, logo, S // 2, 470, sh=(14, (0, 14), 0.5))

    # Candies in a gentle smile under the logo, a Rainbow Sphere in the middle.
    row = ["candy-red-flower", "candy-yellow-star", "candy-blue-drop", "special-rainbow-sphere",
           "candy-purple-berry", "candy-orange-crescent", "candy-pink-heart"]
    xs = [215, 340, 465, 600, 735, 860, 985]
    for i, (name, x) in enumerate(zip(row, xs)):
        mid = i == 3
        size = 190 if mid else 138
        y = 760 + int(((x - 600) / 385) ** 2 * -46) + (0 if mid else 12)
        if mid:
            glow(canvas, x, y, 150, (255, 246, 210), 0.85)
        img = sprite(name, size).rotate(0 if mid else (i - 3) * -4, resample=Image.BICUBIC, expand=True)
        place(canvas, img, x, y, sh=(9, (0, 11), 0.42))

    # A striped candy and a garden bomb tucked in the corners of the band, a few twinkles.
    place(canvas, sprite("special-striped-row", 120).rotate(14, resample=Image.BICUBIC, expand=True), 150, 330)
    place(canvas, sprite("special-garden-bomb", 128).rotate(-10, resample=Image.BICUBIC, expand=True), 1055, 325)
    for x, y, r in [(250, 255, 20), (960, 225, 16), (1085, 590, 22), (118, 610, 18), (420, 330, 12), (800, 905, 16), (590, 905, 12)]:
        sparkle(canvas, x, y, r)

    out = canvas.convert("RGB")
    for path in [os.path.join(ROOT, "public", "cover.jpg"), os.path.join(ROOT, "release", "cover.jpg")]:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        out.save(path, quality=88, optimize=True, progressive=True)
        print(path, f"{os.path.getsize(path) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
