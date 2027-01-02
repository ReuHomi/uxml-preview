# API

*English · [한국어](api.md)*

The public API of `uxml-preview`. The type definitions (`dist/index.d.ts`) are the source; this
page records what they cannot show — call order, ownership, what the hooks receive, and how to
read a warning. What is supported is in [Supported](supported.en.md); how closely it matches is
in [Accuracy](accuracy.en.md).

## Order

```ts
import { loadLayoutEngine, parse, render, serialize } from 'uxml-preview';

await loadLayoutEngine();            // 1. once, first. Yoga is WebAssembly
const doc = parse(uxml, uss);        // 2. text → model (pure)
const view = render(doc, el, opts);  // 3. model → screen (replaces el's children)
view.dispose();                      // 4. always, before drawing again
const out = serialize(doc);          // back to text
```

- `render` is synchronous, because loading the engine was moved out of it. Calling it before
  `loadLayoutEngine()` fails (`isLayoutEngineReady()` tells you)
- **`dispose()` is the caller's responsibility.** Yoga nodes are WASM handles and are not garbage
  collected. Call it before drawing into the same container again. `liveNodeCount()` shows a leak
- Rendering needs a DOM (a browser; happy-dom or jsdom in tests). `parse` and `serialize` do not

## `parse(uxml, uss?, options?)`

Reads UXML and USS text into a model (`UxmlDocument`). It does not fail — broken input becomes a
`malformed` entry in `doc.warnings` and the rest is still read.

`options.resolveImport(url, from)` — the host returns the text of a stylesheet named by
`<Style src="…">` or `@import`, and of a document named by `<ui:Template src="…">`. Return `null`
when it cannot be found (a warning is recorded).

- `from` names the file containing the reference. `null` for references in the entry UXML. A relative
  `@import` cannot be resolved without it
- Return the text, or `{ text, id }` (`ResolvedImport`, since the release after 0.9.0). With an `id`, `from` is that id
  for every reference inside the file. With a plain string, `from` is the `url` this hook received for the file, unchanged
- Return an `id` when references are relative. From the second level on, a URL does not say which file it came from:
  `@import "Base.uss"` in `a/Common.uss` and in `b/Common.uss` gives `"Base.uss"` for both. Use one spelling for one file
  (a normalized path)
- The core compares ids. An `@import` of a file that already has a sheet uses that sheet, in any spelling, and a
  cycle ends when it comes back to a file. Each `<Style>` element keeps its own sheet. If ids never repeat, the core stops after 1,000 imported stylesheets or 10,000 Instances and warns
- An existing one-argument callback keeps working. If a third argument is ever needed, the hook
  becomes an options object and the major version goes up
- `collectDependencies(source)` returns template dependency URLs in source order, for prefetching

## `render(doc, container, options?)`

| Option | Meaning |
|---|---|
| `theme` | `'runtime'` (the default since 0.7.0) or `'editor'` (the dark editor theme the 1122/1148 editor figure was measured with). An unknown value warns `malformed` / `invalid-value` and draws the default. The core paints nothing behind the panel (transparent); runtime text is dark, so the backdrop is the host's |
| `size` | Panel size in px. **The panel, not the window** — USS percentages and stretching resolve against the panel, so a preview that follows the window cannot answer "how does this look at 1920×1080". Defaults to the container's size |
| `resolveAsset(path, form)` | Turns a `background-image` `url("project://…")` or `resource("…")` into a URL the browser can load. `form` is `'url'` (a path) or `'resource'` (a Unity Resources name, no extension) — resolving both as the same kind of path silently produces the wrong picture. A disk-only host cannot resolve editor built-ins, so return `null` for those. On `null` a placeholder is drawn and a warning recorded |
| `resolveFont(path, form)` | The font for `-unity-font-definition`: a font family name (string), `{ family, faceInfo }`, or `null`. With `faceInfo` (the `pointSize`, `ascentLine` and `descentLine` Unity reports for that font) text height matches Unity's formula. Called once per distinct (path, form) per render |
| `measureText(text, context, availableWidth)` | Replaces text measurement. The default uses a canvas, so it moves with the platform and the installed fonts — supply your own where results must be reproducible (tests). `context` carries size, style, `whiteSpace`, font, FaceInfo, spacing and generator |
| `states` | Pseudo-class states per element, `{ '#UseButton': ['hover'] }`. Keys are USS selectors. A key that is not a usable selector (including one with rule syntax, `#Use { x`) warns `unsupported-selector` / `not-uss` (subject `states-key`, no `problem`), is ignored and sets no state. An unknown state name warns `unknown-state` |
| `activeStates` | States switched on for every element, `new Set(['hover'])`. Global activeStates also reach control parts. This is a preview convention, not a Unity measurement. An unknown name (`hovr`) warns `malformed` / `invalid-value` once per name (no subject; the same warning as an unknown `theme`) and is ignored |

The result (`RenderResult`):

