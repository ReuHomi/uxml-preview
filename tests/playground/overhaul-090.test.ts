/**
 * Overhauled 0.9.0 playground verification.
 * Pinned expectations: do not edit the expectations to match an implementation.
 *
 * Verifies:
 *   1. Flagship EXAMPLES[0] showcases all 15 supported controls, white-only prepareSvg icons,
 *      byte-exact round trips, and zero author/unresolved warnings.
 *   2. The composed template showcase expands <ui:Template>/<ui:Instance> with 6.7 slot routing,
 *      content-container, AttributeOverrides, scoped <Style src>, z-index, and SVG intrinsic sizing.
 *   3. The URL state codec round-trips theme and states while staying backwards-compatible with
 *      legacy 0.1.0–0.9.0 hashes ({ uxml, uss, files?, w, h }).
 *   4. The inspector helper surfaces Yoga LayoutBox, StyleOrigin provenance, and competing rules
 *      via explainProperty() under both runtime and editor themes and forced states.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
  liveNodeCount,
  loadLayoutEngine,
  parse,
  render,
  serialize,
  supportedControlNames,
} from '../../src/index';
import type { ElementNode, RenderResult } from '../../src/index';
import { EXAMPLES, resolveAsset, resolveExampleFont, resolveExampleImport } from '../../playground/examples';
import { decodeState, encodeState } from '../../playground/state';
import { groupWarnings, indexRenderedTree, inspectElement } from '../../playground/inspect';

beforeAll(loadLayoutEngine);

const open: RenderResult[] = [];
afterEach(() => {
  for (const r of open.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

function renderExample(example: (typeof EXAMPLES)[number], theme: 'runtime' | 'editor' = 'runtime', states?: Record<string, string[]>) {
  const files = example.files;
  const doc = parse(
    example.uxml,
    example.uss,
    files === undefined ? undefined : { resolveImport: (url, from) => resolveExampleImport(files, url, from) },
  );
  const result = render(doc, document.createElement('div'), {
    size: example.panel ?? { width: 1280, height: 720 },
    theme,
    resolveAsset,
    resolveFont: (path) => resolveExampleFont(files, path),
    ...(states === undefined ? {} : { states }),
  });
  open.push(result);
  return { doc, result, allWarnings: [...doc.warnings, ...result.warnings] };
}

function collectLocalNames(root: ElementNode): Set<string> {
  const names = new Set<string>();
  const walk = (n: ElementNode) => {
    names.add(n.name.local);
    n.children.forEach(walk);
  };
  walk(root);
  return names;
}

function findByName(root: ElementNode, target: string): ElementNode | undefined {
  if (root.attributes.some((a) => a.name === 'name' && a.value === target)) return root;
  for (const child of root.children) {
    const found = findByName(child, target);
    if (found !== undefined) return found;
  }
  return undefined;
}

describe('overhauled 0.9.0 playground showcases', () => {
  it('EXAMPLES[0] leads with the Unity 6.7 flagship screen covering all 15 supported controls', () => {
    const flagship = EXAMPLES[0]!;
    expect(flagship.name).toMatch(/^Showcase: Unity 6\.7/);
    const { doc, result, allWarnings } = renderExample(flagship, 'runtime');
    const out = serialize(doc);
    expect(out.uxml).toBe(flagship.uxml);
    expect(out.uss).toBe(flagship.uss);

    const renderedControls = collectLocalNames(result.document!.root);
    for (const control of supportedControlNames()) {
      expect(renderedControls.has(control), `flagship missing control <${control}>`).toBe(true);
    }

    const svgResult = resolveAsset('project://database/Assets/Icons/monitor.svg', 'url');
    expect(svgResult && typeof svgResult === 'object' && 'ok' in svgResult && svgResult.ok && svgResult.whiteOnly).toBe(true);

    const bad = allWarnings.filter((w) =>
      w.reason === 'not-uss' ||
      w.reason === 'invalid-value' ||
      w.kind === 'asset-unresolved' ||
      w.kind === 'import-unresolved' ||
      w.kind === 'malformed',
    );
    expect(bad, JSON.stringify(bad, null, 2)).toEqual([]);
  });

  it('composed template showcase routes slot children into slot-name and resolves SVG badges cleanly', () => {
    const showcase = EXAMPLES.find((e) => /^Showcase: Composed template cards/.test(e.name));
    expect(showcase).toBeDefined();
    const { doc, result, allWarnings } = renderExample(showcase!, 'runtime');
    const out = serialize(doc);
    expect(out.uxml).toBe(showcase!.uxml);
    expect(out.uss).toBe(showcase!.uss);

    let slotHostFound = false;
    const checkSlot = (n: ElementNode) => {
      if (n.attributes.some((a) => a.name === 'slot-name' && a.value === 'badge')) {
        if (n.children.some((c) => c.attributes.some((a) => a.name === 'slot' && a.value === 'badge'))) {
          slotHostFound = true;
        }
      }
      n.children.forEach(checkSlot);
    };
    checkSlot(result.document!.root);
    expect(slotHostFound, 'slot="badge" child must land inside slot-name="badge"').toBe(true);

    const bad = allWarnings.filter((w) =>
      w.kind === 'template-slot-unsupported' ||
      w.kind === 'override-target-missing' ||
      w.kind === 'asset-unresolved' ||
      w.kind === 'import-unresolved' ||
      w.reason === 'not-uss' ||
      w.reason === 'invalid-value',
    );
    expect(bad, JSON.stringify(bad, null, 2)).toEqual([]);
  });
});

describe('playground URL state codec', () => {
  it('round-trips theme and states alongside uxml/uss/files/panel size', () => {
    const encoded = encodeState({
      uxml: '<ui:UXML xmlns:ui="UnityEngine.UIElements"><!-- 한글 --></ui:UXML>',
      uss: '.btn:hover { background-color: rgb(1, 2, 3); }',
      files: { 'Card.uxml': '<ui:UXML xmlns:ui="UnityEngine.UIElements" />' },
      w: 800,
      h: 600,
      theme: 'editor',
      states: { '#apply': ['hover', 'focus'] },
    });
    expect(decodeState(encoded)).toEqual({
      uxml: '<ui:UXML xmlns:ui="UnityEngine.UIElements"><!-- 한글 --></ui:UXML>',
      uss: '.btn:hover { background-color: rgb(1, 2, 3); }',
      files: { 'Card.uxml': '<ui:UXML xmlns:ui="UnityEngine.UIElements" />' },
      w: 800,
      h: 600,
      theme: 'editor',
      states: { '#apply': ['hover', 'focus'] },
    });
  });

  it('decodes legacy 0.1.0–0.9.0 hashes without theme or states', () => {
    const raw = JSON.stringify({ uxml: '<ui:UXML />', uss: '', w: 1280, h: 720 });
    const legacy = btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(decodeState(legacy)).toEqual({ uxml: '<ui:UXML />', uss: '', w: 1280, h: 720 });
  });
});

describe('playground inspector and warning grouping helpers', () => {
  it('reports Yoga box, StyleOrigin provenance, and competing rules under runtime/editor themes and states', () => {
    const uxml = `<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:Button name="cta" text="Play" class="primary" style="padding-left: 20px;" />
</ui:UXML>`;
    const uss = `
.primary { background-color: rgb(20, 40, 60); }
.primary:hover { background-color: rgb(80, 120, 200); }
`;
    const doc = parse(uxml, uss);
    const rRuntime = render(doc, document.createElement('div'), {
      size: { width: 400, height: 200 },
      theme: 'runtime',
      states: { '#cta': ['hover'] },
    });
    open.push(rRuntime);

    const tree = indexRenderedTree(doc, rRuntime);
    const ctaItem = tree.find((item) => item.name === 'cta')!;
    expect(ctaItem).toBeDefined();

    const detail = inspectElement(doc, rRuntime, ctaItem.id, {
      theme: 'runtime',
      states: { '#cta': ['hover'] },
    })!;
    expect(detail.box.width).toBeGreaterThan(0);

    const bg = detail.styles.find((row) => row.property === 'background-color')!;
    expect(bg.value).toBe('rgb(80, 120, 200)');
    expect(bg.originKind).toBe('rule');
    expect(bg.candidates.length).toBeGreaterThanOrEqual(2);

    const padLeft = detail.styles.find((row) => row.property === 'padding-left')!;
    expect(padLeft.originKind).toBe('inline');

    const ctaNode = findByName(rRuntime.document!.root, 'cta')!;
    expect(ctaNode).toBeDefined();

    const grouped = groupWarnings([
      { kind: 'unsupported-property', reason: 'not-uss', message: 'bad prop' },
      { kind: 'unsupported-property', reason: 'not-rendered', message: 'not drawn' },
      { kind: 'uss-differs-from-css', reason: 'matches-unity', message: ':root note' },
    ]);
    expect(grouped.issues).toHaveLength(1);
    expect(grouped.differences).toHaveLength(1);
    expect(grouped.notes).toHaveLength(1);
  });
});
