/// <reference types="vite/client" />

/**
 * Playground examples.
 *
 * Chosen to show the traps rather than to look pretty. Someone arriving from a
 * web background will hit these in their first hour with UI Toolkit, and seeing
 * one render live is worth more than a paragraph explaining it.
 */

import type { FaceInfo } from '../src/render/measure';
import { KNOWN_FONT_ASSET_FORMATS, readFontAssetText } from '../src/unity-project/font-asset';
import notoFont from '../tests/unity-project/font-assets/6000.3.25f1/noto-sans-kr/NotoSansKR[wght] SDF.asset?raw';
import { CASES, PANEL } from '../tests/golden/cases';

export interface Example {
  name: string;
  uxml: string;
  uss: string;
  files?: Record<string, string>;
  panel?: { width: number; height: number };
}

export function resolveExampleImport(
  files: Readonly<Record<string, string>>,
  url: string,
  from: string | null,
): string | null {
  if (from !== null && from.includes('/')) {
    const relative = files[`${from.slice(0, from.lastIndexOf('/') + 1)}${url}`];
    if (relative !== undefined) return relative;
  }
  return files[url] ?? null;
}

/**
 * Purpose: resolve bundled Unity font metrics without importing the Node entry point.
 * Ensures: unrecognized or missing assets leave font resolution to the renderer.
 */
export function resolveExampleFont(files: Readonly<Record<string, string>> | undefined, path: string): { family: string; faceInfo: FaceInfo } | null {
  const entry = Object.entries(files ?? {}).find(([key]) => key.endsWith('.asset') && path.endsWith(key));
  if (entry === undefined) return null;
  const result = readFontAssetText(entry[1], KNOWN_FONT_ASSET_FORMATS);
  return 'faceInfo' in result ? { family: 'sans-serif', faceInfo: result.faceInfo } : null;
}

/**
 * The one asset the examples reference, inlined.
 *
 * 64×16 on purpose: the three `-unity-background-scale-mode` values are
 * indistinguishable on a square image, and judging that mapping by eye is what
 * this exists for. Byte-for-byte the same file Unity imports as
 * `tests/golden/assets/icon.png`, so both sides are looking at one picture.
 */
const ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAAAQCAIAAAAphe5+AAAAM0lEQVR4nO3P' +
  'QQ0AAAzCwOlD1zRih6nYg6RNDdykvEli6W+t/wYAAAAAAAAAAADQD6juABdmAFJnsc7KAAAAAElFTkSuQmCC';

/**
 * Purpose:      stand in for the host application's asset resolution.
 * Ensures:      returns null for anything it does not know, so the placeholder
 *               and its warning stay reachable — that path is the interesting
 *               one for everybody whose project this playground is not.
 */
export function resolveAsset(path: string): string | null {
  return path.endsWith('/icon.png') ? ICON : null;
}

/**
 * The representative screen, taken from the golden set rather than retyped.
 *
 * This is the exact document Unity measured, which is the only reason a
 * screenshot of it is worth anything: a copy that drifted by one declaration
 * would put the two pictures out of step without either side saying so. The
 * panel size matches the dump's too, so the eye check compares like with like.
 */
const inventory = CASES.find((c) => c.name === 'inventory')!;

