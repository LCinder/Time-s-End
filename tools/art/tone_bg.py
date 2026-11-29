"""Tone a painted background to the game's pure sepia and size it.
  python3 tools/art/tone_bg.py in.jpg out.jpg W H [x0 y0 x1 y1]  (optional crop box first)"""
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from cut_sheet import sepia  # noqa: E402

src, out, W, H = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(src).convert('RGB')
if len(sys.argv) > 5:
    im = im.crop(tuple(int(v) for v in sys.argv[5:9]))
a = sepia(np.asarray(im).astype(float))
Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize((W, H), Image.LANCZOS).save(out, quality=90)
print(out, W, H)
