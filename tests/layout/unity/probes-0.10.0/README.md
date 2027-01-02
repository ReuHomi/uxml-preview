# 0.10.0 probes: var(), repeated imports and SVG rendering hints

These probes decide issues #46 and #47 and the backlog item "Two imports of one file in
one scope". Reference version: Unity 6000.7.0f1. No probe contains text.

The "Expected" columns were written on 2027-01-02, before any dump existed. An expectation is
a prediction, not a measurement. Do not edit it after the dump. Write the measured value beside it.

## Fallbacks and repeated imports

Each fallback form is in its own file, because a value that the importer refuses can stop the
whole sheet. `canary` comes from the last rule of the sheet and must stay 33 px wide.

| Probe | Expected | Source of the prediction | Preview before the change |
|---|---|---|---|
| `var-fallback-rgb`, `-rgba`, `-gradient` | `test` = `plain` | CSS; the USS manual does not limit the fallback | the same |
| `var-fallback-nested`, `-nested-set` | `test` = `plain` | CSS | the same |
| `var-fallback-empty` | the declaration has no effect; `test` is either transparent or green | no source | transparent |
| `var-fallback-none` | the same result as `-empty` | no source | transparent |
| `dup-import` `t-same`, `t-dot` | 10 px (the later import counts) | CSS | 20 px, 10 px |
| `dup-import` `t-sheets`, `t-style` | 10 px | CSS | 10 px |
| `dup-import` `t-control` | 20 px | import order, measured for #24 | 20 px |

## Shorthands (`var-shorthand`)

| Elements | Expected | Source of the prediction | Preview before the change |
|---|---|---|---|
| each `*-var` | the longhands of its `*-plain` | `gap` does this (`m2/gap-var.json`) | not split, except one-value forms |
| `late` | margin 3 5 7, left 21 | `gap` with a later `column-gap` | left 21 |
| `early` | margin 3 5 7 9 | the same | not split |
| `mixed` | margin 11 13 8 13 | substitution, then the box rule | not split |
| `missing` | either 0 or 12 on each side | no source | 0 |
| `missing-fallback` | margin 14 15 14 15 | substitution, then the box rule | not split |

## SVG import (`svg/`)

`SvgImportDump.cs.txt` imports each file and writes the serialized `VectorImage`.

| Files | Expected |
|---|---|
| `10-*`, `11-*` | no message; `asset` equals `00-base` |
| `20-invalid-value`, `21-unknown-attribute`, `30-style-hint` | no prediction |
| `31-style-fill`, `32-style-fill-wins` | `asset` equals `00-base` if the importer reads `style` |
| `90-control-other-fill` | `asset` differs from `00-base`; if not, the comparison is not valid |

## Result (2027-01-02)

The dumps are in `../6000.7.0f1/v0100/` and the pinned tests in `../v0100.test.ts`. Every prediction held, except
that `var-fallback-empty` and `-none` do not give the same result:

- `-empty`: `Assets/_Solo/var-fallback-empty.uss (line 8, column 40): error: Empty function argument`. No rule
  of the sheet applied, and `canary` is 800 px wide. This was the only message about a probe file.
- `-none`, and `missing` in `var-shorthand`: the declaration has no value, and the earlier one does not return.
- `20-*`, `21-*`, `30-*`: no message, and `asset` equals `00-base`.
- `31-*`, `32-*`: `asset` equals `00-base`. The importer reads `fill` from `style`.

## How to run (Windows)

1. Use the capture project and the Play mode procedure of `../6000.7.0f1/README.md`. Copy
   `../probes-0.9.0/PanelDump.cs.txt` (r4) and `SvgImportDump.cs.txt` into an Editor folder as `.cs` files.
2. Panel probes, each in a new Unity process:
   `dump-solo.sh <Unity.exe> <project> panel <this folder> <out> -panelSize 800x600 -panelPixels 1`
3. SVG: copy the `svg` folder, with its `.meta` files, to `Assets/SvgProbe`. Then run
   `<Unity.exe> -batchmode -quit -projectPath <project> -executeMethod UxmlPreview.Probe.SvgImportDump.Run -svgFolder Assets/SvgProbe -svgOutput <out>/svg-import.json -logFile <out>/logs/svg-import.log`
4. Keep the import messages of each probe from `<out>/logs`.
