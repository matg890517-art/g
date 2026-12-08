#!/usr/bin/env python3
"""make_sheet.py: builds asset-sheet.html (every SVG asset on one page) for review, and renders
asset-sheet.png and public/cover.png with headless Chromium. Run after make_assets.py."""
import os
import base64
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SVG = os.path.join(ROOT, "src", "assets", "svg")


def uri(path):
    with open(path, "rb") as f:
        return "data:image/svg+xml;base64," + base64.b64encode(f.read()).decode()


def main():
    vals = [2 ** i for i in range(1, 18)]
    tiles = "".join(f'<figure><img src="{uri(os.path.join(SVG, "sheet", f"tile-{v}-numbered.svg"))}"><figcaption>tile-{v}</figcaption></figure>' for v in vals)
    blanks = "".join(f'<figure><img src="{uri(os.path.join(SVG, "tiles", f"tile-{v}.svg"))}" class="sm"><figcaption>{v}</figcaption></figure>' for v in vals)
    icons_dir = os.path.join(SVG, "icons")
    icons = "".join(
        f'<figure><div class="ic">{open(os.path.join(icons_dir, n)).read()}</div><figcaption>{n[:-4]}</figcaption></figure>'
        for n in sorted(os.listdir(icons_dir)))
    html = f"""<!doctype html><html><head><meta charset="utf-8"><title>2048 asset sheet</title><style>
body{{margin:0;padding:32px;background:#E6F2EF url({uri(os.path.join(SVG, "bg-pattern.svg"))});color:#1E4A55;font:15px/1.4 system-ui,sans-serif;width:1136px}}
h2{{font-size:17px;margin:28px 0 12px;color:#2E8C86;font-weight:600}}
.row{{display:flex;flex-wrap:wrap;gap:14px}}
figure{{margin:0;text-align:center}} figcaption{{font-size:12px;opacity:.7;margin-top:4px}}
img{{width:120px;height:120px;display:block}} img.sm{{width:56px;height:56px}}
.ic{{width:56px;height:56px;color:#1E4A55;background:#FFFFFF;border-radius:14px;display:grid;place-items:center}} .ic svg{{width:34px;height:34px}}
</style></head><body>
<img src="{uri(os.path.join(SVG, "logo.svg"))}" style="width:436px;height:116px">
<h2>Tiles with numbers (sheet and store art)</h2><div class="row">{tiles}</div>
<h2>Blank tiles (the game writes the number on top) and empty cell</h2><div class="row">{blanks}<figure><img class="sm" src="{uri(os.path.join(SVG, "cell-empty.svg"))}"><figcaption>cell</figcaption></figure></div>
<h2>Coins</h2><div class="row"><figure><img src="{uri(os.path.join(SVG, "coin.svg"))}"><figcaption>coin</figcaption></figure><figure><img src="{uri(os.path.join(SVG, "coin-stack.svg"))}"><figcaption>coin-stack</figcaption></figure><figure><img class="sm" src="{uri(os.path.join(SVG, "coin.svg"))}" style="width:28px;height:28px"><figcaption>28 px</figcaption></figure></div>
<h2>Icons</h2><div class="row">{icons}</div>
</body></html>"""
    out = os.path.join(ROOT, "asset-sheet.html")
    with open(out, "w") as f:
        f.write(html)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1200, "height": 800})
        pg.goto("file://" + out)
        pg.screenshot(path=os.path.join(ROOT, "asset-sheet.png"), full_page=True)
        pg = b.new_page(viewport={"width": 1200, "height": 900})
        pg.goto("file://" + os.path.join(ROOT, "tools", "cover.svg"))
        os.makedirs(os.path.join(ROOT, "public"), exist_ok=True)
        pg.screenshot(path=os.path.join(ROOT, "public", "cover.png"))
        b.close()
    print("ok")


if __name__ == "__main__":
    main()
