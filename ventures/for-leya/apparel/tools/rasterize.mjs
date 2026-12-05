// Rasterise an SVG file to a PNG of the given size on white (local fallback for lookbook.py).
// usage: node tools/rasterize.mjs in.svg out.png width height
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(process.execPath)('playwright');
const [src, out, w, h] = process.argv.slice(2);
const W = +w, H = +h;
const svg = readFileSync(src, 'utf8').replace('<svg', `<svg style="height:${Math.round(H * 0.92)}px;width:auto"`);
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: W, height: H } });
await pg.setContent(`<body style="margin:0;background:#fff;display:flex;align-items:center;justify-content:center;height:${H}px">${svg}</body>`);
await pg.screenshot({ path: out });
await b.close();
