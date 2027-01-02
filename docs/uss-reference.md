# UXML / USS reference

This maps HTML/CSS to UXML/USS. In exploration mode, use it to judge what can be ported. In migration mode, use it for the conversion.

**Where an item says "check the version", check it in the Unity version of your project.**
UI Toolkit supports more with each version, so relying on memory leads to mistakes.

## Contents

1. Portability grades
2. Tags
3. Layout properties
4. Box and border
5. Text
6. Background and images
7. Transforms and transitions
8. Selectors
9. Units and values
10. Judging animations
11. Interaction

    11-b. Screen changes
12. Common failures
13. When to extract a template
14. picking-mode
15. Pitfalls and Unity 6.7 measurements

---

## 1. Portability grades

Use these grades in comments and reports.

- **A: as is.** It ports directly. Only the name changes, or nothing changes
- **B: substitute.** A different method gives a similar result. Tell the user that it will look slightly different
- **C: not possible.** USS in Unity 6.7 does not have it. Use C# or an image instead
- **D: structure change.** The markup has to change

---

## 2. Tags

The UXML namespace is usually `ui:` (`<ui:VisualElement>`). Follow the convention of the project.

| HTML | UXML | Grade | Notes |
|---|---|---|---|
| `div`, `section`, `article`, `main`, `nav`, `header`, `footer` | `VisualElement` | A | Express all semantic tags with classes |
| `span`, `p`, `h1`–`h6`, `strong`, `em`, `label` | `Label` | A | Set weight and size in USS |
| `button` | `Button` | A | `:hover`/`:active` are built in |
| `img` | `Image`, or `VisualElement` + `background-image` | A | The second is more common and more flexible |
| `a` | `Button` | B | There is no link navigation. The action is C# |
| `ul`, `ol` | `VisualElement` | A | Bullets are not added for you. Add them yourself |
| `li` | `VisualElement` + `Label` | A | |
| `input[type=text]` | `TextField` | A | |
| `input[type=checkbox]` | `Toggle` | A | |
| `input[type=range]` | `Slider` / `SliderInt` | A | |
| `select` | `DropdownField` | A | |
| `textarea` | `TextField` + `multiline="true"` | A | |
| `details` / `summary` | `Foldout` | A | A good match. Folding is built in |
| scroll container (`overflow: auto`) | `ScrollView` | D | Replace it with the dedicated element |
| long repeated list | `ListView` | D | Needed for performance from several hundred items |
| `table`, `tr`, `td` | nested `VisualElement` | D | Unity 6.7 can use grid layout. The preview uses flex |
| `svg` (inline) | `Image` + static `.svg` asset | C (inline) / B (file) | Inline `<svg>` in UXML is not supported. Static `.svg` files are supported on Unity 6.7 (`VectorImage`) and checked by `uxml-preview/svg` (`prepareSvg`; see [static-svg.md](static-svg.md)) |
| `canvas` | — | C | |
| `iframe`, `video`, `audio` | — | C | |
| `form` | `VisualElement` | A | There is no form concept. Submitting is C# |

**Text rule**: UXML does not allow bare text nodes. All text goes into the `text` attribute of a `Label` or into a child.
`<div>Hello</div>` → `<ui:Label text="Hello" />`.

---

## 3. Layout properties

