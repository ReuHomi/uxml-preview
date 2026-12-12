// Run with UXML_TEXT_CHROMIUM set to a Chromium executable. No fonts needed.
// Browser regression check only. It does not replace Unity panel measurements.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { build } from 'vite';

const executablePath = process.env.UXML_TEXT_CHROMIUM;
assert(executablePath, 'Set UXML_TEXT_CHROMIUM to a Chromium executable.');

async function bundle(name, entry) {
  const result = await build({
    configFile: false, logLevel: 'error',
    build: { write: false, lib: { entry: resolve(entry), name, formats: ['iife'] } },
  });
  const output = Array.isArray(result) ? result[0].output : result.output;
  return output.find(file => file.type === 'chunk' && file.isEntry).code;
}

const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ viewport: { width: 128, height: 96 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => console.error(error));
  await page.setContent('<base href="https://example.invalid/"><style>body{margin:0;background:black}</style><main></main>');
  await page.addScriptTag({ content: await bundle('preview', 'src/index.ts') });
  await page.addScriptTag({ content: await bundle('svg', 'src/svg.ts') });
  await page.evaluate(async () => {
    await preview.loadLayoutEngine();
    // A transparent hole distinguishes a clipped image from a stretched one.
    window.icon = svg.prepareSvg('<svg width="32" height="16" viewBox="0 0 32 16">' +
      '<path fill-rule="evenodd" fill="white" d="M0 0H32V16H0ZM10 4H22V12H10Z"/></svg>');
    for (const url of [icon.url, icon.stretchUrl]) {
      const image = new Image();
      image.src = url;
      await image.decode();
    }
  });
  const red = 'ff0000', blue = '0000ff';
  for (const [mode, corner, side] of [
    ['ScaleToFit', blue, red], ['ScaleAndCrop', red, blue], ['StretchToFill', red, red],
  ]) {
    const warnings = await page.evaluate(async mode => {
      window.current?.dispose();
      const doc = preview.parse('<ui:UXML xmlns:ui="UnityEngine.UIElements">' +
        '<ui:Image source="icon.svg" tint-color="#ff0000" scale-mode="' + mode +
        '" style="width:64px;height:64px;background-color:blue;"/>' +
        '<ui:VisualElement style="width:32px;height:16px;background-image:resource(icon);' +
        '-unity-background-image-tint-color:#00ff00;"/></ui:UXML>');
      window.current = preview.render(doc, document.querySelector('main'), {
        size: { width: 128, height: 96 }, resolveAsset: () => icon,
      });
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      return current.warnings;
    }, mode);
    assert.deepEqual(warnings, [], mode);
    const png = PNG.sync.read(await page.screenshot());
    function rgb(x, y) {
      const i = (y * png.width + x) * 4;
      return png.data.subarray(i, i + 3).toString('hex');
    }
    assert.deepEqual([rgb(1, 1), rgb(13, 32), rgb(32, 32), rgb(2, 67), rgb(16, 72)],
      [corner, side, blue, '00ff00', '000000'], mode);
    console.log(mode + ': 5 pixel checks passed');
  }
} finally {
  await browser.close();
}
