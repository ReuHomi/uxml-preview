# Architecture

> **Last updated 2027-01-02 (0.9.0).** For the public API contract, [API](api.en.md) (`dist/*.d.ts`) is current.

## Package entries (`package.json` `exports`)

Three entries keep the main renderer browser-safe and optional dependencies out of the default bundle:

| Entry | File | Environment / deps | Role |
|---|---|---|---|
| `uxml-preview` | `src/index.ts` | `yoga-layout/load` (WASM); DOM needed only for `render` | Parsing, round-trip serialization, template expansion, style cascade, Yoga layout, DOM painting, warnings |
| `uxml-preview/svg` | `src/svg.ts` | `saxes` (pure JS, no DOM or filesystem) | Static SVG subset check, `data:` URL output, and `whiteOnly` check (`prepareSvg`) |
| `uxml-preview/unity-project` | `src/unity-project/index.ts` | `node:fs/promises`, `node:path` (**Node only**) | `.meta` `buildGuidIndex` and TextCore `.asset` `readFontAsset` |

## Data flow

```
         UXML text         USS text
             │                 │
             ▼                 ▼
      ┌──────────────────────────────┐
      │  L1. Scanner (our own)       │
      │  records source positions    │
      └──────────────────────────────┘
                    │
                    ▼
      ┌──────────────────────────────┐
      │  [ Data model ]              │  ← every edit is applied here
      │  VisualElementNode tree      │
      │  + StyleValue (value+origin) │
      │  + list of USS rules         │
      │  + original formatting       │
      └──────────────────────────────┘
             │                 │
             ▼                 ▼
   ┌──────────────┐   ┌──────────────────┐
   │ L2 style     │   │  Serializer      │
   │    resolver  │   │  → .uxml / .uss  │
   └──────────────┘   └──────────────────┘
             │
             ▼
   ┌──────────────────────────┐
   │ L3 Yoga layout (WASM)    │
   │   coordinates            │
   └──────────────────────────┘
             │
             ▼
   ┌──────────────────────────┐
   │ L4 DOM painting          │
   │   position:absolute div  │
   └──────────────────────────┘
             │
             ▼
           screen
```

In 0.9.0, `src/render/render.ts` owns the seven-step `render()` sequence on top of the parsed model: `expandTemplates` (writes a separate derived tree so the source AST and round trips stay untouched) → `resolveNamespaces` → `resolveStyles` → `resolveFonts` → `resolveImages` → `layoutDocument` → `paint`.

## Main design decisions

### 1. Yoga does the layout

Unity UI Toolkit uses Yoga, which implements a subset of Flexbox, as its layout engine.
A custom implementation would collect small differences and end up wrong.

The `yoga-layout` npm package ships the official WebAssembly build, so we use it as it is.

**Notes**
- **The default entry of `yoga-layout` uses top-level await.** Importing it makes the whole module graph of this library
  asynchronous, and `render` can no longer be synchronous. So we always go through `yoga-layout/load`, and the host calls
  `await loadLayoutEngine()` once.
- **Yoga defaults match USS only in part.** `flex-direction` (column) and `box-sizing` (border-box) match, but `flex-shrink` is
  0 in Yoga and 1 in USS. We set every supported property explicitly and do not track which ones happen to match.
- **Do not write enum values as numbers.** `PositionType.Absolute` is 2, and 0 is `Static`.
  This kind of mistake passes both the type check and the tests.
- Yoga nodes are not garbage collected. `freeRecursive()` is required.
  The JS binding has no `getInstanceCount`, so we count the nodes ourselves (`liveNodeCount()`).
- **The leak happens between layout and painting.** `layoutDocument` allocates the nodes, but `dispose` exists only on the
  `RenderResult` that is created later. An exception in between leaves the tree allocated for good. This is why `render` wraps `paint`
  in `try/catch`. The playground takes this path on every key press, so one leak repeats.

### 2. Draw with the DOM, not with a canvas

We place `position: absolute` divs at the coordinates from Yoga and convert only the visual properties to CSS.

**Why**
- The browser handles text rendering, fonts and anti-aliasing.
- Hit testing, scrolling and accessibility come with it.
- The editing layer can use DOM events directly.

**Notes**
- Every element has `box-sizing: border-box` (USS always behaves as border-box).
- `z-index` is written as CSS `z-index` only for the integer values of Unity 6.7 (0.9.0; the 6000.7.0f1 measurement matches the CSS stacking rules). The panel root has `isolation: isolate`. Without a value, sibling order decides.

**The DOM is nested like the tree. We do not flatten it.**
With nesting, document order is paint order, so "a later sibling is on top" holds without extra work, and `overflow: hidden` clips the
descendants. With a flat list we would have to implement both, and that implementation would bring z-index back in.

**The coordinate conversion has one trap.** Yoga gives coordinates relative to the parent. We add them up into panel coordinates and
subtract again when we paint. **At that point the border width of the parent must be subtracted too.**
Yoga places a child relative to the **origin of the border box** of the parent, but in CSS the containing block of a
`position: absolute` child is the **padding box** (inside the border). If you do not subtract it, the browser adds the border width once more.

The golden tests do not catch this mistake. They compare Yoga coordinates with Unity, and those are correct. The error is in the next layer.
A separate invariant test checks that the two layers agree: `tests/render/border-offset.test.ts` calculates panel coordinates back from
the CSS of the painted tree and compares them with the Yoga values. **If you touch the Yoga → DOM conversion, this test is the only safety net.**

Each element carries its `NodeId` in `data-uxml-node`. Phase 8 uses it to trace a click back to a node. Adding it later would mean
rewriting the painting.

**Text measurement can be injected** (`RenderOptions.measureText`).
The default implementation uses a canvas, and the result depends on the platform and the installed fonts.
The Phase 5 golden tests must inject their own implementation to stay fixed.

