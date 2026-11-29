"""Cut one sprite out of a generated sheet: the background is removed by flood fill from the edges
(so light fills inside the drawing, enclosed by its ink line, stay opaque), and only the largest
connected shape is kept (bits of neighbouring sprites that poke into the box are dropped).
  python3 tools/art/cut_sprite.py sheet.jpg x0 y0 x1 y1 out.png"""
import sys
import numpy as np
from collections import deque
from PIL import Image, ImageFilter


def cut(path, box, thr=38):
    im = Image.open(path).convert('RGB')
    full = np.asarray(im).astype(int)
    bg = np.median(full[:8, :8].reshape(-1, 3), axis=0)
    a = np.asarray(im.crop(box)).astype(int)
    H, W = a.shape[:2]
    near = np.abs(a - bg).sum(axis=2) < thr
    outside = np.zeros((H, W), bool)
    q = deque([(y, x) for y in range(H) for x in (0, W - 1)] + [(y, x) for x in range(W) for y in (0, H - 1)])
    for y, x in q:
        if near[y, x]:
            outside[y, x] = True
    q = deque([(y, x) for y, x in q if outside[y, x]])
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < H and 0 <= nx < W and not outside[ny, nx] and near[ny, nx]:
                outside[ny, nx] = True
                q.append((ny, nx))
    solid = ~outside
    # keep the biggest connected shape
    lab = np.zeros((H, W), int)
    best, bestn, k = 0, 0, 0
    for y in range(H):
        for x in range(W):
            if solid[y, x] and not lab[y, x]:
                k += 1
                n = 0
                q = deque([(y, x)])
                lab[y, x] = k
                while q:
                    cy, cx = q.popleft()
                    n += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < H and 0 <= nx < W and solid[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = k
                            q.append((ny, nx))
                if n > bestn:
                    best, bestn = k, n
    alpha = Image.fromarray(((lab == best) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.fromarray(a.astype('uint8')).convert('RGBA')
    out.putalpha(alpha)
    bb = out.getbbox()
    return out.crop(bb) if bb else out


if __name__ == '__main__':
    p, x0, y0, x1, y1, o = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]
    cut(p, (x0, y0, x1, y1)).save(o)
