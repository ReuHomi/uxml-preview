// Set UXML_TEXT_CHROMIUM. Compare the panel coordinates in PanelDump r4 at scale 1.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { build } from 'vite';

const bundle = await build({
  configFile: false, logLevel: 'error',
  build: { write: false, lib: { entry: 'src/index.ts', name: 'preview', formats: ['iife'] } },
});
const output = Array.isArray(bundle) ? bundle[0].output : bundle.output;
const browser = await chromium.launch({ executablePath: process.env.UXML_TEXT_CHROMIUM });
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => console.error(error));
  await page.setContent('<base href="https://example.invalid/"><style>body{margin:0;background:white}</style><main></main>');
  await page.addScriptTag({ content: output.find(f => f.type === 'chunk' && f.isEntry).code });
  await page.evaluate(() => preview.loadLayoutEngine());
  const read = path => readFileSync('tests/layout/unity/' + path, 'utf8');
  let count = 0;
  for (const suffix of ['', '-color-first', '-two']) {
    const base = 'probes-0.9.0/box-shadow' + suffix;
    const dump = JSON.parse(read('6000.7.0f1/m2/box-shadow' + suffix + '.json'));
    const rects = await page.evaluate(([xml, uss]) => {
      window.view?.dispose();
      const doc = preview.parse(xml, uss);
      window.view = preview.render(doc, document.querySelector('main'),
        { theme: 'runtime', size: { width: 400, height: 300 } });
      return Object.fromEntries(doc.root.children[0].children.map(n => [
        n.attributes.find(a => a.name === 'name').value, window.view.elements.get(n.id).getBoundingClientRect().toJSON(),
      ]));
    }, [read(base + '.uxml'), read(base + '.uss')]);
    // Anchor the whole screenshot to the calibration box. Report the layout
    // difference separately. Do not adjust individual boxes or shadow offsets.
    const cal = dump.elements.find(e => e.name === 'cal-rows');
    const dx = cal.x - rects['cal-rows'].x, dy = cal.y - rects['cal-rows'].y;
    console.log(base, 'panel alignment in px', dx, dy);
    await page.evaluate(([x, y]) => {
      document.querySelector('main').style.translate = x + 'px ' + y + 'px';
    }, [dx, dy]);
    const png = PNG.sync.read(await page.screenshot());
    for (const { name, x, y, w, h, pixels } of dump.elements) {
      if (!pixels) continue;
      const rect = rects[name];
      assert.deepEqual([rect.x + dx, rect.y + dy, rect.width, rect.height], [x, y, w, h], name);
      const cx = x + w / 2, cy = y + h / 2;
      const points = { c: [cx, cy], 'in-l': [x+2, cy], 'in-r': [x+w-3, cy],
        'in-t': [cx, y+2], 'in-b': [cx, y+h-3], 'out-l': [x-3, cy],
        'out-r': [x+w+2, cy], 'out-t': [cx, y-3], 'out-b': [cx, y+h+2] };
      for (const [key, [u, v]] of Object.entries(points)) {
        const i = (Math.floor(v) * png.width + Math.floor(u)) * 4;
        const actual = [...png.data.subarray(i, i + 4)];
        const delta = Math.max(...actual.map((value, j) => Math.abs(value - pixels[key][j])));
        if (delta || name === 'bs-blur') console.log(name, key, u, v, actual, pixels[key], delta);
        assert.ok(delta <= (name === 'bs-blur' ? 20 : 0), name + ' ' + key);
        count++;
      }
    }
    await page.evaluate(() => { document.querySelector('main').style.translate = ''; });
  }
  console.log(browser.version(), count, 'samples passed');
} finally { await browser.close(); }
