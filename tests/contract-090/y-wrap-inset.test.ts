// @vitest-environment node

/**
 * Y follow-up (0.9.0): the relative inset (top/left) of a child in a flex-wrap container.
 *
 * Written BEFORE the fix (verification rule 3). Do not edit the expectations to match
 * the implementation.
 *
 * Defect: yoga-layout 3.2.1, multi-line pass (CalculateLayout.cpp), places a child with
 * align stretch, center or flex-end without its relative inset on the cross axis.
 * (flex-start uses the inset in place of the margin; that is the Y fix.)
 *
 * Source: tests/layout/unity/6000.7.0f1/m2/y-wrap-inset.json, from
 * probes-0.9.0/y-wrap-inset.uxml (runtime theme, 400x300, PanelDump r4).
 *
 * col-stretch is compared on x only. Its widths and heights differ for another reason:
 * Unity stretches the children of a one-line column wrap container to the container's
 * 180 px, and yoga-layout 3.2.1 stretches them to the line (the widest child, 2 px).
 * That is the known divergence `wrap-container-height`, not this defect.
 */

import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import { layoutDocument, liveNodeCount, loadLayoutEngine } from '../../src/layout/yoga';
import type { ElementNode } from '../../src/model/types';

const PROBE = 'tests/layout/unity/probes-0.9.0/y-wrap-inset';
const DUMP = 'tests/layout/unity/6000.7.0f1/m2/y-wrap-inset.json';

type Box = { left: number; top: number; width: number; height: number };

function preview(): Map<string, Box> {
  const doc = parse(readFileSync(`${PROBE}.uxml`, 'utf8'), readFileSync(`${PROBE}.uss`, 'utf8'));
  const { styles, partStyles } = resolveStyles(doc, { theme: 'runtime' });
  const tree = layoutDocument(doc.root, styles, partStyles, {
    theme: 'runtime', size: { width: 400, height: 300 }, measureText: () => ({ width: 0, height: 0 }),
  });
  try {
    const out = new Map<string, Box>();
    const walk = (n: ElementNode): void => {
      const name = n.attributes.find((a) => a.name === 'name')?.value;
      if (name !== undefined) out.set(name, { ...tree.boxes.get(n.id)! });
      n.children.forEach(walk);
    };
    walk(doc.root);
    return out;
  } finally {
    tree.dispose();
  }
}

const unity = new Map(
  (JSON.parse(readFileSync(DUMP, 'utf8')) as { elements: Array<{ name: string; x: number; y: number; w: number; h: number }> })
    .elements.map((e) => [e.name, e]),
);

beforeAll(loadLayoutEngine);
afterEach(() => expect(liveNodeCount()).toBe(0));

describe('[Y-inset dump] relative insets in a wrap container, Unity 6000.7.0f1', () => {
  const ROWS = ['row-stretch', 'rs-a', 'rs-b', 'row-center', 'rc-a', 'rc-b', 'row-end', 're-a', 're-b', 'nowrap-ctl', 'nw-a', 'canary'];
  it.each(ROWS)('%s: box within 0.5 px of Unity', (name) => {
    const b = preview().get(name)!;
    const u = unity.get(name)!;
    for (const [mine, theirs] of [[b.left, u.x], [b.top, u.y], [b.width, u.w], [b.height, u.h]] as const) {
      expect(Math.abs(mine - theirs), `${name}: preview ${[b.left, b.top, b.width, b.height]}, Unity ${[u.x, u.y, u.w, u.h]}`).toBeLessThanOrEqual(0.5);
    }
  });

  it('stretch keeps top: 4 (rs-a at 2 + 4 = 6)', () => {
    expect(preview().get('rs-a')!.top).toBe(6);
  });

  it('a negative inset is kept too (re-a: line end 92 - 12 - 3 = 77)', () => {
    expect(preview().get('re-a')!.top).toBe(77);
  });

  it('column wrap, stretch: left: 7 keeps on the x axis (cs-a at 2 + 7 = 9)', () => {
    const b = preview();
    expect(b.get('cs-a')!.left).toBe(unity.get('cs-a')!.x);
    expect(b.get('cs-b')!.left).toBe(unity.get('cs-b')!.x);
  });
});
