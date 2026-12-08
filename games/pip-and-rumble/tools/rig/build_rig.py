# Image -> layered SVG rigs.
#   python3 tools/rig/build_rig.py            (all characters)
#   python3 tools/rig/build_rig.py pip        (one)
# Method (after the "image to SVG reproduction" approach: trace computed pixel data, never hand-draw):
#  1. outline pixels = dark pixels; colour regions = connected areas between outlines
#  2. each region goes to one part (rough polygon in rig.json); regions that span parts are split by polygon
#  3. each part also takes the outline around it (so a moved part keeps its own outline)
#  4. "underpaint": a parent part is extended under the parts in front of it with its own colours,
#     so no hole opens when a limb or the head turns
#  5. K-means palette per character, per-colour contours (OpenCV), simplified, written as SVG paths,
#     layered biggest colour first
# Output: public/rig/<char>/<part>.svg + public/rig/rig.json (sizes, offsets, pivots, order)
#         tools/rig/out/<char>-check.png (traced rig reassembled next to the source, for checking)
import json, os, sys, subprocess
import numpy as np, cv2
from PIL import Image
from sklearn.cluster import MiniBatchKMeans
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CFG = json.load(open(os.path.join(ROOT, "tools/rig/rig.json")))
OUT = os.path.join(ROOT, "public/rig"); CHK = os.path.join(ROOT, "tools/rig/out")
os.makedirs(OUT, exist_ok=True); os.makedirs(CHK, exist_ok=True)

def point_in_poly(poly, shape):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
    return m.astype(bool)

