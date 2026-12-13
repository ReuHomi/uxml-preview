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
93 by 33 to 86 by 31.

## Runtime text measurements

Codex Astra 6.3 measured the runtime panel in Play mode on 2026-12-12 (KST).
The Windows editor, graphics API and scale were the same as above.
Two 400 by 300 runs agreed on all boxes in 37 inputs. Two 800 by 600 runs
agreed on the 43 inputs they shared. The last run also included the scroll test.

1. Use the panel probe above with the runtime theme. Copy `text.uxml` and the
   golden `settings` pair into the test project. Keep the original settings USS.
   Add `Label { padding: 0; margin: 0; }` only for the text probe.
2. Test each font with the generator unset, `advanced` and `standard`.
   Apply the declarations to `.column` or `.settings`. Leave the font unset for
   `auto`. Otherwise set `-unity-font-definition` to a project URL under
   `Assets/Fonts` for Inter-Regular.ttf, Inter.asset or Pretendard-Regular.otf.
   Apply Hover to the button with class `force-hover`. Capture the 400 by 300 panel.
3. For each string and size in `text.json`, place a Label with zero margin and
   padding in a column with `align-items: flex-start`. Capture the default and
   explicit Standard runs. Use the UXML line feed entity for embedded newlines.
4. At 800 by 600, run `c-whitespace`, `c07-TextField`, `g-clamp`, and `c-edge`
   from `../probes-0.7.0`. Run `scroll-text.uxml` and the first two Labels in
   the playground text example at 20px with zero padding and margin.
5. Run `pnpm exec vitest run tests/layout/runtime-text.test.ts tests/golden/runtime-versions.test.ts`.
   Run `pnpm test:text` with the fonts and browser in `tests/text-cohort/README.md`.

`text.json` contains selected Unity box measurements in px. The matrix uses
width for plain and runs and height for all other dimensions. Graphics is the
GroupBox height in settings. The scripts and Latin rows contain heights.
`controls.json` contains selected layout rectangles. The scroll test checks
the label after layout. MeasureTextSize gave 186 by 16 in both views.
The label used 200 by 16 without overflow and 176 by 32 with overflow.
The default and hovered buttons kept the same height. The background changed
from #bcbcbc to #d1d1d1. The border changed from #959595 to #808080.

The default generator was Advanced. Standard retained runs of spaces and gave
a blank Label a zero text height. Advanced gave a blank Label 17px at 14px.
An empty Label had no text height. With either generator the graphics group
was 265px with the default face and 270px with each project font.

The default font definition was null. The loaded TextCore faces below match
the height series. We infer the face from those measurements. The probe did
not identify a face for each individual glyph.

| Face | Point size | Ascent | Descent | Line height |
| --- | ---: | ---: | ---: | ---: |
| Arial SDF | 90 | 81.47461 | -19.0722656 | 103.491211 |
| Malgun Gothic SDF | 90 | 97.9541 | -21.75293 | 119.707031 |

## Results with the 6.7 runtime defaults

| Panel | Coordinates within 0.5 px | Elements with all four matches | Cases with all matches |
| --- | ---: | ---: | ---: |
| 6000.7.0f1 | 1121/1148 | 268/287 | 38/42 |

The 65 corrected values are all vertical coordinates or heights in `settings`.
The remaining 27 differences are 12 in inventory, 2 in percent-without-parent-size,
7 in settings and 6 in settings-ko. The test replays the earlier comparison and
checks the remaining keys against `runtime-differences.json`. The fixed-width
measurement excludes the four cases marked for text or resources.

On Windows, Chrome 158.0.8127.108 gave 38px for the 60px Korean label, as did
Unity. It gave 56px for the Japanese and mixed labels. Unity gave 57px.
The single fallback face cannot reproduce every mixed run. On the 119 script
heights per generator, Advanced matched 112 and Standard matched 108.
The test pins the signed errors for each string and size. The maximum errors
were 1px and 3px. Recheck these rows when per-run font selection changes.
The browser can substitute another font if Arial or the fallback is absent.

### Percentage font sizes

The browser test reports two separate T2 tables. The 6.7 table compares the
percentage input with the 6000.7.0f1 runtime and editor dumps in `t2/`.
Its box checks use the distinct-string captures so that each label has a unique
text in its probe. The test also prints the matching repeated-string box from
`t2-percent.json` for comparison; the distinct-string capture supplies every
box expectation.
The table checks painted font size, letter spacing, and box height exactly,
with width within 1%. The separate pixel controls check that percentages resolve
to the same sizes as their pixel equivalents.

