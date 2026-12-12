# M2 probes (0.9.0): Unity 6.7 measurement bundle

These probes give the measurements that L, P, X1, X2, X3, N and the godot-uxml
conflicts need. The judgment tests are in `../m2.test.ts`. They were written
before the dumps. A probe without a dump is skipped.

## What each probe measures

| Probe | Work | Question | Read from the dump |
|---|---|---|---|
| `gap` | L | Coordinates of gap, row-gap, column-gap, wrap, override, `%` gap | boxes |
| `gradient` | P | Direction forms, stops, interpolation, border box, size, tint | pixels |
| `gradient-five` | P | Five stops (the manual documents four) | pixels, canary |
| `gradient-radial` | X2 | `radial-gradient(ellipse at center, ...)` | pixels |
| `gradient-radial-circle` | X2 | `circle` (the manual: coerced to ellipse) | pixels, canary |
| `zindex` | X1 | z-index between siblings and beyond siblings | pickedAtCenter, pixels |
| `box-shadow` | X3 | Offsets, blur, spread, inset, no colour, none | pixels |
| `box-shadow-color-first` | X3 | Colour before the offsets | pixels, canary |
| `box-shadow-two` | X3 | Two shadows | pixels, canary |
| `filter-builtin` | filter | The 6.7 built-in functions | pixels |
| `filter-brightness`, `filter-saturate` | filter | Functions that the 6.6 notes name and the 6.7 list does not | pixels, canary |
| `godot-selected` | G (A6) | Does `:selected` act like `:checked`? | boxes |
| `godot-invalid-value` | G (A11) | Does `align-items: bogus` win and apply the zero value? | boxes |
| `godot-font-size-percent` | G (A13) | What is `font-size: 50%` a percent of? | style `fontSize` |
| `godot-flex-single` | G (A14) | `flex: 2` and `flex: 30px` | boxes |
| `namespace-full-button`, `namespace-other-label` | N (F1) | Type that Unity creates | type, canary |

Text measurements (ATG generator, fonts) are not in this bundle. They belong to T.

A probe that can stop the styling of a file (an unknown value or function) is in its
own file. Its last element `canary` must keep its width of 33 px.

## Dumper

Use `PanelDump.cs.txt` in this folder (r4). It is the 0.7.0 runtime panel dumper with
three additions. It does not change the coordinates.

- `pickedAtCenter` for each element: the element that `panel.Pick()` returns at the
  centre of the element.
- `pixels` for each element with class `m2-px`, when you give `-panelPixels 1`. These are
  the panel colours at the centre, 2 px inside each edge and 3 px outside each edge.
- A struct value with no `ToString()` of its own is written as its fields.

Each pixel probe starts with two calibration boxes. `cal-rows` is red at the top and blue
at the bottom. `cal-grey` is rgb(128, 128, 128). If the dump shows other colours there,
the row order or the colour space of the dumper is wrong. Then no colour test in that
file is valid. Report this. Do not change the tests.

## How to run (Unity 6000.7.0f1, Windows)

Use the same project and Play mode procedure as `../6000.7.0f1/README.md` (Reproduction,
steps 1 to 3), with these changes:

1. Copy `PanelDump.cs.txt` from this folder into an Editor folder as `PanelDump.cs`.
   Replace the 0.7.0 file.
2. Dump each probe alone in a new Unity process. Use `../dump-solo.sh` with the `panel`
   dumper, or do the same steps by hand:

   ```
   dump-solo.sh <Unity.exe> <project> panel tests/layout/unity/probes-0.9.0 <out> -panelSize 400x300 -panelPixels 1 -panelPng <out>/png
   ```

3. Keep the default runtime theme. Do not use `-panelSkin editor`.
4. Copy each `<probe>.json` to `tests/layout/unity/6000.7.0f1/m2/`. Keep the PNG files
   outside the repository unless a test needs one.
5. Run `pnpm exec vitest run tests/layout/unity/m2.test.ts`.
6. A failed test is a finding, not an error in the dump. Record it. Do not edit the
   expectations. A change to the preview, or a correction of the source of an
   expectation, goes into a new commit.

Also record these items by hand (no probe can measure them):

- Does a custom control with `UxmlFactory`/`UxmlTraits` compile on 6000.7.0f1?
  Record the warnings and errors.
- The console warnings for `gradient-radial-circle`, `gradient-five`,
  `box-shadow-two` and `godot-invalid-value`.
