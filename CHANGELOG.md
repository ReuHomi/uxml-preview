# Changelog

## Unreleased

### Added

- **`resolveImport` may return `{ text, id }`** (#24). The id names the file, and the core passes it back as `from` for
  every reference inside that file, in stylesheets and in templates. Use it when references are relative: from the
  second level on, a URL alone did not say which file it came from, so two `@import "Base.uss"` chains got the same
  `from` and one of them lost its styles. Imports that lead to one id share one sheet, and a template cycle ends when it
  comes back to a file. A host that returns a string gets the same calls and sheets as before. Code that calls a `TemplateResolver` itself must now accept the object too. New types: `ResolvedImport`, `ImportResult`.
- **`readFontAsset` and `KNOWN_FONT_ASSET_FORMATS` in the main entry** (#48), with their types. They need no Node API, but
  `uxml-preview/unity-project` does, so a browser bundle could not use them. That entry still exports them.
- **`unityEffect: sheet-not-imported`** (#47). `var(--x, )` in a rule gets an `invalid-value` warning at the value, because Unity
  6000.7.0f1 refuses the whole USS file for it. The preview still draws the rest of the file. The kinds of `unityEffect` are a
  closed set, so a consumer that switches over them must add this one.
- **`prepareSvg` accepts `shape-rendering`, `text-rendering`, `image-rendering` and `color-rendering`** and drops them (#46).
  They refused the whole image before. Unity 6000.7.0f1 imports the same mesh with and without them.

### Changed

- **A stylesheet that is named twice in one scope counts at its last place**, as on Unity 6000.7.0f1. With
  `@import "x.uss"; @import "mid.uss"; @import "x.uss";` the preview used `mid.uss`, and now uses `x.uss`. The same holds when two
  sheets import one file, and when a `<Style>` names it too.
- `buildGuidIndex` reads the `.meta` files in parallel: 2.7 s to 1.6 s for 20,000 files on Linux. Two assets with one GUID give the
  same answer as before (#49).
- `resolveStyles` builds the class list of an element once, not once per rule: 94 ms to 38 ms for 500 rules on 500 elements (#51).
- A Standard text with leading is painted as one element per paragraph, not one per character (#50).

### Fixed

- An `@import` that could not be loaded took the rules of any other sheet in the document with the same URL, also from
  another `<Style>` scope. The warning was there, and the picture was wrong. It now applies nothing (#24).
- The location in two template warnings. A `<Style src>` that a template could not load reported `from: null`, not the
  template. A sheet that several sheets import reported the last importer, not the one that `resolveImport` received.
- `var()` with parentheses in its fallback. `color: var(--c, rgb(1, 2, 3))` with `--c: #ff0000` gave `#ff0000)`, without a
  warning. A fallback with two functions side by side, such as a gradient, also came out broken. The closing parenthesis
  is now the one that matches the opening one (#47).
- `margin`, `padding`, `border-width`, `border-color`, `border-radius` and `flex` with `var()` are split after the substitution, as
  `gap` was. `margin: var(--m)` with `--m: 4px 16px` set no margin, and `flex: var(--f)` with `--f: 2` became a basis of 2
  px. Measured on Unity 6000.7.0f1 (`v0100/var-shorthand.json`, #47).
- In the editor theme, a wrapping Standard text of exactly 18 px lost its spaces and did not wrap (#50).
- Combining marks in a Standard text with leading were painted apart from their letters (#50).
- A property name that JavaScript objects also have, such as `constructor: 5px`, threw an error. It now warns as `not-uss`.

## 0.9.0 — 2026-12-13

### Breaking

- **New `WarningKind`: `uss-differs-from-css`** (U2). The `:root` warning moves to it from
  `version-dependent`; its reason stays `matches-unity`. `WarningKind` is a closed set, so a consumer that
  switches over every kind (`assertNever`, `WarningKindMap`) must add a branch. No other kind changed.
- An Instance of an undeclared template is dropped from the expanded tree, as Unity drops it at import.
  It was an empty TemplateContainer.

### Added

- **`gap`, `row-gap`, `column-gap`** (Unity 6.7+) are laid out by Yoga. `gap` is
  `<row-gap> <column-gap>?`; one value sets both. Measured on Unity 6000.7.0f1
  (`tests/layout/unity/6000.7.0f1/m2/gap.json`, every box within 0.5 px).
  They no longer raise the `not-rendered` warning. A value the preview cannot read
  (`2em`, three values) is warned per longhand and laid out without a gap.
- **`background-image: linear-gradient()`** (Unity 6.7+) is drawn. The forms are the ones the
  Unity 6.7 manual lists: an angle (`deg`, `turn`, `rad`, `grad`) or `to <side-or-corner>`, and
  color stops with an optional `%` or `px` position. Measured on Unity 6000.7.0f1
  (`m2/gradient*.json`): the gradient fills the border box (under the border too), and
  `background-size` and the tint do not apply to it. It keeps one `version-dependent` warning:
  6000.0 and 6000.3 draw a warning icon.
  More than four stops, and forms the manual does not list, are `invalid-value`.

- **Unity 6.7 is the reference version.** The property registry lists the 127 names of the Unity 6.7
  USS reference (25 new since 6.6), each with the release that added it. A valid 6.7 property the
  preview does not draw is `not-rendered`; `display: grid` is laid out as flex and warned (U).
  Unity 6.3 stays as a separate regression table; its values are kept, not merged into the 6.7 numbers.
- **Runtime geometry on Unity 6.7** (M): the golden cases are measured on a 6000.7.0f1 runtime panel
  (`tests/layout/unity/6000.7.0f1/`), 1121/1148 coordinates within 0.5 px (6.3 regression: 1122/1148).
  A missing element or a non-finite coordinate now counts as a difference.
- **`uxml-preview/svg`** (S1): an optional entry that checks a static SVG before a host gives it to the
  preview. It rebuilds the image from permitted elements and attributes and rejects scripts, external
  references and unsupported drawing operations, with a reason and no URL. New dependency `saxes` (ISC).
- **`<ui:Image>` sources are measured before layout** (S2): an Image with a source gets its natural size,
  `scale-mode` is applied, and a white icon takes the tint color. A rejected image is a placeholder; the
  original URL is not loaded.
- **`box-shadow`** (Unity 6.7+, X3) is drawn: one shadow with offsets, blur, spread and `inset`, opaque black
  when no color is given, the color before or after the lengths. A valid shadow raises no warning; a list
  of shadows is `invalid-value`. Measured on 6000.7.0f1 (`m2/box-shadow*.json`, 126 pixel samples).

### Changed (measured on Unity 6000.7.0f1, M2 dumps in tests/layout/unity/6000.7.0f1/m2/)

- **Template slots and `content-container`** (G): an Instance child with `slot="X"` goes into the
  template element with `slot-name="X"`; any other child goes into the element marked
  `content-container` (the first one when there are two), or into the TemplateContainer when there is
  none. A content container that is itself an Instance hands the child on to its own template's content
  container. An unknown slot name goes to the content container, as Unity does after its console error,
  and `template-slot-unsupported` now reports only that case (reason `invalid-value`). Measured on
  6000.7.0f1 (`m2/g-template-slots.json`).
- **`<Template path="…">` is not read**, as on 6000.7.0f1: the Instance shows Unity's
  `Unknown Template: 'Name'` Label, and `template-not-declared` is reported. An Instance of a template
  with no declaration at all is dropped with its children, as Unity drops it at import
  (`m2/g-template-undeclared.json`); it was an empty TemplateContainer before.
- **Runtime text uses the Unity 6.7 defaults** (T): Advanced when the stylesheet does not choose a
  generator, the measured Arial / Malgun Gothic metrics for the default face, and TextCore 1.2.0 font
  assets. Every later line of text advances by the face's line height on both generators and both themes
  (`t-line-advance*.json`); 6.3 Advanced used ascent − descent and is replayed only in the 6.3 tests.
- **Percentage font sizes on 6.7** are checked against their own dumps (`6000.7.0f1/t2/`, runtime and
  editor themes); the 6.3 pixel reading stays as a separate regression table.
- **Control names follow their namespace** (N): `<UnityEngine.UIElements.Button>` is a Button; a
  built-in name in another namespace (`<x:Label>` with `xmlns:x="Some.Other.Ns"`) is drawn as Unity draws
  it, a Label reading `Unknown type: '…'`, and reported as `unsupported-control`. Custom names such as
  `HealthBar` keep the existing fallback.
- Children of a wrapping container keep their cross-axis margins (Y). yoga-layout 3.2.1 drops the
  leading margin of a `flex-start` child and centres the border box of a `center` child in the
  multi-line pass; Unity applies the margins (`m2/y-wrap-margin.json`, and the 8 px offset in every
  M2 pixel-stage dump). The preview corrects the boxes after layout. `wrap-reverse` is measured for
  rows; `center` under `wrap-reverse` is not corrected (unmeasured). The same pass drops the relative
  inset (`top`/`left`) of a `stretch`, `center` or `flex-end` child; Unity keeps it
  (`m2/y-wrap-inset.json`), and so does the preview now (px `top`/`left` measured; `bottom`/`right`,
  `%` and `wrap-reverse` follow Yoga's rule, unmeasured).
- A gradient with more than four stops keeps the first four, as Unity does. Unity places all the
  stops first (five stops: 0/25/50/75/100%), so the four keep those positions.
- `:selected` matches what `:checked` matches. Unity does not document it, so it is still warned.
- `font-size: <percent>` is a percentage of the parent's size (Unity 6.7). The warning says that
  6000.0 and 6000.3 read it as pixels (`version-dependent`).
- `flex: <length>` alone is `0 1 <length>`, not `1 1 <length>`.
- `radial-gradient()` is drawn (X2), as measured on 6000.7.0f1 (`m2/gradient-radial*.json`): CSS with
  the default extent farthest-corner; `circle` stays a circle although the 6.7 manual says it becomes
  an ellipse. Explicit radii are not in the manual and are `invalid-value`.
- `z-index` is drawn (X1) and stacks by the CSS rule, as measured on 6000.7.0f1 (`m2/zindex.json`,
  `zindex-open.json`, `zindex-neg-depth.json`): every integer is a CSS `z-index`. A child can rise over
  its parent's later sibling; an explicit `0` traps a child's higher value; a negative value goes under
  its parent's and grandparent's backgrounds, but not under an ancestor that has a z-index. The panel
  root is the stacking context, so nothing falls under the host page.
- `gap: var(--g)` is split after the variable is substituted, so `--g: 4px 16px` gives two gaps
  (Unity 6000.7.0f1, `m2/gap-var.json`).
- A gradient stop color that is not a color (`bleu`, `rgb(bad)`) is not drawn and is `invalid-value`.
- `linear-gradient()` is no longer reported as `not-uss`. `radial-gradient()` is drawn (X2).
- An `Instance` written directly inside another `Instance`, with or without `slot`, is expanded.
  Previously, it was dropped. When the children of an Instance hold another expanded Instance, Unity finds none of the outer
  template's slots: the slot children go to the content container and the error lists no slots. The
  preview does the same (`m2/g-slot-instance.json`; measured with an inner template that has no slots).
- A slot child keeps the namespace bindings of the file it is written in, the `Instance` element included.
  Previously, it inherited the bindings of the receiving template (`m2/g-slot-ns-a/b/c.json`).
- The declaration files give each relative import its `.js` extension, so a consumer on
  `moduleResolution: NodeNext` type-checks without TS2834. `pnpm check:consumer-types` checks this.

## 0.8.0 — 2026-11-18

Reading Unity font assets, and spaces that follow the text generator.

### Added

- **`readFontAsset(text)`** on `uxml-preview/unity-project` (Node only): reads the `faceInfo` of a
  Unity Text Core font asset (`.asset` YAML), so a host can answer `resolveFont` without Unity.
  Pure; never throws. Read: `{ format, sourceFontGuid, faceInfo }`, all four FaceInfo values as
  float32. Not read: `{ unrecognized: 'not-a-font-asset' | 'unknown-format' | 'malformed', seen }`.
  The rules C1–C9 are in its JSDoc. It accepts only the form Unity writes: a line ends only at LF
  (U+2028, U+2029 and a lone CR are part of a value), a field is `key: value` or `key:`, fileID has
  no sign or leading zeros, and the `m_FaceInfo` block starts only at the exact line `  m_FaceInfo:`. Types: `FontAssetResult`, `FontAssetRead`, `FontAssetNotRead`,
  `FontAssetFormat`, `KnownFontAssetFormat`.
- **`KNOWN_FONT_ASSET_FORMATS`** with one row: Text Core
  `m_Script {fileID: 19001, guid: 0000000000000000e000000000000000}`, `m_Version 1.1.0`,
  measured on 6000.0.40f1 and 6000.3.25f1. A TextMeshPro asset is `not-a-font-asset`.
- **The reader** comes from PR #21 by @xAFK-BOTx, adapted to the contract rules C1-C9.
- **Font asset fixtures** in `tests/unity-project/font-assets/` (Inter v4.1 and Noto Sans KR on both
  Unity versions, one TextMeshPro asset; OFL licenses beside each, font files not in the repository),
  47 pinned tests, and `CONTRIBUTING.md`.

### Behavior changes

- **Spaces follow the text generator** (measured: `r15-label-spaces`, `spaces.json`). On the Standard
  generator (the runtime theme, or `-unity-text-generator: standard`) text with `white-space: normal`
  or `nowrap` keeps runs of spaces and leading spaces and drops trailing spaces, in both measuring
  and painting. A runtime Label `a     b     c` was measured as `a b c` (32.28px with Inter at
  14px); it is now 63.78px, against Unity's 64. Advanced (the editor theme) is unchanged. A
  TextField's text still counts trailing spaces with either generator, as Unity's box does
  (`r15-tf-spaces`); 0.7.1 called that a known difference, which was a misreading of Unity's
  `MeasureTextSize`. Golden and text-cohort figures are unchanged: none of their texts has a run of
  spaces. A tab is measured and painted as one space, as before 0.8.0 (Unity's tab rendering is
  unmeasured).
- **At a Standard line break, spaces count only before a glyph that fits** (measured: `r8-wrap`,
  both versions and themes). The width of a wrapping Standard text is the line, then the run of
  spaces and the start of the next word only up to the last glyph that fits. A runtime Label
  "alpha     beta" in a 60px box was 51 wide; it is now 39, as in Unity. The same rule gives
  Unity's width for the two known runtime wrap differences (`ko100` 83, `te10` 77, Pretendard
  and Inter); `measure-real.mjs` now judges them like every other text. Golden and text-cohort figures are unchanged.
- **Unknown `activeStates` names warn**: one `malformed` / `invalid-value` warning per name, no
  subject (as an unknown `theme`); the name is still ignored.
- **A `states` key with rule syntax is refused**: `"#Use { x"` gave `#Use` the state; it now gets
  the `not-uss` refusal (subject `states-key`) and sets nothing.

### Docs

- `api`: `readFontAsset`, `KNOWN_FONT_ASSET_FORMATS`, and that a global `activeStates` also reaches
  control parts (a preview convention, not a Unity measurement).
- `backlog`: which official Inter release the editor's default FaceInfo comes from (v3.5–v3.19
  measured alike, v3.0 differs; no font is bundled).

## 0.7.1 — 2026-10-22

A patch for two things a consumer measured on 2026-10-22 (vscode-uxml-preview,
Chromium 152 on Windows). Layout, measurement and every accuracy figure are
unchanged: only what is drawn changes, and one warning message.

### Fixes

- **Text is painted in the font it was measured in.** With no
  `-unity-font-definition` the measurer used `sans-serif` while the painter set
  no `font-family`, so the text inherited the host page's font. In a VS Code
  webview (`"Segoe WPC", "Segoe UI", sans-serif`) "Start Game 한글" measured
  101.71px at 14px and was drawn 98.47px wide. Every painted text now sets
  `font-family` from the same `fontList` the measurer uses (`sans-serif`, or
  your font followed by `sans-serif`). Visible effect: a host page that sets its
  own font no longer changes the preview's text; the five text-bearing
  visual snapshots gain `font-family: sans-serif`. A font you set through
  `resolveFont` is applied exactly as before.
- **The `font-fallback` message names the theme's default font.** It said "The
  editor default font (Inter-Regular SDF)" under both themes. Unity's runtime
  panel reports `NotInter-Regular` (24 of 24 dumps, both versions), so the
  runtime theme now says "The runtime default font (NotInter-Regular)". Hangul
  height (1–4px) was measured in both panels; the Han and Kana figures (height,
  width 6–87px) only in the editor panel, so the runtime message adds "These
  figures were measured in the editor panel; the runtime panel has not been
  measured for them." The editor message is unchanged byte for byte. `reason`,
  `kind`, `subject` and `affectsLayout` are the same in both themes. Warning
  text is not an API: read the structured fields.

### Docs

Four behaviour descriptions in the public docs were wrong or out of date (found by
a 0.7.0 doc audit, each checked against the source, tests and committed dumps):

- A `disabled` forced through `states` does not dim, add `unity-disabled` or reach
  parts and children; only `enabled="false"` does (`supported`).
- Text height and letter spacing follow the **resolved** `-unity-text-generator`
  (runtime theme Standard, editor theme Advanced), not the theme; `textHeight`
  without its sixth argument is still Advanced (`supported`, `uss-vs-css`).
- Whether runs of spaces collapse follows the generator, not the version; a runtime
  Label's runs and a TextField's trailing spaces are measured, unimplemented known
  differences (0.8 candidates), not unmeasured (`supported`, `accuracy`, `uss-vs-css`).
- `white-space: pre` does not wrap to the width (`pre-wrap` does), and a word longer
  than the box breaks between characters (`supported`, `uss-vs-css`).

## 0.7.0 — 2026-10-21

Unity's runtime theme, by default. A preview of a game screen now looks like the
game: the values come from a real runtime panel (PanelSettings + UIDocument in
Play mode) on Unity 6.3, and the editor theme stays one option away.

### Behavior changes

- **The default theme is `'runtime'`.** `render`, `resolveStyles` and
  `layoutDocument` take `theme: 'runtime' | 'editor'`; `RenderResult.theme`
  says which was drawn. Without the option, every render changes:
  - text: 14px, colour #1b1b1b (editor: 12px, #d2d2d2)
  - Label: margin 4 4 2 2, padding 4 2 4 1 (editor: 0; 0 2 0 1)
  - Button: margin 2 4, padding 10 12, border 1 #959595, background #bcbcbc,
    radius 0 (editor: margin 1 3, padding 1 6, border 1 #303030 with a
    #242424 bottom, background #585858, radius 3, text #eeeeee)
  - a scrolling ScrollView reserves 24px for its scroller (editor: 13px)
  - the core paints nothing behind the panel, as Unity paints nothing behind
    a runtime panel. Runtime text is dark: a host drawing on a dark backdrop
    has to supply one. Pass `theme: 'editor'` for the 0.6.x drawing plus the
    values below.
- **Both themes now carry their measured values**, where 0.6.x had only the
  Button margin and text alignment: panel text size and colour (inherited by
  every element, origin `builtin-theme`), Label padding, Button padding,
  border, colours and `:hover` / `:active` / `:focus` / `:disabled` colours.
- **Label and Button do not shrink** (`flex-shrink: 0`, measured on both
  themes). `inventory`'s `ItemDesc` now lands where Unity puts it.
- **Only the element written `enabled="false"` is dimmed.** Unity gives that
  element `unity-disabled` and opacity 0.5 and leaves its descendants at 1; a
  disabled button inside a disabled panel was 0.25 here. A `disabled` forced
  through `states` does not dim at all (see "A state forced through `states`
  stays on that element" below).
- **The runtime theme paints CJK without kinsoku**, as Unity's runtime panel
  does. The editor theme keeps the browser's line breaking (a known
  difference at one 60px Chinese case, Unity 6.3 editor).
- An unknown `theme` value warns (`malformed`, reason `invalid-value`) and
  draws the default.
- **Applying the theme is no longer a warning.** "Built-in control defaults
  applied, as measured on Unity <version>" and "<ScrollView> drawn with built-in
  child elements measured on Unity <version>" are gone: a measured theme value
  is not a difference from Unity, and both were measured the same on
  6000.0.40f1 and 6.3. `version-dependent` now comes only from values the dumps
  show differ by version, both on the editor theme:
  - a Button with no text: 4px high on 6000.0.40f1, 19px on 6000.3.25f1 (the
    editor theme draws 6000.0.40f1's)
  - letter- or word-spacing with no `-unity-text-generator`: the editor theme's
    default generator is standard on 6000.0.40f1 and advanced on 6000.3.25f1
    (drawn as advanced)
  - a GroupBox whose `text` is only spaces: its title is 0px high on 6000.0.40f1
    and 15px on 6000.3.25f1 (advanced generator; drawn as 15). Under an explicit
    standard generator both versions measure 0 and nothing is warned. The runtime
    theme draws that title 0px high on both versions, unwarned. The same holds for
    a Label or Button whose text is only spaces (Label 0px vs 15px, Button 4px
    vs 19px; the runtime theme draws the text 0px high)
  A host that keyed anything off the removed warnings loses that signal.
- **Text is measured by its generator's rules.** The runtime theme resolves
  `-unity-text-generator: standard`, as Unity's runtime panel does on both
  versions; the editor theme resolves advanced (the 6.3 editor's default). The
  resolved value — not the theme — now picks the rules, measured on the text
  cohort: Standard text is `floor(fs·r + (n−1)·fs·lineHeight/pointSize) + 1`
  high (r = (ascent − descent) / pointSize) and measured and painted without
  kerning (`font-kerning: none`); Advanced keeps `ceil(n·fs·r)` and kerning.
  On the runtime theme a whole-number line height gains 1px, later lines
  advance by `lineHeight`, and kerned pairs (Jua's English, 2–4px) widen. An
  author's `-unity-text-generator: standard` on the editor theme measures the
  same way. `textHeight` takes the generator as an optional sixth argument
  (advanced when left out).
- **A text wider than the width it is offered is clipped to it**, as Unity
  does (measured, `g-clamp`, both versions and themes): in a row, in a column
  with `align-items: flex-start`, with or without `overflow: hidden`. An
  absolutely placed text and a TextField's inner text are not clipped, as in
  Unity. A long no-wrap Label in a narrow box now has the box's width instead
  of overflowing it. No accuracy figure moved. The same holds for the height
  (`g-clamp-h`): a text offered a smaller height is clipped to it, down to its
  padding and border — a TextField's inner text included.
- **A focused TextField's label takes the focus colour** (runtime #00526a,
  editor #81b4ff), as Toggle and RadioButton labels do.

### New controls

- **GroupBox and Box are drawn** instead of falling back with an
  `unsupported-control` warning (bundle B). GroupBox builds Unity's title
  Label before its children when it has `text` (a part named
  `unity-group-box__label`, reachable from author USS by that class); Box
  carries its border and background. Both match the `c07-GroupBox` and
  `c07-Box` dumps on both themes.
- **TextField is drawn** (bundle C): single-line and multiline, placeholder,
  password (the mask only; the value never reaches the DOM), disabled, with or
  without a label. It builds Unity's parts — the label (`unity-text-field__label`),
  `#unity-text-input`, the multiline container and the inner text
  (`unity-text-element--inner-input-field-component`) — which author USS reaches
  by Unity's names. Matches the 6.3 `c07-TextField`, `c-textfield` and
  `c-textfield-hook` dumps on both themes. The caret, the selection and editing
  are not drawn. A host that counted TextField's `unsupported-control` warning
  loses it.
- **Toggle and RadioButton are drawn** (bundle E): label, text, checked
  (`value="true"`), disabled. Checked is the `:checked` state on the control and
  its input part, as in Unity; the radio checkmark appears only when checked.
  The check mark is this preview's drawing (Unity's textures cannot be loaded).
- **A state forced through `states` stays on that element.** Measured
  (e-disabled, both versions): a forced `disabled` neither dims (no
  `unity-disabled`) nor reaches the element's parts or children; forced
  hover/focus/active do not reach parts either. 0.7.0's earlier handling dimmed
  a forced-disabled element at 0.5 (an inference, now reversed).
  `enabled="false"` still disables the whole subtree and dims once.
- **Slider and SliderInt are drawn** (bundle D): label, input, drag container,
  tracker, dragger and its border, and with `show-input-field` a TextField
  showing the value. The dragger sits where Unity puts it for any value —
  t = clamp((value - low) / (high - low), 0, 1) along the drag container less
  the dragger, upward for `direction="Vertical"` — measured in eleven steps
  both ways, a range, a reversed range and an out-of-range value. Dragging is
  not drawn. A host that used Slider as its example of an unsupported
  control loses that example.
- **ProgressBar, TextElement and RepeatButton are drawn** (bundle F).
  ProgressBar builds Unity's container, background, bar and title; the bar
  width follows Unity's rule, floor(background width - 2) x clamp(value) /
  high-value, measured on fourteen values, ranges and widths. On the editor
  theme a bar at or below low-value warns `version-dependent` (1px on
  6000.0.40f1, 0 on 6.3; drawn as 6.3). TextElement and RepeatButton are plain
  text, as in Unity — a RepeatButton does not look like a button. A host that
  counted their `unsupported-control` warnings loses them.
- **The editor theme's Toggle box is drawn** (E2): Unity draws it from a
  built-in texture; the preview paints it in colours measured off Unity's
  screen, so an unchecked Toggle no longer disappears on the editor theme.

### Classes

- **Every drawn control carries Unity's classes**, parts included (A2, held by
  `tests/contract-070/classes.test.ts` against every 0.7.0 dump). Label and
  Button gain `unity-text-element`, so an author rule on that class now reaches
  them as it does in Unity. ScrollView gains `unity-scroll-view--scroll` and a
  `mode` class (`--vertical`, `--horizontal`, `--vertical-horizontal`), and its
  three parts their `unity-scroll-view__*` classes. Classes only: no coordinate
  moved. The scrollers inside a ScrollView are still not built.

### Review fixes (adversarial review, 2026-10-21)

Each found by the review or while fixing it, measured on Unity where Unity
decides it, and pinned (`tests/contract-070/review-*.test.ts`,
`c1-nowrap.test.ts`, `n3-part-fonts.test.ts`, and in a real browser
`tests/text-cohort/paint-r15.mjs`, now part of `pnpm test:text`).

- **A Label or Button does not wrap unless the author says so.** Unity
  resolves `white-space: nowrap` on both; the theme sheets now give it to
  `.unity-label` and `.unity-button`. A long label in a narrow column is one
  clipped line, as in Unity, not several. TextElement and RepeatButton still
  wrap.
- **Text is painted where it was measured.** A line break (`
`) is a painted
  line whatever the `white-space`; the painted line height is the measured
  advance (Standard `lineHeight`, Advanced ascent − descent); kerning follows
  each text's own generator; `pre-wrap` keeps runs of spaces when it wraps.
- **A wrapping text is as wide as Unity makes it.** The editor theme
  (Advanced) takes its longest line; the runtime theme (Standard) takes the
  width up to the last glyph that fit where a line broke — the line, its space
  and the start of the next word — floor + 1. Both used to take the longest
  line. Measured on probes that use each sentence once (`r1w-wrap`,
  `r1w-wrap2`): 22 of 24 texts match, two are known differences (below).
- **A word longer than the line breaks between characters**, Latin and Hangul,
  measured and painted, in a TextElement, a Label with `white-space: normal`
  and a multiline TextField (`r1w-long`, both versions and themes). It used to
  overflow the line as one piece. See Corrections.
- **A TextField keeps runs of spaces in its value**, measured and painted.
- **An author font reaches a control's part text** (field labels, the
  TextField's text, GroupBox and ProgressBar titles), as Unity draws them.
- **Attribute values are read as Unity reads them:** booleans ignore case
  (`"True"`; `"1"` is not true), `direction` ignores case, `inverted` mirrors a
  slider, SliderInt takes whole numbers, a value that is not a number falls back
  to the default and is warned (`malformed`, `invalid-value`), `Infinity` is
  clamped, the old names `text=` and `maskCharacter=` work.
- **ProgressBar:** the fill is `width × clamp(value, low, high) / high` (it was
  empty whenever the value was at low).
- **Text edges:** absolutely placed text is not wrapped; an empty TextField is
  clipped like one with a value; a multiline TextField's text keeps its
  wrapped height in a fixed-height field.
- **States:** a forced `disabled` no longer matches `:enabled`; a state USS
  does not have (`:selected`) is warned and not applied; a forced `:checked`
  reaches the input part and draws the check mark.
- **Author rules beat the painter's stand-ins** for the editor check box
  (background, radius, tint).
- **Warnings that were missing:** a non-px `font-size`; an unknown
  `-unity-text-generator` (the theme's generator stands); an inherited author
  generator no longer reads as "drawn as advanced"; a host font without a
  FaceInfo under the Standard generator; a FaceInfo with no usable
  `pointSize`.
- **Yoga nodes are freed when layout throws** (a host measure function that
  throws used to leave the tree allocated).

### Accuracy — previous and new figures

| Set | 0.6.1 | 0.7.0 | Why |
|---|---:|---:|---|
| Runtime theme coordinates (Unity 6.3 runtime panel) | — | 1122 / 1148 | new set (662/676 on the original 40 cases); the settings screen adds 472 values and 12 text-width mismatches; the 26 left are the editor set's known divergences |
| Editor theme coordinates (Unity 6000.0.40f1) | 660 / 676 | 1122 / 1148 | Label `flex-shrink: 0` (`ItemDesc` y, height) gave 662/676; the settings screen (two cases, all 15 drawn controls) adds 472 values, 12 of them the footer's text widths |
| Template cohort | 215 / 220 | 215 / 220 | unchanged; G3-4 text-width deltas moved by the Label padding |
| Text cohort, editor (Chromium vs Unity) | 92/92 · 84/92 · 92/92 · 157/159 | unchanged | |
| Text cohort, runtime panel (new set) | — | 92/92 · 84/92 · 92/92 · 159/159 (both versions) | measured with the Standard rules (before them: 60/92 heights, 89/92 widths); the 8 plain heights left are Inter's Hangul fallback rows, as on the editor; `noto-jp-zh-20-w60` (203 vs 201) is a fallback glyph starting the last line, a known difference. None unexplained |

Every Unity baseline is now a solo dump, each probe or case in its own Unity
process: under the Standard text generator a text's width depends on what the
same process drew before (0-2px). The inventory's nine text-metric values moved
by 1px on Unity's side (291/93 -> 292/92), still counted as mismatches.

The acceptance screen (`settings`, `settings-ko`: every drawn control on one
screen, design section 6) is in both golden sets, and a contract test judges
the same screen with Unity's own text sizes (the dump's `MeasureTextSize`, or
Unity's layout width where that is 1-2px wider): every box and part matches but
one half-pixel title. It checks the boxes given the text sizes, not the text
widths (`docs/accuracy.md`).

### Known differences

- Scrollbars reserve their width and are not drawn.
- Half-pixel rounding: a centred text whose position falls on a half pixel is
  rounded up by Unity and down by this preview (a ProgressBar title, 1px in x).
  Decided after measuring per alignment.
- A glyph the given font does not have, starting the last line: the runtime
  preview's box can be taller than Unity's (2px in the measured pair). The text
  cohort's `noto-jp-zh-20-w60` is this case: Noto Sans JP has no `张`, Unity draws
  it with a fallback font, 201 against the Standard rule's 203. Thirteen probes
  dumped alone (`tests/text-cohort/fallback-zh/`) show the 2px only when the
  fallback glyph starts the last line. Not reproduced: the preview does not know
  a font's glyph coverage.
- Unity side: on the runtime panel, writing the same text earlier in a
  document with a different wrap setting makes a later copy of it shorter.
  Not reproduced.
- The editor theme's kinsoku (one 60px Chinese case on the 6.3 editor).
- The runtime theme's wrapping width, in two of 24 measured texts: a Korean
  sentence in 100px is 4px wider than Unity's 83 (Unity takes its longest line
  there), and a 10px sentence 2px wider than Unity's 77. Heights match.

### For consumers

`docs/design/0.7.0-handoff.md` lists what changes, every consumer task, and the
classified failures of the consumers' own tests against this core:
vscode-uxml-preview 4 (1 already on 0.6.1, 3 using a now-drawn control as the
unsupported example), uxml-author 32 (17 already on 0.6.1; 3 such examples, 1
`version-dependent` sample that no longer warns, 11 skill-document lists and
"cannot draw" sentences).

### Corrections

- `white-space: pre` does not wrap to the width in Unity either. 0.6.0 said it
  did, from evidence that could not tell the two apart (`pre-wrap2`).
- 0.6.1's "a Korean or Latin word wider than the box is not split" was
  inferred, not measured: none of the cohort's cases had a word wider than its
  box. Measured, Unity breaks a word longer than the line between characters
  (`r1w-wrap2`, `r1w-long`, both versions and themes), and the preview now
  follows it.

## 0.6.1 — 2026-10-16

Japanese and Chinese text, first. The Japanese and Simplified Chinese READMEs
are public, and the first defect their readers meet is a paragraph the browser
wraps inside a box measured as one line. Patch scope: three fixes, all measured
in Unity (6000.0.40f1, 6000.3.25f1) before any code changed.

### Accuracy — previous and new figures

| Set | 0.6.0 | 0.6.1 | Why |
|---|---:|---:|---|
| Base coordinates (Unity 6000.0.40f1) | 660 / 676 | 660 / 676 | unchanged |
| Text cohort (Chromium vs Unity 6.3) | lines 60/60, height 52/60, width 60/60, boundary 79/80 | lines 92/92, height 84/92, width 92/92, line-break cases 157/159 | Noto Sans JP and SC with Japanese, Chinese and mixed sentences join the cohort (32 rows, all match), plus 64 boundary and 15 fixed-width wrap cases. The one new miss is kinsoku, below. Korean and English rows are unchanged |

### Behavior changes

- **Han and Kana break between characters.** The default measurer split lines
  at spaces only, so a Japanese or Chinese sentence was always one line while
  the browser painted several. Hangul and Latin still break at spaces only
  (measured: the Korean boundary cases pass on that rule). **Kinsoku is not
  done** — it is not measured. Unity 6.3 draws one Chinese case at 60px in 8
  lines where character breaking gives 7; a known difference in
  `docs/accuracy.md`.
- **Rich text tags are warned.** Unity interprets them by default — with no
  `enable-rich-text` attribute, exactly as with `"true"` (measured). The
  preview draws them as characters, so an element whose text has one of the 35
  tags in Unity's "Supported rich text tags" gets `unsupported-property`,
  reason `not-rendered`, subject property `enable-rich-text` (value as written,
  `''` when absent), `affectsLayout: true`. Not with
  `enable-rich-text="false"`, where Unity draws the characters too, and not for
  a tag Unity does not know (`<ruby>`).
- **`font-fallback` message names width for Han and Kana**: Unity's box
  measured 6–87px narrower than this preview's, and the preview's width depends
  on the device's fallback font. Message only; no field changes.

### Consumers

- uxml-author: the rich-text warning lands in `layoutGaps` (`not-rendered` +
  `affectsLayout`), so a UXML with interpreted tags exits 3 — intended, the
  preview is incomplete there. No other change reaches `classify`.
- vscode-uxml-preview: grouped with the warnings whose layout may differ. No
  fixture in either repository has Han, Kana or a rich text tag.

### Tests

- The text cohort's (b) class hid the CJK defect: a line-count flip was
  counted as a 1px width difference even when the preview kept text wider than
  the box on one line. (b) now needs the preview's line count to agree with its
  own natural width; wrap cases get no (b). Known differences live in
  `tests/text-cohort/spec.json` `known` and fail the run when they start to
  match.
- `paint.mjs` checks the 15 CJK wrap cases in a real browser.
- `ProbeDump.cs.txt` is now the dumper that writes FaceInfo, as the text cohort
  README already said.

## 0.6.0 — 2026-10-16

Diagnostics that say what Unity does instead, text measured the way Unity
measures it, fonts, and `aspect-ratio`. A minor version in 0.x because drawn
output changes (text height, `:enabled`, letter/word spacing, `aspect-ratio`)
and the published accuracy figures move. No type is removed and no
`WarningKind` is added; every new field is optional.

### Accuracy — previous and new figures

| Set | 0.5.1 | 0.6.0 | Why |
|---|---:|---:|---|
| Base coordinates (Unity 6000.0.40f1) | 660 / 676 | 660 / 676 | unchanged: the three text-measuring cases are excluded from it, and of its 16 mismatches the 9 caused by text are widths and x. `ItemDesc.height` has a fixed height and shrinks for a theme reason (Unity gives Labels `flex-shrink: 0`), so text height cannot reach it |
| Template cohort (6000.0.40f1) | 200 / 220 | 215 / 220 | text height from FaceInfo removed 14 Label heights and the `y` they pushed |
| Text cohort (new; Chromium vs Unity 6.3) | — | lines 60/60, height 52/60, width 60/60, boundary 79/80 | see `docs/accuracy.md`; none unexplained |
| 6.3 re-dump of the golden set | — | 1012 / 1012 equal to a 6000.0 dump of the same day | every golden case lays out the same on 6000.3.25f1. Against the committed 2026-08-12 baselines nine values differ, all the known `inventory` footer 1px |

### Behavior changes

- **Text height follows Unity.** `ceil(lines × size × (ascent − descent) /
  pointSize)`, from the FaceInfo Unity reports, plus paragraph spacing. The
  default (editor Inter) gives 12px → 15, 20px → 25 where 0.5.1 gave
  14.4 / 24. A multi-line block is rounded once, not per line.
- **`letter-spacing` / `word-spacing` are not CSS px.** Unity widens by
  value × font size / 100 per gap; measured and drawn that way.
  `-unity-paragraph-spacing` is measured and drawn.
- **`:enabled` applies automatically** to every element that is not disabled
  (measured on 6000.0.40f1 and 6000.3.25f1). A screen with `:enabled` rules
  draws differently.
- **`aspect-ratio` is laid out** (Unity 6.3+); it matched Unity 52/52 on the
  measured case.
- A Label's text is measured decoded (`&amp;`, `&#10;`), as it is drawn.
- **Spaces are measured the way Unity 6.3 LTS lays them out.** Under
  `normal` and `nowrap`, a run of spaces measures as one and leading spaces
  as none; `pre` and `pre-wrap` keep them. Measured at 20px
  (`tests/layout/unity/<version>/probe-editor/spaces.json`,
  `spaces-prewrap.json`). Unity 6000.0 does not collapse them; the preview
  follows 6.3. Trailing spaces are not measured; they follow CSS, which is
  what the browser paints. 0.5.1 measured every space as written.
- Painted letter spacing matches measured spacing: no spacing beside a
  space (advanced generator) and none after the last character.
- `-unity-text-generator` (`standard` / `advanced`) is measured and painted,
  and no longer raises a `not-rendered` warning with `affectsLayout`.
- A border width in an unsupported unit is reported once, not twice.
- New warnings, all `unsupported-property` with `reason: 'invalid-value'`
  unless noted: `hsl()`, `cubic-bezier()`, `opacity` in `%`, `inherit`.
  `linear-gradient()` keeps `not-uss` and says Unity shows its warning icon.
- Text drawn with the default font (no `-unity-font-definition`) that
  contains Hangul, Han or Kana warns: `unsupported-property` with the new
  reason `font-fallback` and `subject.missingGlyphs`. Inter has no such
  glyphs; Unity draws them with a fallback font, measured 1–4px taller.
- `states` keys that match nothing, contain a state pseudo-class, or list a
  state Unity never sets now warn: `unsupported-selector` with
  `subject.problem`.

### New, all optional

- `Warning.nodes` — every element a declaration's rule matched.
- `at.url` / `at.from` on USS locations — the arguments `resolveImport`
  received for that sheet, so `at.sheet` can be mapped without the expanded
  document.
- `subject.unityEffect` — `unstyled-from-here` (Unity's style updater throws:
  `hsl()` on 6000.3, `cubic-bezier()`,
  `filter` on 6000.0 — measured: the element with the value and every element after it in the panel lose their style, elements before it keep theirs; hence `unstyled-from-here`) or `file-inline-dropped` (one bad inline value drops
  every inline style in that UXML file), with the Unity versions measured.
- `subject.problem` / `subject.state` on `states-key`; `subject.role: 'font'`
  on `asset`.
- `RenderResult.document`, `.styles`, `.partStyles` — the expanded tree and
  the cascade `render()` drew with.
- `classifyVisibility(result)` — hidden / emptied / collapsed / shown, ported
  from uxml-author.
- `RenderOptions.resolveFont(path, form)` → family, or `{ family, faceInfo }`,
  or `null`. `TextContext` gains `fontFamily`, `faceInfo`, `letterSpacing`,
  `wordSpacing`, `paragraphSpacing`, `textGenerator`.
- `textHeight`, `EDITOR_DEFAULT_FACE_INFO`, `FaceInfo`.

### For consumers

- A `states-key` warning no longer always means "this key is unusable":
  read `subject.problem` (absent = unusable selector). uxml-author master
  assumes the 0.5.1 meaning.
- `aspect-ratio`, `letter-spacing`, `word-spacing` and
  `-unity-paragraph-spacing` are now laid out, so they no longer raise a
  `not-rendered` warning with `affectsLayout`. Tests that used one of them as
  the example of a layout gap need another; `-unity-text-auto-size` still is
  one. Against this build, uxml-author master fails 16 tests (states keys,
  the `aspect-ratio` layout-gap fixtures, its bundle-size note) and
  vscode-uxml-preview main fails 1 (`letter-spacing` as the layout-gap
  fixture); its typecheck is clean. All are consumer-side updates, none a
  core regression. Neither consumer picks up 0.6.0 automatically
  (uxml-author bundles its core; the extension depends on `^0.5.1`).
- **A new `reason`, `font-fallback`.** `reason` is an open set and this is the
  first value added to it. uxml-author master sends any `reason` it does not
  know to `other`, which fails the run (exit 1), so a Korean UXML with no
  font set would fail there until the skill learns it. It is not
  `not-rendered`, so it never meets the skill's exit-3 condition
  (`not-rendered` + `affectsLayout`). `docs/backlog.md` has the skill-side
  note.
- Messages changed for the inline unsupported unit and `linear-gradient()`;
  match on `reason`/`subject`, not text.

### Tools

- `pnpm test:text` runs the text cohort in a real Chromium
  (`UXML_TEXT_CHROMIUM`, `UXML_TEXT_FONTS`); it fails, never skips, when it
  cannot run. `playwright-core` is a new devDependency.

### Playground and documentation

- The playground shows each warning's `reason` as a badge and what its
  `subject` says — the Unity versions an `unityEffect` was measured on, the
  missing script, the property to write instead, whether coordinates may
  differ. New examples: Unity text height and spacing with a fallback-font
  warning, `aspect-ratio`, and values Unity cannot apply.
- README split into `README.md` and `README.ko.md`, plus Japanese
  (`README.ja.md`) and Simplified Chinese (`README.zh-CN.md`), with absolute links (npm
  shows the README without `docs/`). Its figures are checked against a live
  recomputation, as `docs/accuracy.md`'s are.
- New `docs/api.md` / `docs/api.en.md`; the warning contract moved there from
  `docs/supported.md`. The Korean and English pages of `supported`,
  `accuracy` and `uss-vs-css` now carry the same content.

## 0.5.1 — 2026-10-13

A cleanup release: nothing drawn changes except where a Unity dump said it was
wrong, and things that used to be dropped without a word are now said.

### Behavior changes

- **More warnings.** Raised where there used to be silence: undocumented property
  names, documented properties this preview does not draw, state pseudo-classes
  Unity's pseudo-class page does not list (`:selected`, `:first-child`, made-up names), `@media` and
  `@keyframes` blocks, and `display` values other than `flex`/`none`. A screen
  that passed silently in 0.5.0 may now list warnings; it is drawn the same.
- **`reason` and `subject` on `Warning`.** Both optional, both **open sets** —
  give unknown values a `default` branch. `WarningKind` does not grow and no
  field was removed. See "For consumers" below.
- **`engines.node` is `>=22`** (was `>=18`). CI and Pages already ran on 22.
- A `background-image` that is not an asset reference (`linear-gradient()`)
  is `unsupported-property` with `reason: 'not-uss'`, no longer
  `asset-unresolved`, so a host stops looking for a file that cannot exist.
- Warning text says what the renderer did; facts about Unity moved to
  `reason`/`subject`. No message points at a source file any more.
  `:root` keeps `kind: 'version-dependent'` but has `reason: 'matches-unity'`.

- **Every USS property now has one handling path.** Whether a property exists,
  inherits and is drawn is read from a registry transcribed from Unity's USS
  property reference (95/99/102 rows for 6000.0/6.3/6.6, checked 2026-10-13).
  New `unsupported-property` warnings where there used to be silence:
  - 24 documented properties this preview does not draw (`text-shadow`,
    `transition*`, `-unity-text-outline*`, `-unity-font`, `all`, ...) —
    `reason: 'not-rendered'`; properties newer than 6000.0 say so
    (`filter (Unity 6.3+)`).
  - any name Unity does not document (`font-family`, `colour`, `transform`,
    `-unity-foo`, ...) — `reason: 'not-uss'`, with the USS properties to
    write instead in `subject.replacements` for eleven common CSS names.
- **Corrected warnings.** `filter`/`backdrop-filter` are USS since 6.3/6.6
  and are reported as not drawn rather than as non-USS. `gap`, `row-gap`,
  `column-gap`, `overflow-wrap` and `word-break` are in no Unity USS reference
  table up to 6.6 and are reported as not USS rather than version-dependent.
  The reference version is Unity 6.3 LTS; Unity 6.7 (beta) adds some of these
  and is not supported in this release.
  `background-size`/`-position`/`-repeat` are in 6000.0 and no longer warn.
  `aspect-ratio` is reported as a 6.3+ property this preview does not lay out.
- **`<Bindings>` and `<ui:Columns>` are no longer laid out.** The only
  change in this release that moves anything drawn, and it moves it to where
  Unity puts it: dumps on 6000.0.40f1 and 6000.3.25f1 show neither element in
  the visual hierarchy, while the preview drew each as a zero-height box that
  shifted `space-between`/`space-around` siblings. Their two
  `unsupported-control` warnings are replaced by one notice per document
  that data bindings are not evaluated (`reason: 'not-rendered'`). A
  `<ui:Column>`'s name still counts toward `duplicate-name-in-tree`, because
  Unity gives it to the header column it builds.
- **One warning per declaration.** Property warnings are raised once where
  the declaration is written, with `at` — including in rules that match
  nothing — instead of once per element the value reached. An inherited
  value is never reported again on descendants. Value-level warnings
  (`width: 2em`, an unresolved image) also collapse to one per declaration.
  A consumer counting occurrences will count fewer.
- Inheritance now follows Unity's USS reference table. Five properties that
  Unity marks inherited and this package did not now inherit:
  `text-shadow`, `-unity-editor-text-rendering-mode`, `-unity-text-generator`,
  `-unity-material` (6.3+) and `-unity-text-auto-size` (6.3+).
  `isInherited()` returns `true` for them, and `resolveStyles()` hands them to
  descendants with an `inherited` origin. Nothing drawn changes: none of the
  five is drawn by this preview.

### Added

- `WarningReason`, `WarningSubject` types.
- `USS_STATES` (and `UssState`): the seven states Unity sets, from Unity's
  pseudo-class page — without `:root` and `:selected`.
- `TEMPLATE_DEPTH_LIMIT` (32): how deep template expansion goes, for hosts
  that prefetch template files.

### For consumers

- **Read `subject`, not the message.** The failed URL is `subject.url`, the
  asset path `subject.path` (with `form`), a refused states key `subject.key`,
  a property `subject.property`/`value`. Seven message texts consumers match
  on today are kept byte for byte in this release, but are not an API.
- **Use `reason` to separate the author's mistakes from the tool's limits.**
  `not-uss` and `invalid-value` are the author's; `not-rendered` is this
  preview's; `version-dependent` needs checking; `matches-unity` is not a
  defect. Failing a screen on every `unsupported-property` would now fail
  valid USS this preview merely does not draw.
- **A `not-rendered` warning with `subject.affectsLayout: true` means this
  preview's coordinates may differ from Unity's.** In that case, do not treat
  a coordinate-based finding (zero size, overflow) as settled. `affectsLayout`
  comes from a new registry column judging what each property can do in Unity
  (box or pixels), kept apart from what this preview does with it.
  `subject.applied: 'paint'` marks a property drawn here but not laid out as
  Unity would (`letter-spacing`, `word-spacing`: drawn, left out of text
  measurement), which now raises a `not-rendered` warning of its own.
- Replace copied constants with `USS_STATES` and `TEMPLATE_DEPTH_LIMIT`.

### Deferred to 0.6.0

`:enabled` applied automatically, `states` key warnings, the unused
`unsupported-unit` kind, and value-level checks (`hsl()`, `cubic-bezier()`,
`space-evenly`, `linear-gradient()` per Unity version, USS-only `cursor`
values). Listed in `docs/backlog.md`.

## 0.5.0 — 2026-08-26

### Known limitations

- Slots are deliberately unsupported this release. **Slots — measured alive in
  6000.0.40f1. Out of this release scope and reported with
  `template-slot-unsupported`.** Slot children are not placed in an arbitrary
  location.
- A `style` AttributeOverride is reported as `override-style-ignored` and is not
  applied, matching Unity's import behavior.
- Runtime `binding-path`, C# `makeItem`-selected `ListView`/`TreeView` item
  templates, per-instance pseudo-state control, cyclic-graph truncation,
  template editing, automatic extraction, and UI Builder reproduction remain
  outside the viewer-core scope.
- The external 14-document sample is not broad template validation: only **1
  document uses `<ui:Template>`**. Its former **31 → 0** figure counted
  diagnostic lines — 1 Template declaration + 15 Instances + 15
  AttributeOverrides — not 31 opened subtrees.
- An embedded package UXML physically present at
  `<projectRoot>/Packages/<name>/` resolves through
  `project://database/Packages/...`, as measured in Unity 6000.0.40f1. The core
  and host still do not search `Library/PackageCache`; a registry-package
  template available only there reports `package-path-not-searched`.

### Added

- **Template / Instance expansion.** `<ui:Template>` declarations are resolved
  through the existing `resolveImport(url, from)` host hook, and
  `<ui:Instance>` expands to an opaque `TemplateContainer`. Instance `name`,
  `class`, and inline `style` attach to that container; nested expansion is
  capped at 32 levels.
- `collectDependencies(source)` returns template `src` URLs in source order so a
  synchronous host can prefetch the transitive input before rendering.
- `WarningKindMap<T>` is exported so consumers can make their diagnostic
  classifier exhaustive.
- `AttributeOverrides` reaches every duplicate `element-name` target and reports
  `override-target-missing` with the requested and available names when it finds
  none. A `style` override reports `override-style-ignored` with the target name
  and value; Unity ignores it during import, so it is not applied. Template source
  provenance is kept separate from the derived render tree.
- The public `WarningKind` union grows from **8 to 17**. Consumers must update
  their warning classifiers. The nine new template diagnostics are:
  `template-src-unresolved`, `template-not-declared`, `template-cycle`,
  `template-depth-exceeded`, `override-target-missing`,
  `duplicate-name-in-tree`, `package-path-not-searched`,
  `template-slot-unsupported`, and `override-style-ignored`.

### Changed

- Template stylesheet attachments remain scoped to the generated
  `TemplateContainer` subtree. `Packages/...` is declaring-document-relative;
  an embedded package UXML physically present at
  `<projectRoot>/Packages/<name>/` resolves through the project-root-fixed
  `project://database/Packages/...` form, as measured in Unity 6000.0.40f1.
  `Library/PackageCache` is not searched, so a registry-package template
  available only there reports `package-path-not-searched`.
- Cyclic templates fail closed with the complete cycle path. The source AST is
  still round-tripped unchanged; expansion exists only in the render tree.

### Verified

- Unity 6000.0.40f1 template cohort: **200 / 220 coordinate values**, 55
  elements, and 11 rendered cases with 11/11 rendered baselines. The 20
  mismatches classify as (a) known font/text metrics 20, (b) 1px 0, and (c) new
  cause 0; axes are height 14, width 4, x 1, y 1.
- G3-11 has no layout baseline because Unity `CloneTree` overflows the stack on
  the cyclic input; the preview reports `template-cycle` and fails closed.
- This cohort is separate from the v0.4.0 base-control figure of **660 / 676**
  for 169 elements. The figures are not combined.

## 0.4.0 — 2026-08-12

### Added

- The Unity golden dumper can run from the command line, records the Unity
  revision, editor scale, accessible font settings, and timestamp beside each
  measurement, rejects `-nographics` and `-quit` up front, and exits non-zero
  unless it writes exactly one JSON file per discovered case.

### Changed

- Relative `@import` requests are deduplicated by `(url, from)`, matching Unity's
  parent-relative loading. Root-fixed imports (`project://…` or a path beginning
  with `/`) are globally deduplicated, and nested `<Style>` attachments now keep
  their Unity subtree scope. The rule comes from five Unity measurement cases,
  including the otherwise surprising split between `Packages/...` (relative)
  and `/Packages/...` (root-fixed).

- **Issue #1: `resolveImport` now receives a second argument,
  `from: string | null`** —
  the URL of the stylesheet containing the import being resolved, `null` for
  a `<Style src="…">` reference. Without it, a relative `@import` inside an
  imported sheet was unresolvable in principle: `a.uss` importing `"b.uss"`
  means a path relative to `a.uss`, and the host had no way to learn `a.uss`'s
  own URL at the point it resolved `b.uss`. `from` is always the exact string
  this hook received as `url` for the containing sheet, never reconstructed —
  matters most for nested imports, where it is the immediate parent, not the
  original sheet. **Non-breaking**: existing one-argument callbacks keep
  working unchanged, same as `resolveAsset`'s `form` argument in 0.3.0.
- With this, `resolveImport` joins `resolveAsset` at two positional arguments.
  Per the "코어에 무언가를 더하기 전에" rule in CLAUDE.md, the next argument
  either hook would need is the point to switch to an options object instead
  of adding a third positional one.

### Fixed

- **Issue #2: inline `style="…"` asset URLs reach `resolveAsset`
  XML-entity-decoded**,
  matching what a `<Style src>`-loaded `.uss` file's URLs already got (that
  file was never XML, so it never had entities to decode; an inline attribute
  is XML text and did). `background-image: url('…&guid=…')` written inline
  used to reach the hook as `&apos;…&amp;guid=…&apos;` — wrapper quotes and
  ampersands both literal — because `inlineDeclarations` (style/resolve.ts)
  parses straight from the raw XML source. Fixed at `assetPath()`
  (render/css-map.ts), immediately before the `url()`/`resource()` wrapper is
  parsed and right before the value leaves the model for the hook — the same
  point `<Style src>` and painted text already decode at, not at parse time
  (decoding then would corrupt the byte-exact round-trip source slices).
  Confirmed against two real URLs from the external corpus in
  `ReuHomi/vscode-uxml-preview` (`examples/external`, commit `dbda387`) where
  this caused `asset-unresolved` for 7 URLs across 2 files. Scope: only the
  asset-URL value reaching `resolveAsset`; other inline-style property values
  still carry undecoded entities in the model (unaffected here, since no
  other current consumer inspects their text — `-unity-font-definition`'s
  `resource(...)` value is only checked for presence, never read).

### Docs

- **`docs/accuracy.md`'s "which controls this covers" table now has a stated,
  computed rule** instead of being left unverified. It never added up on its
  own terms (17+1+6+5+1 = 30, not the stated 31) and the original counting
  rule was never written down, so it is now defined explicitly — classify
  `inventory` as the representative screen, then each other case by the first
  of `<ui:ScrollView`, `<ui:Button`, `<ui:Label` its UXML contains, else
  `VisualElement` only — and computed from `tests/golden/cases.ts` rather than
  hand-counted. Updated numbers: `Button` 6→10, `ScrollView` 5→4 (`VisualElement`
  only, `Label`, and the representative screen are unchanged). Mirrored into
  `docs/accuracy.en.md`, which is not machine-checked.
- **The drift guard now covers this table's five numbers too**, in
  `docs/accuracy.md` only. Same shape as the three headline figures: recomputed
  live and failing (not skipping) if it can't find a row to check. Confirmed by
  breaking a count and by removing a row's label, both on purpose.

## 0.3.0 — 2026-08-09

Four fixes the VSCode extension (`vscode-uxml-preview`) hit while consuming
this package as a dependency — not speculative additions.

### Added

- **`KNOWN_DIVERGENCES`** gives a host something to tell apart "a limit we
  know about" from "a bug". Three entries, and the kinds carry the
  distinction that matters. Font metrics move with the platform, so the
  difference cannot be reproduced here at all. Unity's rule for a wrap
  container's height is simply not specified, so there is nothing to match
  yet. And the Yoga vendored in UI Toolkit resolves a main-axis percentage
  against an indefinite parent differently from the one this package depends
  on — that one reproduces perfectly every time; it just cannot be fixed
  from inside this repository. The 1px case is deliberately absent: that is
  the golden tests' judgement parameter, not a limit of the renderer, and a
  host showing it would read as a defect.
- **`uxml-preview/unity-project`**, a Node-only subpath exporting
  `buildGuidIndex(projectRoot)`. Builds a GUID → absolute-path index from a
  Unity project's `.meta` files, for the case where an asset reference's path
  has gone stale but its GUID is still good. Skips `Library/`, `Temp/`,
  `obj/`, `.git/`, and any `.meta` file it cannot read. Kept out of the main
  entry point because it uses `node:fs` and the main entry must stay
  browser-safe.

### Changed

- **`resolveAsset` now receives a second argument, `form: 'url' | 'resource'`**,
  telling `url("...")` and `resource("...")` background-image references
  apart. They resolve differently — `url()` is a path, `resource()` is a
  Unity Resources-folder name — and a host that resolved both the same way
  before this had no way to know which one it was looking at.
  **Non-breaking**: existing `(path) => ...` implementations keep working
  unchanged: `form` is an additional argument, not a replacement one.

### Fixed

- `UxmlDocument.warnings` and `RenderResult.warnings` doc comments corrected.
  The former said it covers "malformed input" only; it also carries
  `'import-unresolved'` for an unreadable `<Style src="…">` or `@import`. The
  latter said it is distinct from the former on that same wrong premise.
  Comment-only — no behavior changed.

### Docs

- **`docs/accuracy.md`'s published figures were stale**: two comparable cases
  (`state-vs-id`, `state-vs-inline`) were merged after the doc's numbers were
  last written, and nothing caught it. Recomputed from a live run rather than
  trusted: **548 / 564 values (97.2%)**, **31 / 33 cases matching**, **33 / 33**
  Unity baseline coverage — up from the stale 532/548, 29/31, 31/31. Mirrored
  into `README.md` (both languages) and `docs/uss-vs-css.md`/`.ko.md`.
  `docs/accuracy.en.md` was updated too but is not machine-checked (see next).
- **Added a regression guard**: `tests/golden/golden.test.ts` now has
  `matches the figures published in docs/accuracy.md`, which recomputes the
  three headline numbers from the actual case set and fails if
  `docs/accuracy.md` says anything else — including failing (not skipping) if
  it cannot find a row to check, so the guard can't be silently defeated by a
  table-format change. This is the third time this specific number went stale
  publicly (`docs/accuracy.md` itself already records the first two); the doc
  fix alone would only prevent a third, not a fourth.
- Left unfixed and flagged in `docs/accuracy.md`/`accuracy.en.md`: the
  "which controls this covers" breakdown table (`Button`/`ScrollView`/etc.
  row counts) was already internally inconsistent before this change
  (17+1+6+5+1 = 30, not the stated 31) and is not machine-checked. Recomputing
  it requires a counting rule that is not written down anywhere; a guess
  risked swapping one wrong number for another, so it was left alone and
  called out inline instead.

## 0.2.0 — 2026-08-06

Five controls instead of three, a representative screen measured end to end
against Unity, and two cascade defects that a synthetic case set could not have
found.

### Changed — this affects what you see on screen

- **Controls with no renderer of their own are now drawn as plain boxes**
  instead of being dropped along with everything inside them. One
  `<ui:ScrollView>` used to empty a panel. Each still reports a warning, and
  what is missing is only whatever makes that control look like itself.
- **`Button` now carries Unity's default `margin: 1px 3px`.** Existing layouts
  containing buttons will shift by a few pixels — toward Unity, not away from
  it. Unity supplies this through a theme stylesheet and this library supplied
  nothing, which is why the first `Button` ever compared missed on 18 of 48
  values. Overridable from your own USS exactly as in Unity, and the values are
  in `src/controls/theme.ts`.
- **`Button` labels are now centred**, which is what Unity does. Found by the eye
  check rather than by measurement: where a glyph sits inside a box does not move
  the box, so all 548 compared coordinates agreed while the two screenshots
  plainly did not.
- **Control defaults now lose to your USS regardless of specificity.** They are a
  lower origin, like a browser's user-agent sheet — measured, and the opposite of
  what this library previously did and documented. `Button { margin: 0 }` in your
  stylesheet now wins against the built-in `.unity-button` rule, as in Unity.
- **`enabled="false"` puts an element and its subtree into `:disabled`**, without
  anyone passing `states`. Both the state and its inheritance are measured.
- **Disabled elements render at half opacity**, as Unity draws them. The value
  came from sampling the screenshots rather than judging them: Unity paints the
  disabled button rgb(41,50,67), which is its base colour composited at exactly
  one half over the footer on all three channels.

### Added

- **`ScrollView`.** One tag becomes four elements in Unity, and the three it adds
  decide where everything inside lands — reproducing the box alone put every
  descendant in the wrong place and squeezed children that should have overflowed.
  The hierarchy was observed from layout dumps rather than read from a source
  mirror; the middle level, `unity-content-and-vertical-scroll-container`, appears
  in no documentation. Scrollbar width is reserved but nothing is drawn: dragging,
  wheeling and scroll position are outside a static render.
- **`Image`**, and `-unity-background-scale-mode` with its three values. The
  default is `stretch-to-fill`, confirmed by the eye check.
- **Author USS reaches control parts.** `#unity-content-container { flex-direction: row }`
  — how a real project lays out a scroll region's contents — previously reached
  nothing at all, because parts were built after the cascade had run. A selector
  naming any `unity-` element that matches nothing now warns and says why.
- **`<Style src="…">` is read**, through the same `resolveImport` hook as
  `@import`. UI Builder writes that element into a file whenever a stylesheet is
  attached, so it is the ordinary shape of a real document — and ignoring it meant
  a real project's UXML rendered unstyled with nothing said about why.

- **Pseudo-class states, per element.** `render(doc, el, { states: { '#UseButton':
  ['hover'], '#DropButton': ['disabled'] } })`. Keys are ordinary USS selectors.
  States are explicit input rather than mouse events, so the same call always
  draws the same picture — a screen you can compare against Unity, or against
  yesterday. Per element rather than per document because real screens mix one
  hovered button with a disabled one.
  Unity's *own* state defaults are deliberately not included: a layout dump
  measures geometry and a hover colour is not geometry, so there is no way to
  prove them yet.
- Style provenance now records which states a rule needed (`origin.states`), so
  an editor can tell "this is the hover colour" from "this is the colour".

### Verified

**532 of 548 element coordinates identical** against Unity 6000.0.40f1 across 31
layout cases, one of which is a complete inventory screen.

The ratio is lower than 0.1.0's 242/244, and the reason is worth stating: that
figure covered 18 cases of which 17 were `VisualElement` alone, and no `Button`
had ever been compared. This one includes a text-heavy working screen, and **ten
of the sixteen differences are font metrics rather than layout** — both engines
shrink the same box for the same reason, and only the ruler differs. Three more
are 1px, two are the `yoga-layout` version difference already known in 0.1.0, and
**one is genuinely unresolved**. All sixteen are named in
[`docs/accuracy.en.md`](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md).

Colour, borders and corners are held by a CSS-declaration regression baseline
(`tests/render/visual.test.ts`), which detects our own drift and is not evidence
of agreement with Unity. That comparison is a one-time eye check, recorded with
both screenshots in [`docs/visual-check.md`](https://github.com/ReuHomi/uxml-preview/blob/main/docs/visual-check.md).

### Known limitations

- **Text-driven layout will not match exactly.** A browser cannot measure Unity's
  font asset, so any box sized by its text differs. This is the same fact that
  makes screenshot diffing useless, and it is not fixable here.
- **A wrapped ScrollView's content height diverges.** Unity clamps it to the
  viewport; Yoga grows it to the content. Unity's rule is not yet identified —
  the fix that matches one case breaks another, so nothing was guessed.
- Scrollbars reserve space but are not drawn, and there is no scrolling.
- `-unity-background-scale-mode`'s two non-default values are implemented from
  Unity's documented semantics but have not been seen side by side.

## 0.1.0 — 2026-08-03

First release. Parses Unity UI Toolkit `.uxml` and `.uss`, lays them out through
the same Yoga engine UI Toolkit uses, paints to the DOM, and writes the files
back unchanged.

### Verified

Measured against **Unity 6000.0.40f1** across 18 layout cases and 61 elements:
**242 of 244 element coordinates identical** (0.5px tolerance; the matching 17
cases agree exactly, not merely within tolerance). Procedure and per-case
figures in [`docs/accuracy.en.md`](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md).

Round-trip is byte-exact on all 15 fixtures — comments, attribute order,
entity encodings, CRLF line endings, mixed indentation, unsupported controls.

### Supported

- Controls: `VisualElement`, `Label`, `Button`
- Selectors: type, class, `#name`, descendant, child, compound, universal,
  pseudo-classes, `@import`
- Cascade: specificity, source order, inheritance, inline styles, `var()`
  custom properties, shorthand expansion
- Layout: the flex family, sizing, box model, positioning
- Full matrix: [`docs/supported.en.md`](https://github.com/ReuHomi/uxml-preview/blob/main/docs/supported.en.md)

### Known limitations

- **Only geometry was compared to Unity, and only as far as Yoga.** The figure
  is measured at the layout engine's output; the painted DOM is checked against
  it by an invariant of our own, not against Unity. Colours, borders, corner
  radii and fonts render but were never measured at all.
- **Text measurement was not compared.** Unity uses its own font asset; the
  line-height factor is an estimate.
- **`Button` has no golden case.** It renders through the `Label` path.
- One measured divergence: a percentage against a parent with no explicit size.
  `yoga-layout` 3.2.1 resolves the main axis where UI Toolkit's Yoga does not.
  Recorded in `KNOWN_DIVERGENCES` rather than smoothed over.
- `-unity-slice-*`, `-unity-background-image-tint-color` and `transition` are
  parsed and preserved but not drawn.
- Editing a single attribute regenerates that tag's other attributes, so a
  multi-line attribute list collapses onto one line.
- Changing an element's child list drops comments that sat between children.

### API

`loadLayoutEngine`, `parse`, `serialize`, `render`, `resolveStyles`,
`explainProperty`. See the README.
