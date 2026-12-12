/**
 * PR #29 review 2 (ReuHomi, 2026-12-12): `gap` with var().
 * Source: Unity 6000.7.0f1, tests/layout/unity/6000.7.0f1/m2/gap-var.json (probe
 * tests/layout/unity/probes-0.9.0/gap-var.uxml/.uss), dumped 2026-12-12, no console warning.
 * `gap: var(--g)` with `--g: 4px 16px` lays out like `gap: 4px 16px`; a later `column-gap`
 * overrides both forms. Each expectation is the dump's own offset, read from the file.
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import { layoutDocument, liveNodeCount, loadLayoutEngine } from '../../src/layout/yoga';
import type { ElementNode } from '../../src/model/types';

const PROBES = 'tests/layout/unity/probes-0.9.0/';
const dump = JSON.parse(readFileSync('tests/layout/unity/6000.7.0f1/m2/gap-var.json', 'utf8')) as
  { metadata: { unityVersion: string }; elements: Array<{ name: string; x: number; y: number }> };
const at = (name: string) => dump.elements.find(e => e.name === name)!;

beforeAll(loadLayoutEngine);
afterEach(() => expect(liveNodeCount()).toBe(0));

describe('gap with var() (6000.7.0f1)', () => {
  it('is the 6.7 dump', () => expect(dump.metadata.unityVersion).toBe('6000.7.0f1'));
  const cases: Array<[string, 'x' | 'y', number]> = [
    ['gv-plain', 'x', 36], ['gv-var', 'x', 36], ['gv-var-col', 'y', 24],
    ['gv-var-override', 'x', 50], ['gv-plain-override', 'x', 50], ['gv-var-one', 'x', 32],
  ];
  for (const [block, axis, offset] of cases) {
    it(`${block}: second item ${offset} px from the first, as in the dump`, () => {
      expect(at(`${block}-2`)[axis] - at(`${block}-1`)[axis]).toBe(offset);
      const doc = parse(readFileSync(`${PROBES}gap-var.uxml`, 'utf8'), readFileSync(`${PROBES}gap-var.uss`, 'utf8'));
      const { styles, partStyles } = resolveStyles(doc, { theme: 'runtime' });
      const layout = layoutDocument(doc.root, styles, partStyles, {
        theme: 'runtime', size: { width: 400, height: 300 }, measureText: () => ({ width: 0, height: 0 }),
      });
      try {
        const id = (name: string) => {
          let found: ElementNode | undefined;
          const walk = (n: ElementNode): void => {
            if (n.attributes.some(a => a.name === 'name' && a.value === name)) found = n;
            n.children.forEach(walk);
          };
          walk(doc.root);
          return found!.id;
        };
        const box = (name: string) => layout.boxes.get(id(name))!;
        const key = axis === 'x' ? 'left' : 'top';
        expect(box(`${block}-2`)[key] - box(`${block}-1`)[key]).toBe(offset);
      } finally {
        layout.dispose();
      }
    });
  }
});
