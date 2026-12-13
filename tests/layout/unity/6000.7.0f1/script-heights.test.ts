import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import table from './script-heights-r4.json';

const folder = join(process.cwd(), 'tests/layout/unity/6000.7.0f1/script-heights');
const files = readdirSync(folder).filter(f => f.endsWith('.json')).sort();
const read = (file: string) => readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n');

it('rebuilds script-heights-r4.json from the 238 isolated PanelDump files', () => {
  const { dumperVersion, unityVersion, theme, panel, generators } = table.metadata;
  expect(files).toHaveLength(238);
  const samples = files.map(file => {
    const { metadata, elements } = JSON.parse(read(file));
    expect(metadata, file).toMatchObject({ dumperVersion, unityVersion, theme, panel });
    expect(elements, file).toHaveLength(2);
    const label = elements[1];
    const [, column, index, size] = /^(advanced|standard)-(\d+)-(\d+)\.json$/.exec(file)!;
    expect(label.name + '.json').toBe(file);
    expect(label.style.unityTextGenerator, file).toBe(generators[column as keyof typeof generators]);
    expect(Number(label.style.fontSize), file).toBe(Number(size));
    return { index: Number(index), size: Number(size), column, text: String(label.text), h: Number(label.h) };
  });
  const sizes = [...new Set(samples.map(s => s.size))].sort((a, b) => a - b);
  const scripts = Array.from({ length: 17 }, (_, index) => {
    const rows = samples.filter(s => s.index === index);
    const text = rows[0]!.text;
    const heights = (column: string) => sizes.map(size => {
      const matches = rows.filter(s => s.column === column && s.size === size);
      expect(matches).toHaveLength(1);
      expect(matches[0]!.text).toBe(text);
      return matches[0]!.h;
    });
    return { text, advanced: heights('advanced'), standard: heights('standard') };
  });
  expect({ sizes, scripts }).toEqual({ sizes: table.sizes, scripts: table.scripts });
});

it('detects changes to source fields outside the height table', () => {
  const hash = createHash('sha256');
  for (const file of files) hash.update(read(file));
  expect(hash.digest('hex')).toBe(table.metadata.sourceSha256);
});