### 3. Computed values carry their origin, and results stay out of the model

The origin exists for editing (Phase 8). When the user changes a color on the screen, the origin tells us whether to write to the
inline style or which USS rule to change. The type is `StyleOrigin`. See `src/model/types.ts`.

**The computed result itself is not stored in the model.** If it were, then after each change to one line of USS we would have to track
what became stale, and one mistake in that tracking would show the user a wrong value. It is safer not to create data that can go stale.

We do not store the list of candidates ("which rules competed?") either. We get it by running the calculator that draws the screen
again for that element. Only one piece of logic picks the winner, so the two answers cannot differ.

This is one case of a principle that covers the whole model:
**the model holds only what came from the file, and nothing that can be computed.**
Line numbers, expanded shorthands and "is this control supported?" are all outside the model for the same reason.

### 3-b. We wrote the parser ourselves (no `DOMParser`)

`DOMParser` gives no source positions. The standard DOM has no such API.
To write spans back, we need the offsets of the opening tag, the content and the closing tag of each element, so `DOMParser` cannot work.

In return, our scanner **only has to find positions, not interpret.** Attribute values stay raw, without decoding entities, and USS
declaration values stay as strings. This is a much narrower problem than a general XML or CSS parser.

### 4. Round trips

`serialize(parse(x))` must equal `x`.
If comments, attribute order or indentation are lost, nobody can use the library in real work.

The bar: **when a person opens and saves a file, is the git diff clean?**

### 5. The asset path resolver

`background-image` has the form `url("project://database/Assets/...")` or `resource("...")`, and a browser cannot load either.

```ts
render(doc, el, {
  resolveAsset: (path: string, form: 'url' | 'resource') => string | null
});
```

`url()` is an asset path that the host resolves, but `resource()` is a Unity Resources search.
In a measurement with Unity 6000.0.40f1, a Resources folder could be anywhere under `Assets`, and the extension could be left out.
Built-in editor resources can resolve too, so a host that has only the file system must return `null` in that case.
If you treat both forms as the same path, you silently use a different file that happens to exist.

The user of the library implements this for their environment.
If it fails to resolve, we draw a placeholder and add a warning.

`@import` uses a hook for the same reason:
`parse(uxml, uss, { resolveImport: (url, from) => string | null })`.
`from` is the exact string that the directly including style sheet passed to the hook as `url`. At a `<Style src>` entry it is `null`.
So the host can resolve an import relative to its parent. The path can be `project://database/...`, so only the host knows the content of the file.
If there is no hook, or it returns `null`, the rules of that sheet do not take part and a warning remains.

The same `resolveImport(url, from)` hook also loads `<ui:Template src="…">` documents (hosts prefetching templates can list URLs with `collectDependencies(source)`), and `resolveFont(path, form)` supplies font families and `FaceInfo` metrics for `-unity-font-definition`.

## Directories

```
src/
├── index.ts                 public API surface
├── known-divergences.ts     known Unity differences (KNOWN_DIVERGENCES)
├── svg.ts                   uxml-preview/svg entry (prepareSvg)
├── unity-version.ts         Unity releases, and the steps to add one
├── model/
│   ├── attributes.ts        shared attribute lookup helper
│   └── types.ts             data model definitions and 18 warning kinds
├── parser/
│   ├── document.ts          parse() entry combining UXML, USS, and imports
│   ├── entities.ts          XML entity decoding (used outside the model)
│   ├── resolved-import.ts   what resolveImport may return (text, or text and id)
│   ├── uss.ts               USS scanner and parser
│   └── uxml.ts              UXML scanner and parser
├── serializer/
│   ├── document.ts          serialize() entry
│   ├── uss.ts               span-based USS serializer
│   └── uxml.ts              span-based UXML serializer
├── template/
│   └── expand.ts            <ui:Template>/<ui:Instance>, slots, collectDependencies
├── style/
│   ├── properties.ts        inheritance and shorthand expansion
│   ├── registry.ts          Unity 6.7 USS property table (127 names, version, handling)
│   ├── resolve.ts           selector matching, priority, cascade, explainProperty
│   ├── selector.ts          USS selector parser
│   └── specificity.ts       specificity calculation and comparison
├── layout/
│   ├── control-passes.ts    control-specific layout adjustments
│   ├── style-reader.ts      resolved-style readers for layout
│   ├── style-to-yoga.ts     USS-to-Yoga property mapping
│   ├── text-notices.ts      layout-time text warnings
│   ├── types.ts             layout types (LayoutBox, MeasureText, TextContext)
│   ├── wrap-margin.ts       wrap-container margin handling
│   └── yoga.ts              Yoga WASM bridge and liveNodeCount
├── render/
│   ├── css-map.ts           USS-to-CSS conversion, images, gradients, shadows, z-index
│   ├── fonts.ts             -unity-font-definition resolution (resolveFont)
│   ├── images.ts            Image / --unity-image pre-resolution and SvgResult
│   ├── measure.ts           FaceInfo and default text measurement
│   ├── paint-text.ts        text painting, leading offsets, CJK break opportunities
│   ├── paint.ts             nested DOM painting and node/part attributes
│   ├── render.ts            7-step render() orchestration and try/catch disposal
│   ├── values.ts            color, length, and function parsing
│   └── visibility.ts        element visibility classifier
├── controls/
│   ├── namespace.ts         UXML namespace and tag normalization
│   ├── registry.ts          15 supported controls and fallback definitions
│   └── theme.ts             runtime / editor theme measurements (DEFAULT_THEME)
└── unity-project/
    ├── font-asset.ts        pure TextCore .asset reader (readFontAsset), also in the main entry
    └── index.ts             Node-only uxml-preview/unity-project entry
```
