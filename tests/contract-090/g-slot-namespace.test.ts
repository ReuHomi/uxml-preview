/**
 * Astra 0.9.0 review, item 2: the namespace scope of a slot child.
 *
 * Written BEFORE the fix (verification rule 3). Do not edit the expectations to match
 * the implementation.
 *
 * Sources: tests/layout/unity/6000.7.0f1/m2/g-slot-ns-{a,b,c}.json (runtime theme, 400x300,
 * PanelDump r4, f3a8fa3), from probes-0.9.0/g-slot-ns-{a,b,c}.uxml.
 * Unity console: none for a; for b and c, `Element 'Some.Other.Ns.Label' is missing a
 * UxmlElementAttribute. Please ensure that you have the correct namespace imported.`
 *
 * A slot child keeps the namespace bindings of the file it is written in, and of its
 * own ancestors there (the Instance element included), not those of the template that
 * receives it:
 *   a: main x = UnityEngine.UIElements, template x = Some.Other.Ns -> a Label.
 *   b: main x = Some.Other.Ns, template x = UnityEngine.UIElements -> "Unknown type".
 *   c: both files x = UnityEngine.UIElements, the Instance rebinds x = Some.Other.Ns
 *      -> "Unknown type".
 * Unity draws the unknown type as an unnamed Label with that text (as in
 * m2/namespace-other-label.json); the preview draws the same diagnostic Label.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { loadLayoutEngine, parse, render, serialize } from '../../src/index';
import type { ElementNode } from '../../src/model/types';
import { caseResolver } from '../golden/harness';

beforeAll(async () => { await loadLayoutEngine(); });

interface DumpElement { path: string; type: string; name: string; text?: string; x: number; y: number; w: number; h: number }
const PROBES = 'tests/layout/unity/probes-0.9.0/';

function check(probe: 'a' | 'b' | 'c') {
  const name = `g-slot-ns-${probe}`;
  const xml = readFileSync(`${PROBES}${name}.uxml`, 'utf8');
  const files: Record<string, string> = {};
  for (const file of readdirSync(`${PROBES}${name}`)) files[`${name}/${file}`] = readFileSync(`${PROBES}${name}/${file}`, 'utf8');
  const dump = (JSON.parse(readFileSync(`tests/layout/unity/6000.7.0f1/m2/${name}.json`, 'utf8')) as { elements: DumpElement[] }).elements;
  const doc = parse(xml, '', { resolveImport: caseResolver(files) });
  const view = render(doc, document.createElement('div'), {
    theme: 'runtime', size: { width: 400, height: 300 },
    measureText: () => ({ width: 120, height: 16 }),
  });
  // The serialized source never changes.
  expect(serialize(doc).uxml).toBe(xml);
  return { view, dump, doc };
}

function labelIn(root: ElementNode, parentName: string): ElementNode | undefined {
  let found: ElementNode | undefined;
  const walk = (n: ElementNode): void => {
    if (n.attributes.some((a) => a.name === 'name' && a.value === parentName)) found = n.children.find((c) => c.name.local === 'Label');
    n.children.forEach(walk);
  };
  walk(root);
  return found;
}

it('a: the main file binds x to UnityEngine.UIElements, so the slot child is a Label', () => {
  const { view, dump } = check('a');
  try {
    const u = dump.find((e) => e.name === 'ns-child')!;
    expect(u.type).toBe('Label');
    const label = labelIn(view.document!.root, 'slot-body')!;
    expect(label.attributes.find((a) => a.name === 'name')?.value).toBe('ns-child');
    expect(view.elements.get(label.id)?.textContent).toBe(u.text);
    expect(view.warnings.filter((w) => w.kind === 'unsupported-control')).toEqual([]);
    const box = view.boxes.get(label.id)!;
    expect([box.left, box.top, box.width, box.height]).toEqual([u.x, u.y, u.w, u.h]);
  } finally { view.dispose(); }
});

for (const probe of ['b', 'c'] as const) {
  it(`${probe}: the binding that reaches the slot child is Some.Other.Ns, so it is "Unknown type"`, () => {
    const { view, dump } = check(probe);
    try {
      expect(dump.some((e) => e.name === 'ns-child')).toBe(false);
      const u = dump.find((e) => e.type === 'Label' && e.path === 'i-ns/slot-body/Label[0]')!;
      expect(u.text).toBe("Unknown type: 'Some.Other.Ns.Label'");
      const label = labelIn(view.document!.root, 'slot-body')!;
      expect(label.attributes.some((a) => a.name === 'name')).toBe(false);
      expect(view.elements.get(label.id)?.textContent).toBe(u.text);
      expect(view.warnings.filter((w) => w.kind === 'unsupported-control')).toMatchObject([
        { subject: { kind: 'control', type: 'Some.Other.Ns.Label' } },
      ]);
      const box = view.boxes.get(label.id)!;
      expect([box.left, box.top, box.width, box.height]).toEqual([u.x, u.y, u.w, u.h]);
    } finally { view.dispose(); }
  });
}
