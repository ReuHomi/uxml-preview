"""Encode out/frames into docs/media/promo-0.9.0.gif: 1200x675, 20 fps.

Each frame gets its own 255-colour palette (a shared palette bands the gradient tiles),
and pixels that did not change from the previous frame are stored as transparent,
which keeps the file small. Usage: python3 tools/promo-0.9.0/encode.py
"""
import glob, os
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
frames = sorted(glob.glob(os.path.join(here, 'out/frames/f_*.png')))
out = os.path.join(here, '../../docs/media/promo-0.9.0.gif')
TRANSPARENT = 255
prev = None
images = []
for path in frames:
    rgb = np.asarray(Image.open(path).convert('RGB'))
    q = Image.fromarray(rgb).quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    idx = np.asarray(q).copy()
    if prev is not None:
        same = np.all(np.abs(rgb.astype(int) - prev.astype(int)) <= 2, axis=2)
        idx[same] = TRANSPARENT
        # what is shown now is the previous composite where transparent
        shown = np.asarray(q.convert('RGB')).copy(); shown[same] = prev[same]; prev = shown
    else:
        prev = np.asarray(q.convert('RGB')).copy()
    frame = Image.fromarray(idx, 'P')
    pal = q.getpalette()[:255 * 3] + [0, 0, 0]
    frame.putpalette(pal)
    frame.info['transparency'] = TRANSPARENT
    images.append(frame)
images[0].save(out, save_all=True, append_images=images[1:], duration=50, loop=0,
               disposal=1, transparency=TRANSPARENT, optimize=False)
print(out, len(images), os.path.getsize(out))
