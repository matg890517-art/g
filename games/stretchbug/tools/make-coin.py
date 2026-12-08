"""Draw src/assets/ui/icon_coin.png (128x128): Stretchbug's Coin, in the game's style (thick dark outline,
saturated gold, soft shading, an embossed sprout like the wordmark's leaf). Drawn at 4x, then scaled down.
Run: python3 tools/make-coin.py"""
from PIL import Image, ImageDraw, ImageFilter

S = 4
N = 128 * S
img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
c = N / 2
OUT = (46, 26, 72, 255)          # the game's dark purple outline
RIM = (214, 132, 18, 255)
FACE_IN, FACE_OUT = (255, 222, 92), (246, 172, 30)


def disc(r, fill):
    d.ellipse([c - r, c - r, c + r, c + r], fill=fill)


disc(60 * S, OUT)                 # outline
disc(55 * S, RIM)                 # rim
# face: radial gradient from upper-left
face = Image.new('RGBA', (N, N), (0, 0, 0, 0))
fd = ImageDraw.Draw(face)
for i in range(46 * S, 0, -1):
    t = i / (46 * S)
    col = tuple(int(FACE_IN[k] * (1 - t) + FACE_OUT[k] * t) for k in range(3)) + (255,)
    ox, oy = -6 * S * (1 - t), -6 * S * (1 - t)
    fd.ellipse([c + ox - i, c + oy - i, c + ox + i, c + oy + i], fill=col)
mask = Image.new('L', (N, N), 0)
ImageDraw.Draw(mask).ellipse([c - 46 * S, c - 46 * S, c + 46 * S, c + 46 * S], fill=255)
img.paste(face, (0, 0), mask)
# inner ring groove
d.ellipse([c - 46 * S, c - 46 * S, c + 46 * S, c + 46 * S], outline=(196, 118, 12, 255), width=3 * S)
# embossed sprout: stem + two leaves, darker gold with a light edge
emb = Image.new('RGBA', (N, N), (0, 0, 0, 0))
ed = ImageDraw.Draw(emb)
DARK = (205, 128, 16, 255)
def leaf(angle, dx):
    lf = Image.new('RGBA', (40 * S, 18 * S), (0, 0, 0, 0))
    ImageDraw.Draw(lf).ellipse([0, 0, 40 * S - 1, 18 * S - 1], fill=DARK)
    lf = lf.rotate(angle, expand=True, resample=Image.BICUBIC)
    emb.alpha_composite(lf, (int(c + dx - lf.width / 2), int(c - 6 * S - lf.height / 2)))


leaf(36, 13 * S)     # right leaf, tip up and out
leaf(-36, -13 * S)   # left leaf
ed.line([(c, c + 26 * S), (c, c + 4 * S)], fill=DARK, width=6 * S)   # stem
light = emb.copy().filter(ImageFilter.GaussianBlur(S))
hl = Image.new('RGBA', (N, N), (0, 0, 0, 0))
hl.paste((255, 246, 200, 200), (S * 2, S * 2), light.split()[3])  # light edge, offset down-right
img.alpha_composite(hl)
img.alpha_composite(emb)
# gloss highlight on the upper left
gl = Image.new('RGBA', (N, N), (0, 0, 0, 0))
ImageDraw.Draw(gl).ellipse([c - 38 * S, c - 44 * S, c + 10 * S, c - 22 * S], fill=(255, 255, 255, 55))
gm = Image.new('L', (N, N), 0)
ImageDraw.Draw(gm).ellipse([c - 46 * S, c - 46 * S, c + 46 * S, c + 46 * S], fill=255)
img.paste(Image.alpha_composite(img, gl), (0, 0), gm)
img.resize((128, 128), Image.LANCZOS).save('src/assets/ui/icon_coin.png', optimize=True)
print('src/assets/ui/icon_coin.png')
