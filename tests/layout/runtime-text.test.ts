// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { createDefaultMeasureText, loadLayoutEngine, parse, resolveStyles } from '../../src/index';
import type { ElementNode, FaceInfo } from '../../src/index';
import { layoutDocument } from '../../src/layout/yoga';
import { readFontAsset } from '../../src/unity-project';
import { CASES } from '../golden/cases';
import data from './unity/6000.7.0f1/text.json';
import controls from './unity/6000.7.0f1/controls.json';

beforeAll(loadLayoutEngine);
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const inter = read('../unity-project/font-assets/6000.7.0f1/inter/Inter.asset');

function face(name: string): FaceInfo | undefined {
  if (name === 'auto') return undefined;
  if (name === 'Pretendard-Regular') {
    return { pointSize: 90, ascentLine: 85.6494141, descentLine: -21.7089844, lineHeight: 107.3584 };
  }
  if (name === 'Inter-Regular') {
    return { pointSize: 90, ascentLine: 87.1875, descentLine: -21.732954, lineHeight: 108.920456 };
  }
  const result = readFontAsset(inter);
  if ('unrecognized' in result) throw new Error(result.unrecognized);
  return result.faceInfo;
}

function probe(uxml: string, request: string, font = 'auto', uss = '') {
  const generator = request === 'auto' ? '' : '-unity-text-generator: ' + request + ';';
  const doc = parse(uxml, (generator ? 'UXML { ' + generator + ' } ' : '') + uss);
  const resolved = resolveStyles(doc, { states: { '#hover': ['hover'] } });
  const faceInfo = face(font);
  const parts = [...resolved.partStyles.values()].flatMap(styles => [...styles.values()]);
  const fonts = faceInfo && new Map([...resolved.styles.values(), ...parts].map(
    style => [style, { family: font, faceInfo }] as const));
  const tree = layoutDocument(doc.root, resolved.styles, resolved.partStyles, {
    size: { width: 400, height: 300 }, measureText: createDefaultMeasureText(), ...(fonts && { fonts }),
  });
  const boxes: Record<string, { width: number; height: number }> = {};
  function visit(node: ElementNode): void {
    const key = node.attributes.find(a => a.name === 'name')?.value;
    if (key) boxes[key] = tree.boxes.get(node.id)!;
    node.children.forEach(visit);
  }
  try {
    visit(doc.root);
    return boxes;
  } finally {
    tree.dispose();
  }
}

for (const row of data.matrix) {
  it(row.font + ' / ' + row.request + ' measures text and control heights on the runtime panel', () => {
    const boxes = probe(read('./unity/6000.7.0f1/text.uxml'), row.request, row.font, 'Label { padding: 0; margin: 0; }');
    const settings = CASES.find(c => c.name === 'settings')!;
    expect(probe(settings.uxml, row.request, row.font, settings.uss).graphics!.height).toBe(row.graphics);
    expect(boxes.runs!.width > boxes.plain!.width).toBe(row.runs > row.plain);
    for (const name of ['spaces', 'empty', 'nl', 'wrap', 'button', 'hover'] as const) {
      expect(boxes[name]!.height, name).toBe(row[name]);
    }
    expect(boxes.plain!.height).toBe(row.latin);
    expect(boxes['empty-input']!.height).toBe(row.input);
    if (row.font === 'auto') {
      for (const { size, height } of data.latin) expect(boxes['size-' + size]!.height, String(size)).toBe(height);
    }
  });
}

it('preserves the 6.7 line box for empty, placeholder, password and multiline inputs', () => {
  const boxes = probe(read('./unity/probes-0.7.0/c07-TextField.uxml'), 'auto');
  for (const field of controls.fields) expect(boxes[field.name]!.height, field.name).toBe(field.h);
});

it('wraps a 186px line only when the vertical scrollbar reduces the available width', () => {
  const boxes = probe(read('./unity/6000.7.0f1/scroll-text.uxml'), 'auto');
  expect(boxes.wide).toMatchObject({ width: 200, height: 16 });
  expect(boxes.narrow).toMatchObject({ width: 176, height: 32 });
});

it('uses the measured button colors and reports the source of the runtime generator', () => {
  const doc = parse(read('./unity/6000.7.0f1/text.uxml'));
  const resolved = resolveStyles(doc, { states: { '#hover': ['hover'] } });
  const buttons = doc.root.children[0]!.children.filter(n => n.name.local === 'Button');
  expect(buttons.map(n => {
    const style = resolved.styles.get(n.id)!;
    return [style.get('background-color')?.value, style.get('border-left-color')?.value];
  })).toEqual([['#bcbcbc', '#959595'], ['#d1d1d1', '#808080']]);
  expect(resolved.styles.get(doc.root.id)!.get('-unity-text-generator')).toMatchObject({
    value: 'advanced', origin: { kind: 'builtin-theme', unityVersion: data.unity },
  });
});

for (const generator of ['advanced', 'standard'] as const) {
  it(generator + ' keeps Latin, blank and Windows fallback metrics separate', () => {
    const labels = data.scripts.flatMap(({ text }, i) => data.sizes.map(size =>
      '<ui:Label name="s' + i + '-' + size + '" text="' + text.replace(/\n/g, '&#10;') +
      '" style="font-size:' + size + 'px;"/>'));
    const boxes = probe('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:VisualElement class="column" ' +
      'style="align-items: flex-start;">' + labels.join('') + '</ui:VisualElement></ui:UXML>',
      generator, 'auto', 'Label { padding: 0; margin: 0; }');
    // Keep signed errors by size. A change in either direction requires a new comparison.
    const differences: Record<string, number[]> = {};
    data.scripts.forEach((row, i) => {
      const errors = data.sizes.map((size, j) => boxes['s' + i + '-' + size]!.height - row[generator][j]!);
      if (errors.some(Boolean)) differences[row.text] = errors;
    });
    expect(differences).toEqual(generator === 'advanced' ? {
      'A한文': [-1, 0, 0, 0, -1, -1, -1],
      '한글\n日本語': [-1, 0, 0, 0, -1, 0, -1],
    } : {
      'A한文': [-1, 0, 0, -1, -1, -1, -1],
      '한글\n日本語': [-1, 0, -1, -1, -2, -1, -3],
    });
  });
}
