# Backlog

Work that was moved out of the current scope. We do not do it now.

Format:
```
- [Phase N] item: why it was postponed (date of the entry)
```

---

> **The first section below (entries from 2026-08-02 to 2026-08-05) is the early carry-over list.** We keep the original statements and do not update them line by line.
> Some were done later. The records are in the later sections of this file and in `docs/progress.md`. The current state in one place:
>
> | Early item | Now |
> |---|---|
> | ScrollView support | **Done** in S1 Step 5 (ScrollView in `docs/supported.en.md`). Drawing the scroll bars: item 1 of "Candidates for the next version (0.8)" below |
> | TextField / Toggle / Slider | **Done** in 0.7.0, bundles C, D and E (`SliderInt`, `RadioButton`, `ProgressBar`, `TextElement`, `RepeatButton`, `GroupBox` and `Box` are also in 0.7.0) |
> | Foldout / DropdownField | **Still not supported.** Drawn as a fallback with `unsupported-control` (`MinMaxSlider` too) |
> | Default margins per control in Unity's default theme | **Done.** Button margins in S1 Step 2 (2026-08-05), all measured values of both themes in 0.7.0 (`src/controls/theme.ts`) |
> | Matching text measurement to Unity | **Done.** Based on FaceInfo from 0.6.0 (text cohort in `docs/accuracy.en.md`), rules per generator in 0.7.0 |
> | Early items not listed here (Phase 8 and 9, automatic capture in batch mode, compatibility matrix and others) | Not judged in this table. The original statements stand |
>
> This table is an index, not evidence. Check each document and test to confirm that something is done.

- [Phase 7] ScrollView support: v0.1 is fixed at three controls (2026-08-02)
- [Phase 7] TextField / Toggle / Slider / Foldout / DropdownField: same reason (2026-08-02)
- ~~[Phase 7] Expand `<ui:Template>` / `<ui:Instance>`~~ **Done and replaced in 0.5.0.**
  The remaining limits and unmeasured items moved to the R1 list below (2026-08-25)
- [Phase 8] Select elements and edit attributes: after rendering is verified (2026-08-02)
- [Phase 9] Turn it into an Open Design plugin: after v0.1 is public (2026-08-02)
- [Undecided] Capture golden images automatically in Unity batch mode: for 30 cases, by hand is faster (2026-08-02)
- [Undecided] Compatibility matrix per Unity version: the Unity 6 line first (2026-08-02)
- ~~[Phase 7] Draw unsupported controls like a plain `VisualElement`~~ **Done in S1 Step 1**
  (2026-08-05). `resolveControl` no longer returns `null`, so the fallback is the default path (2026-08-02)
- [Phase 8] Add `dirty` to `Attribute`: changing one attribute regenerates all attributes of the tag, and
  attributes on several lines collapse into one. The gap slices used for children can be applied to attributes too (2026-08-02)
- [Phase 8] Promote gaps to siblings: when `childrenDirty` is set, comments between children disappear.
  This changes the structure, so design it together with the editing UI (2026-08-02)
- ~~[Phase 6+] Add golden cases for `Button`~~ **6 cases written (S1 Step 2, 2026-08-05).**
  The comparison with Unity remains. Run `pnpm golden:emit` and then `tools/UxmlLayoutDump.cs`, and 5 cases leave
  the `UNMEASURED against Unity` list (2026-08-02)
- [S1 Step 6] **Default margins per control in Unity's default theme USS**: the most likely thing to fail first when the `Button`
  cases are compared. Unity's theme USS gives `Button` a default `margin`/`padding`/`border`, and
  this renderer gives nothing. The evidence is `needle-mirror/com.unity.ui` (2026-08-05)
- ~~[Phase 6+] Compare visual properties with `pixelmatch` and `pngjs`~~ **We decided against automatic pixel diffs**
  (decision log, 2026-08-05). Instead there are CSS declaration goldens (`tests/render/visual.test.ts`, done in S1 Step 2) and
  the record of one visual comparison in Step 6. `pixelmatch` and `pngjs` are still in devDeps but unused (2026-08-02)
- [Undecided] Match text measurement to Unity: the line height `font-size * 1.2` is a guess.
  It needs the metrics of Unity's font asset, which is a different kind of work from the case set (2026-08-02)
