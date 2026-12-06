// Render the flats of the given piece ids to out/flatcheck/<id>.png for a visual check.
// usage: node tools/flatcheck.mjs DR-002 DR-003 ...
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(process.execPath)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'out', 'flatcheck'); mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 440 }, deviceScaleFactor: 1 });
for (const id of process.argv.slice(2)) {
  const p = JSON.parse(readFileSync(join(root, 'pieces', id + '.json'), 'utf8'));
  const figs = ['front', 'back', 'detail'].filter(k => p.flats[k]).map(k =>
    `<figure style="margin:0;width:300px;text-align:center">${p.flats[k].replace('<svg', '<svg width="300" height="400"')}<figcaption>${k}</figcaption></figure>`).join('');
  await page.setContent(`<body style="margin:8px;font:12px sans-serif;background:#fff;display:flex;gap:10px">${figs}</body>`);
  await page.screenshot({ path: join(out, id + '.png') });
  console.log('flatcheck', join(out, id + '.png'));
}
await browser.close();