| Field | Meaning |
|---|---|
| `warnings` | Everything the render could not honour (see "Warnings"). Separate from `doc.warnings`, which covers malformed input and unresolved `<Style src>` / `@import` |
| `boxes` | What Yoga computed, in panel coordinates. These are the numbers compared with Unity |
| `elements` | The painted DOM element per model node, to map a click back to the tree |
| `document` | The tree actually drawn, templates expanded |
| `styles`, `partStyles` | Computed styles of drawn elements and of control parts. Since 0.7.0 every element carries the theme's text size and colour as inherited values (origin `builtin-theme`) |
| `theme` | The theme actually drawn |
| `dispose()` | Frees the Yoga tree and removes the painted DOM |

Painted elements carry `NODE_ATTRIBUTE` (the model node id); control parts carry
`PART_ATTRIBUTE` and `PART_OWNER_ATTRIBUTE`.

## `serialize(doc)`

`{ uxml, uss }`. An unedited document is **byte-identical to the input** — comments, attribute
order, entity encodings and CRLF included. Only edited nodes are rewritten; the rest is sliced
from the original. `uss` is the stylesheet passed to `parse` only (`@import`ed files are separate).

## Warnings

Warnings are returned, never thrown. One failure does not take down the screen.

```ts
interface Warning {
  kind: WarningKind;           // 18 kinds (one added in 0.9.0); a closed set
  message: string;             // for people; may be reworded in any release
  reason?: WarningReason;      // why — what a consumer reads
  subject?: WarningSubject;    // about what — what a consumer reads
  at?: SourceRef;              // text location
  node?: NodeId;               // the representative element
  nodes?: NodeId[];            // every element the declaration's rule matched
  sourceDocument?: string | null;  // the document URL, for a warning from outside the entry UXML
}
```

**Read `reason` and `subject`, not `message`.** The seven messages consumers already match on are
kept byte for byte (`tests/render/consumer-contract.test.ts`), but they are not an API.

### `reason`

| `reason` | Meaning | Whose problem |
|---|---|---|
| `not-uss` | Something absent from USS as of the Unity 6.7 reference table (127 names): a CSS property, an unknown pseudo-class, `@media` | the author |
| `invalid-value` | A USS name with a value or target that cannot work (`width: wide`, `hsl()`, `cubic-bezier()`, `opacity: 50%`, `inherit`, a missing override target) | the author |
| `not-rendered` | Valid USS/UXML this preview does not draw | the tool |
| `font-fallback` | Drawn, but Unity draws some glyphs with a fallback font, so text size may differ | needs checking |
| `version-dependent` | The result may differ by Unity version | needs checking |
| `matches-unity` | Ignored, and Unity ignores it too | not a defect |

