"""Draws the few rasters the designs use but the asset pack does not contain.

Run:  python3 -I tools/draw_missing_art.py art-added
Output (transparent PNG, same white-glyph style as booster-glyph-plus):
  glyph-restart.png  circular arrow on the Restart / Retry buttons (designs 06, 08, 10)
  glyph-map-path.png stepped path arrow on the Map buttons (designs 06, 08, 10)
Everything is drawn at 4x and downsampled for smooth edges.
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else "art-added"
SS = 4  # supersampling factor
SIZE = 128
WHITE = (255, 250, 240, 255)
SHADOW = (40, 50, 90, 110)


def finish(layer: Image.Image, name: str) -> None:
    """Adds the soft drop shadow every pack glyph has, downsamples and saves."""
    alpha = layer.split()[3]
    shadow = Image.new("RGBA", layer.size, SHADOW)
    shadow.putalpha(alpha.point(lambda a: a * SHADOW[3] // 255))
    shadow = shadow.filter(ImageFilter.GaussianBlur(3 * SS))
    out = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    out.alpha_composite(shadow, (0, 3 * SS))
    out.alpha_composite(layer)
    out = out.resize((SIZE, SIZE), Image.LANCZOS)
    out.save(os.path.join(OUT, name))


def restart() -> None:
    s = SIZE * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = s / 2
    r = s * 0.30
    w = s * 0.13
    # 300-degree arc, open at the top right.
    start, end = -20, 250
    box = [cx - r, cy - r, cx + r, cy + r]
    d.arc(box, start=start, end=end, fill=WHITE, width=int(w))
    # Round caps.
    for ang in (end,):
        a = math.radians(ang)
        px, py = cx + r * math.cos(a) - 0, cy + r * math.sin(a)
        d.ellipse([px - w / 2, py - w / 2, px + w / 2, py + w / 2], fill=WHITE)
    # Arrow head at the start of the arc, pointing clockwise (downwards-right).
    a = math.radians(start)
    px, py = cx + r * math.cos(a), cy + r * math.sin(a)
    tang = a + math.pi / 2  # clockwise tangent
    head = s * 0.17
    tip = (px + head * 0.9 * math.cos(tang), py + head * 0.9 * math.sin(tang))
    nx, ny = math.cos(a), math.sin(a)
    b1 = (px + nx * head * 0.85 - math.cos(tang) * head * 0.35, py + ny * head * 0.85 - math.sin(tang) * head * 0.35)
    b2 = (px - nx * head * 0.85 - math.cos(tang) * head * 0.35, py - ny * head * 0.85 - math.sin(tang) * head * 0.35)
    d.polygon([tip, b1, b2], fill=WHITE)
    finish(img, "glyph-restart.png")


def map_path() -> None:
    s = SIZE * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    w = int(s * 0.12)
    # Stepped path: start bottom left, up, right, up, right, ending in an arrow up-right.
    pts = [(s * 0.16, s * 0.78), (s * 0.40, s * 0.78), (s * 0.40, s * 0.52), (s * 0.62, s * 0.52), (s * 0.62, s * 0.36)]
    d.line(pts, fill=WHITE, width=w, joint="curve")
    for p in pts:
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=WHITE)
    # Arrow from the last point toward the upper right.
    ax, ay = pts[-1]
    d.line([(ax, ay), (s * 0.74, s * 0.26)], fill=WHITE, width=w)
    tip = (s * 0.86, s * 0.14)
    d.polygon([tip, (s * 0.62, s * 0.18), (s * 0.82, s * 0.38)], fill=WHITE)
    finish(img, "glyph-map-path.png")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    restart()
    map_path()
    print("drew", os.listdir(OUT))
