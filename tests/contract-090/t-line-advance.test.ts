// Unity 6000.7.0f1, runtime PanelDump r4, t-line-advance.json.
// Written before the change. Pinned expectations: do not edit the expectations to match an implementation.
import { expect, it } from 'vitest';
import { runtimeFace, textHeight } from '../../src/render/measure';
import dump from '../layout/unity/6000.7.0f1/t-line-advance.json';
import jua from '../layout/unity/6000.7.0f1/t-line-advance-jua.json';

it.each(['adv-default', 'adv-arial-file', 'std-arial-file'])('%s uses the measured two-line height', name => {
  const row = dump.elements.find(e => e.name === name)!;
  expect(row.h).toBe(46);
  expect(row.style.unityTextGenerator).toBe(name.startsWith('std') ? 'Standard' : 'Advanced');
  if (name !== 'adv-default') expect(row.faceInfo?.family).toBe('Arial');
  const face = row.faceInfo ?? runtimeFace(row.text!);
  expect(textHeight(2, Number(row.style.fontSize), face, 0, 0,
    name.startsWith('std') ? 'standard' : 'advanced')).toBe(row.h);
});

it.each([['adv-jua-file', 45], ['std-jua-file', 46]] as const)('%s matches t-line-advance-jua.json', (name, height) => {
  const row = jua.elements.find(e => e.name === name)!;
  expect(row.h).toBe(height);
  expect(row.faceInfo?.family).toBe('Jua');
  expect(row.style.unityTextGenerator).toBe(name.startsWith('std') ? 'Standard' : 'Advanced');
  expect(textHeight(2, Number(row.style.fontSize), row.faceInfo!, 0, 0,
    name.startsWith('std') ? 'standard' : 'advanced')).toBe(row.h);
});