| CSS | USS | Grade | Notes |
|---|---|---|---|
| `display: flex` | default | A | Every element is flex |
| `display: none` | `display: none` | A | |
| `display: block`, `inline`, `inline-block` | — | C | No such concept. Rebuild with flex |
| `display: grid` | same (6.7+) | A | The preview lays it out as flex and warns |
| `flex-direction` | same | A | **The default is column (row in CSS)** |
| `flex-grow`, `flex-shrink`, `flex-basis`, `flex` | same | A | |
| `align-items`, `align-self`, `align-content` | same | A | |
| `justify-content` | same | A | `space-evenly` works in 6000.0.40f1 and 6000.3.25f1 (measured) |
| `flex-wrap` | same | A | |
| `gap`, `row-gap`, `column-gap` | same (6.7+) | A | `gap: <row-gap> <column-gap>?`. Laid out with Yoga from 0.9.0. Matches the 6000.7.0f1 dump (`m2/gap.json`) within 0.5px |
| `position: relative`, `absolute` | same | A | |
| `position: fixed`, `sticky` | — | C | Use absolute and the parent structure |
| `top`, `right`, `bottom`, `left` | same | A | |
| `width`, `height`, `min-*`, `max-*` | same | A | |
| `margin`, `padding` (all or per side) | same | A | Margins do not collapse |
| `overflow: hidden` | same | A | |
| `overflow: auto`, `scroll` | — | D | Replace with `ScrollView` |
| `float`, `clear` | — | C | Rebuild with flex |
| `z-index` | same (6.7+) | A | Drawn with the CSS stacking rules from 0.9.0. `0` creates a stacking context, the value of a child can rise above later siblings of its parent, and a negative value goes below the background of the parent (measured on 6000.7.0f1) |
| `aspect-ratio` | same (6.3+) | B | Not in 6.0. This preview applies it to the layout (compared with 6000.3.25f1, measured) |
| `box-sizing` | always behaves as border-box | A | No declaration needed |

---

## 4. Box and border

| CSS | USS | Grade | Notes |
|---|---|---|---|
| `background-color` | same | A | |
| `border-width`, `border-color` | same | A | Can be set per side |
| `border-style` | — | C | Solid only. No dashed or dotted |
| `border-radius` | same | A | Can be set per corner |
| `opacity` | same | A | |
| `visibility` | same | A | |
| `box-shadow` | same (6.7+) | A | One shadow is drawn from 0.9.0 (offset, blur, spread, `inset`). Several shadows separated by commas give `invalid-value` (measured on 6000.7.0f1) |
| `text-shadow` | same | A | A USS property since 6.0 (inherited). This preview does not draw it. For outlines, use `-unity-text-outline-*` |
| `filter`, `backdrop-filter` | same (6.3+ / 6.6+) | B | In earlier versions, bake it into an image. **`filter` in 6000.0 stops all styles from that element on** (measured). This preview does not draw it |
| `mix-blend-mode`, `background-blend-mode` | — | C | Not supported. This is shader work |
| `clip-path`, `mask` | — | C | `overflow: hidden` is the closest |
| `outline` | — | C | Use a border |
| `cursor` | `cursor` | A | Uses a Unity cursor resource |

---

## 5. Text

| CSS | USS | Grade | Notes |
|---|---|---|---|
| `color` | same | A | |
| `font-size` | same | A | px only |
| `font-family` | `-unity-font-definition` | B | Refers to a font asset. There are no web fonts |
| `font-weight`, `font-style` | `-unity-font-style` | B | `normal/bold/italic/bold-and-italic`. No numbers from 100 to 900 |
| `text-align` | `-unity-text-align` | B | Vertical and horizontal combined, such as `upper-left` or `middle-center` |
| `white-space` | same | B | `normal`, `nowrap`, `pre`, `pre-wrap`. With `normal` and `nowrap`, 6.3 collapses runs of spaces and 6000.0 does not. `pre` does not wrap to the width (measured, `pre-wrap2`; 0.7.0 reversed the finding of 0.6.0) |
| `text-overflow: ellipsis` | same + `-unity-text-overflow-position` | A | |
| `letter-spacing`, `word-spacing` | same | A | **The value means something else**: each gap widens by value × font size / 100 (not CSS px, measured) |
| `line-height` | — | C | Does not exist. `-unity-paragraph-spacing` is different: it is the space between paragraphs |
| `text-transform` | — | C | Type the text in capitals yourself |
| `text-decoration` (underline, strikethrough) | — | C | Not supported. Draw the line as an element or use a rich text tag |
| `overflow-wrap`, `word-break` | — | C | Not in the official tables up to Unity 6.6 |

