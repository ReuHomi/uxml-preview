/**
 * 0.9.0 X2: background-image: radial-gradient().
 * Sources:
 *   - Unity 6000.7.0f1, tests/layout/unity/6000.7.0f1/m2/gradient-radial.json and
 *     gradient-radial-circle.json (80x40 boxes, PanelDump r4 pixels; probes in
 *     tests/layout/unity/probes-0.9.0/). No console warning for either (M2 report).
 *       ellipse at center, white -> black: c 251, in-l/in-r 86, in-t/in-b 97.
 *       circle at center,  white -> black: c 252, in-l/in-r 41, in-t/in-b 155-156.
 *     So `circle` is drawn as a circle, against the 6.7 manual ("coerced to ellipse, with a
 *     warning"). Both match CSS with the default extent farthest-corner, sampled at pixel
 *     centres (2.5 px inside an edge): the last describe recomputes them.
 *   - Unity 6.7 manual "Set background images" (read 2026-12-12): shape ellipse (circle),
 *     extent closest-side | closest-corner | farthest-side | farthest-corner, `at <position>`
 *     with one or two keywords or percentages, stops as for linear-gradient, up to four.
 *     Explicit radii and repeating gradients are not in the manual. Only `at center` with
 *     no extent is measured; the other listed forms are drawn as CSS draws them (read, not measured).
 * Written before the change (verification rule 3).
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import type { Warning } from '../../src/index';
import { toCss } from '../../src/render/css-map';

function draw(value: string): { css: Record<string, string>; warnings: Warning[] } {
  const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:VisualElement name="a" /></ui:UXML>',
    `#a { width: 80px; height: 40px; background-image: ${value}; }`);
  const node = doc.root.children[0]!;
  const { declarations, warnings } = toCss(resolveStyles(doc).styles.get(node.id)!, node.id);
  return { css: declarations, warnings: warnings.filter(w => w.subject?.kind === 'property' && w.subject.property === 'background-image') };
}

describe('X2: the measured forms are drawn as written', () => {
  for (const value of ['radial-gradient(ellipse at center, rgb(255, 255, 255), rgb(0, 0, 0))',
    'radial-gradient(circle at center, rgb(255, 255, 255), rgb(0, 0, 0))']) {
    it(value, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBe(value);
      expect(r.css['background-origin']).toBe('border-box');
      expect(r.css['background-repeat']).toBe('no-repeat');
      const reasons = r.warnings.map(w => w.reason);
      expect(reasons).not.toContain('not-rendered');
      expect(reasons).not.toContain('invalid-value');
    });
  }
});

describe('X2: forms the manual lists are drawn (read, not measured)', () => {
  for (const value of ['radial-gradient(white, black)', 'radial-gradient(ellipse, white, black)',
    'radial-gradient(closest-side, white, black)', 'radial-gradient(ellipse farthest-side at top left, white, black)',
    'radial-gradient(at 25% 75%, white, black)', 'radial-gradient(white 10%, black 40px)']) {
    it(value, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBe(value);
      expect(r.warnings.map(w => w.reason)).not.toContain('invalid-value');
    });
  }
});

describe('X2: forms outside the manual are not drawn', () => {
  for (const value of ['radial-gradient(40px 20px at center, white, black)', 'radial-gradient(circle 10px, white, black)',
    'radial-gradient(square, white, black)', 'radial-gradient(at middle, white, black)', 'radial-gradient(white)',
    'radial-gradient(white, bleu)', 'repeating-radial-gradient(white, black)']) {
    it(value, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBeUndefined();
      expect(r.warnings.map(w => w.reason)).toContain('invalid-value');
    });
  }
  it('five stops: the first four are kept, as for linear-gradient (radial unmeasured), and warned', () => {
    const r = draw('radial-gradient(red, yellow, green, blue, black)');
    expect(r.css['background-image']).toBe('radial-gradient(red 0%, yellow 25%, green 50%, blue 75%)');
    expect(r.warnings.map(w => w.reason)).toContain('invalid-value');
  });
});

describe('the dumps match CSS farthest-corner (why circle is not coerced)', () => {
  // White -> black in sRGB; t = distance / radius at a sample 2.5 px inside an edge of 80x40.
  const grey = (t: number) => Math.round(255 * (1 - Math.min(1, t)));
  it('ellipse: radii 40*sqrt2 and 20*sqrt2', () => {
    expect(Math.abs(grey(37.5 / (40 * Math.SQRT2)) - 86)).toBeLessThanOrEqual(3);
    expect(Math.abs(grey(17.5 / (20 * Math.SQRT2)) - 97)).toBeLessThanOrEqual(3);
  });
  it('circle: radius sqrt(40^2 + 20^2)', () => {
    const r = Math.hypot(40, 20);
    expect(Math.abs(grey(37.5 / r) - 41)).toBeLessThanOrEqual(3);
    expect(Math.abs(grey(17.5 / r) - 155)).toBeLessThanOrEqual(3);
  });
});
