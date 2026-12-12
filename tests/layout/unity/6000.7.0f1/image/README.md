# Image layout on Unity 6000.7.0f1 (S2, #26)

Raw evidence for `tests/render/image.test.ts` and `tests/render/image-dump.test.ts`.
Astra captured these files on 2026-12-12 on Windows with Unity 6000.7.0f1.
Claude copied them from the capture project without changes.

| File | What it is |
| --- | --- |
| `00-images.json` | PanelDump 0.7.0-r3 output. Runtime panel 800x600, default runtime theme, scale 1. |
| `image-result.txt` | A second log from the same run. It names the scale mode, tint and asset type of each Image. |
| `icon.svg`, `alt.svg` | Imported as UI Toolkit Vector Image (`svgType: 3`). |
| `raster.svg` | The same picture as `icon.svg`, imported as Texture2D (`svgType: 1`, 32x16). |
| `*.svg.meta` | The import settings Unity used. |

The probe UXML is `tests/render/image-6000.7.0f1.uxml`. It is byte-identical to the capture
project's `Assets/Probes/00-images.uxml` apart from line endings.
