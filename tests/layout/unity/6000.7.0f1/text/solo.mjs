import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('..', import.meta.url));
const dumps = join(root, 'text');
const seen = new Set();
const pairs = new Map();
let count = 0;
const src = readFileSync(join(root, 'text.uxml'), 'utf8').replaceAll('\r\n', '\n');
const rows = [...src.matchAll(/^    <ui:\w+ name="([^"]+)".*$/gm)];
let n = 0;
for (const [line, name] of rows) {
  function save(id, element) {
    const text = element.match(/text="([^"]*)"/)?.[1]?.replaceAll('&#10;', '\n');
    const paired = id.startsWith('pair-');
    if (!paired && text !== undefined) {
      assert(!seen.has(text), id + ' repeats a text string');
      seen.add(text);
    }
    count++;
    if (!process.argv[2]) {
      const { metadata, elements } = JSON.parse(readFileSync(join(dumps, id + '.json')));
      assert.equal(metadata.dumperVersion, '0.9.0-r4');
      assert.equal(metadata.unityVersion, '6000.7.0f1');
      assert.equal(metadata.theme, 'runtime-panel');
      assert.deepEqual(metadata.panel, { width: 400, height: 300 });
      const children = elements.filter(e => e.depth === 1);
      assert.equal(children.length, 1, id);
      const row = children[0];
      assert.equal(row.name, name);
      assert.equal(row.type, element.match(/<ui:(\w+)/)[1]);
      if (text !== undefined) assert.equal(row.text, text, id);
      if (name.startsWith('size-')) assert.equal(row.style.fontSize, name.slice(5));
      if (paired) pairs.set(name, row);
      else if (pairs.has(name)) {
        const original = pairs.get(name);
        assert.equal(row.h, original.h, id);
        assert.equal(row.pseudoStates, original.pseudoStates, id);
        // A different string can change the width. Report every difference.
        if (row.w !== original.w) console.log(id, row.text, original.w, '->', row.w);
      }
      return;
    }
    const dir = join(process.argv[2], id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, id + '.uxml'), src.slice(0, rows[0].index) + element + '\n' + src.slice(src.indexOf('  </ui:VisualElement>')));
    writeFileSync(join(dir, id + '.uss'), '.column {  } Label { padding: 0; margin: 0; }\n');
  }
  if (line.includes('text="Abc"')) {
    save('pair-' + name, line);
    save(name, line.replace('Abc', 'Ab' + 'abdefghijklmnopqrstuvwxy'[n++]));
  } else save(name, line);
}
assert.equal(count, 63);
console.log(count, process.argv[2] ? 'probes written' : 'probes checked');