The regression table keeps the original eight 6.3 checks. It replays the 6.3
resolved pixel sizes and reports its count separately from the 6.7 table. Both
tables must pass for the script to exit successfully.

### Line advance and script heights (2026-12-13 KST)

Windows, 6000.7.0f1, PanelDump r4, runtime theme, 400 × 300 at scale 1.
Run each line-advance UXML file in its own process. Copy Windows Arial to
`Assets/Fonts/Arial.ttf` and Jua Regular to `Assets/Fonts/Jua-Regular.ttf`.
The adjacent JSON files are the original dumps. The repository excludes the fonts.

| Probe | Default Advanced | Project Advanced | Project Standard |
| --- | ---: | ---: | ---: |
| t-line-advance (Arial) | 46 | 46 | 46 |
| t-line-advance-jua | 46 | 45 | 46 |

For the editor check, run the same Jua probe in a new process with
`-panelSkin editor`. The raw output is `t-line-advance-jua-editor.json`.
The default Inter label measures 49 px. Jua measures 45 px with Advanced
and 46 px with Standard, as on the runtime panel.

At 20 px, Jua has a first-line span of 20 px and a line advance of 25 px.
Advanced rounds the total up. Standard takes the floor and adds 1 px.
The 6.3 Advanced tests replay the ascent-to-descent span as the line advance.
The original 6.3 metrics and expected values stay in their fixtures.

For each string in `text.json`, run each of the seven sizes with each generator.
Use one process per sample. Put one Label in a column with align-items set to
flex-start. Set margin and padding to zero. Use the runtime default for Advanced
and set -unity-text-generator to standard in USS for Standard.
`script-heights-r4.json` records the Label heights in size order.
The `script-heights/` folder contains the 238 raw PanelDump files.
Each file name gives the generator, zero-based string index and font size.
The test rebuilds the table from these files. It also checks the SHA-256
of their UTF-8 contents in file name order with LF line endings.
All 238 heights match the historical table. No signed error changed.

### Isolated runtime text measurements (2026-12-13 KST)

Unity 6000.7.0f1 on Windows. PanelDump r4, runtime theme, 400 × 300 at scale 1.
Each of 63 separate editor processes loaded one text control in a column.
The editor used two copies of the same probe project. The launch wrapper
selected one folder, set the output and panel size, and restarted the editor.
It did not change the measurement or JSON routines.

Use PanelDump r4 from `tests/layout/unity/probes-0.9.0/PanelDump.cs.txt`
at commit `4061708`. Run the following commands from this directory.

1. Run `node text/solo.mjs <empty-directory>`. Copy the folders into the
   Unity project. Each folder contains one UXML file and the matching USS.
2. Run `UxmlPreview.Probe.PanelDump.Run` in a new Unity process for each
   folder. Set `-probeFolder` to that folder, `-panelSize 400x300` and
   `-probeOutput` to a separate output directory. Use the runtime theme.
3. Compare the new output with the 63 raw JSON files in `text/`.
   Run `node text/solo.mjs` to check the committed files and list width changes.
4. Run `node text/summarize.mjs <output-directory>` to generate copies of
   both summaries and check them against the committed files. Omit the
   directory to check without writing. The tests still read both summaries.

The 39 original inputs kept their widths and heights. This includes 24
isolated `Abc` controls with the `pair-` prefix and 15 other inputs.
The 24 additional controls use distinct strings. Their heights and states
match the paired controls. Only the following widths changed, in px.

| Font size | Text | Abc width | New width |
| --- | --- | --- | --- |
| 11 | Abb | 19 | 20 |
| 12 | Abd | 21 | 22 |
| 13 | Abe | 23 | 24 |
| 14 | Abf | 25 | 22 |
| 15 | Abg | 26 | 27 |
| 16 | Abh | 28 | 29 |
| 17 | Abi | 30 | 25 |
| 18 | Abj | 32 | 27 |
| 22 | Abl | 38 | 32 |
| 24 | Abm | 42 | 50 |
| 26 | Abn | 45 | 47 |
| 28 | Abo | 49 | 50 |
| 30 | Abp | 52 | 54 |
| 32 | Abq | 56 | 57 |
| 36 | Abr | 63 | 57 |
| 48 | Abt | 83 | 73 |
| 60 | Abu | 104 | 107 |
| 90 | Abw | 156 | 176 |

`text/panel-fields.json` contains only the fields used from 31 earlier
PanelDump r3 captures. The matrix and script rows use 400 × 300 captures.
The control rectangles use 800 × 600 captures. The Latin heights come
from the new r4 pairs. The script checks the default matrix against r4.
Both summaries match the existing files. No pinned value changed.