**Rich text**: text elements (`Label`, `Button` and others) **interpret Unity rich text tags by default**, such as `<b>` and
`<color=#fff>`. Leaving out `enable-rich-text` is the same as `"true"`. With `enable-rich-text="false"`, the tags are drawn as
text (the same width as `<noparse>`). `<size>`, `<voffset>` and `<br>` change the height of the box, and `<b>` changes the width.
A tag that Unity does not know (such as `<ruby>`) is drawn as text in both cases. Measured: `tests/layout/unity/<version>/probe-editor/rich-text.json`
(6000.0.40f1 and 6000.3.25f1, 2026-10-16). The 35 tag names come from the Unity manual, "Supported rich text tags".
This preview does not interpret tags. It draws them as text and warns when there is a tag that Unity would interpret (`not-rendered`, `affectsLayout`).

---

## 6. Background and images

| CSS | USS | Grade | Notes |
|---|---|---|---|
| `background-image: url()` | same (`url(...)` or `resource(...)`) | A | No web URLs. The two forms resolve by different rules |
| `background-size` | same (`cover`/`contain`) | A | Available from 6000.0 |
| `background-position`, `background-repeat` | same | A | Available from 6000.0 |
| multiple backgrounds (separated by `,`) | — | C | Only one. Overlay elements instead |
| `linear-gradient()`, `radial-gradient()` | `background-image` (6.7+) | B | Both are drawn from 0.9.0 (only the first 4 stops; a radial `circle` is a circle; measured on 6000.7.0f1) |
| 9-slice stretching | `-unity-slice-left/right/top/bottom` | A | The equivalent of CSS `border-image` |
| image tint | `-unity-background-image-tint-color` | A | No equivalent in CSS. Useful |

**Image paths**: `url("project://database/Assets/...")` is an asset path that the host resolves.
`resource("...")` is not a path but a Unity Resources search. In a measurement with Unity 6000.0.40f1, a Resources folder could be
anywhere under `Assets`, and the extension could be left out. Built-in editor resources can also resolve through `resource()`, so a host
that sees only the project on disk will meet references it cannot resolve. For the full measurement, see the `resource-resolution` case in
[`accuracy.en.md`](accuracy.en.md).

---

## 7. Transforms and transitions

| CSS | USS | Grade | Notes |
|---|---|---|---|
| `transform: translate()` | `translate` | A | Split into separate properties |
| `transform: scale()` | `scale` | A | |
| `transform: rotate()` | `rotate` | A | Written as `45deg` |
| `transform: skew()` | — | C | Not supported |
| 3D transforms (`rotateX`, `perspective`) | — | C | Not supported |
| `transform-origin` | same | A | |
| `transition` (shorthand) | same | A | |
| `transition-property/duration/timing-function/delay` | same | A | |
| `cubic-bezier()` | — | C | **Do not use it.** In both 6000.0 and 6.3 it stops all styles from that element on (measured). Use a keyword such as `ease`, `ease-in-out` or `linear` |
| `will-change` | — | A (ignore) | Not needed. Remove it |

**Performance rule**: a transition on a layout property such as `width`, `height`, `left`, `top` or `margin` recalculates the layout on
every frame and lowers the frame rate. Build motion with `translate`, `scale`, `rotate` and `opacity`. If you find a transition on a layout
property during a conversion, change it to a transform and write that in the report.

---

## 8. Selectors

| CSS | USS | Grade |
|---|---|---|
| type (`Button`) | same (the UXML element type name) | A |
| class (`.foo`) | same | A |
| ID (`#foo`) | `#foo` = the UXML `name` attribute | A |
| descendant (`.a .b`) | same | A |
| child (`.a > .b`) | same | A |
| compound (`.a.b`) | same | A |
| universal (`*`) | same | A |
| `:hover`, `:active`, `:focus`, `:disabled` | same | A |
| `:checked`, `:enabled`, `:root`, `:inactive` | same | A |
| `:selected` (Unity documentation: a state that USS does not support) | `:checked` | B |
| adjacent and general sibling (`+`, `~`) | — | C |
| `:nth-child`, `:first-child`, `:last-child` | — | C |
| `:not()`, `:has()` | — | C |
| attribute (`[type="x"]`) | — | C |
| `::before`, `::after` | — | C |
| `@media` | — | C |
| `@import` | same | A |

