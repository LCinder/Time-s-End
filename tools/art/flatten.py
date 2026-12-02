"""Flatten sprites into cel paint (the look of hand-painted 1930s cels and of Moylo): every pixel
snapped to a few flat tones of one palette, no gradients or texture, and a clean, even ink outline
drawn round the whole shape.
  python3 -I tools/art/flatten.py --tones bw|sepia --outline 7 in.png [in2.png ...] --out DIR
bw = ink, dark grey, light grey, white (1928 black and white); sepia = ink, umber, ochre, cream.
The originals are left alone; the flat copies go to DIR with the same names."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

PALETTES = {
    'bw': [(18, 16, 15), (96, 94, 92), (176, 174, 170), (246, 244, 238)],
    'sepia': [(24, 16, 10), (104, 72, 44), (190, 150, 100), (248, 238, 214)],
}


def arg(k, d=None):
    return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d


def flatten(path, out, pal, ow):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im).astype(float)
    rgb, alpha = a[..., :3], a[..., 3]
    lum = rgb @ [0.3, 0.59, 0.11]
    # the tones: thresholds between the palette's own lightnesses, ink kept for the darkest lines
    P = np.array(pal, float)
    pl = P @ [0.3, 0.59, 0.11]
    cuts = [(pl[i] + pl[i + 1]) / 2 for i in range(len(pl) - 1)]
    cuts[0] = 44  # (only real ink goes black: dark greys stay a tone, so a black hat keeps its sheen)
    idx = np.digitize(lum, cuts)
    # a cel has no speckle: each tone region is smoothed by a majority filter
    idx = ndimage.median_filter(idx, size=5)
    # (the drawing's own ink lines survive the smoothing, thin as they were)
    idx[lum < 34] = 0
    solid = alpha > 128
    # a cel highlight: a crescent of the second tone just inside the upper left edge of every big
    # dark area (black hats and moustaches keep a sheen, as painted cels do)
    k = max(6, min(im.width, im.height) // 40)
    core = ndimage.binary_erosion(solid, iterations=k)
    crescent = core & ~np.roll(np.roll(core, k * 2, axis=0), k * 2, axis=1)
    dark = ndimage.binary_opening(idx == 0, iterations=k)
    idx[crescent & dark] = 1
    flat = P[idx]
    # the outline: an even ink band round the whole silhouette (it also covers the light fringe
    # the cut-out leaves just inside the edge)
    ring = ndimage.binary_dilation(solid, iterations=ow) & ~ndimage.binary_erosion(solid, iterations=2)
    rgba = np.zeros(a.shape)
    rgba[..., :3] = flat
    rgba[..., 3] = np.where(solid, 255, 0)
    rgba[ring] = [*pal[0], 255]
    img = Image.fromarray(rgba.astype('uint8'))
    # (a hair of softening on the outer edge so it does not stair-step when scaled)
    al = img.getchannel('A').filter(ImageFilter.GaussianBlur(0.8))
    img.putalpha(al)
    # the image grows by the outline so nothing is cut
    pad = Image.new('RGBA', (img.width, img.height), (0, 0, 0, 0))
    pad.paste(img, (0, 0))
    pad.save(os.path.join(out, os.path.basename(path)))


def main():
    pal = PALETTES[arg('--tones', 'bw')]
    ow = int(arg('--outline', 7))
    out = arg('--out')
    files = [f for f in sys.argv[1:] if f.endswith('.png')]
    os.makedirs(out, exist_ok=True)
    for f in files:
        flatten(f, out, pal, ow)
        print(f)


if __name__ == '__main__':
    main()
