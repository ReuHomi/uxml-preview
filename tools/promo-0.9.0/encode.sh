#!/bin/sh
# Encode out/frames into docs/media/promo-0.9.0.gif: 1200x675, 20 fps, one palette,
# only changed rectangles stored per frame (keeps the file near the 0.8.0 size).
set -e
ffmpeg -y -loglevel error -framerate 20 -i out/frames/f_%05d.png \
  -vf "scale=1200:675:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
  -loop 0 ../../docs/media/promo-0.9.0.gif
