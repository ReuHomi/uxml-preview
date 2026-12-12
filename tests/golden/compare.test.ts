// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compareGeometry } from './compare';
import { panelToGolden } from './panel-dump';

const box = { x: 0, y: 3, width: 9, height: 1 };
const reference = { icon: box };

describe('geometry accuracy', () => {
  it('rejects null before rounding can turn it into zero', () => {
    const metadata = { unityVersion: '6000.7.0f1', theme: 'runtime-panel', themeSource: 'test', panel: { width: 400, height: 300 } };
    const elements = [{ name: 'icon', x: null as unknown as number, y: 0, w: 10, h: 20 }];
    expect(() => panelToGolden({ metadata, elements })).toThrow(/icon\.x/);
  });

  it('rejects a reference with no comparable coordinates', () => {
    expect(() => compareGeometry({}, {})).toThrow(/no coordinates/i);
    expect(() => compareGeometry({}, { 'unity-tracker': box })).toThrow(/no coordinates/i);
  });

  it('rejects a broken reference even for an absent scroller part', () => {
    expect(() => compareGeometry({}, { 'unity-tracker': { ...box, y: NaN } })).toThrow(/unity-tracker\.y/);
  });

  it('charges every coordinate for an absent box', () => {
    const stats = compareGeometry({}, reference);
    expect(stats.compared).toBe(4);
    expect(stats.mismatches.map(m => m.field)).toEqual(['x', 'y', 'width', 'height']);
  });

  it.each([undefined, NaN, Infinity, -Infinity, null, '0'])('rejects an invalid preview coordinate (%s)', x => {
    const stats = compareGeometry({ icon: { ...box, x: x as number } }, reference);
    expect(stats.mismatches.map(m => m.field)).toEqual(['x']);
  });

  it.each([NaN, null, '0', Infinity, undefined])('rejects an invalid measurement (%s)', x => {
    expect(() => compareGeometry(reference, { icon: { ...box, x: x as number } })).toThrow(/icon\.x/);
  });

  it('accepts both edges of the tolerance and rejects differences beyond them', () => {
    const actual = { icon: { x: -0.5, y: 3.5, width: 8.49, height: 1.51 } };
    expect(compareGeometry(actual, reference).mismatches.map(m => m.field)).toEqual(['width', 'height']);
  });

  it('skips only absent scroller parts and compares a part that the preview builds', () => {
    const expected = { 'unity-tracker#1': box, 'unity-tracker#2': box, 'unity-content-viewport': box };
    const stats = compareGeometry({ 'unity-tracker#2': { ...box, width: 4 } }, expected);
    expect(stats.compared).toBe(8);
    expect(stats.mismatches).toHaveLength(5);
  });
});
