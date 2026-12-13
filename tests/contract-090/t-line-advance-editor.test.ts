// Unity 6000.7.0f1, PanelDump r4. Source: t-line-advance-jua-editor.json.
import { expect, it } from 'vitest';
import { textHeight } from '../../src/render/measure';
import editor from '../layout/unity/6000.7.0f1/t-line-advance-jua-editor.json';

it.each([
  ['adv-jua-file', 'Advanced', 45],
  ['std-jua-file', 'Standard', 46],
] as const)('%s matches t-line-advance-jua-editor.json', (name, generator, height) => {
  expect(editor.metadata).toMatchObject({
    theme: 'editor-on-panel', unityVersion: '6000.7.0f1', dumperVersion: '0.9.0-r4',
    panel: { width: 400, height: 300 },
  });
  const row = editor.elements.find(e => e.name === name)!;
  expect(row.faceInfo?.family).toBe('Jua');
  expect(row.style.unityTextGenerator).toBe(generator);
  expect(row.h).toBe(height);
  expect(textHeight(row.text!.split('\n').length, Number(row.style.fontSize), row.faceInfo!, 0, 0,
    generator === 'Advanced' ? 'advanced' : 'standard')).toBe(row.h);
});
