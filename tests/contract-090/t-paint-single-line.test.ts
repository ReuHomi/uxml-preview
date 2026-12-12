/**
 * T review (PR #30): the painted line of a one-line runtime Label fits its measured box.
 *
 * Do not edit the expectations to match the implementation.
 *
 * Evidence: tests/layout/unity/6000.7.0f1/text.json `latin`. With the null default font
 * (Arial SDF metrics) a one-line Label at 14px is 16px high; at 20px, 23px. The 6.7
 * Advanced line advance (lineHeight 103.49 / 90) is larger: 16.1px and 23.0px. A painted
 * CSS line-height above the box would put the glyphs lower than Unity draws them, or overflow.
 * Before this check, reverting paint.ts `singleLine` to the line advance failed no unit test.
 */
import { beforeAll, expect, it } from 'vitest';
import { createDefaultMeasureText, loadLayoutEngine, parse, render } from '../../src/index';
import data from '../layout/unity/6000.7.0f1/text.json';

beforeAll(loadLayoutEngine);

for (const size of [14, 20, 48]) {
  it(`${size}px: a no-wrap Label's painted line-height is not taller than its box`, () => {
    const want = data.latin.find((r) => r.size === size)!.height;
    const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Label name="t" text="Abc" /></ui:UXML>',
      `Label { padding: 0; margin: 0; font-size: ${size}px; white-space: nowrap; }`);
    const r = render(doc, document.createElement('div'), { theme: 'runtime', size: { width: 400, height: 300 }, measureText: createDefaultMeasureText(document) });
    try {
      const node = doc.root.children[0]!;
      const box = r.boxes.get(node.id)!;
      expect(box.height, 'box from the measured height').toBe(want);
      const el = r.elements.get(node.id)!;
      const painted = [el, ...el.querySelectorAll<HTMLElement>('*')].map((e) => parseFloat(e.style.lineHeight)).filter((v) => !Number.isNaN(v));
      expect(painted.length).toBeGreaterThan(0);
      for (const lh of painted) expect(lh).toBeLessThanOrEqual(want);
    } finally {
      r.dispose();
    }
  });
}
