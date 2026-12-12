/**
 * Sources: Unity 6000.7.0f1, PanelDump r4, m2/box-shadow.json,
 * m2/box-shadow-color-first.json and m2/box-shadow-two.json.
 * Written before the change.
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { loadLayoutEngine, parse, render } from '../../src/index';

beforeAll(async () => { await loadLayoutEngine(); });

const red = 'rgb(255, 0, 0)';
const cases = [
  ['offset', '6px 6px ' + red],
  ['blur', '6px 6px 4px ' + red],
  ['spread', '0px 0px 0px 6px ' + red],
  ['inset', 'inset 6px 6px ' + red],
  ['nocolor', '6px 6px black'],
  ['none', 'none'],
  ['color-first', '6px 6px ' + red],
  ['two', ''],
] as const;

it.each(cases)('matches the bs-%s probe', (name, expected) => {
  const file = 'tests/layout/unity/probes-0.9.0/box-shadow' +
    (name === 'color-first' || name === 'two' ? '-' + name : '');
  const doc = parse(readFileSync(file + '.uxml', 'utf8'), readFileSync(file + '.uss', 'utf8'));
  const result = render(doc, document.createElement('div'), {
    theme: 'runtime', size: { width: 400, height: 300 }, measureText: () => ({ width: 0, height: 0 }),
  });
  try {
    const target = doc.root.children[0]!.children.find(n =>
      n.attributes.some(a => a.name === 'name' && a.value === 'bs-' + name))!;
    const el = result.elements.get(target.id)!;
    expect(el.style.getPropertyValue('box-shadow')).toBe(expected);
    expect(result.boxes.get(target.id)).toMatchObject({ width: 80, height: 40 });
    expect(result.boxes.get(doc.root.children[1]!.id)?.width).toBe(33);
    const warnings = result.warnings.filter(w => w.subject?.kind === 'property' &&
      w.subject.property === 'box-shadow' && w.nodes?.includes(target.id));
    expect(warnings.map(w => w.reason)).toEqual(name === 'two' ? ['invalid-value'] : []);
    if (name === 'two') expect(warnings[0]!.message).toMatch(/one shadow/i);
  } finally { result.dispose(); }
});
