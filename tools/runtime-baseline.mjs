// node --experimental-strip-types tools/runtime-baseline.mjs <Unity version> <PanelDump directory>
// Preserve the panel inputs needed by panelToGolden. Omit unrelated style and text data.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, PANEL } from '../tests/golden/cases.ts';
import { panelToGolden } from '../tests/golden/panel-dump.ts';

const [version, dir] = process.argv.slice(2);
if (!version || !/^\d+\.\d+\.\d+[abfp]\d+$/.test(version) || !dir) {
  throw new Error('Supply the complete Unity version and the PanelDump directory.');
}
const cases = {};
for (const { name } of CASES) {
  const { metadata, elements } = JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'));
  const { unityVersion, theme, themeSource, panel, dumper } = metadata;
  if (dumper !== 'PanelDump' || unityVersion !== version || theme !== 'runtime-panel' || !themeSource ||
      panel.width !== PANEL.width || panel.height !== PANEL.height ||
      metadata.root.w !== panel.width || metadata.root.h !== panel.height) {
    throw new Error(`Check the Unity version, runtime theme and panel size for ${name}.`);
  }
  const dump = {
    metadata: { unityVersion, theme, themeSource, panel },
    elements: elements.filter(e => e.name !== '').map(({ name, x, y, w, h }) => ({ name, x, y, w, h })),
  };
  if (!dump.elements.length) throw new Error(`No named elements in ${name}`);
  panelToGolden(dump);
  cases[name] = dump;
}
const out = fileURLToPath(new URL('../tests/layout/unity/' + version + '/', import.meta.url));
mkdirSync(out, { recursive: true });
const lines = Object.entries(cases).map(([name, dump]) => '  ' + JSON.stringify(name) + ': ' + JSON.stringify(dump));
writeFileSync(join(out, 'runtime-geometry.json'), '{\n' + lines.join(',\n') + '\n}\n', { flag: 'wx' });
