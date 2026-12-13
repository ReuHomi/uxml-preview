// @vitest-environment node

/**
 * Astra 0.9.0 review, item 1: an Instance placed in a slot.
 *
 * Written BEFORE the fix (verification rule 3). Do not edit the expectations to match
 * the implementation.
 *
 * Source: tests/layout/unity/6000.7.0f1/m2/g-slot-instance.json, dumped from
 * probes-0.9.0/g-slot-instance.uxml (runtime theme, 400x300, PanelDump r4, f3a8fa3).
 * Unity console:
 *   - at import: `(23,6): Semantic - Unknown template name 'Nope'`.
 *   - in Play mode, twice: `Slot 'body' was not found. Existing slots: ` (empty list).
 *
 * What the dump shows:
 *   - Every Instance child is expanded, also one that names a slot (b-direct) and one
 *     inside a slotted wrapper (b-wrap). Before the fix the preview dropped b-direct.
 *   - When the children of an Instance hold another expanded Instance, Unity does not
 *     find the slots of the outer template: b-direct and wrap go to the content
 *     container `cc`, not to `slot-body`, and the error lists no slots.
 *   - When the nested Instance is undeclared, it is dropped, and the slot child after it
 *     (after-undecl) goes to `slot-body` as usual, with no slot error.
 * Not measured: an inner template that has slots of its own, and a slot child that comes
 * before the nested Instance. The fix reports an empty slot list for the measured case.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

import { expandTemplates, loadLayoutEngine, parse } from '../../src/index';
import type { ElementNode } from '../../src/model/types';
import { caseResolver, runCase } from '../golden/harness';

const PROBES = 'tests/layout/unity/probes-0.9.0/';
const DUMP = 'tests/layout/unity/6000.7.0f1/m2/g-slot-instance.json';

interface DumpElement { path: string; type: string; name: string; x: number; y: number; w: number; h: number }

const uxml = readFileSync(`${PROBES}g-slot-instance.uxml`, 'utf8');
const files: Record<string, string> = {};
for (const file of readdirSync(`${PROBES}g-slot-instance`)) {
  files[`g-slot-instance/${file}`] = readFileSync(`${PROBES}g-slot-instance/${file}`, 'utf8');
}
const unity = (JSON.parse(readFileSync(DUMP, 'utf8')) as { elements: DumpElement[] }).elements;

function expanded() {
  return expandTemplates(parse(uxml, '', { resolveImport: caseResolver(files) }));
}
const nameOf = (node: ElementNode): string | undefined => node.attributes.find((a) => a.name === 'name')?.value;

/** Named path of every named element, like the dump's path with unnamed steps left out. */
function paths(root: ElementNode): string[] {
  const out: string[] = [];
  const walk = (node: ElementNode, at: string[]): void => {
    const name = nameOf(node);
    const here = name === undefined ? at : [...at, name];
    if (name !== undefined) out.push(here.join('/'));
    node.children.forEach((child) => walk(child, here));
  };
  walk(root, []);
  return out;
}
const unityPaths = unity.filter((e) => e.name !== '').map((e) => e.path.split('/').filter((s) => !/\[\d+\]$/.test(s)).join('/'));

beforeAll(async () => {
  await loadLayoutEngine();
});

describe('an Instance in a slot (6000.7.0f1 dump)', () => {
  it('expands every nested Instance and places each child where Unity does', () => {
    const ours = paths(expanded().document.root);
    for (const p of [
      'stage/i-direct/card/cc/b-direct/leaf',
      'stage/i-wrap/card/cc/wrap/b-wrap/leaf',
      'stage/i-plain/card/cc/b-plain/leaf',
      'stage/i-undecl/card/slot-body/after-undecl',
    ]) {
      expect(unityPaths, `${p} in the Unity dump`).toContain(p);
      expect(ours, p).toContain(p);
    }
    // The undeclared Instance is dropped with its children, as in the dump.
    expect(unityPaths.some((p) => p.includes('b-undecl'))).toBe(false);
    expect(ours.some((p) => p.includes('b-undecl'))).toBe(false);
    // Three leaves, as in the dump.
    expect(ours.filter((p) => p.endsWith('/leaf'))).toHaveLength(3);
    expect(unityPaths.filter((p) => p.endsWith('/leaf'))).toHaveLength(3);
  });

  it('reports the two slots Unity does not find, with an empty list, and the undeclared template', () => {
    const warnings = expanded().warnings;
    const slot = warnings.filter((w) => w.kind === 'template-slot-unsupported');
    expect(slot.map((w) => w.message)).toEqual([
      "Slot 'body' was not found. Existing slots: ",
      "Slot 'body' was not found. Existing slots: ",
    ]);
    expect(slot.every((w) => w.reason === 'invalid-value')).toBe(true);
    expect(warnings.filter((w) => w.kind === 'template-not-declared' && w.message.includes('Nope'))).toHaveLength(1);
  });

  it('matches the Unity boxes of every uniquely named element', () => {
    const ours = runCase({ name: 'g-slot-instance', question: '', uxml, uss: '', files }, { width: 400, height: 300 }, 'runtime');
    const counts = new Map<string, number>();
    for (const u of unity) counts.set(u.name, (counts.get(u.name) ?? 0) + 1);
    const unique = unity.filter((u) => u.name !== '' && counts.get(u.name) === 1);
    expect(unique.map((u) => u.name)).toEqual(expect.arrayContaining(['b-direct', 'wrap', 'b-wrap', 'b-plain', 'after-undecl', 'canary']));
    for (const u of unique) {
      const b = ours.elements[u.name];
      expect(b, u.name).toBeDefined();
      expect([b!.x, b!.y, b!.width, b!.height], u.name).toEqual([u.x, u.y, u.w, u.h]);
    }
  });
});