**The lack of sibling selectors and `:checked ~` matters a lot.** Accordions, tabs and toggles built with CSS alone and no JS
(the checkbox hack) cannot be ported. When you meet such a structure, replace it with `Foldout` or put it on the C# to-do list.

**The lack of `:nth-child`** also comes up often in real work. If items appear one after another with
`:nth-child(n) { transition-delay: ... }`, give each item its own class (`delay-1`, `delay-2`...).

---

## 9. Units and values

| CSS | USS | Notes |
|---|---|---|
| `px` | ✓ | |
| `%` | ✓ | |
| `em`, `rem` | ✗ | Convert to px |
| `vh`, `vw`, `vmin`, `vmax` | ✗ | Use % or calculate in C# |
| `pt`, `cm`, `in` | ✗ | Convert to px |
| `deg` (rotation) | ✓ | |
| `s`, `ms` | ✓ | |
| `calc()` | ✗ | Calculate a fixed value. Use C# if it is dynamic |
| `auto` | ✓ | |
| `initial` | ✓ | |
| colors `#hex`, `rgb()`, `rgba()`, keywords | ✓ | |
| `hsl()` | ✗ | **Convert to hex or `rgb()`.** In 6.3 it stops all styles from that element on, and 6000.0 draws black (measured) |
| custom properties (`--x`) + `var(--x)` | ✓ | **Design tokens can stay as they are** |

---

## 10. Judging animations

This section is used most often.

| CSS technique | Grade | What to do |
|---|---|---|
| `transition` + `:hover`/`:active`/`:focus` | A | As is |
| `transition` + a descendant changes when the parent is hovered (`.card:hover .icon`) | A | As is |
| `transition` + a class toggled from JS | A | **The best pattern.** Only the toggle moves to C# |
| items that appear in turn with `transition-delay` | B | There is no `:nth-child`, so give each item a class |
| `@keyframes` + `animation` | B | Move to a UI Animation Clip and the `animation` properties of Unity 6.7 |
| endless loops (spinner, pulse, shake) | C | C# or an animation asset |
| `steps()` sprite frames | C | Swap the frames in C# |
| the `:checked ~` checkbox hack | C | `Foldout`/`Toggle` + C# |
| `:target` (URL hash) | C | Change screens in C# |
| scroll-linked animation | C | C# |
| `@starting-style`, `view-transition` | C | C# |

Unity 6.7 names a UI Animation Clip with `animation-name`. The preview does not play clips.

**Recommended structure for a conversion**: express every state change as a class toggle.
One line, `element.ToggleInClassList("is-open")`, starts the USS transition.
If JS changes `element.style` directly, reinterpret it in this structure and put it on the C# to-do list.

**An important trap**: a transition does not work when it starts from a property whose default is `auto` (`left`, `width` and others).
Write the start value with a unit, such as `0px`.
The default of `translate` is `0px`, so a transition to `%` fails. Use the same unit on both sides.

---

## 11. Interaction

| Web | UI Toolkit | Notes |
|---|---|---|
| `onclick` | `ClickEvent` / `Button.clicked` | C# |
| `onmouseenter/leave` | `PointerEnterEvent` / `PointerLeaveEvent` | C#. For a simple visual change, `:hover` is enough |
| `oninput`, `onchange` | `ChangeEvent<T>` | C# |
| drag | `PointerDown/Move/Up` + `CaptureMouse` | C# |
| keyboard | `KeyDownEvent` | C# |
| detecting the end of a transition | `TransitionEndEvent` | C# |

All of this is C#. This skill does not write the code. It only puts the item on the to-do list.

---

## 11-b. Screen changes

Page navigation on the web (`<a href>`, routers, `:target`, address changes) has no equivalent in UI Toolkit.
All of the logic is C#. This table covers only how well the **appearance** ports.

| Web pattern | Grade | What to do |
|---|---|---|
| moving to a page through a link | C | C#. `Button.clicked` |
| switching tabs (class toggle + `transition`) | A | The appearance stays. Only the toggle is C# |
| switching tabs (the `:checked ~` checkbox hack) | C | Rewrite the structure with class toggles |
| sliding screens in and out (`translate` + `transition`) | A | As is |
| fading (`opacity` + `transition`) | A | As is |
| hiding only by toggling `display: none` | B | The animation is not visible. See below |
| opening and closing a modal | A | The appearance stays. Showing it is C# |
| going back (browser history) | C | Keep your own stack in C# |
| the `view-transition` API | C | C# |

