// @vitest-environment node

/**
 * G (0.9.0, A20 and A21): template slots, content-container and the `path=` attribute.
 *
 * Written BEFORE the implementation (verification rule 3). Do not edit the expectations
 * to match the implementation.
 *
 * Source: tests/layout/unity/6000.7.0f1/m2/g-template-slots.json, dumped from
 * probes-0.9.0/g-template-slots.uxml (runtime theme, 400x300, PanelDump r4). Unity console:
 *   - `Slot 'missing' was not found. Existing slots: title, side` (one error).
 *   - No message for `path=`; the Instance holds a Label "Unknown Template: 'Old'".
 *   - No message for a template with two content-container elements.
 *
 * What the dump shows:
 *   - A child with `slot="X"` goes into the template element with `slot-name="X"`.
 *   - A child without `slot`, and a child whose slot does not exist, goes into the
 *     element with `content-container` (whatever its value), in document order.
 *   - With two content-container elements, the first one gets the child.
 *   - A content-container on a nested Instance hands the child on to that template's
 *     own content container.
 *   - `<Template path=...>` is not read: the Instance is "Unknown Template".
 *
 * i-path holds a Label whose height comes from the text, so the boxes after it are
 * compared relative to their own TemplateContainer.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

import { expandTemplates, loadLayoutEngine, parse } from '../../src/index';
import type { ElementNode } from '../../src/model/types';
import { caseResolver, runCase } from '../golden/harness';

const PROBES = 'tests/layout/unity/probes-0.9.0/';
const DUMP = 'tests/layout/unity/6000.7.0f1/m2/g-template-slots.json';

interface DumpElement { path: string; type: string; name: string; x: number; y: number; w: number; h: number }

const uxml = readFileSync(`${PROBES}g-template-slots.uxml`, 'utf8');
const files: Record<string, string> = {};
for (const file of readdirSync(`${PROBES}g-template-slots`)) {
  files[`g-template-slots/${file}`] = readFileSync(`${PROBES}g-template-slots/${file}`, 'utf8');
}
const unity = (JSON.parse(readFileSync(DUMP, 'utf8')) as { elements: DumpElement[] }).elements;
const unityBox = (name: string): DumpElement => {
  const found = unity.find((e) => e.name === name);
  expect(found, `${name} in the Unity dump`).toBeDefined();
  return found!;
};

function expanded() {
  return expandTemplates(parse(uxml, '', { resolveImport: caseResolver(files) }));
}

function nameOf(node: ElementNode): string | undefined {
  return node.attributes.find((a) => a.name === 'name')?.value;
}

/** The name of the parent of each named element, after expansion. */
function parents(root: ElementNode): Map<string, string | undefined> {
  const out = new Map<string, string | undefined>();
  const walk = (node: ElementNode): void => {
    for (const child of node.children) {
      const name = nameOf(child);
      if (name !== undefined) out.set(name, nameOf(node));
      walk(child);
    }
  };
  walk(root);
  return out;
}

beforeAll(async () => {
  await loadLayoutEngine();
});

describe('G: template slots and content-container (6000.7.0f1 dump)', () => {
  it('puts each instance child where Unity puts it', () => {
    const tree = parents(expanded().document.root);
    // From the dump paths.
    expect(tree.get('c-title')).toBe('w-title');
    expect(tree.get('c-side')).toBe('w-side');
    expect(tree.get('c-plain')).toBe('w-body');
    expect(tree.get('c-nomatch')).toBe('w-body');
    expect(tree.get('c-two')).toBe('t-cc-a');
    expect(tree.get('c-outer')).toBe('n-body');
  });

  it('keeps document order inside the content container', () => {
    const doc = expanded().document.root;
    let body: ElementNode | undefined;
    const find = (n: ElementNode): void => { if (nameOf(n) === 'w-body') body = n; n.children.forEach(find); };
    find(doc);
    expect(body!.children.map(nameOf)).toEqual(['c-plain', 'c-nomatch']);
  });

  it('matches the boxes of i-slots in panel coordinates', () => {
    const ours = runCase({ name: 'g-template-slots', question: '', uxml, uss: '', files }, { width: 400, height: 300 }, 'runtime');
    for (const name of ['i-slots', 'w-root', 'w-title', 'c-title', 'w-body', 'c-plain', 'c-nomatch', 'w-side', 'c-side']) {
      const u = unityBox(name);
      const b = ours.elements[name];
      expect(b, name).toBeDefined();
      expect([b!.x, b!.y, b!.width, b!.height], name).toEqual([u.x, u.y, u.w, u.h]);
    }
  });

  it('matches the boxes of i-two and i-outer relative to their TemplateContainer', () => {
    const ours = runCase({ name: 'g-template-slots', question: '', uxml, uss: '', files }, { width: 400, height: 300 }, 'runtime');
    const groups: Record<string, string[]> = {
      'i-two': ['t-root', 't-cc-a', 'c-two', 't-cc-b'],
      'i-outer': ['o-root', 'o-inst', 'n-root', 'n-pad', 'n-body', 'c-outer'],
    };
    for (const [container, names] of Object.entries(groups)) {
      const uc = unityBox(container);
      const oc = ours.elements[container]!;
      for (const name of names) {
        const u = unityBox(name);
        const b = ours.elements[name];
        expect(b, name).toBeDefined();
        expect([b!.x, b!.y - oc.y, b!.width, b!.height], name).toEqual([u.x, u.y - uc.y, u.w, u.h]);
      }
    }
  });

  it('reports the missing slot with the names that exist, and nothing for the placed slots', () => {
    const warnings = expanded().warnings;
    const slot = warnings.filter((w) => w.kind === 'template-slot-unsupported');
    expect(slot).toHaveLength(1);
    expect(slot[0]!.message).toContain("Slot 'missing' was not found");
    expect(slot[0]!.message).toContain('title, side');
    // Unity logs an error and still places the child (in the content container).
    expect(slot[0]!.reason).toBe('invalid-value');
  });

  it('does not read <Template path=...>: the Instance holds an "Unknown Template" Label', () => {
    const result = expanded();
    let container: ElementNode | undefined;
    const find = (n: ElementNode): void => { if (nameOf(n) === 'i-path') container = n; n.children.forEach(find); };
    find(result.document.root);
    expect(container!.name.local).toBe('TemplateContainer');
    // From the dump: stage/i-path/Label[0], no name, text "Unknown Template: 'Old'".
    expect(container!.children).toHaveLength(1);
    const label = container!.children[0]!;
    expect(label.name.local).toBe('Label');
    expect(nameOf(label)).toBeUndefined();
    expect(label.attributes.find((a) => a.name === 'text')?.value).toBe("Unknown Template: 'Old'");
    expect(result.warnings.some((w) => w.kind === 'template-not-declared' && w.message.includes('Old'))).toBe(true);
    // The Label is laid out like any Label: 2 px theme margin on the left (dump: x 2, w 394).
    const ours = runCase({ name: 'g-template-slots', question: '', uxml, uss: '', files }, { width: 400, height: 300 }, 'runtime');
    expect(ours.elements['i-path']!.width).toBe(unityBox('i-path').w);
  });

  it('places nothing outside the stage that Unity does not', () => {
    const ours = runCase({ name: 'g-template-slots', question: '', uxml, uss: '', files }, { width: 400, height: 300 }, 'runtime');
    for (const u of unity) {
      if (u.name === '' || u.type === 'Label') continue;
      expect(ours.elements[u.name], u.name).toBeDefined();
    }
  });
});
