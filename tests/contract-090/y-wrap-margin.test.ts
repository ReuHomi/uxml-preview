// @vitest-environment node

/**
 * Y (0.9.0): the leading cross-axis margin of a child in a flex-wrap container.
 *
 * Written BEFORE the fix (verification rule 3). Do not edit the expectations to match
 * the implementation.
 *
 * Defect: yoga-layout 3.2.1 (CalculateLayout.cpp, multi-line pass, `case Align::FlexStart`)
 * places the child at `currentLead + computeFlexStartPosition(...)`, which is the inset,
 * not the margin. So a child that resolves to flex-start in a wrap container loses its
 * leading cross-axis margin. The other cases of the same switch use the margin.
 *
 * Sources:
 *   [M2-dump]  the 6000.7.0f1 M2 dumps of the probes that share the pixel stage
 *              (`#stage { flex-wrap: wrap; align-items: flex-start }`, `.box { margin: 8px }`).
 *              Unity puts every box 8 px lower than the preview does today.
 *   [Y-dump]   tests/layout/unity/6000.7.0f1/m2/y-wrap-margin.json, from
 *              probes-0.9.0/y-wrap-margin.uxml. Skipped until the dump is in the repository.
 *   [CSS]      the CSS rule (the margin box is aligned). The Y dump judges it.
 */

import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import { layoutDocument, liveNodeCount, loadLayoutEngine } from '../../src/layout/yoga';
import type { ElementNode } from '../../src/model/types';

const DUMPS = 'tests/layout/unity/6000.7.0f1/m2/';
const PROBES = 'tests/layout/unity/probes-0.9.0/';

interface DumpElement { name: string; x: number; y: number; w: number; h: number }
interface Dump { metadata: { unityVersion: string; panel: { width: number; height: number } }; elements: DumpElement[] }

type Box = { left: number; top: number; width: number; height: number };

function preview(probe: string): Map<string, Box> {
  const uss = existsSync(`${PROBES}${probe}.uss`) ? readFileSync(`${PROBES}${probe}.uss`, 'utf8') : '';
  const doc = parse(readFileSync(`${PROBES}${probe}.uxml`, 'utf8'), uss);
  const { styles, partStyles } = resolveStyles(doc, { theme: 'runtime' });
  const tree = layoutDocument(doc.root, styles, partStyles, {
    theme: 'runtime', size: { width: 400, height: 300 }, measureText: () => ({ width: 0, height: 0 }),
  });
  try {
    const out = new Map<string, Box>();
    const walk = (n: ElementNode): void => {
      const name = n.attributes.find(a => a.name === 'name')?.value;
      if (name !== undefined) out.set(name, { ...tree.boxes.get(n.id)! });
      n.children.forEach(walk);
    };
    walk(doc.root);
    return out;
  } finally {
    tree.dispose();
  }
}

function dump(probe: string): Dump {
  const d = JSON.parse(readFileSync(`${DUMPS}${probe}.json`, 'utf8')) as Dump;
  expect(d.metadata.unityVersion).toBe('6000.7.0f1');
  expect(d.metadata.panel).toEqual({ width: 400, height: 300 });
  return d;
}

/** Every named box of the probe within 0.5 px of the dump. Returns the number of boxes compared. */
function matchesDump(probe: string): number {
  const ours = preview(probe);
  const unity = dump(probe);
  let compared = 0;
  for (const u of unity.elements) {
    const b = ours.get(u.name);
    if (u.name === '' || b === undefined) continue;
    for (const [mine, theirs, f] of [[b.left, u.x, 'x'], [b.top, u.y, 'y'], [b.width, u.w, 'w'], [b.height, u.h, 'h']] as const) {
      expect(Math.abs(mine - theirs), `${probe} ${u.name}.${f}: preview ${mine}, Unity ${theirs}`).toBeLessThanOrEqual(0.5);
    }
    compared++;
  }
  return compared;
}

beforeAll(loadLayoutEngine);
afterEach(() => expect(liveNodeCount()).toBe(0));

