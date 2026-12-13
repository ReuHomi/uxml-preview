// Captures the promo scene frame by frame and writes out/frames/f_00000.png ...
// Usage: npx vite build --config tools/promo-0.9.0/vite.config.mjs, then node tools/promo-0.9.0/record.mjs,
// then tools/promo-0.9.0/encode.sh (ffmpeg) writes docs/media/promo-0.9.0.gif.
// The fonts are Inter (SIL OFL) copied into public/fonts from the system; they are not committed.
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
// createRequire so a global install found through NODE_PATH works too.
const { chromium } = createRequire(import.meta.url)('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, 'out/site');
const frames = join(here, 'out/frames');
const FPS = 20;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.otf': 'font/otf', '.wasm': 'application/wasm' };
const server = createServer(async (req, res) => {
  try {
    const path = join(site, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(await readFile(path));
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;
await rm(frames, { recursive: true, force: true });
await mkdir(frames, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/`);
const info = await page.evaluate(() => window.ready);
console.log('warnings', JSON.stringify(info.warnings, null, 1));
const total = Math.round(info.duration * FPS);
const stage = await page.$('#stage');
for (let i = 0; i < total; i++) {
  await page.evaluate((t) => window.seek(t), i / FPS);
  await stage.screenshot({ path: join(frames, `f_${String(i).padStart(5, '0')}.png`) });
}
console.log('frames', total);
await browser.close();
server.close();
