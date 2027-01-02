# uxml-preview

*English · [한국어](https://github.com/ReuHomi/uxml-preview/blob/main/README.ko.md) · [日本語](https://github.com/ReuHomi/uxml-preview/blob/main/README.ja.md) · [简体中文](https://github.com/ReuHomi/uxml-preview/blob/main/README.zh-CN.md)*

**Render Unity UI Toolkit UXML/USS in a browser, without the Unity Editor — laid
out by Yoga, the engine UI Toolkit itself uses, and measured against Unity.**

![uxml-preview 0.9.0: a settings screen written in UXML and USS on the left, drawn in the browser on the right](https://raw.githubusercontent.com/ReuHomi/uxml-preview/main/docs/media/promo-0.9.0.gif)

[![The playground: a screen, and under it each warning with its reason and what Unity does instead](https://raw.githubusercontent.com/ReuHomi/uxml-preview/main/docs/media/playground.png)](https://reuhomi.github.io/uxml-preview/)

### ▶ [Open the playground](https://reuhomi.github.io/uxml-preview/)

Paste your own `.uxml` and `.uss`, or open an example. Nothing is uploaded; it
all runs in the page.

[![CI](https://github.com/ReuHomi/uxml-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/ReuHomi/uxml-preview/actions/workflows/ci.yml)
[![Pages](https://github.com/ReuHomi/uxml-preview/actions/workflows/pages.yml/badge.svg)](https://github.com/ReuHomi/uxml-preview/actions/workflows/pages.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/ReuHomi/uxml-preview/blob/main/LICENSE)

**New in 0.9.0:** Unity 6.7 is the reference version. `gap`, `linear-gradient()`, `radial-gradient()`, `box-shadow` and `z-index` are drawn as measured on Unity 6000.7.0f1, template slots and `content-container` are placed as Unity places them, and the optional `uxml-preview/svg` entry checks a static SVG before it becomes an image. [Changelog →](https://github.com/ReuHomi/uxml-preview/blob/main/CHANGELOG.md)

## How it is verified

- **Coordinates, runtime theme (the default):** 1121 / 1148 element coordinate values within 0.5 px of a real Unity 6.7 runtime panel (6000.7.0f1, PanelSettings + UIDocument in Play mode), over 42 layout cases including three complete screens. Each of the 27 values left over is named. Unity 6.3 is kept as a separate regression check, not added in. [How it was measured →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#unity-67-runtime-panel-090)
- **Coordinates, editor theme:** 1122 / 1148 element coordinate values identical to Unity 6000.0.40f1, over 42 layout cases including three complete screens (an inventory, and a settings screen with all 15 drawn controls, in English and Korean). [Every difference, named →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md) Re-dumped on Unity 6.3 (6000.3.25f1), every one of those cases laid out exactly as in a 6000.0.40f1 dump taken the same day. [The 6.3 re-measurement →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#unity-63-lts-re-measurement-2026-10-15)
- **Text, runtime theme (the default):** drawn in a real browser and compared Label by Label with a real Unity runtime panel (6000.0.40f1 and 6000.3.25f1, each probe in its own Unity process) — line count 92 / 92, height 84 / 92, width 92 / 92 within 1px or 1%, and 159 / 159 line-break cases at box edges. Every height that differs is Korean or mixed text set in Inter, a Latin font with no Hangul, which Unity draws with a fallback font; the preview warns about exactly that. [The runtime text set →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#runtime-panel-separate-set-measured-2026-10-19--item-t) These text figures were measured before 6.7 became the reference. On 6.7, the runtime default text uses Advanced and Arial; these defaults come from 6000.7.0f1 dumps, though the full text set has not yet been re-measured on 6.7.
- **Text, editor theme:** the same 92 Labels against Unity 6000.3.25f1's editor — 92 / 92, 84 / 92, 92 / 92, and 157 / 159 line-break cases (the two left: the editor's kinsoku in one Chinese case, and a 1px natural width at a box edge). [The text cohort →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#text-cohort-separate-set-measured-2026-10-16)
- **Under what conditions:** the coordinate figures measure layout given the text sizes — the harness measures text with a fixed function, and the text figures measure text separately. The text figures are measured with the same font file Unity uses passed to the preview; without a font, the preview measures with the browser's default font, so text widths can differ by a few pixels and wrapped text can break into a different number of lines. [Conditions →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)
- **Unity version:** the reference is Unity 6.7 (6000.7.0f1). A property is USS if the Unity 6.7 official property table lists it (127 names), and each name carries the release that added it. Unity 6.3 LTS is kept as a separate regression check. [What is supported →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/supported.en.md)
- **What does not match is reported, not glossed over.** An unsupported control, property or value comes back as a warning that says why, and — where it was measured — what Unity does instead. [Warnings →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/api.en.md#warnings)

## Three ways to use it

| If you are | Use |
|---|---|
| **Designing a screen** | The [playground](https://reuhomi.github.io/uxml-preview/) in the browser, [UXML Preview for VS Code](https://github.com/ReuHomi/vscode-uxml-preview), or [UXML Preview for DSH](https://github.com/ReuHomi/dsh-uxml-preview) beside your project files |
| **Having an AI agent write UI** | [uxml-author](https://github.com/ReuHomi/uxml-author) — a skill that writes UXML/USS, renders it with this library and checks the result before handing it over |
| **Building a tool** | This library: `npm install uxml-preview`, then the [API](https://github.com/ReuHomi/uxml-preview/blob/main/docs/api.en.md) |

## Install

```bash
npm install uxml-preview
```

Node 22 or later for tooling; rendering needs a DOM (a browser, or happy-dom /
jsdom in tests).

```ts
import { loadLayoutEngine, parse, render, serialize } from 'uxml-preview';

await loadLayoutEngine();                 // Yoga is WebAssembly: load once, up front

const doc = parse(uxmlText, ussText);     // text → model
const view = render(doc, container, {     // model → screen
  size: { width: 1280, height: 720 },     // the panel, not the window
  resolveAsset: (path, form) => myAssetUrl(path, form),  // project://… → a URL, or null
});

for (const w of view.warnings) console.log(w.reason ?? w.kind, w.message);

view.dispose();                           // Yoga nodes are not garbage collected
const { uxml, uss } = serialize(doc);     // unedited: byte-identical to the input
```

In Node, the `uxml-preview/unity-project` entry reads Unity files. A Text Core font asset gives the
font's FaceInfo, and with it Unity's line heights (0.8.0):

```ts
import { readFile } from 'node:fs/promises';
import { readFontAsset } from 'uxml-preview/unity-project';

const asset = readFontAsset(await readFile('Assets/Fonts/Inter-Regular SDF.asset', 'utf8'));
// { format, sourceFontGuid, faceInfo } — or { unrecognized, seen }; it never throws
const font = 'faceInfo' in asset ? { family: 'Inter', faceInfo: asset.faceInfo } : null;
render(doc, container, { size, resolveFont: () => font });
```

## Documentation

- [USS is not CSS](https://github.com/ReuHomi/uxml-preview/blob/main/docs/uss-vs-css.md) — the differences that make a ported stylesheet come out wrong, each with an example
- [Supported](https://github.com/ReuHomi/uxml-preview/blob/main/docs/supported.en.md) — controls, properties, states, versions, and how far each was checked
- [Accuracy](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md) — every number, how it was measured, every known difference
- [API](https://github.com/ReuHomi/uxml-preview/blob/main/docs/api.en.md) — `parse`, `render`, `serialize`, the hooks, warnings, `classifyVisibility`, `readFontAsset` for Unity font assets, and `prepareSvg` for static SVG images
- [Architecture](https://github.com/ReuHomi/uxml-preview/blob/main/docs/architecture.md) — module boundaries, package entries, and rendering pipeline (Korean)
- [Documentation index](https://github.com/ReuHomi/uxml-preview/blob/main/docs/README.md) — full list of current guides, specs, and historical records (Korean)
- [Changelog](https://github.com/ReuHomi/uxml-preview/blob/main/CHANGELOG.md)
- [Visual check](https://github.com/ReuHomi/uxml-preview/blob/main/docs/visual-check.md) — the one side-by-side comparison of colour and texture with Unity (2026-08, Korean)

## Development

```bash
pnpm install
pnpm dev            # the playground
pnpm test           # everything that runs without a browser or Unity
pnpm test:text      # the text cohort, in a real Chromium (see docs/accuracy.en.md)
pnpm build
```

Reproducing the Unity side needs a Unity install; the procedure is in
[Accuracy](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#producing-the-ground-truth).

## License

Apache-2.0
