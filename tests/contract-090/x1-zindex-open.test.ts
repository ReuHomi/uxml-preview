/**
 * 0.9.0 X1 follow-up: the open z-index cases, from the measurement.
 * Source: Unity 6000.7.0f1, tests/layout/unity/6000.7.0f1/m2/zindex-open.json (probe
 * tests/layout/unity/probes-0.9.0/zindex-open.uxml/.uss), PanelDump r4 with -panelPixels.
 * Every case is blue on top (pixels and pickedAtCenter):
 *   zo-zero  zo-p1 has z-index 0; its child (z-index 10) stays under zo-p1's later
 *            sibling zo-p2. So z-index 0 starts a stacking context, as in CSS.
 *   zo-nest  zo-q1 (1) holds a child with 10; zo-q2 (2) is on top. As in CSS.
 *   zo-neg   a z-index -1 child goes under its parent's background. As in CSS. The preview
 *            keeps it above the parent (x1-zindex.test.ts pins that); not changed here,
 *            see docs/backlog.md (how far down it goes is not measured).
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
const dump = JSON.parse(readFileSync('tests/layout/unity/6000.7.0f1/m2/zindex-open.json', 'utf8')) as {
  elements: Array<{ name: string; pickedAtCenter: string }>;
};

function probe() {
  const container = document.createElement('div');
  const r = render(parse(readFileSync(`${PROBES}zindex-open.uxml`, 'utf8'), readFileSync(`${PROBES}zindex-open.uss`, 'utf8')),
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
  return { el };
}

describe('X1 open cases as measured on 6000.7.0f1', () => {
  it('the dump has zo-p2 and zo-q2 on top', () => {
    const picked = new Map(dump.elements.map(e => [e.name, e.pickedAtCenter]));
    expect(picked.get('zo-p1-child')).toBe('zo-p2');
    expect(picked.get('zo-q1-child')).toBe('zo-q2');
    expect(picked.get('zo-neg-child')).toBe('zo-neg');
  });
  it('z-index 0 is written as CSS 0, so zo-p1 traps its child under zo-p2 (zo-zero)', () => {
    const { el } = probe();
    expect(el('zo-p1').style.zIndex).toBe('0');
    expect(el('zo-p1-child').style.zIndex).toBe('10');
    expect(el('zo-p2').style.zIndex).toBe('');
  });
  it('nested values keep their stacking context (zo-nest)', () => {
    const { el } = probe();
    expect(el('zo-q1').style.zIndex).toBe('1');
    expect(el('zo-q2').style.zIndex).toBe('2');
  });
  it('an element without z-index still has none (auto is not 0)', () => {
    const { el } = probe();
    expect(el('zo-zero').style.zIndex).toBe('');
    expect(el('stage').style.zIndex).toBe('');
  });
});