- **`reason` and `subject.kind` are open sets.** New values may arrive in a minor release
  (0.6.0's `font-fallback` is the first). Give unknown values a branch of their own — treating
  every unknown value as a failure makes one new warning fail every run
- Some warnings have no `reason`, when none applies (malformed input, a file the host could not
  supply)
- **Since 0.9.0 the `:root` warning has its own kind, `uss-differs-from-css`** (it was `version-dependent`).
  A `:root` rule raises it once, with reason `matches-unity`. Nothing differs by version: it says USS `:root`
  is not CSS `:root`, and the preview draws what Unity draws. `WarningKind` is a closed set, so a consumer
  that lists every kind (`assertNever`, `WarningKindMap`) needs a branch for it.
- Property warnings are raised **once per declaration**, with that declaration's `at`, including
  in rules that match nothing. A value that arrived by inheritance is never reported again

### `subject`

| `subject.kind` | Fields |
|---|---|
| `property` | `property`, `value` (as written), and the optional fields below |
| `selector` | `selector`, `fragment` (the offending part) |
| `states-key` | `key`, `problem` (`matches-nothing` · `state-in-key` · `unknown-state`; absent = not a usable selector, including a key with rule syntax such as `#Use { x`), `state` |
| `asset` | `path`, `form` (`url` · `resource`), `role` (`font` when it is one) |
| `import` | `url`, `from` — exactly the arguments the hook received, or would have |
| `control` | `type` |
| `name` | `name` (a duplicate name) |
| `at-rule` | `name` (without the `@`) |

Optional fields on `property`:

- `since` — the first Unity version whose reference lists the property (`6000.3`, …)
- `replacements` — the USS properties to write for a CSS name USS spells differently (11 names)
- `affectsLayout` — on `not-rendered` and `font-fallback`: whether this can change a box's size or
  position in Unity. When `true`, **the preview's coordinates may differ from Unity's**, so do
  not treat a coordinate-based finding (zero size, overflow) as settled. The judgement and its
  basis (measured, documented, inferred) are the registry's `unity`, `basis` and `inferred` columns
- `unityEffect` — what actually happens when Unity cannot apply the value, with the versions
  measured:
  - `unstyled-from-here` — that element and every element after it lose their style (earlier
    siblings keep theirs)
  - `file-inline-dropped` — every inline style in that UXML file is dropped
  - `sheet-not-imported` — Unity refuses the USS file, so none of its rules apply
- `missingGlyphs` — on `font-fallback`: the script the default font (Inter in the editor panel, Arial SDF on the 6.7 runtime panel) has no glyphs for
  (`hangul` · `han` · `kana`)
- `applied` — reserved. No registry row uses it at present

### `at`

`{ in: 'uxml', span }` or `{ in: 'uss', sheet, span, url, from }`. `span` is `start`/`end`
offsets into the original text. There is no line number — it can be counted from the offset, and a
stored one points at the wrong place after an edit. On a USS location, `url` is the `id`
that `resolveImport` returned for that sheet, else the `url` it received, and `from` is the argument it received, so `sheet` can be mapped back to a file
without the expanded document.

## `classifyVisibility(result)`

For each drawn element, why it is not visible (or that it is). Ported from uxml-author's rules.

| `kind` | Meaning |
|---|---|
| `shown` | visible |
| `hidden` | `display: none` — `by` (the element it was set on), `origin` (which rule or inline style) |
| `emptied` | zero-sized, because every child is `hidden` or `emptied` |
| `collapsed` | zero-sized. `explicitZero` says whether the author wrote the zero |

Opacity and `visibility` are not part of the verdict — only whether there is a box.

## Text

- `textHeight(lines, fontSize, faceInfo, paragraphBreaks?, paragraphSpacing?, generator?)` — Unity's text height formula. `generator` is `'standard'` (floor + 1, later lines advance by `lineHeight`) or `'advanced'` (ceil); left out, `'advanced'` (0.7.0)
- `EDITOR_DEFAULT_FACE_INFO` — the FaceInfo of the editor's default font (Inter-Regular SDF), as Unity reports it
- `createDefaultMeasureText(doc?)` — the default measurer, for wrapping in your own `measureText`

## Other exports

| Name | Meaning |
|---|---|
| `USS_STATES` | the seven states Unity puts on an element |
| `TEMPLATE_DEPTH_LIMIT` | the nested template expansion cap (32) |
| `expandTemplates(doc)` | template expansion on its own |
| `KNOWN_DIVERGENCES` | behaviours known to differ from Unity, and why (unreproducible · Unity's rule unspecified · upstream) |
| `supportedControlNames()` | controls with a renderer of their own |
| `resolveStyles`, `explainProperty` | the cascade result; every declaration that competed for one property on one element (what an editor asks before "edit the inline style, or the rule?"). `resolveStyles(doc, { theme })` takes the theme too — left out, `'runtime'` (0.7.0) |
| `isInherited(property)` | whether a USS property inherits |

## `uxml-preview/svg` (0.9.0)

An optional entry that checks a static SVG before it is used as an image URL
(`import { prepareSvg } from 'uxml-preview/svg'`). It needs no browser and no file system, and the
main entry does not load its XML parser (`saxes`).

- `prepareSvg(text)` — on success `{ ok: true, url, width?, height?, aspectRatio?, whiteOnly, stretchUrl? }`.
  `url` is an SVG data URL rebuilt from the permitted elements and attributes. On failure
  `{ ok: false, reason, detail }`, where `reason` is `'invalid' | 'unsafe' | 'unsupported' | 'limit'`.
  It does not throw.
- Do not give a refused original URL to the renderer. Draw a placeholder and report `reason` and
  `detail` as plain text.
- The full rules are in [`static-svg.md`](static-svg.md).

## `uxml-preview/unity-project` (Node only)

`buildGuidIndex` uses `node:fs`, so this is a subpath of its own. `readFontAsset`, `KNOWN_FONT_ASSET_FORMATS` and their types need no
Node API: since the release after 0.9.0 the main entry exports them too (`import { readFontAsset } from 'uxml-preview'`), for browser hosts.

- `readFontAsset(text)` — reads the `faceInfo` of a Unity Text Core font asset (the `.asset` YAML text), so a host can answer
  `resolveFont` without Unity. Pure: it reads no files. The result is one of two shapes.
  - Read: `{ format: { scriptFileId, scriptGuid, version }, sourceFontGuid, faceInfo }` — `faceInfo` has the type `resolveFont` takes,
    and all four values (`pointSize`, `ascentLine`, `descentLine`, `lineHeight`) are float32 (`Math.fround`). `sourceFontGuid` is the guid in
    the source font's `.meta`, or `null`
  - Not read: `{ unrecognized: 'not-a-font-asset' | 'unknown-format' | 'malformed', seen: { script?, version? } }` — `seen` holds the
    `m_Script` and `m_Version` values of the document it judged, as written. It does not throw

  The rules (C1–C9) are in the JSDoc of `readFontAsset`. A TextMeshPro asset has the same `m_Version` and another `m_Script`, so it is
  `not-a-font-asset`.
- `KNOWN_FONT_ASSET_FORMATS` — the formats it reads. Each row is `scriptFileId`, `scriptGuid`, `version`, and `measuredOn`, the Unity
  versions of the fixtures that prove it. The rows cover TextCore `1.1.0` on 6000.0.40f1 and 6000.3.25f1 and `1.2.0` on 6000.7.0f1. A row is added only with a fixture
  measured on that version