def build(name, c):
    src = np.array(Image.open(os.path.join(ROOT, f"art/src/{c['source']}.png")).convert("RGBA"))
    H, W = src.shape[:2]
    rgb = src[..., :3].astype(np.uint8); alpha = src[..., 3]
    A = alpha > 110
    smooth = cv2.medianBlur(cv2.bilateralFilter(rgb, 9, 60, 9), 5)
    lum = smooth.max(axis=2)
    O = A & (lum < 80)                                   # outline / dark ink
    # palette first: regions are split by outlines AND by colour
    px = smooth[A].reshape(-1, 3).astype(np.float32)
    km = MiniBatchKMeans(n_clusters=c["K"], random_state=1, n_init=3, batch_size=4096).fit(px[::3])
    pal = km.cluster_centers_.astype(np.uint8)
    q = np.full((H, W), -1, np.int32)
    q[A] = km.predict(smooth[A].reshape(-1, 3).astype(np.float32))
    polys = {p: point_in_poly(c["parts"][p]["poly"], (H, W)) for p in c["lookup"]}
    idx = {p: i for i, p in enumerate(c["lookup"])}
    splittable = {idx[p] for p in c["lookup"] if c["parts"][p].get("split")}
    owner = np.full((H, W), -1, np.int32)
    R = A & ~O
    for k in range(len(pal)):
        lab, n = ndi.label(ndi.binary_opening(R & (q == k), iterations=1))
        for r, sl in enumerate(ndi.find_objects(lab), 1):
            if sl is None: continue
            reg = lab[sl] == r
            if reg.sum() < 40: continue
            sub = np.full(reg.shape, -1, np.int32)
            for p in reversed(c["lookup"]):
                sub[polys[p][sl] & reg] = idx[p]
            vals = sub[reg]; vals = vals[vals >= 0]
            if len(vals) == 0: continue
            counts = np.bincount(vals, minlength=len(c["lookup"]))
            best = int(counts.argmax())
            o = owner[sl]
            if best in splittable and counts[best] < 0.9 * len(vals):
                sub[reg & (sub < 0)] = best
                o[reg] = sub[reg]                     # e.g. one pair of trousers -> two legs
            else:
                o[reg] = best
            owner[sl] = o
    # everything else (outlines, specks) -> nearest owned pixel
    known = owner >= 0
    _, (iy, ix) = ndi.distance_transform_edt(~known, return_indices=True)
    full = owner[iy, ix]; full[~A] = -1
    # clean-up: small pieces cut off from the rest of their part go to the part around them
    for _ in range(2):
        changed = False
        for i in range(len(c["lookup"])):
            lab2, n2 = ndi.label(full == i)
            if n2 <= 1: continue
            sizes = ndi.sum(np.ones_like(lab2), lab2, range(1, n2 + 1))
            big = sizes.max()
            for j, sz in enumerate(sizes, 1):
                if sz < 0.06 * big:
                    full[lab2 == j] = -2; changed = True
        if not changed: break
        known2 = full >= 0
        _, (iy2, ix2) = ndi.distance_transform_edt(~known2, return_indices=True)
        fill = full[iy2, ix2]
        full = np.where((full == -2), fill, full); full[~A] = -1
    k_out = float(c.get("outlineGrow", 3))
    meta = {"height": c["height"], "src": [W, H], "order": c["order"], "parts": {}}
    os.makedirs(os.path.join(OUT, name), exist_ok=True)
    layers = {}
    for p in c["lookup"]:
        own = full == idx[p]
        if own.sum() == 0: print("  empty part", p); continue
        # take the outline ring around the part too
        ring = ndi.binary_dilation(own, iterations=int(k_out)) & O & A
        mask = own | ring
        ql = q.copy(); ql[~mask] = -1
        if c["parts"][p].get("underpaint"):
            # extend under the parts in front, using this part's own inner colours
            hull = np.zeros((H, W), np.uint8)
            ys, xs = np.nonzero(own)
            pts = cv2.convexHull(np.stack([xs, ys], 1).astype(np.int32))
            cv2.fillPoly(hull, [pts], 1)
            extra = hull.astype(bool) & A & ~mask
            inner = own & ~O
            if extra.any() and inner.any():
                _, (jy, jx) = ndi.distance_transform_edt(~inner, return_indices=True)
                ql[extra] = q[jy[extra], jx[extra]]
                mask = mask | extra
        ys, xs = np.nonzero(mask)
        x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        sub = ql[y0:y1, x0:x1]
        # per-colour layers, biggest area first; holes with evenodd
        paths = []
        areas = [(int((sub == k).sum()), k) for k in range(len(pal))]
        base = (sub >= 0).astype(np.uint8)
        darkest = int(np.argmin(pal.sum(axis=1)))
        def add(mask_u8, color, eps=1.2):
            m = cv2.morphologyEx(mask_u8, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
            cs, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
            if hier is None: return
            d = []
            for i, ct in enumerate(cs):
                if cv2.contourArea(ct) < 12: continue
                ap = cv2.approxPolyDP(ct, eps, True).reshape(-1, 2)
                if len(ap) < 3: continue
                d.append("M" + " ".join(f"{x},{y}" for x, y in ap) + "Z")
            if d: paths.append(f'<path fill="#{color}" stroke="#{color}" stroke-width="1.5" stroke-linejoin="round" fill-rule="evenodd" d="{"".join(d)}"/>')
        hexc = lambda k: "%02x%02x%02x" % tuple(int(v) for v in pal[k])
        # silhouette in ink colour, with a vector outline so cut edges are outlined too
        m = cv2.morphologyEx(base, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        d = "".join("M" + " ".join(f"{x},{y}" for x, y in cv2.approxPolyDP(ct, 1.0, True).reshape(-1, 2)) + "Z" for ct in cs if cv2.contourArea(ct) >= 12)
        ink = hexc(darkest)
        paths.append(f'<path fill="#{ink}" stroke="#{ink}" stroke-width="{c.get("ink", 9)}" stroke-linejoin="round" d="{d}"/>')
        for area, k in sorted(areas, reverse=True):
            if area < 30 or k == darkest: continue
            add((sub == k).astype(np.uint8), hexc(k))
        PAD = 6
        w, h = x1 - x0 + 2 * PAD, y1 - y0 + 2 * PAD
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-PAD} {-PAD} {w} {h}" width="{w}" height="{h}">{"".join(paths)}</svg>'
        open(os.path.join(OUT, name, f"{p}.svg"), "w").write(svg)
        part = c["parts"][p]
        meta["parts"][p] = {"x": int(x0) - PAD, "y": int(y0) - PAD, "w": int(w), "h": int(h), "pivot": part["pivot"], "parent": part["parent"]}
        layers[p] = (x0, y0)
    # check image: reassemble rest pose from the SVGs
    canvas = Image.new("RGBA", (W, H), (235, 235, 235, 255))
    for p in c["order"]:
        f = os.path.join(OUT, name, f"{p}.svg")
        png = subprocess.run(["rsvg-convert", f], capture_output=True).stdout
        im = Image.open(__import__("io").BytesIO(png)).convert("RGBA")
        canvas.alpha_composite(im, (int(meta["parts"][p]["x"]), int(meta["parts"][p]["y"])))
    srcbg = Image.new("RGBA", (W, H), (235, 235, 235, 255)); srcbg.alpha_composite(Image.fromarray(src))
    both = Image.new("RGB", (W * 2, H)); both.paste(srcbg.convert("RGB"), (0, 0)); both.paste(canvas.convert("RGB"), (W, 0))
    both.resize((W, H // 2)).save(os.path.join(CHK, f"{name}-check.png"))
    # part map (colour per part) for checking the split
    pm = np.zeros((H, W, 3), np.uint8); rng = np.random.RandomState(3)
    cols = rng.randint(60, 255, (len(c["lookup"]), 3))
    for i in range(len(c["lookup"])): pm[full == i] = cols[i]
    Image.fromarray(pm).resize((512, 512)).save(os.path.join(CHK, f"{name}-parts.png"))
    size = sum(os.path.getsize(os.path.join(OUT, name, f"{p}.svg")) for p in meta["parts"])
    print(f"{name}: {len(meta['parts'])} parts, {size/1024:.0f} KB of SVG")
    return meta

only = sys.argv[1:] 
allmeta = json.load(open(os.path.join(OUT, "rig.json"))) if os.path.exists(os.path.join(OUT, "rig.json")) else {}
for name, c in CFG.items():
    if name.startswith("_") or (only and name not in only): continue
    allmeta[name] = build(name, c)
json.dump(allmeta, open(os.path.join(OUT, "rig.json"), "w"), indent=1)