**The `display: none` trap**

If you hide something only with `display: none`, its exit animation is not visible.
It leaves the layout at once, so there is no time for a transition.

The correct structure:
```css
.screen              { opacity: 1; translate: 0 0;
                       transition: opacity 200ms, translate 200ms; }
.screen--hidden      { opacity: 0; translate: -40px 0; }
.screen--gone        { display: none; }
```
C# adds `--hidden`, waits for `TransitionEndEvent` and then adds `--gone`.
Reverse the order when the screen comes in. Always put these two steps in `csharp-todo`.

**Block clicks during a transition**

During a transition the two screens overlap, so the buttons of both can be pressed. Prevent this with `picking-mode: ignore` on the screen that
is leaving. One class is enough, so USS can solve it. Put this on the C# to-do list too.

**Differences between the strategies**

- `visibility-toggle`: all screens are in one UXML file. Transitions are easy.
  With many screens, the file grows large and the first load gets heavy.
- `document-swap`: replaces `UIDocument.visualTreeAsset`. The files stay clean, but a transition is practically impossible
  (the previous screen disappears at once). If you need a fade, cover the whole screen with a separate overlay element.

---

## 12. Common failures

After a conversion, check in this order.

1. **The `flex-direction` default**: row in CSS, column in USS. Put `flex-direction: row` on every container that does not
   declare one. **This is the first cause of failure.**
2. **Bare text nodes**: without a `Label` around it, nothing is visible.
3. **Relying on `z-index`**: 6.6 and earlier do not have it, and only sibling order decides the overlap. Available from 6.7.
4. **A transition does nothing**: the start value is `auto`, or the units differ.
5. **The default font appears**: set a font asset in `-unity-font-definition`, not `font-family`.
6. **A leftover `display: block`**: it is ignored or gives an error. Remove it.
7. **A transition on a layout property**: it works, but the frame rate drops. Use a transform.
8. **Scrolling does not work**: you need a `ScrollView` element, not `overflow: auto`.
9. **`gap` in 6.6 or earlier**: the property exists from 6.7. In Unity 6.6 and earlier there is no gap.
10. **A `%` size does nothing**: it does not resolve when the parent has no explicit size.

---

## 13. When to extract a template

If the same structure repeats two or more times, extract a template. HTML alone does not show whether something is "five static items" or
"one item repeated five times", so judge by the following.

**It is a template when**
- the structure is identical and only the text or image differs
- it repeats three or more times
- it is a list, a grid or a row of cards
- there is an `@template` comment

**It is static when**
- there are only two and the structure differs slightly (for example, mirrored panels)
- each item has its own role (for example, three menus in a header)
- the design fixes the number (for example, three pricing plans)

**Output**: put the template in a separate `.uxml` file. Leave only an empty container in the original place and give it a `name`, so that C# has
a place to create the instances. Add a binding item to `csharp-todo` in the contract file.

If it is not clear, ask the user, without technical terms:
"If there are more items, will there be more of these cards, or are there always these three?"

---

## 14. picking-mode

`picking-mode: position | ignore`. When the UI covers the screen, it blocks input to the 3D world. An element set to `ignore` lets clicks through.

**Set `ignore` on**
- the `UIDocument` root
- pure layout containers (they receive nothing themselves)
- decoration, backgrounds and overlay frames
- elements with an `@ignore` comment

**Keep `position` on**
- buttons, inputs, toggles and sliders
- scroll areas
- clickable cards
- a modal background that blocks clicks behind it on purpose

**Default policy**: an element with no text, no button and no input is `ignore`.
Ask the user only about unclear cases: "When you press this, should the thing behind it react?"

When a 3D game needs to know whether the cursor is over the UI, `IsPointerOverGameObject()` from uGUI does not work with UI Toolkit.
Note on the C# to-do list that `Pick()` on the panel is the method to use.

