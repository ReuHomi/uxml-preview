/**
 * Purpose:      the "new in 0.9.0" tiles of the promo. Each tile is its own UXML document drawn by
 *               src/, so what the GIF shows is what the library draws. Only properties measured on
 *               6000.7.0f1 (or, for SVG, the 0.9.0 prepareSvg subset) appear here.
 * Deps/Effects: render() writes into the given hosts; the caller owns them.
 */
import { parse, render } from '../../src/index';
import type { RenderResult, ResolveAsset } from '../../src/index';
import { prepareSvg } from '../../src/svg';

const STAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#ffffff" d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z"/></svg>`;
const BOLT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#ffffff" d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>`;
const HEART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#ffffff" d="M12 21l-1.5-1.3C5 15 2 12.2 2 8.6 2 5.8 4.2 3.6 7 3.6c1.9 0 3.6 1 5 2.6 1.4-1.6 3.1-2.6 5-2.6 2.8 0 5 2.2 5 5 0 3.6-3 6.4-8.5 11.1z"/></svg>`;
const svgs: Record<string, string> = { 'star.svg': STAR, 'bolt.svg': BOLT, 'heart.svg': HEART };
const resolveAsset: ResolveAsset = (path) => {
  const file = path.split('/').pop() ?? '';
  return svgs[file] ? prepareSvg(svgs[file]!) : null;
};
const fontFor = (path: string) => ({
  family: /Mono/.test(path) ? 'DejaVu Sans Mono' : /SemiBold/.test(path) ? 'PromoInterSemi' : 'PromoInterRegular',
});

const BASE = `
.tile { width: 100%; height: 100%; padding: 16px 18px 14px 18px; background-color: #FFFFFF; border-radius: 10px;
  border-width: 1px; border-color: #DCDBD6; -unity-font-definition: url("project://database/Assets/Fonts/Inter-Regular.ttf"); }
.title { font-size: 15px; color: #23262B; padding: 0; margin: 0;
  -unity-font-definition: url("project://database/Assets/Fonts/Inter-SemiBold.ttf"); }
.demo { flex-grow: 1; flex-direction: row; align-items: center; justify-content: center; }
.code { font-size: 10.5px; color: #5B6170; padding: 0; margin: 0; white-space: nowrap;
  -unity-font-definition: url("project://database/Assets/Fonts/DejaVuSansMono.ttf"); }
`;
const tile = (title: string, demo: string, code: string) => `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:VisualElement class="tile"><ui:Label class="title" text="${title}" />
  <ui:VisualElement class="demo">${demo}</ui:VisualElement><ui:Label class="code" text="${code}" /></ui:VisualElement></ui:UXML>`;

export interface Tile { uxml: string; uss: string }
export const TILES: Tile[] = [
  { uxml: tile('SVG icons, tinted', `<ui:VisualElement class="i star" /><ui:VisualElement class="i bolt" /><ui:VisualElement class="i heart" />`,
      '-unity-background-image-tint-color'),
    uss: `.i { width: 44px; height: 44px; margin: 0 10px; }
.star { background-image: url("project://database/Assets/Icons/star.svg"); -unity-background-image-tint-color: #E0663D; }
.bolt { background-image: url("project://database/Assets/Icons/bolt.svg"); -unity-background-image-tint-color: #4F6D8F; }
.heart { background-image: url("project://database/Assets/Icons/heart.svg"); -unity-background-image-tint-color: #3E9C6B; }` },
  { uxml: tile('linear-gradient()', `<ui:VisualElement class="bar" />`, 'linear-gradient(90deg, #4F6D8F, #7A5FA8, #E0663D)'),
    uss: `.bar { width: 250px; height: 44px; border-radius: 8px; background-image: linear-gradient(90deg, #4F6D8F, #7A5FA8, #E0663D); }` },
  { uxml: tile('radial-gradient()', `<ui:VisualElement class="orb" />`, 'radial-gradient(circle, #FFD27A, #E0663D, #7A5FA8)'),
    uss: `.orb { width: 76px; height: 76px; border-radius: 38px; background-image: radial-gradient(circle, #FFD27A, #E0663D, #7A5FA8); }` },
  { uxml: tile('box-shadow', `<ui:VisualElement class="lift"><ui:Label class="lift-t" text="Mira Kovac" /></ui:VisualElement>`, 'box-shadow: 0px 8px 20px rgba(0, 0, 0, 0.22)'),
    uss: `.demo { background-color: #F3F2EE; margin: 6px 0; border-radius: 8px; }
.lift { width: 150px; height: 54px; border-radius: 8px; background-color: #FFFFFF; justify-content: center; align-items: center;
  box-shadow: 0px 8px 20px rgba(0, 0, 0, 0.22); }
.lift-t { font-size: 13px; color: #23262B; -unity-font-definition: url("project://database/Assets/Fonts/Inter-SemiBold.ttf"); }` },
  { uxml: tile('gap', `<ui:VisualElement class="row"><ui:Label class="chip" text="Low" /><ui:Label class="chip" text="Medium" /><ui:Label class="chip on" text="High" /><ui:Label class="chip" text="Ultra" /></ui:VisualElement>`, '.row { gap: 8px; }'),
    uss: `.row { flex-direction: row; gap: 8px; }
.chip { padding: 6px 12px; margin: 0; border-radius: 13px; background-color: #ECEBE7; font-size: 12px; color: #3A3F48; }
.chip.on { background-color: #4F6D8F; color: #FFFFFF; }` },
];
const cards = (code: string, extra: string) => ({
  uxml: tile('z-index', `<ui:VisualElement class="c a" /><ui:VisualElement class="c b" /><ui:VisualElement class="c d" />`, code),
  uss: `.c { width: 78px; height: 58px; border-radius: 8px; border-width: 2px; border-color: #FFFFFF; }
.a { background-color: #4F6D8F; } .b { background-color: #E0663D; margin: 18px -26px 0 -26px; } .d { background-color: #3E9C6B; }
${extra}`,
});
/** The z-index tile in two states: sibling order, then `.b { z-index: 1 }` lifting the middle card. */
export const ZINDEX: [Tile, Tile] = [cards('(no z-index: later siblings on top)', ''), cards('.b { z-index: 1; }', '.b { z-index: 1; }')];

export function drawTile(host: HTMLElement, t: Tile, size: { width: number; height: number }): RenderResult {
  return render(parse(t.uxml, BASE + t.uss), host, { size, resolveFont: fontFor, resolveAsset });
}
