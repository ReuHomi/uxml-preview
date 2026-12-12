// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, expect, it } from 'vitest';
import { loadLayoutEngine } from '../../src/layout/yoga';
import { CASES, PANEL } from './cases';
import { compareGeometry } from './compare';
import { runCase } from './harness';
import { panelToGolden } from './panel-dump';
import type { PanelDumpFile } from './panel-dump';

const root = fileURLToPath(new URL('../layout/unity/', import.meta.url));
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
beforeAll(loadLayoutEngine);

function score(version: string, dumps: Record<string, PanelDumpFile>, theme: 'runtime' | 'runtime-6.3') {
  expect(Object.keys(dumps).sort()).toEqual(CASES.map(c => c.name).sort());
  let coordinates = 0, elements = 0, cases = 0;
  const differences: string[] = [];
  const failed = new Set<string>();
  let failedCases = 0;
  for (const c of CASES) {
    const dump = dumps[c.name]!;
    expect(dump.metadata, c.name).toMatchObject({ unityVersion: version, theme: 'runtime-panel', panel: PANEL });
    if (c.measuresText || c.measuresResources) continue;
    const unity = panelToGolden(dump);
    const ours = runCase(c, unity.panel, theme);
    const { compared, mismatches } = compareGeometry(ours.elements, unity.elements);
    coordinates += compared;
    elements += compared / 4;
    cases++;
    if (mismatches.length) failedCases++;
    for (const { element, field } of mismatches) {
      failed.add(c.name + '/' + element);
      differences.push([c.name, element, field].join('/'));
    }
  }
  const counts = {
    coordinates: [coordinates - differences.length, coordinates],
    elements: [elements - failed.size, elements],
    cases: [cases - failedCases, cases],
  };
  console.info(version, counts);
  return { counts, differences: differences.sort() };
}

it('reproduces the separate 6.3 runtime reference', () => {
  const version = '6000.3.25f1';
  const old = Object.fromEntries(CASES.map(c => [c.name, read(join(root, version, 'golden-panel', c.name + '.json'))]));
  expect(score(version, old, 'runtime-6.3').counts).toEqual({ coordinates: [1122, 1148], elements: [268, 287], cases: [38, 42] });
});

it('checks the 6.7 runtime panel independently', () => {
  const version = '6000.7.0f1';
  const geometry = read(join(root, version, 'runtime-geometry.json'));
  const current = score(version, geometry, 'runtime');
  expect(current.counts).toEqual({ coordinates: [1121, 1148], elements: [268, 287], cases: [38, 42] });
  // A new mismatch must not hide behind an improvement elsewhere.
  const before: string[] = read(join(root, version, 'runtime-differences.json'));
  expect(score(version, geometry, 'runtime-6.3')).toEqual({
    counts: { coordinates: [1056, 1148], elements: [223, 287], cases: [38, 42] },
    differences: before,
  });
  expect(current.differences).toEqual(before.filter(key =>
    !key.startsWith('settings/') || key.endsWith('/width') || key.endsWith('/x')));
});