export const EXAMPLES: Example[] = [
  {
    name: 'New in 0.8.0: spaces follow the text generator',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    Unity 6.7 runtime uses Advanced. It collapses runs to 31px in both Labels.
    Explicit Standard keeps runs. The Labels measure 62px and 31px at 14px.
    Standard keeps leading spaces and drops trailing ones (r8-trail).
    At a wrap spaces count only if the next glyph fits: "alpha     beta"
    in a 60px box is 39 wide in Unity (r8-wrap).
  -->
  <ui:VisualElement class="demo">
    <ui:Label text="Standard: spaces stay" class="title" />
    <ui:Label name="runs" text="a     b     c" class="standard" />
    <ui:Label name="plain" text="a b c" class="standard" />
    <ui:Label text="    leading spaces" class="standard" />
    <ui:Label text="alpha     beta" class="wrap standard" />
    <ui:Label text="Advanced: spaces collapse" class="title" />
    <ui:Label name="adv-runs" text="a     b     c" />
    <ui:Label name="adv-plain" text="a b c" />
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.demo { padding: 20px; align-items: flex-start; background-color: rgb(31, 34, 42); }
Label { color: rgb(232, 235, 242); font-size: 14px; }
.title { margin-top: 8px; color: rgb(130, 190, 245); -unity-font-style: bold; }
.wrap { width: 60px; white-space: normal; }
.standard { -unity-text-generator: standard; }
`,
  },
  {
    name: 'New in 0.8.0: line height from a Unity font asset',
    panel: { width: 640, height: 360 },
    files: { 'Assets/Fonts/NotoSansKR SDF.asset': notoFont },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    This is the font asset Unity 6000.3.25f1 wrote for Noto Sans KR.
    The playground reads it with readFontAsset (uxml-preview/unity-project)
    and hands its FaceInfo (ascent 104.4, descent -25.92, line height 130.32
    at 90) to resolveFont. Line heights follow Unity's formula for that font
    without Unity. Glyphs are the browser's; the font file is not shipped.
  -->
  <ui:VisualElement class="demo">
    <ui:VisualElement class="column">
      <ui:Label text="Unity default font" class="title" />
      <ui:Label name="default-font" class="sample" text="안녕하세요&#10;반갑습니다&#10;좋은 하루 되세요" />
    </ui:VisualElement>
    <ui:VisualElement class="column">
      <ui:Label text="Noto Sans KR font asset" class="title" />
      <ui:Label name="with-asset" class="sample asset-font" text="안녕하세요&#10;반갑습니다&#10;좋은 하루 되세요" />
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.demo { flex-direction: row; align-items: flex-start; padding: 20px; background-color: rgb(31, 34, 42); }
.column { margin-right: 24px; }
Label { color: rgb(232, 235, 242); font-size: 20px; }
.title { margin-bottom: 6px; color: rgb(130, 190, 245); font-size: 14px; }
/* The box is the measured height: the asset's lines advance 29px at 20px, the default font's 24px. */
.sample { background-color: rgb(48, 54, 68); }
.asset-font { -unity-font-definition: url("project://database/Assets/Fonts/NotoSansKR SDF.asset"); }
`,
  },

  {
    name: 'New in 0.9.0: gap, gradients, box-shadow, z-index (Unity 6.7)',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    Unity 6.7 (6000.7.0f1) draws all of these, and so does the preview.
    gap spaces the tiles: Yoga lays it out as Unity does (m2/gap.json).
    linear-gradient uses the first 4 stops; radial-gradient fills to the
    farthest corner; box-shadow draws one shadow (m2/gradient*.json,
    m2/box-shadow*.json). z-index stacks like CSS (m2/zindex*.json):
    the first card has z-index: 1, so it is on top of the following one.
    Remove it and sibling order decides again.
  -->
  <ui:VisualElement class="demo">
    <ui:VisualElement class="tiles">
      <ui:VisualElement name="linear" class="tile linear" />
      <ui:VisualElement name="radial" class="tile radial" />
      <ui:VisualElement name="shadow" class="tile shadow" />
    </ui:VisualElement>
    <ui:VisualElement class="stack">
      <ui:VisualElement name="front" class="card card--front" />
      <ui:VisualElement name="back" class="card card--back" />
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.demo { flex-grow: 1; padding: 24px; background-color: rgb(31, 34, 42); }
.tiles { flex-direction: row; gap: 20px; }
.tile { width: 120px; height: 80px; border-radius: 8px; }
.linear { background-image: linear-gradient(90deg, rgb(94, 126, 246), rgb(150, 92, 220), rgb(232, 96, 140)); }
.radial { background-image: radial-gradient(circle at center, rgb(250, 214, 120), rgb(214, 96, 48)); }
.shadow { background-color: rgb(232, 235, 242); box-shadow: 6px 8px 12px rgba(0, 0, 0, 0.6); }
.stack { margin-top: 36px; height: 140px; }
.card { position: absolute; width: 180px; height: 110px; border-radius: 8px; }
.card--front { left: 0; top: 0; z-index: 1; background-color: rgb(70, 120, 200); }
.card--back { left: 90px; top: 40px; background-color: rgb(196, 74, 74); }
`,
  },
  {
    name: 'Templates: reusable parts and a caught override typo',
    panel: { width: 640, height: 360 },
    files: {
      'ItemSlot.uxml': `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:VisualElement class="item-slot">
    <ui:Label name="item-name" text="Empty" class="item-name" />
  </ui:VisualElement>
</ui:UXML>
`,
    },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:Template name="ItemSlot" src="ItemSlot.uxml" />
  <ui:VisualElement class="inventory-demo">
    <ui:Label text="Reusable inventory slots" class="demo-title" />
    <ui:VisualElement class="slot-row">
      <ui:Instance template="ItemSlot"><AttributeOverrides element-name="item-name" text="Potion" /></ui:Instance>
      <ui:Instance template="ItemSlot"><AttributeOverrides element-name="item-name" text="Key" /></ui:Instance>
      <ui:Instance template="ItemSlot"><AttributeOverrides element-name="item-name" text="Map" /></ui:Instance>
      <!-- Intentional typo: the preview reports the requested and available names. -->
      <ui:Instance template="ItemSlot"><AttributeOverrides element-name="item-naem" text="Torch" /></ui:Instance>
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.inventory-demo {
  padding: 24px;
  background-color: rgb(31, 34, 42);
}

.demo-title {
  margin-bottom: 14px;
  color: rgb(232, 235, 242);
  font-size: 18px;
  -unity-font-style: bold;
}

.slot-row { flex-direction: row; }

.item-slot {
  width: 120px;
  height: 84px;
  margin-right: 10px;
  padding: 10px;
  justify-content: center;
  align-items: center;
  background-color: rgb(55, 61, 74);
  border-radius: 6px;
}

.item-name { color: rgb(224, 228, 238); }
`,
  },
  {
    name: 'Representative screen (coordinates compared with Unity)',
    panel: PANEL,
    uxml: inventory.uxml,
    uss: inventory.uss,
  },
  {
    name: 'Text: Unity line height, letter spacing, fallback fonts',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    Look at the first two Labels: at 20px with no padding, margin or font set,
    Unity 6000.7.0f1 measured 23px for one line and 69px for three on the runtime panel.
    The 6.3 editor measured 25px and 73px.
    USS letter-spacing is value × font size / 100, not CSS px: 10 at 20px is 2px.
    Unity's default font has no Hangul and draws it 1–4px taller with a fallback
    font, as measured in the text probes. A project font set with
    -unity-font-definition (resolved via the resolveFont hook) avoids the warning.
  -->
  <ui:VisualElement class="text-demo">
    <ui:Label name="one-line" text="One line" />
    <ui:Label name="three-lines" text="First line&#10;Second line&#10;Third line" />
    <ui:Label class="spaced" text="Letter spacing: 10 at 20px" />
    <ui:Label text="한글은 대체 폰트로 그려진다" />
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.text-demo {
  padding: 20px;
  background-color: rgb(31, 34, 42);
}

.text-demo > Label {
  font-size: 20px;
  padding: 0;
  margin: 0;
  color: rgb(224, 228, 238);
}

.spaced { letter-spacing: 10px; }
`,
  },
  {
    name: 'Layout: aspect-ratio (Unity 6.3+)',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    This box is twice as wide as it is tall. aspect-ratio is a Unity 6.3+
    property; Unity 6000.0 does not have it. The aspect2.json probe measured
    2:1 boxes in Unity 6000.3.25f1 (94×47 and a flex-grown 200×100).
  -->
  <ui:VisualElement class="ratio-demo">
    <ui:Label text="aspect-ratio: 2, width: 240px" />
    <ui:VisualElement name="ratio" />
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.ratio-demo { padding: 20px; }
Label { color: rgb(224, 228, 238); margin-bottom: 12px; }
#ratio {
  width: 240px;
  aspect-ratio: 2;
  background-color: rgb(70, 120, 200);
}
`,
  },
  {
    name: 'Values Unity cannot apply',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    The preview draws what the author meant and warns. Unity value and order
    probes measured hsl() stopping styling in 6000.3 (6.3), and cubic-bezier()
    in both 6000.0 and 6000.3: that element and every element after it in the
    panel lose their style. 6000.0 draws the hsl() colour black instead.
    opacity: 50% is read as 50 (fully opaque) in both versions; write 0.5.
    Look at each warning for the affected versions and the value to change.
  -->
  <ui:VisualElement class="values-demo">
    <ui:VisualElement class="box hsl"><ui:Label text="hsl() colour" /></ui:VisualElement>
    <ui:VisualElement class="box bezier"><ui:Label text="cubic-bezier() timing" /></ui:VisualElement>
    <ui:VisualElement class="box percent"><ui:Label text="opacity: 50% — write 0.5" /></ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.values-demo { padding: 20px; }
.box {
  width: 340px;
  height: 70px;
  margin-bottom: 10px;
  padding: 12px;
  background-color: rgb(70, 120, 200);
}
Label { color: rgb(240, 242, 248); }
.hsl { background-color: hsl(120, 60%, 35%); }
.bezier { transition-timing-function: cubic-bezier(0.2, 0, 0.8, 1); }
.percent { opacity: 50%; }
`,
  },
  {
    name: 'Inventory panel',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!-- USS flex-direction defaults to column, unlike CSS. -->
  <ui:VisualElement name="root" class="panel">
    <ui:Label text="Inventory" class="title" />
    <ui:VisualElement class="row">
      <ui:Button text="Use" class="btn" />
      <ui:Button text="Drop" class="btn btn--danger" />
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.panel {
  padding: 16px;
  margin: 24px;
  background-color: rgb(40, 42, 48);
  border-radius: 6px;
  border-top-width: 1px;
  border-right-width: 1px;
  border-bottom-width: 1px;
  border-left-width: 1px;
  border-top-color: rgb(66, 70, 80);
  border-right-color: rgb(66, 70, 80);
  border-bottom-color: rgb(66, 70, 80);
  border-left-color: rgb(66, 70, 80);
}

.title {
  font-size: 18px;
  color: rgb(224, 226, 232);
  -unity-font-style: bold;
}

.row {
  flex-direction: row;   /* required: column is the default */
  margin-top: 12px;
}

.btn {
  padding: 6px 14px;
  margin-right: 8px;
  background-color: rgb(70, 74, 84);
  border-radius: 4px;
  color: rgb(224, 226, 232);
}

.btn--danger {
  background-color: rgb(140, 62, 62);
}
`,
  },

  {
    name: 'Traps: column by default, sibling order without z-index',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    Delete "flex-direction: row" from .toolbar below.
    In CSS the buttons would stay side by side. In USS they stack,
    because column is the default. This is the single most common
    way a ported stylesheet comes out wrong.
  -->
  <ui:VisualElement class="toolbar">
    <ui:Button text="File" class="tab" />
    <ui:Button text="Edit" class="tab" />
    <ui:Button text="View" class="tab" />
  </ui:VisualElement>
  <!-- Without z-index, later siblings draw on top. Swap these cards to change the overlap.
       z-index exists only from Unity 6.7; before that, sibling order is all there is. -->
  <ui:VisualElement class="card card--back" />
  <ui:VisualElement class="card card--front" />
</ui:UXML>
`,
    uss: `.toolbar {
  flex-direction: row;
  padding: 8px;
  background-color: rgb(38, 40, 46);
}

.tab {
  padding: 6px 16px;
  margin-right: 4px;
  background-color: rgb(58, 62, 72);
  color: rgb(220, 222, 228);
  border-radius: 3px;
}

.card {
  position: absolute;
  width: 200px;
  height: 140px;
  border-radius: 8px;
}

.card--back {
  left: 60px;
  top: 60px;
  background-color: rgb(196, 74, 74);
}

.card--front {
  left: 150px;
  top: 110px;
  background-color: rgb(70, 120, 200);
}
`,
  },

  {
    name: 'Design tokens with var()',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!-- Custom properties inherit, so :root is where tokens live. -->
  <ui:VisualElement class="stack">
    <ui:Label text="Primary" class="chip chip--primary" />
    <ui:Label text="Danger" class="chip chip--danger" />
    <ui:Label text="Muted" class="chip chip--muted" />
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `:root {
  --radius: 6px;
  --pad: 10px;
  --fg: rgb(240, 242, 248);
  --primary: rgb(70, 120, 200);
  --danger: rgb(196, 74, 74);
  --muted: rgb(88, 92, 102);
}

.stack {
  padding: 20px;
  align-items: flex-start;
}

.chip {
  padding: var(--pad);
  margin-bottom: 8px;
  border-radius: var(--radius);
  color: var(--fg);
  -unity-font-style: bold;
}

.chip--primary { background-color: var(--primary); }
.chip--danger  { background-color: var(--danger); }
.chip--muted   { background-color: var(--muted); }
`,
  },

  {
    name: 'Layout: flex-grow and alignment',
    panel: { width: 800, height: 450 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:VisualElement class="app">
    <ui:VisualElement class="bar">
      <ui:Label text="uxml-preview" class="brand" />
      <ui:VisualElement class="grow" />
      <ui:Button text="Settings" class="ghost" />
    </ui:VisualElement>
    <ui:VisualElement class="body">
      <ui:VisualElement class="sidebar">
        <ui:Label text="Items" class="side-title" />
      </ui:VisualElement>
      <ui:VisualElement class="content">
        <ui:Label text="flex-grow: 1 takes the rest" class="hint" />
      </ui:VisualElement>
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.app {
  flex-grow: 1;
  background-color: rgb(30, 32, 37);
}

.bar {
  flex-direction: row;
  align-items: center;
  height: 44px;
  padding: 0 12px;
  background-color: rgb(38, 40, 46);
}

.brand {
  color: rgb(230, 232, 238);
  -unity-font-style: bold;
}

.grow { flex-grow: 1; }

.ghost {
  padding: 5px 12px;
  color: rgb(200, 204, 212);
  background-color: rgb(56, 60, 70);
  border-radius: 3px;
}

.body {
  flex-direction: row;
  flex-grow: 1;
}

.sidebar {
  width: 180px;
  padding: 12px;
  background-color: rgb(35, 37, 43);
}

.side-title {
  color: rgb(150, 155, 165);
}

.content {
  flex-grow: 1;
  padding: 12px;
  justify-content: center;
  align-items: center;
}

.hint {
  color: rgb(120, 168, 254);
  font-size: 16px;
}
`,
  },

  {
    name: 'Unsupported controls: warned, not lost',
    panel: { width: 640, height: 360 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements" xmlns:custom="MyGame.UI">
  <!--
    VisualElement, Label, Button, Image and ScrollView have renderers of
    their own. The custom control below does not, so it is drawn as a plain
    box -- you should see one warning for it under the preview. Note that
    its contents would still be drawn: an unfamiliar tag costs its own
    appearance and nothing below it.

    What is missing from a fallback is only what makes that control look
    like itself. Compare it with the ScrollView above, which is reproduced
    properly: one tag, but four elements, because Unity builds a viewport
    and a content container inside it. Those decide where its children
    land, which is why a scroll region cannot be faked with one box.

    Nothing is lost, either. "round-trip: exact" in the corner means saving
    this document reproduces the text above byte for byte -- this comment
    and both unsupported controls included.

    Try to make it say otherwise. Delete a closing tag, drop a quote,
    empty the whole file: it stays exact. Untouched text is copied out of
    the original rather than regenerated, so there is nothing to lose.
  -->
  <ui:VisualElement class="pad">
    <ui:Label text="Drawn" class="ok" />
    <ui:ScrollView style="width: 260px; height: 70px;">
      <ui:Label text="inside a real viewport" class="ok" />
      <ui:Label text="taller than the view, so it clips" class="ok" />
      <ui:Label text="and this one is cut off" class="ok" />
    </ui:ScrollView>
    <custom:HealthBar value="0.8" />
    <ui:Label text="Drawn" class="ok" />
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.pad {
  padding: 20px;
  align-items: flex-start;
}

.ok {
  color: rgb(120, 200, 140);
  -unity-font-style: bold;
  margin-bottom: 6px;
}
`,
  },
];
