"""Cut many sprites out of a generated sheet and tone them to the game's pure sepia.
  python3 tools/art/cut_sheet.py spec.json
spec: {"sheet": "art/.../x.jpg", "out": "public/art/dir", "sepia": true,
       "pieces": {"name": [x0, y0, x1, y1] or [x0, y0, x1, y1, "all"]}}
"cell" keeps the whole box (frames of one character stay aligned). "holes" also clears background enclosed by the drawing (rings). "all" keeps every shape in the box (bubbles, notes, droplets), not just the largest one."""
import json
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

# the game's sepia ramp: ink, umber, ochre, cream
RAMP = [(0.0, (24, 16, 10)), (0.35, (92, 64, 40)), (0.7, (184, 146, 98)), (1.0, (248, 240, 220))]


def sepia(rgb):
    lum = (rgb[..., 0] * 0.3 + rgb[..., 1] * 0.59 + rgb[..., 2] * 0.11) / 255.0
    out = np.zeros(rgb.shape, float)
    for (a, ca), (b, cb) in zip(RAMP, RAMP[1:]):
        m = (lum >= a) & (lum <= b)
        f = ((lum - a) / (b - a))[m][:, None]
        out[m] = np.array(ca) * (1 - f) + np.array(cb) * f
    return out


def cut(full, bg, box, keep_all, thr=40, holes=False):
    x0, y0, x1, y1 = box
    a = full[y0:y1, x0:x1]
    near = np.abs(a - bg).sum(axis=2) < thr
    # background = the near-background region connected to the box's edge
    lab, _ = ndimage.label(near)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    outside = np.isin(lab, list(edge)) | (near if holes else False)
    solid = ~outside
    lab2, n = ndimage.label(solid)
    if n == 0:
        return None
    sizes = ndimage.sum(solid, lab2, range(1, n + 1))
    if keep_all:
        keep = np.isin(lab2, [i + 1 for i, s in enumerate(sizes) if s >= 30])
    else:
        keep = lab2 == (int(np.argmax(sizes)) + 1)
    return a, keep


def main(spec):
    S = json.load(open(spec))
    im = np.asarray(Image.open(S['sheet']).convert('RGB')).astype(float)
    bg = np.median(np.concatenate([im[:10, :10].reshape(-1, 3), im[-10:, -10:].reshape(-1, 3)]), axis=0)
    for name, box in S['pieces'].items():
        keep_all = 'all' in box[4:]
        a, keep = cut(im, bg, box[:4], keep_all, S.get('thr', 40), 'holes' in box[4:])
        rgb = sepia(a) if S.get('sepia', True) else a
        alpha = Image.fromarray((keep * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.7))
        out = Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).convert('RGBA')
        out.putalpha(alpha)
        if 'cell' not in box[4:]:
            out = out.crop(out.getbbox())
        out.save(f"{S['out']}/{name}.png")
        print(name, out.size)


if __name__ == '__main__':
    main(sys.argv[1])
