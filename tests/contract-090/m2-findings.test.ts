/**
 * 0.9.0 M2 findings, applied to the preview (decision card 2026-12-12, owner: "확실한 4개 지금 반영").
 * Every expectation comes from a Unity 6000.7.0f1 dump in tests/layout/unity/6000.7.0f1/m2/
 * (probes in tests/layout/unity/probes-0.9.0/), dumped 2026-12-12 with PanelDump r4.
 * Written before the preview change (verification rule 3).
 * Pinned expectations: do not edit the expectations to match an implementation.
 *
 *   gradient-five.json      5 stops: Unity keeps the first 4 ("BackgroundGradient has 5 stops;
 *                           only the first 4 are kept"). in-r = (0,0,255) = the 4th stop.
 *                           Computed style: red 0%, yellow 25%, green 50%, blue 75% (positions
 *                           from all five stops); centre pixel (1,248,7).
 *   godot-selected.json     :selected matches a checked Toggle: t-selected 150 px like t-checked.
 *   godot-font-size-percent.json  font-size: 50% under a 20 px parent resolves to 10 px.
 *                           (6000.0.40f1 and 6000.3.25f1 read it as 50 px: t2-percent.json.)
 *   godot-flex-single.json  300 px row, 100 px fixed item: flex: 2 -> 170 px, flex: 30px -> 30 px.
 *                           So flex: <length> does not grow (0 1 <length>); flex: <number> keeps
 *                           basis 0 (both consistent with godot-uxml's 6000.3.24f1 dumps).
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { liveNodeCount, loadLayoutEngine, parse, render } from '../../src/index';
import type { ElementNode, MeasureText, NodeId, RenderResult, TextContext } from '../../src/index';
import { expandShorthand } from '../../src/style/properties';
import { readGradient } from '../../src/render/css-map';

beforeAll(loadLayoutEngine);
const open: RenderResult[] = [];
afterEach(() => {
  for (const r of open.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

const U = (body: string) => `<ui:UXML xmlns:ui="UnityEngine.UIElements">${body}</ui:UXML>`;
const fixed: MeasureText = (text, ctx) => ({ width: text.length * ctx.fontSize * 0.5, height: ctx.fontSize });

function draw(body: string, uss: string, measureText: MeasureText = fixed): RenderResult {
  const r = render(parse(U(body), uss), document.createElement('div'), {
    theme: 'runtime', size: { width: 400, height: 300 }, measureText,
  });
  open.push(r);
  return r;
}
function box(r: RenderResult, name: string) {
  let id: NodeId | undefined;
  const walk = (n: ElementNode): void => {
    if (n.attributes.some(a => a.name === 'name' && a.value === name)) id = n.id;
    n.children.forEach(walk);
  };
  walk(r.document!.root);
  return r.boxes.get(id!)!;
}

describe('gradient-five: Unity keeps the first four stops', () => {
  it('draws the first four and warns that the rest are dropped', () => {
    const g = readGradient('linear-gradient(90deg, red, yellow, green, blue, black)');
    // Replaced 2026-12-12 (owner's decision card): the first version of this line misread
    // gradient-five.json. Its computed style keeps the five-stop positions.
    expect(g).toEqual({ kind: 'linear', css: 'linear-gradient(90deg, red 0%, yellow 25%, green 50%, blue 75%)', stops: 5 });
  });
  it('four stops are drawn as written', () => {
    const g = readGradient('linear-gradient(90deg, red, yellow, green, blue)');
    expect(g).toEqual({ kind: 'linear', css: 'linear-gradient(90deg, red, yellow, green, blue)', stops: 4 });
  });
});

describe('godot-selected: :selected matches what :checked matches', () => {
  it('a checked Toggle takes a :selected rule; an unchecked one does not', () => {
    const r = draw(
      '<ui:Toggle name="on" class="t" value="true" /><ui:Toggle name="off" class="t" />',
      '.t { width: 100px; } .t:selected { width: 150px; }',
    );
    expect(box(r, 'on').width).toBe(150);
    expect(box(r, 'off').width).toBe(100);
  });
  it('is still reported: Unity documents no :selected', () => {
    const r = draw('<ui:Toggle class="t" value="true" />', '.t:selected { width: 150px; }');
    const w = r.warnings.filter(x => x.kind === 'unsupported-selector');
    expect(w).toHaveLength(1);
    expect(w[0]!.message).toMatch(/:checked/);
  });
});

describe('godot-font-size-percent: a percentage of the parent font size (6.7)', () => {
  const sizes = (uss: string, body: string) => {
    const seen: Array<[string, TextContext]> = [];
    const measure: MeasureText = (text, ctx, w) => { seen.push([text, ctx]); return fixed(text, ctx, w); };
    draw(body, uss, measure);
    return new Map(seen.map(([t, c]) => [t, c.fontSize]));
  };
  it('50% under 20 px measures at 10 px', () => {
    const s = sizes('.p { font-size: 20px; } .h { font-size: 50%; }',
      '<ui:VisualElement class="p"><ui:Label class="h" text="half" /><ui:Label text="whole" /></ui:VisualElement>');
    expect(s.get('half')).toBe(10);
    expect(s.get('whole')).toBe(20);
  });
  it('a child inherits the resolved size, not the percentage again', () => {
    const s = sizes('.p { font-size: 20px; } .h { font-size: 50%; }',
      '<ui:VisualElement class="p"><ui:VisualElement class="h"><ui:Label text="grandchild" /></ui:VisualElement></ui:VisualElement>');
    expect(s.get('grandchild')).toBe(10);
  });
  it('keeps one warning that 6000.0 and 6000.3 read it as pixels', () => {
    const r = draw('<ui:VisualElement style="font-size: 20px;"><ui:Label text="pct" style="font-size: 50%;" /></ui:VisualElement>', '');
    const w = r.warnings.filter(x => x.subject?.kind === 'property' && x.subject.property === 'font-size');
    expect(w).toHaveLength(1);
    expect(w[0]!.reason).toBe('version-dependent');
    expect(w[0]!.message).toMatch(/6000\.3/);
  });
});

describe('godot-flex-single: flex with one value', () => {
  it('flex: <length> is 0 1 <length>', () => {
    expect(expandShorthand('flex', '30px')).toEqual([['flex-grow', '0'], ['flex-shrink', '1'], ['flex-basis', '30px']]);
  });
  it('flex: <number> stays <number> 1 0', () => {
    expect(expandShorthand('flex', '2')).toEqual([['flex-grow', '2'], ['flex-shrink', '1'], ['flex-basis', '0']]);
  });
  it('the probe row: 170 px and 30 px', () => {
    const r = draw(
      '<ui:VisualElement style="flex-direction: row; width: 300px; height: 20px;"><ui:VisualElement name="n" class="n" /><ui:VisualElement name="l" class="l" /><ui:VisualElement style="width: 100px; flex-shrink: 0;" /></ui:VisualElement>',
      '.n { flex: 2; } .l { flex: 30px; }',
    );
    expect(box(r, 'n').width).toBeCloseTo(170, 3);
    expect(box(r, 'l').width).toBeCloseTo(30, 3);
  });
});
