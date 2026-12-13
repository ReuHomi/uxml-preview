/**
 * 0.9.0 X1 follow-up: a negative z-index, from the measurement.
 * Sources: Unity 6000.7.0f1, PanelDump r4 with -panelPixels:
 *   m2/zindex-open.json       zo-neg: a -1 child under its parent's background.
 *   m2/zindex-neg-depth.json  nd-gp:  a -1 child under its parent's AND its grandparent's
 *                                     backgrounds (child centre grey, left blue).
 *                             nd-ctx: the grandparent has z-index 0: the child is over the
 *                                     grandparent's background, still under the parent's
 *                                     (centre red, left blue).
 * That is the CSS stacking rule. So a negative value is a CSS z-index too, and the panel
 * root must start a stacking context, or the child falls under the host page.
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

function probe(name: string) {
  const container = document.createElement('div');
  const r = render(parse(readFileSync(`${PROBES}${name}.uxml`, 'utf8'), readFileSync(`${PROBES}${name}.uss`, 'utf8')),
    container, { theme: 'runtime', size: { width: 400, height: 300 }, measureText: fixed });
  open.push(r);
  const el = (n: string): HTMLElement => {
    let found: ElementNode | undefined;
    const walk = (node: ElementNode): void => {
      if (node.attributes.some(a => a.name === 'name' && a.value === n)) found = node;
      node.children.forEach(walk);
    };
    walk(r.document!.root);
    return r.elements.get(found!.id)!;
  };
  return { el, container };
}

const pixels = (file: string, name: string) =>
  (JSON.parse(readFileSync(`tests/layout/unity/6000.7.0f1/m2/${file}.json`, 'utf8')) as {
    elements: Array<{ name: string; pixels?: Record<string, number[]> }>;
  }).elements.find(e => e.name === name)!.pixels!;

describe('X1: a negative z-index as measured on 6000.7.0f1', () => {
  it('the dumps say: under the grandparent without a context, over it with z-index 0', () => {
    expect(pixels('zindex-neg-depth', 'nd-gp-c')['c']).toEqual([128, 128, 128, 255]);
    expect(pixels('zindex-neg-depth', 'nd-gp-c')['in-l']).toEqual([0, 0, 255, 255]);
    expect(pixels('zindex-neg-depth', 'nd-ctx-c')['c']).toEqual([254, 0, 0, 255]);
    expect(pixels('zindex-neg-depth', 'nd-ctx-c')['in-l']).toEqual([0, 0, 254, 255]);
    expect(pixels('zindex-open', 'zo-neg-child')['c']).toEqual([0, 0, 255, 255]);
  });
  it('a negative value is a CSS z-index, in document order', () => {
    const { el } = probe('zindex-neg-depth');
    expect(el('nd-gp-c').style.zIndex).toBe('-1');
    expect(el('nd-ctx-c').style.zIndex).toBe('-1');
    expect(el('nd-ctx').style.zIndex).toBe('0');
    expect(el('nd-gp').style.zIndex).toBe('');
    expect(el('nd-gp-p').style.zIndex).toBe('');
  });
  it('the panel root starts a stacking context, so nothing falls under the host page', () => {
    const { container } = probe('zindex-neg-depth');
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.isolation).toBe('isolate');
  });
  it('zo-neg: the -1 child is a CSS -1 inside a parent without z-index', () => {
    const { el } = probe('zindex-open');
    expect(el('zo-neg-child').style.zIndex).toBe('-1');
    expect(el('zo-neg').style.zIndex).toBe('');
  });
});
