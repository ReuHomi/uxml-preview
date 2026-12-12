// @vitest-environment node

/**
 * L (0.9.0): gap, row-gap and column-gap, new in Unity 6.7.
 *
 * Expectations come from the Unity 6.7 manual, "USS supported properties"
 * (https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-uss/properties/supported-properties):
 *   gap: <row-gap> <column-gap>?  — one value sets both.
 *   In flex layout the gap is between items and between lines. No gap is
 *   added before the first item or after the last one.
 * These values are READ from the manual, not measured. The judgment case is
 * tests/layout/unity/probes-0.9.0/gap.uxml; the next Unity 6.7 dump (M2)
 * decides them. Written before the implementation (verification rule 3).
 */

import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import { layoutDocument, liveNodeCount, loadLayoutEngine } from '../../src/layout/yoga';
import type { ElementNode } from '../../src/model/types';

beforeAll(loadLayoutEngine);
afterEach(() => expect(liveNodeCount()).toBe(0));

const SIZE = { width: 200, height: 200 };

function find(node: ElementNode, name: string): ElementNode | null {
  if (node.attributes.some(a => a.name === 'name' && a.value === name)) return node;
  for (const child of node.children) {
    const hit = find(child, name);
    if (hit) return hit;
  }
  return null;
}

/** Lays out `<VisualElement name="p">` holding children c1..cN, returns [x, y, w, h] per name. */
function layout(uss: string, children = 3) {
  const kids = Array.from({ length: children }, (_, i) => `<ui:VisualElement name="c${i + 1}" class="c" />`).join('');
  const doc = parse(`<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:VisualElement name="p">${kids}</ui:VisualElement></ui:UXML>`, uss);
  const { styles, partStyles } = resolveStyles(doc, { theme: 'runtime' });
  const tree = layoutDocument(doc.root, styles, partStyles, { theme: 'runtime', size: SIZE, measureText: () => ({ width: 0, height: 0 }) });
  const rect = (name: string) => {
    const b = tree.boxes.get(find(doc.root, name)!.id)!;
    return [b.left, b.top, b.width, b.height];
  };
  const rects: Record<string, number[]> = { p: rect('p'), ...Object.fromEntries(Array.from({ length: children }, (_, i) => [`c${i + 1}`, rect(`c${i + 1}`)])) };
  const warnings = tree.warnings;
  tree.dispose();
  return Object.assign(rects, { warnings });
}

const ITEM = '.c { width: 20px; height: 20px; flex-shrink: 0; }';

describe('gap in a column (the USS default direction)', () => {
  it('puts one gap between neighbours and none after the last item', () => {
    const r = layout(`#p { gap: 10px; align-items: flex-start; } ${ITEM}`);
    expect(r.c1).toEqual([0, 0, 20, 20]);
    expect(r.c2).toEqual([0, 30, 20, 20]);
    expect(r.c3).toEqual([0, 60, 20, 20]);
    // The panel stretches #p; a nested auto-height box shows the missing trailing gap.
  });
  it('sizes an auto-height container without a trailing gap', () => {
    const doc = `#p { gap: 10px; align-items: flex-start; align-self: flex-start; } ${ITEM}`;
    // #p sits in the panel root; align-self keeps its height content-sized.
    const r = layout(doc + ' #p { flex-grow: 0; }');
    expect(r.p![3]).toBe(80);
  });
  it('uses row-gap between items of a column, not column-gap', () => {
    const r = layout(`#p { row-gap: 7px; column-gap: 50px; align-items: flex-start; } ${ITEM}`);
    expect(r.c2![1]).toBe(27);
    expect(r.c2![0]).toBe(0);
  });
});

describe('gap in a row', () => {
  it('uses column-gap between items of a row', () => {
    const r = layout(`#p { flex-direction: row; column-gap: 6px; row-gap: 50px; align-items: flex-start; } ${ITEM}`);
    expect(r.c1![0]).toBe(0);
    expect(r.c2![0]).toBe(26);
    expect(r.c3![0]).toBe(52);
  });
  it('splits the shorthand as <row-gap> <column-gap> across wrapped lines', () => {
    // 200 px wide, items 20 px, column gap 80 px: three items need
    // 20+80+20+80+20 = 220 px, so the third wraps to a second line.
    // (The first draft used 70 px and miscounted: 20+70+20+70+20 = 200 fits.
    // The setup changed, not the rule; corrected after the first green run.)
    const r = layout(`#p { flex-direction: row; flex-wrap: wrap; gap: 4px 80px; align-items: flex-start; align-content: flex-start; } ${ITEM}`, 4);
    expect(r.c1!.slice(0, 2)).toEqual([0, 0]);
    expect(r.c2!.slice(0, 2)).toEqual([100, 0]);
    expect(r.c3!.slice(0, 2)).toEqual([0, 24]);
    expect(r.c4!.slice(0, 2)).toEqual([100, 24]);
  });
});

describe('cascade and values', () => {
  it('lets a later longhand override one half of the shorthand', () => {
    const r = layout(`#p { gap: 10px; row-gap: 2px; align-items: flex-start; } ${ITEM}`);
    expect(r.c2![1]).toBe(22);
  });
  it('lays out gap silently; it is a Unity 6.7 property this preview now reproduces', () => {
    const r = layout(`#p { gap: 10px; } ${ITEM}`);
    expect(r.warnings.filter(w => w.subject?.kind === 'property' && /gap/.test(w.subject.property))).toEqual([]);
  });
  it('warns about a value it cannot read and lays out without the gap', () => {
    const r = layout(`#p { gap: 2em; align-items: flex-start; } ${ITEM}`);
    expect(r.c2![1]).toBe(20);
    expect(r.warnings.some(w => w.subject?.kind === 'property' && w.subject.property === 'row-gap')).toBe(true);
  });
  it('warns about a shorthand with more than two values instead of dropping it silently', () => {
    const r = layout(`#p { gap: 1px 2px 3px; align-items: flex-start; } ${ITEM}`);
    expect(r.c2![1]).toBe(20);
    expect(r.warnings.some(w => w.subject?.kind === 'property' && /gap/.test(w.subject.property))).toBe(true);
  });
});