- ~~[Phase 7] Replace `VAR_PATTERN` with a scanner that matches parentheses~~ **Done 2027-01-02** (`findVar` in `src/style/resolve.ts`,
  `tests/style/var-fallback.test.ts`). The fallbacks and the shorthands with `var()` were measured the same day (`v0100/`, #47).
- [Phase 8] An inherited `StyleOrigin` nests as deep as the inheritance (`inherited → inherited → …`).
  The behavior is fine, but it is awkward when the editing UI walks back along the origin chain.
  It would be better to carry the final origin flattened as well (2026-08-03)
- [After S1] The representative screen **sits on a wrapping boundary**: four 92px slots (368px) fit into 371px inside the viewport, so
  only 3px are left. If the canvas or the scroll bar differs by 4px, 4+2 becomes 3+3. The dump compares coordinates, so that is fine,
  but **the screen is fragile for visual comparison.** Make the slots narrower or the panel wider to leave room (2026-08-06)
- [After S1] The existing Unity reference values **are stored with duplicate keys**: they were dumped before the dumper had
  its suffix rule, so the 7 scroll bar parts such as `unity-dragger` appear twice, and `JSON.parse` keeps only the last one
  (horizontal, 0×0). The comparison treats them as `NOT_REPRODUCED`, so there is no effect,
  but **we once misread this as a hidden vertical scroll bar.** Dump them again cleanly in the next round (2026-08-06)
- [S2] Write `<Style src>` **in the serializer too**: reading is supported, so if we write it into generated files,
  the output becomes self-contained. Without it, a Unity developer who opens the file in UI Builder sees
  a screen without styles (2026-08-06)
- [Right after S1] **A state rule beats specificity**: confirmed by measuring pixels of the representative screen.
  Unity prefers `Button:disabled` (0,1,1) over `#DropButton` (1,0,0). In CSS the ID wins.
  Our cascade does not have this axis, so a disabled button looks exactly like an enabled one.
  **We do not know the extent of the rule**: does it beat inline styles, and what happens between states?
  The cases `state-vs-id` and `state-vs-inline` decide this with coordinates (2026-08-06)
- [Right after S1] **The opacity of nested disabled elements multiplies**: Unity draws a disabled element with
  `opacity: 0.5` (pixel measurement of the representative screen: all 3 background channels match exactly). But
  `enabled="false"` puts the whole subtree in `:disabled`, so our theme rule applies at each level and CSS multiplies it to 0.25.
  **Unity almost certainly dims only once, but we did not measure it.** There is more than one way to fix it
  (apply it only to the element that declares it, or suppress the inherited one), so we did not choose without evidence.
  Opacity does not appear in a coordinate dump, so this needs a screenshot of a nested case. `visual-nested-disabled` pins the current value (2026-08-06)

## 0.5.0 R1: Template / Instance follow-ups

Not fixed in 0.5.0. Carried over to the next track with the evidence.

- [R1 / MINOR] `unsupported-control` has no `sourceDocument`: in a tree expanded from several documents, you cannot tell
  which file a `Toggle` came from. Cloned nodes already have provenance, so pass it to the diagnostics
  too (2026-08-25).
- [R1 / MINOR] The sibling prefetch limit is 16, the core depth is 32: a URL deeper than 16 levels is not even in
  `unresolved`, so it can look like a file that was not found. This is rare in real templates, but the limits
  should match (2026-08-25).
- [R1 / MINOR] `WarningKindMap<T>` has no consumer: the sibling is exhaustive with `switch` + `assertNever`, but
  if other consumers do not use the map, the 17th diagnostic can go missing silently. Get a real
  consumer to adopt it (2026-08-25).
- [R1 / NOTE, important] C7, priority between the parent sheet and the template sheet at equal specificity:
  the template sheet is appended after `styleRoots`, so the template wins. It matched Unity only in G3-6, and
  the rule for ties is unmeasured. Colors and padding, not coordinates, can flip silently
  (2026-08-25).
- [R1 / MINOR] The identity used to detect cycles is `(name, spelling of src, from)`: `a.uxml` and `./a.uxml` differ,
  so the cycle can run once more. The bounded fail-closed at depth 32 still holds (2026-08-25).
  A host that returns an id from `resolveImport` does not have this (2027-01-02, #24): the id is compared too.
- [R1 / NOTE] `collectDependencies` collects only `<Template>` elements directly under the root: a declaration inside a
  nested VisualElement gives `[]`. By Unity convention the declarations are at the root, so the practical effect is
  small, but it needs documentation and a later extension (2026-08-25).
- [R1 / NOTE] After a template file is renamed, the new path is not watched: in a real VS Code, a rename alone left the
  existing `src` unresolved. After `src` in the entry file was changed to the new name, it was drawn again at once, and
  later edits to the new template file were watched too (2026-08-25).
- [R1 / important] The 14 external samples contain almost no templates: only 1 document uses `<ui:Template>`.
  There is almost no evidence for the template feature from external samples, so add samples of real
  template screens in the next track (2026-08-25).
- [R1 / important] Resolving the template `src` of a registry package:
  we confirmed that input that exists only in `Library/PackageCache` fails in the preview with `template-src-unresolved` and
  `package-path-not-searched`. What Unity does with the same input is
  unmeasured. This is the remaining half of X3 (2026-08-25).
- [R1 / NOTE] 24 of the 27 counterexamples from the first round were not promoted to the regular core regression tests:
  see `review/g3-adversarial`. The scan for CRLF on disk is not automated anywhere yet.
  The byte round trip of the 14 external files exists only in the re-observation test of the sibling.
  Decide in the next track whether to move it into the long-term regression tests with the other counterexamples (2026-08-25).

## 0.6.0: items that 0.5.1 handed over

> **2026-10-16, handled in 0.6.0 (release/0.6.0):** automatic `:enabled`, the 3 warnings for `states` keys, the findings for
> values (`hsl()`, `cubic-bezier()`, `space-evenly`, `opacity %`, `inherit`, `linear-gradient()`; not the `cursor` values), the
> measurement of `letter-spacing`/`word-spacing`, the element list (`nodes`) of declaration warnings, and the text and effect
> questions of the 6.3 LTS measurement (`inferred` removed in the registry). Remaining: the `unsupported-unit` kind (still never raised),
> drawing `background-position-x/-y`, measuring `-unity-font` alone, `transition` and the 6.6-only properties, and the `white-space` values.
> The original text below stays as a record.
>
> **2026-10-16, left over from the adversarial review:**
> - Checking the character range of user fonts: 0.6.0 warns only about Hangul, Han and Kana in the default font (Inter). Unity draws a character that
>   is missing from a user font with a fallback font, but this preview does not know that. **Measured effect (2026-10-20):** when a fallback glyph is
>   the first character of the last line, the box in the Unity runtime is 2px shorter (text cohort `noto-jp-zh-20-w60`, `张` is missing from Noto Sans JP,
>   13 probes in `tests/text-cohort/fallback-zh/`). If we knew the character range, we could warn or change the numbers for that line
> - Opacity of nested disabled elements: **moved to 0.7.0 (controls and themes)**, see the 0.7.0 section below
> - Label `flex-shrink: 0`: moved to the 0.7.0 section
> - Collapsing spaces: 6.3 collapses runs of spaces and drops leading spaces (`spaces.json`). 6000.0 does not collapse. The preview follows 6.3.
>   `pre-wrap` keeps spaces like `pre` (`spaces-prewrap.json`, the measuring code was fixed after the measurement). Trailing spaces are unmeasured
> - Wrapping of `white-space: pre`: **measured** (`te-wrap.json`, both versions): Unity wraps `pre` to the width too
>   (in a 60px box, `normal`, `pre` and `pre-wrap` all give two lines, and only `nowrap` gives one). The preview does not wrap `pre`, as in CSS, both when it
>   measures and when it draws. The two agree with each other but differ from Unity. A fix has to change measuring and drawing together

The principle of 0.5.1 was "do not change what is drawn, but say what was not said before".
The items below go beyond that or need a decision about values, so they were handed over (2026-10-13).

- [0.6.0] Apply `:enabled` automatically: in the Unity documentation every enabled element is `:enabled`, but
  now it is on only when it is passed in `states`. Turning it on changes the picture of screens that use `:enabled` rules
- [0.6.0] Warn when a `states` key matches no element or contains a state pseudo-class. Warn when a `states` value
  has a name outside `USS_STATES`
- [0.6.0] `unsupported-unit`: it is in `WarningKind`, but nothing raises it. Unit problems come out as
  `unsupported-property`. Decide whether to use it or to retire it in the documentation
- [0.6.0] Findings for values: `hsl()`, `cubic-bezier()`, `justify-content: space-evenly`,
  `linear-gradient()` (support in Unity 6.x not confirmed; 0.5.1 reports it as `not-uss`),
  `opacity: 50%`, the `inherit` keyword, and the USS-only `cursor` values (`link`, `resource()`) that the browser
  drops silently
- [0.6.0] `letter-spacing`/`word-spacing` are drawn but not included in text measurement
- [0.6.0] Draw `background-position-x/-y`, and find out which side wins when scale-mode and `background-*` are used
  together. Needs a visual comparison (docs/visual-check.md)
- [0.6.0] **Warnings per declaration lost the affected elements.** In a differential check against 0.5.0
  (`tests/regression/warning-diff.test.ts`), of 776 merged warnings, 515 name no element at all in 0.5.1
  (a rule declaration warning has only `at`), and 261 name only the first element
  (when warnings about values are merged into one per declaration). A consumer cannot tell which elements are affected.
  Candidates: add `nodes?: NodeId[]` to `Warning`, or an API to query per element

- [0.6.0] **Questions for the 6.3 LTS measurement: all 28 inferred judgements in the `unity` column of the registry.**
  A row with `inferred: true` is an inference, not documentation or a measurement. Decide them with a 6.3 LTS dump, and remove `inferred`
  from each decided row. The text measurement group is the most urgent, because `affectsLayout` tells consumers whether they can
  trust the coordinates.
  - Text measurement (judged as layout): `letter-spacing`, `word-spacing`, `white-space`,
    `-unity-font`, `-unity-font-definition`, `-unity-font-style`, `-unity-paragraph-spacing`,
    `-unity-text-generator`: do the width and height of an auto-sized Label change with the value?
  - Text (judged as paint): `-unity-text-auto-size` (does the text adapt, not the box?),
    `text-overflow`, `-unity-text-overflow-position` (does the ellipsis leave the box size unchanged?),
    `-unity-editor-text-rendering-mode`, `text-shadow`, `-unity-text-outline`,
    `-unity-text-outline-color`, `-unity-text-outline-width`
  - Clipping and effects (judged as paint): `overflow`, `-unity-overflow-clip-box`, `filter` (6.3+),
    `backdrop-filter` (6.6+, not in 6.3 LTS; only in 6.6 or later), `-unity-material` (6.3+)
  - Time (judged as none, for a still frame): `transition`, `transition-delay`,
    `transition-duration`, `transition-property`, `transition-timing-function`,
    `animation-play-state` (6.6+), `-unity-animation-clip` (6.6+)

## Candidates for the next version (0.8), in order

0. **Ship the default font**: include Unity's default font (Inter, an open license; it has the same FaceInfo as NotInter in the runtime) in the preview, so that text is measured with Unity's glyph widths even when no font is passed. This includes checking the license. Evidence: re-check R3-C4 and R1 (the default font of the browser differs by a few px in glyph width, and the number of lines changes). Owner decision, 2026-10-21
   - **Which official release is it? Measured (2026-11-18; not shipped yet).** `EDITOR_DEFAULT_FACE_INFO` (`src/render/measure.ts`) is
     pointSize 90, ascent 87.1875, descent -21.73295, lineHeight 108.9205. Inter v4.1 differs: -21.7089844 and 108.896484 (fixture).
     We measured the Regular TTF from the official rsms/inter release zips on 6000.3.25f1, with the same procedure as the fixtures (`tests/unity-project/font-assets/FontProbe.cs`, a new empty project,
     the defaults of `Assets/Create/Text Core/Font Asset/SDF`, and `faceInfo` as `ToString("R")` in a new process).

     | Release | Measured TTF (path in the zip) | ascentLine | descentLine | lineHeight | Compared with the default | Regular woff2 (path in the zip, bytes) |
     |---|---|---|---|---|---|---|
     | v3.0 | `Inter UI (TTF)/Inter-UI-Regular.ttf` | 86.5482941 | -21.09375 | 107.642044 | differs | `Inter UI (web)/…woff2` 88,268 |
     | v3.5 | `Inter (TTF)/Inter-Regular.ttf` | 87.1875 | -21.732954 | 108.920456 | same | `Inter (web)/…woff2` 88,816 |
     | v3.9 | `Inter (TTF)/Inter-Regular.ttf` | 87.1875 | -21.732954 | 108.920456 | same | `Inter (web)/…woff2` 92,560 |
     | v3.10 | `Inter (TTF)/Inter-Regular.ttf` | 87.1875 | -21.732954 | 108.920456 | same | `Inter (web)/…woff2` 92,704 |
     | v3.15 | `Inter Hinted for Windows/Desktop/Inter-Regular.ttf` | 87.1875 | -21.732954 | 108.920456 | same | `Inter Web/…woff2` 98,804 |
     | v3.19 | `Inter Hinted for Windows/Desktop/Inter-Regular.ttf` | 87.1875 | -21.732954 | 108.920456 | same | `Inter Web/…woff2` 98,868 |

     pointSize is 90 in all of them. "Same" means equal in the 7 significant digits in which the default is written (-21.732954 → -21.73295, 108.920456 → 108.9205).
     The constant was read from rounded text, so it is not equal down to the float32 bits (`Math.fround(-21.73295) ≠ Math.fround(-21.732954)`). When the font is shipped,
     decide whether to change the constant to the R value. In 3.x the em is 2816, and ascender 2728, descender -680 and line gap 0 give these values.
     **The candidate to ship is v3.19** (the last 3.x, Regular woff2 98,868 B). Releases not measured: v3.1–v3.4, v3.6–v3.8, v3.11–v3.14, v3.16–v3.18.
     For v3.15 and v3.19 we measured the hinted Windows TTF, while the woff2 is the web file without hinting (we assume that the vertical metrics are the same; measure again with the woff2 before shipping).
     Not measured on 6000.0.40f1.

0. **A test layer with the real measurer**: a test layer that runs all control probes again with the default measurer and the Unity font, and compares them with the dumps (an extension of `tests/text-cohort/measure-real.mjs`). The fake measuring functions did not catch C1 and R1-W. Owner decision, 2026-10-21

1. **Draw the ScrollView scroll bars**: 0.7.0 only reserves the width and does not draw them (a known difference, `docs/supported.en.md`, `docs/accuracy.en.md`).
   Unity creates two repeat buttons and a Slider under `unity-scroller` (the `a2-scrollview` dump). When we build them, remove the exclusion in the class test
   (header of `tests/contract-070/classes.test.ts`) and `NOT_REPRODUCED` in the goldens together. The condition that shows them only on overflow
   is already measured (the ScrollView section of `accuracy.en.md`). Owner decision, 2026-10-18

2. **Half-pixel rounding**: measure the rounding per alignment (left, center, right, odd and even remainders of the free space) and then decide. Unity rounds centered text up at a half pixel, and Yoga in the preview rounds the position of the text node down (the ProgressBar title, x 1px, `KNOWN_HALF_PIXEL` in `bundle-f.test.ts`). Changing how text nodes are rounded moves every text box, so measuring and predicting come first. Owner decision, 2026-10-20

3. **Spaces: trailing spaces (T6) and runs of spaces in a runtime Label (N2)**: measured (2026-10-21, `r15-tf-spaces`, `r15-label-spaces`). Runs of spaces in a Label stay with the Standard generator (the runtime panel of both versions and the 6000.0 editor) and collapse only with Advanced (the 6.3 editor). The preview collapses them everywhere, so it measures a runtime Label too narrow. Trailing spaces depend on the generator (TextField `trail     `: Standard drops them and Advanced counts them). This has to be decided together with the drawing side (how CSS treats leading and trailing spaces), so 0.7.0 only reported it. Owner decision, 2026-10-21 (T6 goes to 0.8)
   - **Handled in 0.8.0 (2026-11-18).** With Standard, a Label and similar elements keep runs of spaces and leading spaces and drop trailing spaces (both measuring and drawing). Advanced is unchanged.
     **Correction to T6:** "Standard drops them and Advanced counts them" was the value of Unity's `MeasureTextSize` (`measured` in the dump). The text box inside a TextField
     **counts trailing spaces with both generators** (`tf-trail` box: 49 runtime, 43 editor, in all four dumps). The preview already measured it that way, so we only pinned it
     (`tests/contract-080/spaces.test.ts`, `tests/text-cohort/paint-spaces.mjs`).
   - **Two assumptions measured (2026-11-18, `r8-trail` and `r8-wrap`, single dumps for both versions and both themes, every text different).** (a) Standard drops the trailing spaces of a
     Label: correct. (b) When Standard `normal` text breaks at a run of spaces, the run hangs at the end of the line and is counted: wrong. The width is the line, plus the spaces and the start of the next
     word, counted **only up to the last character that fits (not a space)**. If no following character fits, the spaces are not counted (runtime `alpha     beta` is 39; the preview had 51).
     Fixed (`339b1c6`), `tests/text-cohort/measure-spaces.mjs` 39/39

4. **Breaking width of the runtime Standard generator**: measure with more Korean cases. At present 1 case (`r1w-wrap2` `ko100`, Pretendard 100px) is 4px narrower than the rule ("when it breaks, the width up to the last character that fit, floor + 1"), and Unity uses the longest line there. The 10px case (`te10`) differs by 2px. Both are in `KNOWN_R1W` of `measure-real.mjs`. Owner decision, 2026-10-21
   - **(2026-11-18) With the rule in item 3 (b) above, both equal the Unity width** (`ko100` 83, `te10` 77). They were too wide because, in "the start of the next word", the width of the space was added when only the space fitted
     and no character did. With the owner's approval they were removed from `KNOWN_R1W` (`8459b71`). Width and height are now both judged, and they match.
   - **Remaining (owner decision):** the "drawn inside the box" rows of these two overflow by 1.1 and 1.4px (1px is allowed). The characters are inside the content box (right edge of the characters: `ko100` 80.63 / 81,
     `te10` 75.63 / 77). What overflows is the space that hangs at the end of the line in `pre-wrap` (84.14 and 78.44), which `measure-real.mjs` counts as ink. The Unity dump has no
     width per line (`measured` is the unbroken 200 and 163), so it does not show whether Unity overflows too. There are two ways to fix it: the script leaves spaces out of the ink (this changes a pinned
     file), or the drawing does not let the space hang at the end of a broken line. The tolerance was not changed

## Candidates for the next version (0.9)

- **Tabs**: Unity tab rendering is unmeasured. The font asset has m_TabWidth (32 in the fixtures). Measure tab stops before a tab
  rule is added. The preview now measures and draws a tab as one space, like the canvas measurement (0.8.0, `99ecd35`; this undid a regression in which CSS `pre` drew tab
  stops outside the box). Pointed out in the review of 2026-11-18
- **A 1px difference in TextField (review report)**: the independent review of PR #22 reported that the inner text box of the runtime `tf-plain` and the editor `tf-trail` (`r15-tf-spaces`) differs by 1px,
  and that it also does on `main`. A new measurement on 2026-11-18 (Inter and the Unity FaceInfo through `:root` `-unity-font-definition` and `resolveFont`, compared with the 6000.3.25f1
  dump) gave the same values for all 8 combinations of four fields × two themes (with `measure.ts` and `paint.ts` of both the branch and `main`). The review harness may have drawn without the Unity
  font (S3 of `paint-spaces.mjs` did). Get the steps to reproduce it and look again

## 0.7.0: controls and themes

- **Opacity of nested disabled elements**: measured (`tests/layout/unity/<version>/probe-editor/nested-disabled.json`, 6000.0.40f1 and
  6000.3.25f1, 2026-10-16). Unity gives `unity-disabled` and opacity 0.5 only to the element that has `enabled="false"`, and its descendants
  have 1. This preview gives 0.5 through the `:disabled` rule of the built-in theme, so a descendant multiplies to 0.25 (Unity 0.5, preview 0.25).
  This is a problem of the theme rule, so fix it in the 0.7.0 theme work. This decides the item of 2026-08-06 ("we did not measure it")
- Label `flex-shrink: 0`: the value of the editor theme (measured). With it, `ItemDesc.height` and `y` in `inventory` match (+2)
- **Done 2026-10-17 (bundle A, A2)**: the two items above. Disabled gives 0.5 only on `.unity-disabled`, Label and Button have `flex-shrink: 0`, editor coordinates 662/676
- **Correction 2026-10-17**: the statement in the 0.6.0 section, "Wrapping of `white-space: pre`: Unity wraps `pre` to the width too", was reversed. In `pre-wrap2` (40px,
  both versions, both themes), `pre` gives 1 line and `pre-wrap` gives 3. In `te-wrap` the 12px text fitted into the box, so it could not tell the cases apart. The preview is already right
- **Line-breaking rules (kinsoku) in the runtime theme**: the runtime panel has none, and the preview draws without them in the runtime theme (A2). In the editor theme (6.3) they
  remain a known difference (`zh` 60px). To decide whether to reproduce them in the editor theme, first define what to measure (which character pairs)

- **Solved (0.9.0 U2, decision of 2026-12-13): the kind `uss-differs-from-css` was added.** The other kinds did not change. The entry below is the record up to then.
- **A new kind that fits the `:root` warning, in the next major version that can change `WarningKind`** (decision of 2026-10-17). It now has the kind
  `version-dependent` and the reason `matches-unity`, but it is not a version difference. None of the existing 17 kinds fits (`unsupported-selector` is not
  true either, because `:root` is supported). `WarningKind` is a closed set (`WarningKindMap`, `assertNever` in vscode), so a new kind breaks the compilation of
  consumers and belongs only in a major version. Both consumers look at the reason first, so nothing is affected until then (the warnings section of `docs/api.en.md`)

### Consumer update: when uxml-author takes 0.6.0 or later

- **`font-fallback` (a new reason in 0.6.0)**: `classify` in `src/check.js` of the skill sends an unknown `reason` through `default` to
  `other`, and `judge` turns `other` into `problems`, which is **exit 1**. If the 0.6.0 core is bundled as it is, every Korean UXML without a font
  gives exit 1. The skill adds `case 'font-fallback':`, sends it to the notice channel
  (a channel that only reports, like `matchesUnity`), and **does not change the exit code**. The condition for exit 3
  (`not-rendered` + `subject.affectsLayout === true`) stays. This warning carries `affectsLayout: true`, but its
  reason is not `not-rendered`, so it does not meet the condition. The report shows `subject.missingGlyphs` and "the text height may differ by
  1 to 4px in Unity". Pinned on the core side: `tests/contract-060/review-fixes.test.ts` #4
- The `states-key` warning is read through `subject.problem` (0.6.0 D1). `aspect-ratio` is no longer an example of a layout gap

## To re-check when 6.7 LTS is released

The reference Unity version is 6.3 LTS, and the registry (`src/style/registry.ts`) holds the official tables up to
6.6. Unity 6.7 is not supported. The following is what we saw in the **6.7 beta**. When 6.7 LTS is released,
check the final table again and then decide what to register (decision of 2026-10-13).

- Source: <https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-uss/properties/reference>
  (the page says "Unity 6.7 Beta", checked 2026-10-13, 126 rows: 24 more than the 102 rows of the 6.6 table)
- The 24 additions (none of them inherits):
  - Spacing: `gap`, `row-gap`, `column-gap`
  - Stacking: `z-index`
  - CSS Grid (applies only with `display: grid`, according to the description): `grid-auto-columns`, `grid-auto-flow`,
    `grid-auto-rows`, `grid-column`, `grid-column-end`, `grid-column-start`, `grid-row`,
    `grid-row-end`, `grid-row-start`, `grid-template-columns`, `grid-template-rows`,
    `justify-items`, `justify-self`
  - Animation: `animation`, `animation-delay`, `animation-direction`, `animation-duration`,
    `animation-iteration-count`, `animation-name`
  - Other: `-unity-curvature`
- Look at these too when you re-check
  - 0.5.1 reports these names as `not-uss`. That is correct for the reference version (6.3 LTS)
  - The principles "no `z-index`", "no `display: grid`" and "no `@keyframes`" in CLAUDE.md
    (now limited to "up to Unity 6.6"). The stacking rule of the renderer (sibling order) does not change
  - Gradients, shadows and blur are not in the 6.7 beta table either. The source that says they are in development is
    "UI Toolkit development status and next milestones – November 2025"
    (<https://discussions.unity.com/t/ui-toolkit-development-status-and-next-milestones-november-2025/1698009>,
    no version given)

## Left over from 0.7.1

- **Han and Kana in the default font of the runtime panel (NotInter-Regular)**: the dump we need is the runtime panel (PanelDump,
  theme `runtime-panel`) on 6000.3.25f1 and 6000.0.40f1, with one Label each and no font set:
  `漢字`, `かな` and a mixed sentence at 10/14/20/32px, with the box w/h and `unityFontDefinition`. The current Han and Kana numbers of `font-fallback`
  (height 1–4px, width 6–87px narrower) were measured only in the editor panel (`docs/design/0.7.0-cjk-text.md`, result 3), and the message for the
  runtime theme says so. When the dump exists, confirm the numbers or remove the qualification from the message. `affectsLayout: true`
  stays, because the Hangul height in the runtime was measured (`results.json` runtime `inter-ko-*`) and there is no evidence that Han and Kana have no effect
- The font name in the runtime panel: the 6000.0.40f1 dump reports only `font=NotInter-Regular`, and the 6000.3.25f1 dump also reports the asset name
  `NotInter - Regular SDF`. The message uses `NotInter-Regular`, which both versions report
- **Update `docs/architecture.md`**: as its first lines say, template expansion and font resolution, added after 0.5.0, are missing. It has to be rewritten with the current `render()` flow
  (template expansion → theme styles → font resolution → Yoga and parts → paint). The 0.7.1 documentation round did not do this
  (owner's instruction, 2026-10-22). Until it is updated, do not cite that document as evidence for the flow, so that readers do not take an old picture for the current one

## Font asset reader (0.8.0)

An external contributor implements it. This section is what we hand over (2026-11-11).

**Implemented (2026-11-18).** The reader from PR #21 (@xAFK-BOTx) was adapted to the contract C1–C9 (`src/unity-project/font-asset.ts`). The description of the "stub" below is the
record from the time of preparation. We ran the 14 inputs of the adversarial review (`font-asset-2026-11-11/*-input.yaml`): 12 are the same, `k` is replaced by C3 (seen comes from the candidate
document), and `h` differs. The review expected a missing `m_LineHeight` to be allowed, and C5 (a later owner decision) made it `malformed`.

- **Contract**: the JSDoc of `readFontAsset` in `src/unity-project/font-asset.ts` (in `src/unity-project/index.ts` until 2027-01-02).
  `readFontAsset(text: string): FontAssetResult` is a pure function and reads no files. It is a stub now and throws `not implemented`.
  - Read: `{ format: { scriptFileId, scriptGuid, version }, sourceFontGuid: string | null, faceInfo: { pointSize, ascentLine, descentLine, lineHeight? } }`.
    `faceInfo` has the same type as the `FaceInfo` that `resolveFont` returns, and the values are float32 (`Math.fround`). In 1.1.0 `lineHeight` is always present (C5).
  - Not read: `{ unrecognized: 'not-a-font-asset' | 'unknown-format' | 'malformed', seen: { script?, version? } }`, without `faceInfo`.
  - The JSDoc of `readFontAsset` is the source of the rules C1–C9 (owner decision after the adversarial review of 2026-11-11). In short:
    C1 The candidate document is the first MonoBehaviour document in file order whose `m_Script` (both fileID and guid) equals a row of the table. Do not look for a second candidate.
    C2 If the `m_Version` of the candidate is not in the table, or the line is missing, the result is `unknown-format`.
    C3 `seen` comes from the candidate document, without a candidate from the first MonoBehaviour document, and without that it is `{}`. If a line is missing, the key is missing (not an empty string).
    C4 A value runs from after `key: ` to the end of the line (without CR and LF). It is not trimmed, and YAML comments and quotes are not interpreted.
    C5 In 1.1.0, `m_PointSize`, `m_AscentLine`, `m_DescentLine` and `m_LineHeight` are all required. If one is missing, or the `m_FaceInfo` block is missing, the result is `malformed`.
    C6 Only direct fields of `m_FaceInfo` are read. C7 A number is a complete decimal with an optional sign and exponent. If text follows it, or it is not finite after `Math.fround`, the result is `malformed`.
    C8 `sourceFontGuid` comes only from the candidate document. A missing line or an empty value is null, and anything other than 32 hexadecimal digits is `malformed`.
    C9 A read result has no `unrecognized` or `seen` key, and a result that was not read has no `format`, `sourceFontGuid` or `faceInfo` key.
  - **Clarification (owner decision of 2026-11-18: accept only the form that Unity writes; the meaning of C1–C9 does not change).** fileID is an integer without a sign and without
    leading zeros; "+19001" and "019001" equal no row. A field line is "key: value" (one space after the colon), or exactly "key:" for an
    empty value; "key:value" is not a field. The m_FaceInfo block starts only at the exact line "  m_FaceInfo:"; a line with a trailing
    space is not the block start. A line ends only at LF. U+2028, U+2029 and a CR that is not before LF are characters of the value (review P2, `5ce6fdf`).
  - unmeasured: two candidate documents in one file
  - unmeasured: when Unity writes an empty or missing m_SourceFontFileGUID
  - unmeasured: a missing m_LineHeight
  - For these three, the rules only fix one result. Whether Unity writes such files was not measured. Review record: `docs/reviews/font-asset-2026-11-11/` (untracked).
  - `KNOWN_FONT_ASSET_FORMATS` holds only rows that a fixture proves. There is one row now: Text Core `m_Script {fileID: 19001, guid: 0000000000000000e000000000000000}`,
    `m_Version 1.1.0`, `measuredOn: ['6000.0.40f1', '6000.3.25f1']`. A TextMeshPro asset has the same `m_Version` but a different `m_Script`, so it is not a row.
- **Fixtures**: `tests/unity-project/font-assets/<unity-version>/<font>/` (Inter v4.1, the Noto Sans KR variable font, both Unity versions,
  one TMP). The method, the sources, the SHA-256 values and the document order are in the `README.md` of that folder.
- **Pinned tests**: `tests/unity-project/font-asset-fixtures.test.ts` (Unity output) and `tests/unity-project/font-asset-synthetic.test.ts` (synthetic input).
  There are 47, and all fail with the stub. Do not change the expectations to match the implementation.
- Measured differences between the two versions: `m_EditorClassIdentifier`, `m_IsMultiAtlasTexturesEnabled`, `m_ClearDynamicDataOnBuild`, and the order of the YAML documents.
  Both versions write `m_CreationSettings.sourceFontFileGUID`.

Unity 6.7 LTS: repeat the measurement, then add one row and one fixture.

## Left over from the 0.9.0 T review (PR #30)

- We measured the line spacing of Arial and Jua in the Unity 6.7 runtime. Both generators use lineHeight.
- We measured 238 text heights per script, each in its own process. No row differs from the existing height.
- `text.json` and `controls.json` hold values picked from the original dumps. Add the original PanelDump files to the repository.
- Unity picks the default runtime font from the OS fonts. The preview uses Windows metrics (Arial, Malgun Gothic) and does not warn.

## Left over from the 0.9.0 Y follow-up (wrap containers)

- Relative insets (`top`/`left`, px) are applied as in Unity for stretch, center and flex-end (`m2/y-wrap-inset.json`).
  `bottom`/`right`, `%` and `wrap-reverse` are unmeasured. They follow Yoga's own rules.
- A clue for `wrap-container-height`: in a column wrap container with one line (width 180px), Unity stretches a stretch child to the container width of
  180px (`cs-a` 178 = 180 − margin 2). yoga-layout 3.2.1 stretches it to the width of the line (the widest child, 2px), and
  the height of `cs-a` becomes 22 instead of 20. This is a size problem, so correcting coordinates cannot fix it. Several lines and the row direction are unmeasured.

## Cleanup after 0.9.0 (2026-12-14)

### Measurement items closed within 0.9.0

These items were marked "dump needed" during the 0.9.0 work. All of them now have a 6000.7.0f1 dump, and a test reads that dump.
On 2026-12-14 we ran these tests again on `main` (`1186dee`) and confirmed that they pass.

| Item | Dump | Test | State |
|---|---|---|---|
| Does a negative `z-index` go below the background of the parent and grandparent? | `m2/zindex-neg-depth.json` | `tests/contract-090/x1-zindex-negative.test.ts` | Closed. The preview also draws it below the background of the parent, by the CSS rules (`f633cd9`) |
| Does an explicit `z-index: 0` create a stacking context? | `m2/zindex-open.json` | `tests/contract-090/x1-zindex-open.test.ts` | Closed (`ea37687`) |
| A value that cannot be read (`align-items: bogus`) | `m2/godot-invalid-value.json` | `tests/layout/unity/m2.test.ts` (G A11) | Closed |
| Line spacing in the editor theme (Jua) | `t-line-advance-jua-editor.json` | `tests/contract-090/t-line-advance-editor.test.ts` | Closed |

### Remaining items

- **Stretch size in a column wrap container with one line (`wrap-container-height`)**: the item from the "0.9.0 Y follow-up" section above.
  Unity stretches a stretch child to the container width, and yoga-layout 3.2.1 stretches it to the line width. This is a size difference, so do not fix it by correcting coordinates.
  Several lines and the row direction are unmeasured. Next step: dump probes for several lines and the row direction on 6000.7.0f1, and then see whether there is something to fix in Yoga.
- **The section "To re-check when 6.7 LTS is released" above was handled in 0.9.0.** The reference version is now 6.7, and the registry holds 127 names (0.9.0 U).
  The statements in that section stay as a record of that time.

- ~~**Two imports of one file in one scope**~~ **Measured and done, 2027-01-02** (6000.7.0f1, `v0100/dup-import.json`): the last
  place where the file is named counts, in every spelling, and also when two sheets import it or a `<Style>` names it too.
- **`style="..."` in an SVG (2027-01-02, from the #46 probe)**: Unity 6000.7.0f1 reads `fill` from it, and it wins over the `fill`
  attribute (`v0100/svg-import.json`, `31-*` and `32-*`). `prepareSvg` refuses the whole image. Inkscape writes its shapes this
  way. To support it, parse the declarations into the attributes that the function already checks. Only `fill` is measured.
- **The natural size of a VectorImage (2027-01-02, from the #46 probe)**: a 48 x 32 SVG whose shapes do not fill the viewport
  imports as 40.12 x 27.55 with `preserveViewport: 0`, the setting of the capture's `.meta` files. The preview uses the viewport
  size. Measure an `<ui:Image>` with both values of the setting before you change anything; `prepareSvg` does not read the `.meta` file.
- **An empty fallback outside a rule value (2027-01-02, from the #47 probe)**: `var(--x, )` in a rule makes Unity refuse the sheet.
  Inline styles and custom properties are unmeasured, so they get only the "could not be resolved" warning.

### Unity LTS support periods and the regression table

This follows the official Unity pages (checked 2026-12-14). Unity publishes only the month, not the day.

| Version | Official wording | Source |
|---|---|---|
| 6.0 LTS (6000.0) | "supported through October 2026" (already over) | <https://unity.com/releases/unity-6/support> |
| 6.3 LTS (6000.3) | "two-year LTS until December 2027" | <https://unity.com/releases/unity-6/support>, <https://unity.com/releases/unity-6> |
| 6.7 LTS (6000.7) | "two years", released 2026-12-09. The end month is not published yet | <https://unity.com/blog/unity-6.7-lts-is-now-available> |

Unity Enterprise and Industry subscribers get one more year for all three versions. This preview follows the general support period.

- **Rule for removing the 6.3 regression table (owner decision, 2026-12-14)**: do not make new 6.3 measurements. In the first release after general support for Unity 6.3 LTS
  ends, remove the 6.3 regression table (the regression row in the README, the 6.3 sections in `docs/accuracy*.md`, and the replay tests that are only for 6.3).
  Before you remove it, check the actual end date again at the sources above.
- **The 6000.0.40f1 editor numbers**: the editor theme row in the README is a 6000.0.40f1 measurement. Support for 6.0 LTS is over.
  The owner decides whether to replace the row with a 6.7 editor measurement or to keep it only as a record.
