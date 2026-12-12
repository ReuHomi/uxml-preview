/**
 * Sources: Unity 6000.7.0f1, PanelDump r4, m2/namespace-{full-button,other-label}.json.
 * Written before the change.
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { loadLayoutEngine, parse, render, serialize } from '../../src/index';

beforeAll(async () => { await loadLayoutEngine(); });

function check(probe: string, verify: (view: ReturnType<typeof render>) => void) {
  const path = 'tests/layout/unity/';
  const xml = readFileSync(path + 'probes-0.9.0/namespace-' + probe + '.uxml', 'utf8');
  const doc = parse(xml);
  const view = render(doc, document.createElement('div'), {
    theme: 'runtime', size: { width: 400, height: 300 },
    // Use the two measured text extents. The control supplies its own padding.
    measureText: text => ({ width: text === 'Full name probe' ? 102 : 236, height: 16 }),
  });
  try {
    verify(view);
    expect(view.boxes.get(doc.root.children[1]!.id)?.width).toBe(33);
    expect(serialize(doc).uxml).toBe(xml);
  } finally { view.dispose(); }
}

it('resolves the full Unity type as a Button', () => {
  check('full-button', view => {
    const button = view.document!.root.children[0]!;
    expect(button.name.local).toBe('Button');
    expect(button.attributes.find(a => a.name === 'name')?.value).toBe('ns-full');
    expect(view.elements.get(button.id)?.textContent).toBe('Full name probe');
    expect(view.warnings.filter(w => w.kind === 'unsupported-control')).toEqual([]);
    const box = view.boxes.get(button.id)!;
    expect(Math.abs(box.width - 392)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(box.height - 38)).toBeLessThanOrEqual(0.5);
  });
});

it('draws an unnamed diagnostic Label for a foreign Label and preserves the source', () => {
  check('other-label', view => {
    const label = view.document!.root.children[0]!;
    expect(label.name.local).toBe('Label');
    expect(label.attributes.some(a => a.name === 'name')).toBe(false);
    expect(view.elements.get(label.id)?.textContent).toBe("Unknown type: 'Some.Other.Ns.Label'");
    expect(view.warnings.filter(w => w.kind === 'unsupported-control')).toMatchObject([
      { node: label.id, subject: { kind: 'control', type: 'Some.Other.Ns.Label' } },
    ]);
    const box = view.boxes.get(label.id)!;
    expect(Math.abs(box.width - 394)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(box.height - 24)).toBeLessThanOrEqual(0.5);
  });
});

it('uses the nearest binding without changing the serialized prefix or text', () => {
  const xml = '<ui:UXML xmlns:ui="UnityEngine.UIElements" xmlns:x="Some.Other.Ns">' +
    '<x:Label xmlns:x="UnityEngine.UIElements" text="Local"/><x:Label text="Hidden"/></ui:UXML>';
  const doc = parse(xml);
  const view = render(doc, document.createElement('div'), {
    size: { width: 400, height: 300 }, measureText: () => ({ width: 236, height: 16 }),
  });
  try {
    expect(doc.root.children.map(n => view.elements.get(n.id)?.textContent))
      .toEqual(['Local', "Unknown type: 'Some.Other.Ns.Label'"]);
    expect(serialize(doc).uxml).toBe(xml);
  } finally { view.dispose(); }
});

it('resolves a template prefix in the file where the Label was written', () => {
  const xml = '<ui:UXML xmlns:ui="UnityEngine.UIElements" xmlns:x="UnityEngine.UIElements">' +
    '<ui:Template name="T" src="t.uxml"/><ui:Instance template="T"/></ui:UXML>';
  const doc = parse(xml, undefined, {
    resolveImport: () => '<ui:UXML xmlns:ui="UnityEngine.UIElements" xmlns:x="Some.Other.Ns">' +
      '<x:Label text="Hidden"/></ui:UXML>',
  });
  const host = document.createElement('div');
  const view = render(doc, host, {
    size: { width: 400, height: 300 }, measureText: () => ({ width: 236, height: 16 }),
  });
  try {
    expect(host.textContent).toBe("Unknown type: 'Some.Other.Ns.Label'");
  } finally { view.dispose(); }
});
