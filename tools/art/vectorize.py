"""Turn flat cel drawings (from flatten.py) into vector shapes the game redraws by hand.

    python3 -I tools/art/vectorize.py --tones bw part1.png part2.png ... --out public/art/vector

Each picture becomes <name>.json:
    {"w": W, "h": H, "layers": [{"c": "#rrggbb", "p": [[x, y, x, y, ...], ...]}, ...]}

One layer per flat tone, lightest first. Each layer is a set of closed outlines (outer edges
and holes alike), to be filled with the even-odd rule. The game draws these outlines again
on every drawing (12 times a second), bending, squashing and wobbling the points, so the
character is redrawn each time instead of a picture being moved around.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage import measure

PALETTES = {
    "bw": [(18, 16, 15), (96, 94, 92), (176, 174, 170), (246, 244, 238)],
    "sepia": [(24, 16, 10), (104, 72, 44), (190, 150, 100), (248, 238, 214)],
}


def outlines(mask: np.ndarray, tol: float, min_area: float) -> list[list[float]]:
    pad = np.pad(mask.astype(float), 1)
    out = []
    for c in measure.find_contours(pad, 0.5):
        c = measure.approximate_polygon(c, tol)
        if len(c) < 4:
            continue
        ys, xs = c[:, 0] - 1, c[:, 1] - 1
        area = 0.5 * abs(np.dot(xs, np.roll(ys, 1)) - np.dot(ys, np.roll(xs, 1)))
        if area < min_area:
            continue
        flat = []
        for x, y in zip(xs[:-1], ys[:-1]):
            flat += [round(float(x), 1), round(float(y), 1)]
        out.append(flat)
    return out


def clean(idx: np.ndarray, solid: np.ndarray, n: int, size: int, speck: int) -> np.ndarray:
    """Smooth the edges between tones (a majority vote over `size` px) and give specks smaller
    than `speck` px to the tone round them, so the redrawn shapes are clean cel paint."""
    onehot = np.stack([(idx == t) & solid for t in range(n)]).astype(float)
    if size > 1:
        onehot = np.stack([nd.uniform_filter(o, size) for o in onehot])
    idx = onehot.argmax(0)
    for _ in range(2):
        for t in range(n):
            lab, k = nd.label((idx == t) & solid)
            if not k:
                continue
            sizes = nd.sum(np.ones_like(lab), lab, range(1, k + 1))
            for i, sz in enumerate(sizes, start=1):
                if sz >= speck:
                    continue
                m = lab == i
                ring = nd.binary_dilation(m, iterations=2) & ~m & solid
                if ring.any():
                    idx[m] = np.bincount(idx[ring], minlength=n).argmax()
    return idx


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tones", default="bw", choices=PALETTES)
    ap.add_argument("--tol", type=float, default=1.1, help="simplify: max distance in px")
    ap.add_argument("--smooth", type=int, default=5, help="majority vote size in px")
    ap.add_argument("--speck", type=int, default=120, help="specks smaller than this (px) are removed")
    ap.add_argument("--out", required=True)
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    pal = np.array(PALETTES[a.tones], float)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for f in a.files:
        im = np.array(Image.open(f).convert("RGBA")).astype(float)
        solid = im[:, :, 3] > 128
        d = ((im[:, :, None, :3] - pal[None, None]) ** 2).sum(-1)
        idx = d.argmin(-1)
        idx = clean(idx, solid, len(pal), a.smooth, a.speck)
        layers = []
        for t in range(len(pal) - 1, -1, -1):  # lightest first
            m = solid & (idx == t)
            if m.sum() < 6:
                continue
            p = outlines(m, a.tol, 3.0)
            if p:
                layers.append({"c": "#%02x%02x%02x" % tuple(int(v) for v in pal[t]), "p": p})
        h, w = solid.shape
        name = Path(f).stem
        (out / f"{name}.json").write_text(json.dumps({"w": w, "h": h, "layers": layers}, separators=(",", ":")))
        n = sum(len(l["p"]) for l in layers)
        pts = sum(len(p) // 2 for l in layers for p in l["p"])
        print(f"{name}: {len(layers)} tones, {n} outlines, {pts} points")


if __name__ == "__main__":
    main()
