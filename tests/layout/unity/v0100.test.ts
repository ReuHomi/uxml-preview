/**
 * The 0.10.0 probes on Unity 6000.7.0f1 (#46, #47 and two imports of one file).
 * Probes: tests/layout/unity/probes-0.10.0. Dumps: tests/layout/unity/6000.7.0f1/v0100, 2027-01-02,
 * PanelDump 0.9.0-r4 and SvgImportDump, each panel probe alone in its own Unity process.
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../../src/index';
import type { ElementNode, UxmlDocument } from '../../../src/model/types';
import type { ComputedStyle } from '../../../src/style/resolve';
import { prepareSvg } from '../../../src/svg';

const PROBES = 'tests/layout/unity/probes-0.10.0/';
const DUMPS = 'tests/layout/unity/6000.7.0f1/v0100/';

interface Dumped { name: string; w: number; style: Record<string, string> }
function dump(probe: string): (name: string) => Dumped {
  const { metadata, elements } = JSON.parse(readFileSync(`${DUMPS}${probe}.json`, 'utf8')) as
    { metadata: { unityVersion: string }; elements: Dumped[] };
  expect(metadata.unityVersion).toBe('6000.7.0f1');
  return (name) => elements.find((e) => e.name === name)!;
}

const read = (path: string): string | null => existsSync(PROBES + path) ? readFileSync(PROBES + path, 'utf8') : null;
function preview(probe: string, withIds = false): { doc: UxmlDocument; of: (name: string) => ComputedStyle } {
  const doc = parse(read(`${probe}.uxml`)!, read(`${probe}.uss`) ?? '', {
    resolveImport: (url, from) => {
      // `from` is the id or the URL of the importing file; the probes import from their own folder.
      const id = posix.normalize(from === null ? url : posix.join(posix.dirname(from), url));
      const text = read(id) ?? read(posix.join(probe, url));
      return text === null ? null : withIds ? { text, id } : text;
    },
  });
  const { styles } = resolveStyles(doc, { theme: 'runtime' });
  const find = (node: ElementNode, name: string): ElementNode | undefined =>
    node.attributes.some((a) => a.name === 'name' && a.value === name) ? node
      : node.children.map((child) => find(child, name)).find((found) => found !== undefined);
  return { doc, of: (name) => styles.get(find(doc.root, name)!.id)! };
}

const camel = (property: string): string => property.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
/** A preview colour in the dump's `rgba(r,g,b,a)` with 0..1 channels. */
function dumpColor(value: string | undefined): string {
  if (value === undefined) return 'rgba(0,0,0,0)';
  const named: Record<string, number[]> = { red: [255, 0, 0] };
  const [r, g, b, a = 1] = named[value] ?? value.match(/[\d.]+/g)!.map(Number);
  const channel = (n: number): string => String(Math.round(n / 255 * 1000) / 1000);
  return `rgba(${channel(r!)},${channel(g!)},${channel(b!)},${a})`;
}

describe('var() fallbacks (#47)', () => {
  it.each([
    ['rgb', 'rgba(0.039,0.784,0.118,1)'],
    ['rgba', 'rgba(0.078,0.745,0.157,0.5)'],
    ['nested', 'rgba(1,0,0,1)'],
    ['nested-set', 'rgba(0,0.502,1,1)'],
    // No fallback: the declaration wins the cascade and then has no value. The earlier green does not return.
    ['none', 'rgba(0,0,0,0)'],
  ])('%s', (form, color) => {
    const probe = `var-fallback-${form}`;
    const unity = dump(probe);
    expect(unity('canary').w).toBe(33);
    expect(unity('test').style['backgroundColor']).toBe(color);
    expect(dumpColor(preview(probe).of('test').get('background-color')?.value)).toBe(color);
  });

  it('gradient', () => {
    const unity = dump('var-fallback-gradient');
    expect(unity('canary').w).toBe(33);
    expect(unity('test').style['backgroundImage']).toMatch(/^linear-gradient/);
    expect(unity('test').style['backgroundImage']).toBe(unity('plain').style['backgroundImage']);
    const { of } = preview('var-fallback-gradient');
    expect(of('test').get('background-image')?.value).toBe(of('plain').get('background-image')?.value);
  });

  it('empty: Unity refuses the sheet, and the preview says so where the value is written', () => {
    const unity = dump('var-fallback-empty');
    // No rule of the sheet arrived: not the last one, and not the one before the bad value.
    expect(unity('canary').w).toBe(800);
    expect(unity('plain').style['backgroundColor']).toBe('rgba(0,0,0,0)');
    const { doc, of } = preview('var-fallback-empty');
    const warnings = resolveStyles(doc).warnings.filter((w) =>
      w.subject?.kind === 'property' && w.subject.unityEffect?.kind === 'sheet-not-imported');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      reason: 'invalid-value', subject: { property: 'background-color', unityEffect: { versions: ['6000.7'] } },
    });
    const at = warnings[0]!.at as { in: string; span: { start: number; end: number } };
    expect(doc.sheets[0]!.source.slice(at.span.start, at.span.end)).toContain('var(--missing, )');
    // The rest of the sheet is still drawn, as for the other values that stop Unity (D4).
    expect(of('canary').get('width')?.value).toBe('33px');
  });
});

