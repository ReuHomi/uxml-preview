/**
 * 0.9.0 X1: z-index, from the M2 measurement.
 * Source: Unity 6000.7.0f1, tests/layout/unity/6000.7.0f1/m2/zindex.json (probe
 * tests/layout/unity/probes-0.9.0/zindex.uxml/.uss), dumped 2026-12-12 with PanelDump r4:
 *   z-pair-1    z1-a (z-index 1) covers the later sibling z1-b (picked z1-a, red).
 *   z-pair-0    no z-index: the later sibling z0-b is on top (picked z0-b, blue).
 *   z-pair-neg  zn-b (z-index -1) goes under the earlier sibling zn-a (picked zn-a, red).
 *   z-cousins   zc-child (z-index 10) inside zc-p1 covers zc-p1's later sibling zc-p2
 *               (picked zc-child, red). The 6.7 manual says siblings only; the dump says more.
 * The preview paints every element absolutely positioned, nested in tree order, so a CSS
 * z-index on the element and none on its ancestors gives the zc-child result. A negative
 * value was ordered first among its siblings; replaced 2026-12-13 by a CSS z-index (see below).
 * Written before the change (verification rule 3).
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { liveNodeCount, loadLayoutEngine, parse, render } from '../../src/index';
import type { ElementNode, MeasureText, RenderResult } from '../../src/index';

beforeAll(loadLayoutEngine);
const open: RenderResult[] = [];
afterEach(() => {
  for (const r of open.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

const PROBES = 'tests/layout/unity/probes-0.9.0/';
const fixed: MeasureText = (text, ctx) => ({ width: text.length * ctx.fontSize * 0.5, height: ctx.fontSize });

function probe() {
  const container = document.createElement('div');
  const r = render(parse(readFileSync(`${PROBES}zindex.uxml`, 'utf8'), readFileSync(`${PROBES}zindex.uss`, 'utf8')),
    container, { theme: 'runtime', size: { width: 400, height: 300 }, measureText: fixed });
  open.push(r);
  const el = (name: string): HTMLElement => {
    let found: ElementNode | undefined;
    const walk = (n: ElementNode): void => {
      if (n.attributes.some(a => a.name === 'name' && a.value === name)) found = n;
      n.children.forEach(walk);
    };
    walk(r.document!.root);
    return r.elements.get(found!.id)!;
  };
  return { r, el, container };
}
const before = (a: HTMLElement, b: HTMLElement) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('X1: z-index as measured on 6000.7.0f1', () => {
  it('z-index 1 raises the first sibling over the second (z-pair-1)', () => {
    const { el } = probe();
    expect(el('z1-a').style.zIndex).toBe('1');
    expect(el('z1-b').style.zIndex).toBe('');
  });
  it('without z-index the later sibling stays on top (z-pair-0)', () => {
    const { el } = probe();
    expect(el('z0-a').style.zIndex).toBe('');
    expect(before(el('z0-a'), el('z0-b'))).toBe(true);
  });
  it('z-index -1 is a CSS z-index, so it goes under (z-pair-neg)', () => {
    const { el } = probe();
    // Replaced 2026-12-13 with the owner's approval: m2/zindex-open.json and
    // m2/zindex-neg-depth.json show Unity stacking a negative value by the CSS rule,
    // under the parent's and grandparent's backgrounds (x1-zindex-negative.test.ts).
    expect(el('zn-b').style.zIndex).toBe('-1');
    expect(el('zn-b').parentElement).toBe(el('zn-a').parentElement);
  });
  it('a child z-index lifts it over its parent\'s later sibling (z-cousins)', () => {
    const { el, container } = probe();
    const child = el('zc-child');
    expect(child.style.zIndex).toBe('10');
    // No ancestor may start a CSS stacking context, or the child is trapped under zc-p2.
    for (let a = child.parentElement; a !== null && a !== container; a = a.parentElement) {
      expect(a.style.zIndex, a.getAttribute('data-uxml-node') ?? '').toBe('');
    }
  });
  it('the measured forms are drawn, so z-index is not reported as not rendered', () => {
    const { r } = probe();
    const z = r.warnings.filter(w => w.subject?.kind === 'property' && w.subject.property === 'z-index');
    expect(z.filter(w => w.reason === 'not-rendered')).toHaveLength(0);
  });
});