describe('[M2-dump] the shared pixel stage: wrap + flex-start keeps margin: 8px', () => {
  const STAGE_PROBES = [
    'box-shadow', 'box-shadow-color-first', 'box-shadow-two',
    'filter-builtin', 'filter-brightness', 'filter-saturate',
    'gradient', 'gradient-five', 'gradient-radial', 'gradient-radial-circle',
    'zindex',
  ];
  it.each(STAGE_PROBES)('%s: every named box within 0.5 px of Unity', (probe) => {
    expect(matchesDump(probe)).toBeGreaterThanOrEqual(4);
  });
  it('[M2-dump] the first box is 8 px from the stage top, not 0', () => {
    expect(preview('box-shadow').get('cal-rows')!.top).toBe(8);
  });
});

const hasY = existsSync(`${DUMPS}y-wrap-margin.json`);

describe('[CSS] the Y probe, before its dump', () => {
  const at = (): Map<string, Box> => preview('y-wrap-margin');
  const rel = (b: Map<string, Box>, child: string, parent: string): { x: number; y: number } =>
    ({ x: b.get(child)!.left - b.get(parent)!.left, y: b.get(child)!.top - b.get(parent)!.top });
  it('row wrap, flex-start: margin-top 6 on line 1', () => {
    expect(rel(at(), 'rs-a', 'row-start').y).toBe(6);
  });
  it('row wrap, flex-start: the second line also keeps its margin (line 1 is 30 px high)', () => {
    expect(rel(at(), 'rs-c', 'row-start').y).toBe(30 + 4);
  });
  it('column wrap, flex-start: margin-left 5, and 9 in the second column', () => {
    const b = at();
    expect(rel(b, 'cs-a', 'col-start').x).toBe(5);
    expect(rel(b, 'cs-c', 'col-start').x).toBe(45 + 9);
  });
  it('align-self: flex-start in a stretch wrap container: margin-top 7', () => {
    expect(rel(at(), 'ss-a', 'self-start').y).toBe(7);
  });
  it('one wrap line, percent margin: 5 % of 180 = 9', () => {
    expect(rel(at(), 'sg-a', 'single').y).toBe(9);
  });
  it('control: no wrap keeps the margin today', () => {
    expect(rel(at(), 'nw-a', 'nowrap').y).toBe(8);
  });
});

describe.skipIf(!hasY)('[Y-dump] the Y probe against Unity 6000.7.0f1', () => {
  it('every named box within 0.5 px of Unity', () => {
    expect(matchesDump('y-wrap-margin')).toBeGreaterThanOrEqual(20);
  });
});

/**
 * Control parts go through a second read of the Yoga boxes (`collect`, the part chain), so the
 * fix must reach them too. No Unity dump has a part in a wrap container. The ground is the Y
 * dump: one wrap line with flex-start (sg-a) is placed as without wrap (nw-a). So one-line wrap
 * and no wrap must give the same part boxes.
 */
describe('[Y-dump rule] control parts: one-line wrap places parts as no wrap', () => {
  function partBoxes(wrap: string): Array<[string, number, number]> {
    const uss = `Toggle { flex-direction: row; flex-wrap: ${wrap}; align-items: flex-start; width: 300px; }\n` +
      `.unity-toggle__input { margin-top: 7px; margin-left: 3px; }`;
    const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Toggle name="t" /></ui:UXML>', uss);
    const { styles, partStyles } = resolveStyles(doc, { theme: 'runtime' });
    const tree = layoutDocument(doc.root, styles, partStyles, {
      theme: 'runtime', size: { width: 400, height: 300 }, measureText: () => ({ width: 0, height: 0 }),
    });
    try {
      const t = doc.root.children[0] as ElementNode;
      return (tree.parts.get(t.id) ?? []).map(p => [p.name, p.box.left, p.box.top]);
    } finally {
      tree.dispose();
    }
  }
  it('Toggle parts: wrap equals nowrap', () => {
    const nowrap = partBoxes('nowrap');
    expect(nowrap.some(([name]) => name === 'unity-toggle__input')).toBe(true);
    expect(partBoxes('wrap')).toEqual(nowrap);
  });
});
