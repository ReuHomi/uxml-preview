# Runtime geometry on Unity 6000.7.0f1

Measured on 2026-12-12 with Unity 6000.7.0f1 (ea2b73bb28cf), Windows, DX12.
The panel used the Unity default runtime theme at 400 by 300 pixels and scale 1.
The two accepted runs agreed on all four coordinates of 371 named elements across 46 files.
An earlier run returned non-finite coordinates in ten files. Discard that entire run.

## Reproduction

1. Run `pnpm golden:emit`. Copy the generated cases to `Assets/GoldenCases` in a test project.
2. Copy the generated package from the cases folder to `Packages/com.uxml-preview.golden`.
   Supply `Assets/Fonts/Pretendard-Regular.otf` for the Korean settings screen.
3. Copy `../probes-0.7.0/PanelDump.cs.txt` into an Editor folder as `PanelDump.cs`.
   Use its command with `-probeFolder Assets/GoldenCases -panelSize 400x300`.
   Use a fresh output directory for each run. Keep the default theme.
   The recorded runs used Play mode through Unity Hub. The local entry point supplied
   the paths and stopped Play mode at completion. It waited for five player frames
   and the target root dimensions in addition to the original 20 editor ticks.
4. Run `node --experimental-strip-types tools/runtime-baseline.mjs 6000.7.0f1 <dump-directory>`
   from a clean checkout without an existing output file. The tool refuses to overwrite a capture.
5. Run `pnpm exec vitest run tests/golden/runtime-versions.test.ts`.
   Review changes to each case, element and field before updating the difference list.

`runtime-geometry.json` retains unrounded named boxes in tree order and panel metadata.
It omits the style tree, unnamed elements and screenshots. The test uses `panelToGolden`
for repeated names and rounding. Three text cases and one resource case stay outside
the coordinate score. Resource lookup warnings concern the separate resource fixture.
Unity also logged an Editor Search index exception at startup. Both captures completed.

## Results before changes to the text renderer

| Panel | Coordinates within 0.5 px | Elements with all four matches | Cases with all matches |
| --- | ---: | ---: | ---: |
| 6000.3.25f1 | 1122/1148 | 268/287 | 38/42 |
| 6000.7.0f1 | 1056/1148 | 223/287 | 38/42 |

The preview uses a deterministic text measure. These figures measure geometry.
They do not measure text fidelity or pixel agreement. The extra differences are
in `settings`. The first label reported Standard at 14 px with NotInter-Regular
on 6.3 and Advanced at 14 px with a null font definition on 6.7.
The graphics group height changed from 270 to 265. The Korean variant with
Pretendard kept its height of 270. The separate `text-size` label changed from
93 by 33 to 86 by 31. Isolate the generator and font in further measurements
before changing the runtime defaults.
