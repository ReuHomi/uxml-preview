// Claude review of #26 (2026-12-12). Expectations come from the Unity
// 6000.7.0f1 dump in tests/layout/unity/6000.7.0f1/image, not from this
// renderer. Do not edit the expectations to match the implementation.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { liveNodeCount, loadLayoutEngine, parse, render } from '../../src/index';
import type { RenderResult } from '../../src/index';
import { prepareSvg } from '../../src/svg';

const DIR = 'tests/layout/unity/6000.7.0f1/image/';
interface DumpElement { name: string; type: string; x: number; y: number; w: number; h: number }
const dump = JSON.parse(readFileSync(DIR + '00-images.json', 'utf8')) as {
  metadata: { unityVersion: string; panel: { width: number; height: number } };
  elements: DumpElement[];
};

beforeAll(loadLayoutEngine);
const results: RenderResult[] = [];
afterEach(() => {
  for (const r of results.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

it('lays out every Image of the probe at the coordinates Unity 6000.7.0f1 recorded', () => {
  expect(dump.metadata.unityVersion).toBe('6000.7.0f1');
  const svg = (name: string) => prepareSvg(readFileSync(DIR + name, 'utf8'));
  const doc = parse(readFileSync('tests/render/image-6000.7.0f1.uxml', 'utf8'), '');
  const r = render(doc, document.createElement('div'), {
    size: dump.metadata.panel,
    measureText: () => ({ width: 0, height: 0 }),
    resolveAsset: path => {
      if (path === 'icon.svg') return svg('icon.svg');
      if (path === 'alt.svg') return svg('alt.svg');
      // Texture2D import: the host supplies the texture size from the importer (raster.svg.meta).
      if (path === 'raster.svg') return { url: 'raster.png', width: 32, height: 16 };
      return null;
    },
  });
  results.push(r);
  const images = dump.elements.filter(e => e.type === 'Image');
  expect(images).toHaveLength(12);
  const byName = new Map(doc.root.children[0]!.children.map(n =>
    [n.attributes.find(a => a.name === 'name')?.value, n.id] as const));
  for (const e of images) {
    const box = r.boxes.get(byName.get(e.name)!)!;
    for (const [ours, unity, field] of [[box.left, e.x, 'x'], [box.top, e.y, 'y'],
      [box.width, e.w, 'width'], [box.height, e.h, 'height']] as const) {
      expect(Math.abs(ours - unity), `${e.name}.${field}: ${ours} vs ${unity}`).toBeLessThanOrEqual(0.5);
    }
  }
});
