// Print every HTML file in a directory to PDF next to it, or a single file.
// usage: node tools/pdf.mjs <dir-or-file> [outdir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.execPath)('playwright');
import { readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, basename, dirname, resolve } from 'node:path';

const src = resolve(process.argv[2]);
const files = statSync(src).isDirectory()
  ? readdirSync(src).filter(f => f.endsWith('.html')).map(f => join(src, f))
  : [src];
const outDir = resolve(process.argv[3] || (statSync(src).isDirectory() ? join(src, '..', 'pdf') : dirname(src)));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const f of files) {
  await page.goto('file://' + f, { waitUntil: 'load' });
  const out = join(outDir, basename(f).replace(/\.html$/, '.pdf'));
  await page.pdf({ path: out, format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true });
  console.log('pdf', out);
}
await browser.close();