---

## 15. Pitfalls and Unity 6.7 measurements

"USS pitfalls" in `AGENTS.md` is the summary. This section is the evidence.

### First priority: get these wrong and everything is off

- **The default `flex-direction` is `column`.** It is `row` in CSS.
  If the parser assumes the CSS default, every layout turns by 90 degrees.
- **The box model always behaves as `border-box`.** Width and height include padding and border.
  It does so without a declaration, so set it explicitly when you paint.
- **`z-index` exists from 6.7.** The 6.7 documentation says that it changes only the stacking among siblings, but in a 6000.7.0f1 measurement (`m2/zindex.json`) a child with `z-index: 10` rose above a later sibling of its parent. 6.6 and earlier do not have it.
  Without `z-index`, sibling order is the stacking order, and a later sibling is on top.
  → From 0.9.0 (X1), every integer value is written as CSS `z-index`. The 6000.7.0f1 measurements (`m2/zindex-open.json`, `m2/zindex-neg-depth.json`) match the CSS stacking rules. `0` creates a stacking context. A negative value goes below the background of the parent and grandparent, but not below an ancestor that has a z-index. The panel root is a stacking context.
- **There are no bare text nodes.** All text is the `text` attribute of a `Label`.
  `<div>Hello</div>` → `<ui:Label text="Hello" />`
- **A `%` size does not resolve when the parent has no explicit size.**
- **Margins do not collapse.** This differs from CSS.

### Selectors

- A type selector is a **C# class name**, not an HTML tag name:
  `VisualElement`, `Label`, `Button`, `TextField`, `ScrollView`
- Priority: inline > `#name` > `.class` > type > `*`
  On a tie, **the later rule** in the USS file wins.
  A style that targets the element directly always wins over an inherited style.
- Names are **case-sensitive**.
- A period inside a class name is read as the start of a new class.
- Supported: type, class, `#name`, descendant (` `), child (`>`), compound (`.a.b`), universal (`*`), `@import`
- Supported pseudo-classes: `:hover` `:active` `:inactive` `:focus` `:disabled` `:enabled` `:checked` `:root`
  (Unity documentation "USS selectors: Pseudo-classes", checked 2026-10-13. The 7 states are exported as `USS_STATES`.)
  **`:selected` is not in Unity's documented list, but it matches like `:checked`** (measured on 6000.7.0f1, `m2/godot-selected.json`, 2026-12-12).
  The warning stays, because this differs from the documentation.
  `:enabled` applies automatically (measured on 6000.0.40f1 and 6000.3.25f1, 2026-10-15).
- **Not supported**: siblings (`+`, `~`), `:nth-child`, `:first/last-child`, `:not()`, `:has()`,
  attribute selectors, `::before`/`::after`, `@media`, and pseudo-classes that Unity does not set
- `:root` differs from CSS. It is each element that a style sheet is applied to, and it does not match the children of that element.

### Properties with a different name (you will not find the CSS name)

| CSS | USS |
|---|---|
| `font-family` | `-unity-font-definition` |
| `font-weight` / `font-style` | `-unity-font-style` (`normal`/`bold`/`italic`/`bold-and-italic`) |
| `text-align` | `-unity-text-align` (vertical and horizontal combined, such as `upper-left` or `middle-center`) |
| `border-image` (9-slice) | `-unity-slice-left/right/top/bottom` |
| (no equivalent) | `-unity-background-image-tint-color` |
| `transform: translate()/scale()/rotate()` | the separate properties `translate` / `scale` / `rotate` |

`text-shadow` was not renamed. It has been **a USS property since 6.0** (inherited). This preview does not
draw it. The source of the replacement table is `CSS_REPLACEMENTS` in `src/style/registry.ts`.

### Unsupported properties: do not map them, add a warning

This follows the official Unity 6.7 table.

`display: block/inline/inline-block`, `position: fixed/sticky`,
`float`, `clear`, `overflow: auto/scroll` (→ the ScrollView element),
`overflow-wrap`, `word-break` (not in the official tables up to Unity 6.7),
`mix-blend-mode`, `clip-path`, `mask`,
`outline`, `border-style` (solid only), `line-height`, `text-transform`,
`text-decoration`, multiple backgrounds, `transform: skew()`, 3D transforms, `@keyframes`

