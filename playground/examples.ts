/// <reference types="vite/client" />

/**
 * Playground examples.
 *
 * Chosen to show the traps rather than to look pretty. Someone arriving from a
 * web background will hit these in their first hour with UI Toolkit, and seeing
 * one render live is worth more than a paragraph explaining it.
 */

import type { FaceInfo } from '../src/render/measure';
import type { ImageAsset, ResolveAsset, ResolvedImport, Theme } from '../src/index';
import type { SvgResult } from '../src/svg';
import { prepareSvg } from '../src/svg';
import { readFontAsset } from '../src/index';
import notoFont from '../tests/unity-project/font-assets/6000.3.25f1/noto-sans-kr/NotoSansKR[wght] SDF.asset?raw';
import { CASES, PANEL } from '../tests/golden/cases';

export type ExampleCategory =
  | 'Showcases (Unity 6.7)'
  | 'Unity behaviour'
  | 'USS vs CSS & Diagnostics';

export interface Example {
  name: string;
  category?: ExampleCategory;
  defaultTheme?: Theme;
  defaultStates?: Record<string, string[]>;
  uxml: string;
  uss: string;
  files?: Record<string, string>;
  panel?: { width: number; height: number };
}

/**
 * Purpose: the playground's `resolveImport`, and the example of one for other hosts.
 * Ensures: a reference is relative to the file that contains it, and the id is the normalized file
 *          key. `/…` and `project://database/…` start at the root. A missing file is null: a file of
 *          the same name in another folder is never a substitute.
 */
