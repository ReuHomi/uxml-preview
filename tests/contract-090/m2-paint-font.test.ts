/**
 * 0.9.0 M2 follow-up: the painter uses the same 6.7 font size as the layout.
 * Source: Unity 6000.7.0f1, tests/layout/unity/6000.7.0f1/m2/godot-font-size-percent.json
 * (font-size: 50% under a 20 px parent resolves to 10 px, dumped 2026-12-12).
 * Defect found in 71ecb55: the layout measured 10 px but the painter still wrote 50 px
 * (css-map.ts font-size and letter-spacing, paint.ts line-height).
 * Letter spacing is value x font size / 100 (CLAUDE.md, "글자 높이·간격").
 * Written before the painter change (verification rule 3).
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { liveNodeCount, loadLayoutEngine, parse, render } from '../../src/index';
import type { ElementNode, MeasureText, RenderResult } from '../../src/index';

beforeAll(loadLayoutEngine);
const open: RenderResult[] = [];
afterEach(() => {
  for (const r of open.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

const U = (body: string) => `<ui:UXML xmlns:ui="UnityEngine.UIElements">${body}</ui:UXML>`;
const fixed: MeasureText = (text, ctx) => ({ width: text.length * ctx.fontSize * 0.5, height: ctx.fontSize });

function painted(body: string, name: string): HTMLElement {
  const r = render(parse(U(body), ''), document.createElement('div'), {
    theme: 'runtime', size: { width: 400, height: 300 }, measureText: fixed,
  });
  open.push(r);
  let found: ElementNode | undefined;
  const walk = (n: ElementNode): void => {
    if (n.attributes.some(a => a.name === 'name' && a.value === name)) found = n;
    n.children.forEach(walk);
  };
  walk(r.document!.root);
  return r.elements.get(found!.id)!;
}

describe('painted font size follows the parent (Unity 6.7)', () => {
  it('50% under 20 px paints 10 px', () => {
    const el = painted('<ui:VisualElement style="font-size: 20px;"><ui:Label name="h" text="half" style="font-size: 50%;" /></ui:VisualElement>', 'h');
    expect(el.style.fontSize).toBe('10px');
  });
  it('200% under 50% under 20 px paints 20 px', () => {
    const el = painted('<ui:VisualElement style="font-size: 20px;"><ui:VisualElement style="font-size: 50%;"><ui:Label name="d" text="double" style="font-size: 200%;" /></ui:VisualElement></ui:VisualElement>', 'd');
    expect(el.style.fontSize).toBe('20px');
  });
  it('letter-spacing scales with the resolved 10 px, not 50', () => {
    const el = painted('<ui:VisualElement style="font-size: 20px;"><ui:Label name="s" text="spaced" style="font-size: 50%; letter-spacing: 10px;" /></ui:VisualElement>', 's');
    expect(el.style.letterSpacing).toBe('1px');
  });
  it('line height is the same as for a declared 10 px', () => {
    const pct = painted('<ui:VisualElement style="font-size: 20px;"><ui:Label name="p" text="lineA" style="font-size: 50%;" /></ui:VisualElement>', 'p');
    const px = painted('<ui:Label name="x" text="lineB" style="font-size: 10px;" />', 'x');
    expect(pct.style.lineHeight).not.toBe('');
    expect(pct.style.lineHeight).toBe(px.style.lineHeight);
  });
});