describe('shorthands split after the var() substitution (#47)', () => {
  const sides = (prefix: string, suffix = ''): string[] =>
    ['top', 'right', 'bottom', 'left'].map((side) => `${prefix}-${side}${suffix}`);
  const MARGIN = sides('margin');
  const FLEX = ['flex-grow', 'flex-shrink', 'flex-basis'];
  const cases: Array<[string, string[], Array<string | number>]> = [
    ['margin-var', MARGIN, [3, 5, 7, 9]],
    ['margin-two-var', MARGIN, [4, 16, 4, 16]],
    ['margin-one-var', MARGIN, [6, 6, 6, 6]],
    ['padding-var', sides('padding'), [2, 4, 6, 8]],
    ['bw-var', sides('border', '-width'), [1, 2, 3, 4]],
    ['br-var', ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((c) => `border-${c}-radius`), [5, 6, 7, 8]],
    ['bc-var', sides('border', '-color'), ['rgba(1,0,0,1)', 'rgba(0,1,0,1)', 'rgba(0,0,1,1)', 'rgba(1,1,0,1)']],
    ['flex-one-var', FLEX, [2, 1, 0]],
    ['flex-length-var', FLEX, [0, 1, 30]],
    ['flex-three-var', FLEX, [1, 0, 40]],
    ['late', MARGIN, [3, 5, 7, 21]],
    ['early', MARGIN, [3, 5, 7, 9]],
    ['mixed', MARGIN, [11, 13, 8, 13]],
    // The earlier margin: 12px does not return.
    ['missing', MARGIN, [0, 0, 0, 0]],
    ['missing-fallback', MARGIN, [14, 15, 14, 15]],
  ];
  const unity = dump('var-shorthand');
  const { of } = preview('var-shorthand');
  it.each(cases)('%s', (name, properties, values) => {
    const expected = values.map(String);
    expect(properties.map((p) => String(unity(name).style[camel(p)]))).toEqual(expected);
    expect(properties.map((p) => {
      const value = of(name).get(p)?.value ?? '0';
      return p.endsWith('color') ? dumpColor(value) : value.replace(/px$/, '');
    })).toEqual(expected);
  });
});

describe('two imports of one file in one scope', () => {
  // x sets 10px, mid sets 20px: the file counts where it is named last.
  const cases: Array<[string, number]> = [['t-same', 10], ['t-dot', 10], ['t-sheets', 10], ['t-style', 10], ['t-control', 20]];
  for (const withIds of [false, true]) {
    it.each(cases)(`%s is %i px${withIds ? ', with file ids' : ''}`, (name, width) => {
      expect(dump('dup-import')(name).w).toBe(width);
      expect(preview('dup-import', withIds).of(name).get('width')?.value).toBe(`${width}px`);
    });
  }
});

describe('SVG rendering hints (#46)', () => {
  interface Imported { file: string; messages: string[]; assets: string[]; asset: string }
  const { unityVersion, files } = JSON.parse(readFileSync(`${DUMPS}svg-import.json`, 'utf8')) as
    { unityVersion: string; files: Imported[] };
  const base = files.find((f) => f.file === '00-base.svg')!;
  const image = (file: string) => prepareSvg(readFileSync(`${PROBES}svg/${file}`, 'utf8'));

  it('the comparison can fail: another colour gives another asset', () => {
    expect(unityVersion).toBe('6000.7.0f1');
    expect(files.find((f) => f.file === '90-control-other-fill.svg')!.asset).not.toBe(base.asset);
  });

  const hints = files.map((f) => f.file).filter((file) => /^(10|11|20)-/.test(file));
  it('has every hint on a shape and on the root, and one invalid value', () => expect(hints).toHaveLength(11));
  it.each(hints)('%s: Unity imports the same asset without a message, and so does the preview', (file) => {
    const unity = files.find((f) => f.file === file)!;
    expect(unity.messages).toEqual([]);
    expect(unity.assets).toEqual(['VectorImage']);
    expect(unity.asset).toBe(base.asset);
    expect(image('00-base.svg').ok).toBe(true);
    expect(image(file)).toEqual(image('00-base.svg'));
  });
});
