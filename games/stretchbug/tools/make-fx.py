"""Draw the flower-effect sprites in src/assets/fx/ (game style: dark plum outline, saturated petals, soft shading).
  fx_flower_<colour>.png  72x72  five-petal flowers: pink, lilac, white, yellow, sky
  fx_petal.png            40x26  one loose petal (tinted in code)
Drawn at 4x, then scaled down. Run: python3 tools/make-fx.py"""
import math
from PIL import Image, ImageDraw, ImageFilter

S = 4
OUT = (46, 26, 72, 255)
COLOURS = {
    'pink':   ((255, 150, 190), (236, 92, 150)),
    'lilac':  ((214, 178, 255), (160, 112, 232)),
    'white':  ((255, 251, 242), (226, 214, 236)),
    'yellow': ((255, 226, 92), (240, 168, 40)),
    'sky':    ((158, 222, 255), (86, 168, 236)),
}


def flower(light, dark, size=72):
    N = size * S
    c = N / 2
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    pr = N * 0.20            # petal radius
    pd = N * 0.24            # petal centre distance
    # outline layer: everything drawn fat in the outline colour first
    ol = Image.new('RGBA', (N, N), (0, 0, 0, 0)); od = ImageDraw.Draw(ol)
    pet = Image.new('RGBA', (N, N), (0, 0, 0, 0)); pdw = ImageDraw.Draw(pet)
    w = 2.6 * S
    for i in range(5):
        a = -math.pi / 2 + i * 2 * math.pi / 5
        x, y = c + pd * math.cos(a), c + pd * math.sin(a)
        od.ellipse([x - pr - w, y - pr - w, x + pr + w, y + pr + w], fill=OUT)
        # petal: radial light-to-dark from the outer tip toward the centre
        for k in range(int(pr), 0, -1):
            t = k / pr
            col = tuple(int(light[j] * (1 - t * 0.35) + dark[j] * t * 0.35) for j in range(3)) + (255,)
            ox, oy = -0.18 * pr * (1 - t) * math.cos(a), -0.18 * pr * (1 - t) * math.sin(a)
            pdw.ellipse([x + ox - k, y + oy - k, x + ox + k, y + oy + k], fill=col)
    img.alpha_composite(ol)
    img.alpha_composite(pet)
    d = ImageDraw.Draw(img)
    # soft crease between petals: small dark dots near the centre
    for i in range(5):
        a = -math.pi / 2 + (i + 0.5) * 2 * math.pi / 5
        x, y = c + N * 0.13 * math.cos(a), c + N * 0.13 * math.sin(a)
        d.ellipse([x - 1.6 * S, y - 1.6 * S, x + 1.6 * S, y + 1.6 * S], fill=dark + (200,))
    # centre
    cr = N * 0.13
    d.ellipse([c - cr - w, c - cr - w, c + cr + w, c + cr + w], fill=OUT)
    for k in range(int(cr), 0, -1):
        t = k / cr
        col = (int(255 - 20 * t), int(212 - 70 * t), int(70 - 40 * t), 255)
        d.ellipse([c - k - 0.15 * cr * (1 - t), c - k - 0.15 * cr * (1 - t), c + k, c + k], fill=col)
    d.ellipse([c - cr * 0.55, c - cr * 0.6, c - cr * 0.1, c - cr * 0.15], fill=(255, 250, 220, 220))  # highlight
    return img.resize((size, size), Image.LANCZOS)


def petal():
    """A teardrop petal: round base on the left, pointed tip on the right, a light vein. White, tinted in code."""
    W, H = 40 * S, 26 * S
    w = 2.4 * S

    def shape(inset):
        pts = []
        for i in range(181):
            t = i / 180 * 2 * math.pi
            x = (math.cos(t) + 1) / 2                     # 0..1 along the petal
            half = math.sin(t) * (1 - x) ** 0.55 * (0.5 + 0.5 * (1 - x))  # wide base, narrowing to a point
            pts.append((w + inset + x * (W - 2 * w - 2 * inset), H / 2 + half * (H / 2 - w - inset) * 1.25))
        return pts

    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon(shape(0), fill=OUT)
    d.polygon(shape(w), fill=(255, 255, 255, 255))
    d.line([(W * 0.16, H / 2), (W * 0.62, H / 2)], fill=(214, 204, 226, 255), width=int(1.4 * S))
    return img.resize((40, 26), Image.LANCZOS)


for name, (light, dark) in COLOURS.items():
    flower(light, dark).save(f'src/assets/fx/fx_flower_{name}.png', optimize=True)
petal().save('src/assets/fx/fx_petal.png', optimize=True)
print('src/assets/fx: 5 flowers + petal')