export function resolveExampleImport(
  files: Readonly<Record<string, string>>,
  url: string,
  from: string | null,
): ResolvedImport | null {
  const rooted = /^(?:project:\/\/database)?\/([^?#]*)/.exec(url)?.[1];
  const folder = from === null ? '' : from.slice(0, from.lastIndexOf('/') + 1);
  const parts: string[] = [];
  for (const part of (rooted ?? folder + url).split('/')) {
    if (part === '..') {
      if (parts.pop() === undefined) return null;
    } else if (part !== '.') parts.push(part);
  }
  const id = parts.join('/');
  return Object.hasOwn(files, id) ? { text: files[id]!, id } : null;
}

/**
 * Purpose: resolve bundled Unity font metrics without importing the Node entry point.
 * Ensures: unrecognized or missing assets leave font resolution to the renderer.
 */
export function resolveExampleFont(files: Readonly<Record<string, string>> | undefined, path: string): { family: string; faceInfo: FaceInfo } | null {
  const entry = Object.entries(files ?? {}).find(([key]) => key.endsWith('.asset') && path.endsWith(key));
  if (entry === undefined) return null;
  const result = readFontAsset(entry[1]);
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

const svgIcon = (body: string, viewBox = '0 0 24 24', sizeAttrs = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ${sizeAttrs}><g fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;

const SVG_ICONS: Readonly<Record<string, string>> = {
  'sliders.svg': svgIcon('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="#ffffff"/><circle cx="15" cy="12" r="2" fill="#ffffff"/><circle cx="7" cy="18" r="2" fill="#ffffff"/>'),
  'monitor.svg': svgIcon('<rect x="3" y="4" width="18" height="12" rx="2"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16" x2="12" y2="20"/>'),
  'speaker.svg': svgIcon('<polygon points="4,9 8,9 13,5 13,19 8,15 4,15"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>'),
  'gamepad.svg': svgIcon('<rect x="2" y="7" width="20" height="11" rx="5"/><line x1="7" y1="10.5" x2="7" y2="14.5"/><line x1="5" y1="12.5" x2="9" y2="12.5"/><circle cx="16" cy="11" r="1" fill="#ffffff"/><circle cx="18" cy="14" r="1" fill="#ffffff"/>'),
  'user.svg': svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  'shield.svg': svgIcon('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', '0 0 24 24', 'width="36" height="36"'),
  'spark.svg': svgIcon('<polygon points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2" fill="#ffffff"/>', '0 0 24 24', 'width="16" height="16"'),
};

/**
 * Purpose:      stand in for the host application's asset resolution.
 * Ensures:      returns null for anything it does not know, so the placeholder
 *               and its warning stay reachable — that path is the interesting
 *               one for everybody whose project this playground is not.
 */
export const resolveAsset: ResolveAsset = (path: string): string | ImageAsset | SvgResult | null => {
  if (path.endsWith('/icon.png')) return ICON;
  const file = path.split('/').pop() ?? '';
  const svg = SVG_ICONS[file];
  return svg === undefined ? null : prepareSvg(svg);
};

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
    name: 'Showcase: Unity 6.7 game settings (15 controls, SVG icons, gap, gradients)',
    category: 'Showcases (Unity 6.7)',
    defaultTheme: 'runtime',
    panel: { width: 800, height: 600 },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    Flagship Unity 6.7 showcase: all 15 supported controls rendered together with
    gap, linear-gradient(), box-shadow, white-only SVG icons via prepareSvg + tint,
    ScrollView implicit wrappers, and interactive :hover / :focus / :checked / :disabled
    styles. Try toggling Theme (Runtime / Editor) or clicking an element + state pills!
  -->
  <ui:VisualElement name="screen" class="screen">
    <ui:VisualElement name="sidebar" class="sidebar">
      <ui:VisualElement class="brand">
        <ui:Image name="brand-icon" source="project://database/Assets/Icons/spark.svg" tint-color="#ffffff" class="brand-icon" />
        <ui:Label name="app-title" text="Settings" class="app-title" />
      </ui:VisualElement>
      <ui:Button name="nav-general" class="nav">
        <ui:Image source="project://database/Assets/Icons/sliders.svg" tint-color="#5F646C" class="nav-icon" />
        <ui:Label text="General" class="nav-text" />
      </ui:Button>
      <ui:Button name="nav-display" class="nav nav--active">
        <ui:Image source="project://database/Assets/Icons/monitor.svg" tint-color="#3E5C80" class="nav-icon" />
        <ui:Label text="Display" class="nav-text" />
      </ui:Button>
      <ui:Button name="nav-audio" class="nav">
        <ui:Image source="project://database/Assets/Icons/speaker.svg" tint-color="#5F646C" class="nav-icon" />
        <ui:Label text="Audio" class="nav-text" />
      </ui:Button>
      <ui:Button name="nav-controls" class="nav">
        <ui:Image source="project://database/Assets/Icons/gamepad.svg" tint-color="#5F646C" class="nav-icon" />
        <ui:Label text="Controls" class="nav-text" />
      </ui:Button>
      <ui:Button name="nav-account" class="nav">
        <ui:Image source="project://database/Assets/Icons/user.svg" tint-color="#5F646C" class="nav-icon" />
        <ui:Label text="Account" class="nav-text" />
      </ui:Button>
      <ui:VisualElement class="grow" />
      <ui:Box name="profile" class="profile">
        <ui:VisualElement class="identity">
          <ui:VisualElement name="avatar" class="avatar">
            <ui:Label text="MK" class="avatar-text" />
          </ui:VisualElement>
          <ui:VisualElement>
            <ui:Label name="profile-name" text="Mira Kovac" class="profile-name" />
            <ui:Label name="profile-plan" text="3.2 of 5 GB used" class="caption" />
          </ui:VisualElement>
        </ui:VisualElement>
        <ui:ProgressBar name="cloud" value="64" class="cloud" />
        <ui:TextElement name="cloud-note" text="Synced 2 minutes ago" class="caption" />
      </ui:Box>
    </ui:VisualElement>
    <ui:VisualElement name="main" class="main">
      <ui:VisualElement class="hero-bar">
        <ui:VisualElement>
          <ui:Label name="page-title" text="Display" class="page-title" />
          <ui:Label name="page-subtitle" text="Resolution, image quality and frame pacing." class="page-subtitle" />
        </ui:VisualElement>
        <ui:Label text="UNITY 6.7 LTS" class="pill" />
      </ui:VisualElement>
      <ui:ScrollView name="settings-scroll" class="scroll">
        <ui:GroupBox name="screen-group" class="group">
          <ui:Label name="screen-heading" text="SCREEN" class="heading" />
          <ui:VisualElement name="row-fullscreen" class="row">
            <ui:VisualElement class="row-text">
              <ui:Label name="fullscreen-label" text="Fullscreen" class="row-label" />
              <ui:Label name="fullscreen-desc" text="Use the whole display." class="row-desc" />
            </ui:VisualElement>
            <ui:Toggle name="fullscreen" value="true" />
          </ui:VisualElement>
          <ui:VisualElement name="row-vsync" class="row">
            <ui:VisualElement class="row-text">
              <ui:Label name="vsync-label" text="V-Sync" class="row-label" />
              <ui:Label name="vsync-desc" text="Match the monitor refresh rate." class="row-desc" />
            </ui:VisualElement>
            <ui:Toggle name="vsync" />
          </ui:VisualElement>
          <ui:VisualElement name="row-quality" class="row">
            <ui:VisualElement class="row-text">
              <ui:Label name="quality-label" text="Quality" class="row-label" />
              <ui:Label name="quality-desc" text="Textures, shadows and effects." class="row-desc" />
            </ui:VisualElement>
            <ui:VisualElement name="quality" class="segmented">
              <ui:RadioButton name="q-low" text="Low" class="seg" />
              <ui:RadioButton name="q-medium" text="Medium" class="seg" />
              <ui:RadioButton name="q-high" text="High" value="true" class="seg" />
              <ui:RadioButton name="q-ultra" text="Ultra" class="seg" />
            </ui:VisualElement>
          </ui:VisualElement>
          <ui:VisualElement name="row-brightness" class="row">
            <ui:VisualElement class="row-text">
              <ui:Label name="brightness-label" text="Brightness" class="row-label" />
              <ui:Label name="brightness-desc" text="Adjust until the logo is barely visible." class="row-desc" />
            </ui:VisualElement>
            <ui:Slider name="brightness" low-value="0" high-value="1" value="0.6" class="control-slider" />
          </ui:VisualElement>
          <ui:VisualElement name="row-frames" class="row">
            <ui:VisualElement class="row-text">
              <ui:Label name="frames-label" text="Frame limit" class="row-label" />
              <ui:Label name="frames-desc" text="Frames per second." class="row-desc" />
            </ui:VisualElement>
            <ui:SliderInt name="frame-limit" low-value="30" high-value="240" value="144" show-input-field="true" class="control-slider" />
          </ui:VisualElement>
        </ui:GroupBox>
        <ui:GroupBox name="interface-group" class="group">
          <ui:Label name="interface-heading" text="INTERFACE" class="heading" />
          <ui:VisualElement name="row-scale" class="row">
            <ui:VisualElement class="row-text">
              <ui:Label name="scale-label" text="UI scale" class="row-label" />
              <ui:Label name="scale-desc" text="Size of menus and text." class="row-desc" />
            </ui:VisualElement>
            <ui:VisualElement class="stepper">
              <ui:RepeatButton name="scale-down" text="-" class="step" />
              <ui:Label name="scale-value" text="100%" class="step-value" />
              <ui:RepeatButton name="scale-up" text="+" class="step" />
            </ui:VisualElement>
          </ui:VisualElement>
          <ui:VisualElement name="row-name" class="row row--last">
            <ui:VisualElement class="row-text">
              <ui:Label name="name-label" text="Display name" class="row-label" />
              <ui:Label name="name-desc" text="Shown to other players." class="row-desc" />
            </ui:VisualElement>
            <ui:TextField name="display-name" value="Mira" class="control-field" />
          </ui:VisualElement>
        </ui:GroupBox>
      </ui:ScrollView>
      <ui:VisualElement name="footer" class="footer">
        <ui:TextElement name="restart-note" text="Some changes apply after a restart." class="caption" />
        <ui:VisualElement class="grow" />
        <ui:Button name="reset" text="Reset" class="btn btn--ghost" />
        <ui:Button name="cancel" text="Cancel" class="btn" />
        <ui:Button name="apply" text="Apply" class="btn btn--primary" />
      </ui:VisualElement>
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.screen {
  --accent: #3E5C80;
  --accent-bright: #5B84B5;
  width: 800px;
  height: 600px;
  flex-direction: row;
  background-color: #F7F7F5;
  color: #23262B;
  font-size: 13px;
}
.grow { flex-grow: 1; }

/* sidebar */
.sidebar {
  width: 196px;
  padding: 20px 14px 16px 14px;
  gap: 2px;
  background-color: #EFEFEC;
  border-right-width: 1px;
  border-color: #E0E0DC;
}
.brand {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px 4px;
}
.brand-icon {
  width: 24px;
  height: 24px;
  padding: 4px;
  border-radius: 6px;
  background-image: linear-gradient(135deg, #3E5C80, #6B8EC2);
}
.app-title { font-size: 17px; -unity-font-style: bold; margin: 0; padding: 0; }
.nav {
  height: 32px;
  margin: 0;
  padding: 0 10px;
  gap: 8px;
  border-width: 0;
  border-left-width: 2px;
  border-radius: 6px;
  border-color: transparent;
  background-color: transparent;
  color: #5F646C;
  -unity-text-align: middle-left;
  flex-direction: row;
  align-items: center;
}
.nav:hover { background-color: #E8E9E5; color: #1E2125; }
.nav--active {
  background-color: #E1E4EA;
  border-left-color: var(--accent);
  color: #1E2125;
  -unity-font-style: bold;
}
.nav-icon { width: 16px; height: 16px; flex-shrink: 0; }
.nav-text { margin: 0; padding: 0; }

.profile {
  padding: 12px;
  border-width: 1px;
  border-radius: 8px;
  border-color: #E0E0DC;
  background-color: #FFFFFF;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}
.identity { flex-direction: row; align-items: center; gap: 9px; margin-bottom: 10px; }
.avatar {
  width: 30px;
  height: 30px;
  border-radius: 15px;
  background-image: radial-gradient(circle at top left, #6B8EC2, #3E5C80);
  align-items: center;
  justify-content: center;
}
.avatar-text { font-size: 11px; color: #FFFFFF; padding: 0; -unity-font-style: bold; }
.profile-name { font-size: 12px; padding: 0; -unity-font-style: bold; }
.caption { font-size: 11px; color: #7A7F87; padding: 0; white-space: nowrap; }
.cloud { margin: 0 0 6px 0; }
.cloud .unity-progress-bar__container { min-height: 6px; max-height: 6px; }
.cloud .unity-progress-bar__background { border-width: 0; border-radius: 3px; background-color: #E3E3DF; }
.cloud .unity-progress-bar__progress { margin: 0; border-radius: 3px; background-color: var(--accent); }

/* main */
.main { flex-grow: 1; padding: 20px 24px 16px 24px; }
.hero-bar {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  margin-bottom: 12px;
  border-radius: 10px;
  background-image: linear-gradient(110deg, #27384D, #3E5C80, #5579A6);
  box-shadow: 0 4px 14px rgba(39, 56, 77, 0.22);
}
.page-title { font-size: 19px; color: #FFFFFF; padding: 0; -unity-font-style: bold; }
.page-subtitle { font-size: 11px; color: rgba(255, 255, 255, 0.8); padding: 0; margin-top: 2px; }
.pill {
  font-size: 10px;
  color: #FFFFFF;
  -unity-font-style: bold;
  padding: 4px 8px;
  border-radius: 99px;
  background-color: rgba(255, 255, 255, 0.16);
}
.scroll { flex-grow: 1; }
.group { margin: 0 0 12px 0; padding: 0; }
.heading { font-size: 10px; color: #7C828C; padding: 0; margin: 0 0 2px 0; -unity-font-style: bold; }
.row {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  border-bottom-width: 1px;
  border-color: #E6E6E2;
}
.row--last { border-bottom-width: 0; }
.row-label { padding: 0; }
.row-desc { font-size: 11px; color: #8A8F96; padding: 0; margin-top: 1px; }

.unity-toggle { margin: 0; }
.unity-toggle__checkmark {
  width: 16px;
  height: 16px;
  border-width: 1px;
  border-radius: 4px;
  border-color: #C9CBC6;
  background-color: #FFFFFF;
}
.unity-toggle__input:checked > .unity-toggle__checkmark { background-color: var(--accent); border-color: var(--accent); }

.segmented { flex-direction: row; padding: 2px; border-radius: 7px; background-color: #EAEAE6; }
.seg { margin: 0; }
.seg .unity-radio-button__checkmark-background { display: none; }
.seg .unity-radio-button__input { padding: 3px 10px; border-radius: 5px; border-width: 1px; border-color: transparent; }
.seg .unity-radio-button__text { margin: 0; font-size: 12px; color: #6B7079; }
.seg .unity-radio-button__input:checked { background-color: #FFFFFF; border-color: #DADBD6; }
.seg .unity-radio-button__input:checked > .unity-radio-button__text { color: #1E2125; -unity-font-style: bold; }

.control-slider { width: 210px; margin: 0; }
.unity-base-slider__tracker { height: 4px; margin-top: -2px; border-width: 0; border-radius: 2px; background-color: #DCDDD8; }
.unity-base-slider__dragger {
  width: 14px;
  height: 14px;
  margin-top: -7px;
  border-width: 2px;
  border-radius: 7px;
  border-color: #FFFFFF;
  background-color: var(--accent);
}
.unity-base-slider__text-field { width: 46px; margin-left: 8px; }

.control-field { width: 170px; margin: 0; }
.unity-base-text-field__input {
  padding: 4px 8px;
  border-width: 1px;
  border-radius: 6px;
  border-color: #D5D6D2;
  background-color: #FFFFFF;
  color: #23262B;
}
.unity-base-text-field:focus > .unity-base-text-field__input { border-color: var(--accent); }

.stepper { flex-direction: row; align-items: center; }
.step {
  width: 26px;
  height: 26px;
  margin: 0;
  padding: 0;
  border-width: 1px;
  border-radius: 6px;
  border-color: #D5D6D2;
  background-color: #FFFFFF;
  color: #3B3F45;
  -unity-text-align: middle-center;
}
.step-value { width: 52px; padding: 0; -unity-text-align: middle-center; }

.footer {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
  border-top-width: 1px;
  border-color: #E6E6E2;
}
.btn {
  height: 32px;
  margin: 0;
  padding: 0 16px;
  border-width: 1px;
  border-radius: 6px;
  border-color: #D5D6D2;
  background-color: #FFFFFF;
  color: #23262B;
}
.btn:hover { background-color: #F0F1EE; }
.btn:disabled { opacity: 0.45; }
.btn--ghost { border-color: transparent; background-color: transparent; color: #6B7079; }
.btn--primary {
  border-color: var(--accent);
  background-color: var(--accent);
  color: #FFFFFF;
  -unity-font-style: bold;
  box-shadow: 0 2px 6px rgba(62, 92, 128, 0.28);
}
.btn--primary:hover { background-color: var(--accent-bright); border-color: var(--accent-bright); }
`,
  },
  {
    name: 'Showcase: Composed template cards, slots & SVG badges (Unity 6.7)',
    category: 'Showcases (Unity 6.7)',
    defaultTheme: 'editor',
    panel: { width: 720, height: 380 },
    files: {
      'Parts/Card.uxml': `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:Style src="Card.uss" />
  <ui:VisualElement name="card-shell" class="card-shell">
    <ui:VisualElement name="badge-slot" slot-name="badge" class="badge-slot" />
    <ui:Image name="emblem" source="project://database/Assets/Icons/shield.svg" tint-color="#8CB4FF" class="emblem" />
    <ui:Label name="card-title" text="Untitled" class="card-title" />
    <ui:VisualElement name="card-body" content-container="true" class="card-body" />
  </ui:VisualElement>
</ui:UXML>
`,
      'Parts/Card.uss': `.card-shell {
  width: 204px;
  padding: 16px;
  gap: 8px;
  border-radius: 12px;
  border-width: 1px;
  border-color: rgba(255, 255, 255, 0.12);
  background-image: radial-gradient(circle at top right, #31415C, #1C212B);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.4);
}
.badge-slot {
  position: absolute;
  top: -10px;
  right: 14px;
  z-index: 2;
}
.emblem { width: 36px; height: 36px; }
.card-title { font-size: 16px; color: #F1F5F9; -unity-font-style: bold; margin: 0; padding: 0; }
.card-body { gap: 4px; }
`,
    },
    uxml: `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <!--
    Unity 6.7 template composition:
    - Switch to the "Files" tab on the left to inspect or edit Parts/Card.uxml & Parts/Card.uss live.
    - slot="badge" routes into slot-name="badge" (floating above the card with z-index: 2).
    - Ordinary children route into content-container="true".
    - AttributeOverrides changes the title per instance without duplicating markup.
  -->
  <ui:Template name="Card" src="Parts/Card.uxml" />
  <ui:VisualElement name="stage" class="stage">
    <ui:Label text="Composed Template Cards · Unity 6.7 Slots" class="heading" />
    <ui:VisualElement class="row">
      <ui:Instance name="card-a" template="Card">
        <AttributeOverrides element-name="card-title" text="Vanguard" />
        <ui:Label slot="badge" text="NEW" class="ribbon ribbon--new" />
        <ui:Label text="Frontline defense unit" class="desc" />
        <ui:Button text="Deploy" class="action" />
      </ui:Instance>
      <ui:Instance name="card-b" template="Card">
        <AttributeOverrides element-name="card-title" text="Ranger" />
        <ui:Label slot="badge" text="RARE" class="ribbon ribbon--rare" />
        <ui:Label text="Long-range scout" class="desc" />
        <ui:Button text="Equip" class="action" />
      </ui:Instance>
      <ui:Instance name="card-c" template="Card">
        <AttributeOverrides element-name="card-title" text="Medic" />
        <ui:Label text="Field support kit" class="desc" />
        <ui:Button text="Select" class="action" />
      </ui:Instance>
    </ui:VisualElement>
  </ui:VisualElement>
</ui:UXML>
`,
    uss: `.stage {
  flex-grow: 1;
  padding: 28px 24px;
  gap: 24px;
  background-image: linear-gradient(135deg, #14171F, #1F2430);
}
.heading { font-size: 18px; color: #E2E8F0; -unity-font-style: bold; margin: 0; padding: 0; }
.row { flex-direction: row; gap: 20px; align-items: flex-start; }
.ribbon {
  padding: 3px 9px;
  border-radius: 99px;
  font-size: 10px;
  color: #FFFFFF;
  -unity-font-style: bold;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
}
.ribbon--new { background-color: #2563EB; }
.ribbon--rare { background-color: #D97706; }
.desc { font-size: 12px; color: #94A3B8; padding: 0; margin: 0 0 8px 0; white-space: normal; }
.action {
  height: 30px;
  margin: 0;
  border-radius: 6px;
  border-width: 1px;
  border-color: rgba(140, 180, 255, 0.35);
  background-color: rgba(140, 180, 255, 0.14);
  color: #DBEAFE;
  -unity-font-style: bold;
}
.action:hover { background-color: rgba(140, 180, 255, 0.28); }
`,
  },
  {
    name: 'New in 0.8.0: spaces follow the text generator',
    category: 'Unity behaviour',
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
    category: 'Unity behaviour',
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
    category: 'Unity behaviour',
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
    category: 'USS vs CSS & Diagnostics',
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
    category: 'Unity behaviour',
    panel: PANEL,
    uxml: inventory.uxml,
    uss: inventory.uss,
  },
  {
    name: 'Text: Unity line height, letter spacing, fallback fonts',
    category: 'Unity behaviour',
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
    category: 'Unity behaviour',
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
    category: 'USS vs CSS & Diagnostics',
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
    category: 'Unity behaviour',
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
    category: 'USS vs CSS & Diagnostics',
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
    category: 'USS vs CSS & Diagnostics',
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
    category: 'Unity behaviour',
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
    category: 'USS vs CSS & Diagnostics',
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