**In 6.7, but not drawn by this preview yet.** This is not an error. It gives the warning `not-rendered` (version label `Unity 6.7+`).
`display: grid` and the grid properties (experimental; they work only with a Unity project setting; the preview lays them out as flex),
`animation-*` (still picture), `-unity-curvature` (world space only).
`linear-gradient()` is drawn from 0.9.0 (P). Measured on 6000.7.0f1 (`m2/gradient*.json`): all stops get a position first and then only the first 4 are used (with 5 stops: 0/25/50/75%), the fill extends below the border, and
`background-size` and the tint do not apply.
`radial-gradient()` is drawn from 0.9.0 (X2). The measurement (`m2/gradient-radial*.json`) equals farthest-corner in CSS, and unlike the documentation, `circle` is drawn as a circle.

`box-shadow`: from 0.9.0 (X3), one shadow is drawn without a warning (`m2/box-shadow*.json`). A list is `invalid-value`.

`gap`/`row-gap`/`column-gap` are laid out with Yoga from 0.9.0 (L). They match the 6000.7.0f1 dump (`m2/gap.json`) within 0.5px.

What the M2 measurements (2026-12-12) changed: `font-size: %` is relative to the size of the parent in 6.7 (6.0 and 6.3 read it as px).
`flex: <one length>` is `0 1 <length>` (`1 1` in CSS). The `z-index` of a child also rises above siblings of the parent (applied in X1).

### Units

- Supported: `px` `%` `deg` `s` `ms` `auto` `initial`, `#hex`/`rgb()`/`rgba()`/keywords, `var(--x)`
- Not supported: `em` `rem` `vh` `vw` `vmin` `vmax` `pt` `cm` `in` `calc()`

### Versions: the registry is the only source for the property list

Read whether a property exists, whether it inherits and since which version only from `src/style/registry.ts` (a transcript of the official Unity USS property reference:
95 in 6000.0, 99 in 6.3, 102 in 6.6, 127 in 6.7, checked 2026-12-12). Do not build the list again by hand.

- 6.3+: `aspect-ratio`, `filter`, `-unity-material`, `-unity-text-auto-size`
- 6.6+: `backdrop-filter`, `animation-play-state`, `-unity-animation-clip`
- 6.7+: 3 for `gap`, 13 for grid, `z-index`, `box-shadow`, 6 for `animation-*`, `-unity-curvature` (25 new names)
- `background-size`/`position`/`repeat` are already in 6000.0. They do not depend on the version
- Findings for values (0.6.0, measured on 6000.0.40f1 and 6000.3.25f1): `hsl()` (6.3), `cubic-bezier()` and `filter` in 6.0
  stop the styles of that element and of every element after it; earlier siblings keep theirs (`unityEffect: unstyled-from-here`). A unit error in one inline value drops
  all inline styles of that file (`file-inline-dropped`). `opacity: 50%` is read as 50, and `inherit` as transparent.
  `linear-gradient()` becomes a warning icon in 6.3 (in 6.7 it is a valid value). `space-evenly` works. The values of `white-space` are not settled yet
- Text height and spacing are not CSS: the height is the FaceInfo formula (`textHeight`), and letter and word spacing are value × font size / 100

### Animation

- **USS has no `@keyframes`** (6.7 included). Up to 6.6 there are only transitions.
  `animation-*` in 6.7 reads the keyframes from a UI Animation Clip asset (`animation-name: url(...)`), not from USS.
  The preview is a still picture, so it draws only the first look, before anything moves.
- A transition does not work on a property whose start value is `auto`. Write a unit, such as `0px`.
- The default of `translate` is `0px`, so a transition to `%` fails. Use the same unit.

### Image paths: a special problem of the renderer

`background-image` has the form `url("project://database/Assets/...")` or `resource("...")`.
**A browser cannot load this as it is.**
We expose the hook `resolveAsset(path) => string | null` in the public API. If it fails to resolve, we draw a placeholder and add a warning.
