"""Side-by-side design vs build montage: python3 -I tools/compare.py <designs-dir> <shots-dir> <out.jpg> <orient l|p> name=design-stem ..."""
import sys
from PIL import Image, ImageDraw
des, shots, out, o = sys.argv[1:5]
pairs = [a.split("=") for a in sys.argv[5:]]
W = 520 if o == "l" else 300
rows = []
for shot, stem in pairs:
    a = Image.open(f"{des}/{stem}-{'landscape' if o == 'l' else 'portrait'}.webp").convert("RGB")
    b = Image.open(f"{shots}/{shot}-{o}.png").convert("RGB")
    a = a.resize((W, int(W * a.height / a.width))); b = b.resize((W, int(W * b.height / b.width)))
    r = Image.new("RGB", (W * 2 + 10, max(a.height, b.height)), "white"); r.paste(a, (0, 0)); r.paste(b, (W + 10, 0)); rows.append(r)
if o == "p":
    m = Image.new("RGB", (sum(r.width for r in rows) + 20 * (len(rows) - 1), max(r.height for r in rows)), "white"); x = 0
    for r in rows: m.paste(r, (x, 0)); x += r.width + 20
else:
    m = Image.new("RGB", (rows[0].width, sum(r.height for r in rows) + 10 * (len(rows) - 1)), "white"); y = 0
    for r in rows: m.paste(r, (0, y)); y += r.height + 10
m.save(out, quality=82)
