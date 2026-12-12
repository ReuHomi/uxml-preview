// Verify by default. Write generated copies only to a separate output directory.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const panels = JSON.parse(readFileSync(join(root, 'panel-fields.json'), 'utf8'));
function elements(key, width = 400) {
  const { metadata, elements } = panels[key];
  assert.equal(metadata.unityVersion, '6000.7.0f1');
  assert.equal(metadata.theme, 'runtime-panel');
  assert.deepEqual(metadata.panel, { width, height: width * 3 / 4 });
  return elements;
}
const find = (rows, name) => {
  const matches = rows.filter(e => e.name === name);
  assert.equal(matches.length, 1, name);
  return matches[0];
};
const matrix = [];
for (const font of ['auto', 'Inter', 'Inter-Regular', 'Pretendard-Regular']) {
  for (const request of ['auto', 'advanced', 'standard']) {
    const key = font + '-' + request;
    const rows = elements('font-' + key);
    const field = name => find(rows, name);
    const heights = {};
    for (const name of ['wrap', 'nl', 'mixed', 'jp', 'ko', 'input', 'button', 'hover']) {
      heights[name] = field(name).h;
    }
    matrix.push({
      font, request, generator: field('plain').style.unityTextGenerator,
      plain: field('plain').w, runs: field('runs').w, spaces: field('spaces').h,
      empty: field('empty').h, latin: field('size-14').h, ...heights,
      state: field('hover').pseudoStates, graphics: find(elements('settings-' + key), 'graphics').h,
    });
  }
}

const samples = elements('scripts');
const sizes = [...new Set(samples.map(e => Number(e.style.fontSize)))];
const scripts = [...new Set(samples.map(e => e.text))].map(text => {
  const heights = rows => sizes.map(size => {
    const match = rows.filter(e => e.text === text && Number(e.style.fontSize) === size);
    assert.equal(match.length, 1);
    return match[0].h;
  });
  return { text, advanced: heights(samples), standard: heights(elements('scripts-std')) };
});
const source = readFileSync(join(root, '..', 'text.uxml'), 'utf8');
const latin = [...source.matchAll(/name="(size-\d+)"/g)].map(([, name]) => {
  const dump = JSON.parse(readFileSync(join(root, 'pair-' + name + '.json')));
  const row = find(dump.elements, name);
  assert.equal(row.text, 'Abc');
  return { size: Number(row.style.fontSize), height: row.h };
});
const text = { unity: panels.scripts.metadata.unityVersion, matrix, sizes, scripts, latin };

// Verify the default matrix row against the independent runs.
for (const previous of elements('font-auto-auto')) {
  const name = previous.name;
  const pair = name.startsWith('size-') || name === 'hover' || name === 'button';
  const id = (pair ? 'pair-' : '') + name;
  const current = find(JSON.parse(readFileSync(join(root, id + '.json'))).elements, name);
  const key = 'w' in previous ? 'w' : 'h';
  assert.equal(current[key], previous[key], id);
  if (previous.style) assert.equal(current.style.unityTextGenerator, previous.style.unityTextGenerator);
  if (previous.pseudoStates) assert.equal(current.pseudoStates, previous.pseudoStates);
}

const rect = ({ name, path, x, y, w, h }) => ({ name, path, x, y, w, h });
const clamp = elements('g-clamp', 800);
const controls = {
  whitespace: elements('c-whitespace', 800).map(rect),
  clamp: ['cs-label', 'cs-te', 'cs-button', 'cs-wrap', 'cs-ellipsis', 'st-label', 'row-label', 'rh-label'].map(name => {
    const e = find(clamp, name);
    return { ...rect(e), type: e.type, style: { whiteSpace: e.style.whiteSpace } };
  }),
  absolute: rect(find(elements('c-edge', 800), 'abs-normal')),
  lines: elements('lines', 800).filter(e => e.name).map(rect),
  fields: elements('c07-TextField', 800).filter(e => e.name.startsWith('tf-')).map(rect),
};

for (const [file, data] of Object.entries({ text, controls })) {
  const name = file + '.json';
  const lines = Object.entries(data).map(([k, v]) => {
    const value = Array.isArray(v) && typeof v[0] === 'object'
      ? '[\n    ' + v.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]' : JSON.stringify(v);
    return '  "' + k + '": ' + value;
  });
  const json = '{\n' + lines.join(',\n') + '\n}\n';
  if (process.argv[2]) {
    assert.notEqual(resolve(process.argv[2]), resolve(root, '..'));
    mkdirSync(process.argv[2], { recursive: true });
    writeFileSync(join(process.argv[2], name), json);
  }
  const original = readFileSync(join(root, '..', name), 'utf8');
  assert.deepEqual(data, JSON.parse(original));
  assert.equal(json, original.replaceAll('\r\n', '\n'));
  console.log(name + ' matches');
}
