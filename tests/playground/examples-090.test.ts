/**
 * The playground shows what 0.9.0 adds.
 * Pinned expectations: do not edit the expectations to match an implementation.
 *
 * "New in 0.9.0: gap, gradients, box-shadow, z-index (Unity 6.7)". Each expectation comes from a 6000.7.0f1
 * measurement, not from this example's output (verification rule 3):
 *   - gap: 20px is the space between tiles in a row (m2/gap.json, within 0.5px of Yoga).
 *   - linear-gradient() and radial-gradient() are drawn (m2/gradient.json, m2/gradient-radial-circle.json).
 *   - box-shadow draws one shadow and raises no warning (m2/box-shadow.json; CLAUDE.md, X3). A gradient
 *     raises only the version-dependent note that 6000.0 and 6000.3 show a warning icon instead.
 *   - z-index stacks like CSS: a first sibling with z-index 1 is above a later sibling with none
 *     (m2/zindex-open.json). The preview writes it as CSS z-index.
 * Written before the example was drawn.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { liveNodeCount, loadLayoutEngine, parse, render } from '../../src/index';
import type { ElementNode, RenderResult } from '../../src/index';
import { EXAMPLES, resolveAsset } from '../../playground/examples';

beforeAll(loadLayoutEngine);
const open: RenderResult[] = [];
afterEach(() => {
  for (const r of open.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

function draw() {
  const e = EXAMPLES.find((x) => /^New in 0\.9\.0/.test(x.name));
  expect(e, 'a "New in 0.9.0" example').toBeDefined();
  const r = render(parse(e!.uxml, e!.uss), document.createElement('div'), { size: e!.panel ?? { width: 1280, height: 720 }, resolveAsset });
  open.push(r);
  const node = (name: string): ElementNode => {
    let found: ElementNode | undefined;
    const walk = (n: ElementNode): void => {
      if (n.attributes.some((a) => a.name === 'name' && a.value === name)) found = n;
      n.children.forEach(walk);
    };
    walk(r.document!.root);
    expect(found, `element #${name}`).toBeDefined();
    return found!;
  };
  return { r, box: (n: string) => r.boxes.get(node(n).id)!, el: (n: string) => r.elements.get(node(n).id)! };
}

describe('New in 0.9.0: gap, gradients, box-shadow, z-index', () => {
  it('gap: 20px puts 20px between 120px tiles', () => {
    const { box } = draw();
    expect(box('radial').left - box('linear').left).toBe(140);
    expect(box('shadow').left - box('radial').left).toBe(140);
  });
  it('draws both gradients and the shadow', () => {
    const { el } = draw();
    expect(el('linear').style.backgroundImage).toMatch(/^linear-gradient\(/);
    expect(el('radial').style.backgroundImage).toMatch(/^radial-gradient\(/);
    expect(el('shadow').style.boxShadow).not.toBe('');
  });
  it('the first card, with z-index 1, is written above the later one', () => {
    const { el } = draw();
    expect(el('front').style.zIndex).toBe('1');
    expect(el('back').style.zIndex).toBe('');
  });
  it('raises no warning for any of the four, except the note that gradients need 6.7', () => {
    // A gradient is a version-dependent note by design: 6000.0 and 6000.3 show a warning icon instead
    // (CLAUDE.md, value-level judgements; m2/gradient*.json is the 6.7 side).
    const { r } = draw();
    const props = r.warnings.filter((w) => w.reason !== 'version-dependent')
      .map((w) => (w.subject && 'property' in w.subject ? w.subject.property : undefined));
    for (const p of ['gap', 'background-image', 'box-shadow', 'z-index']) expect(props).not.toContain(p);
    expect(r.warnings.filter((w) => w.reason === 'version-dependent').map((w) => w.message).join('\n'))
      .toMatch(/linear-gradient\(\) needs Unity 6\.7\+[\s\S]*radial-gradient\(\) needs Unity 6\.7\+/);
  });
});
