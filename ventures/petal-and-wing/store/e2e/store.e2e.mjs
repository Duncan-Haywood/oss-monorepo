// End-to-end walk of the Petal & Wing store in a real browser (Playwright).
//
//   node --test store/e2e/store.e2e.mjs
//
// Serves store/ with a tiny static server on a random port, then walks the
// customer journey at desktop and phone width:
//   home -> shop (category filter) -> product (configure) -> add to cart
//   -> measure a few fields -> cart -> "Request your quote" download.
// Every page visited must log no console errors and no uncaught page errors.
// Playwright is resolved from the Node install (createRequire(process.execPath)),
// so there is no npm install in this tree. Skips cleanly when Playwright or
// its Chromium is missing, unless PW_E2E_REQUIRED=1 is set (set it in CI, so
// a runner without a browser fails instead of showing green).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname, sep } from 'node:path';

const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), '..'));

let playwright = null;
try {
  playwright = createRequire(process.execPath)('playwright');
} catch {
  try { playwright = createRequire(import.meta.url)('playwright'); } catch { playwright = null; }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Static server rooted at store/; refuses paths that escape the root. */
function serve(root) {
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = normalize(join(root, p));
      if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
      const s = await stat(file).catch(() => null);
      if (!s || !s.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch (err) {
      res.writeHead(500, { 'content-type': 'text/plain' }); res.end('server error');
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

let server; let base; let browser; let launchError = null;

before(async () => {
  server = await serve(ROOT);
  base = `http://127.0.0.1:${server.address().port}`;
  if (playwright) {
    try { browser = await playwright.chromium.launch(); } catch (err) { launchError = err; }
  }
});

after(async () => {
  await browser?.close();
  await new Promise((r) => server?.close(r) ?? r());
});

const VIEWPORTS = [
  { name: 'desktop', viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
];

/** Attach error collectors; returns the list every page visit appends to. */
function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${page.url()} :: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${page.url()} :: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`[requestfailed] ${r.url()} :: ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`[http ${r.status()}] ${r.url()}`); });
  return errors;
}

/** No horizontal page scroll (phone-width layout check). */
async function assertNoHScroll(page, label) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 1, `${label}: page scrolls sideways by ${over}px`);
}

async function assertDisclaimer(page, label) {
  const text = await page.locator('footer').innerText().catch(() => '');
  assert.match(text, /Not professional tailoring, legal or financial advice/i, `${label}: footer disclaimer missing`);
}

for (const vp of VIEWPORTS) {
  for (const scheme of ['light', 'dark']) {
    // Dark mode is only walked at phone width to keep the run short.
    if (scheme === 'dark' && vp.name !== 'phone') continue;
    test(`journey: ${vp.name} / ${scheme}`, { timeout: 120_000 }, async (t) => {
      const required = process.env.PW_E2E_REQUIRED === '1';
      if (!playwright) {
        if (required) assert.fail('PW_E2E_REQUIRED=1 but playwright is not installed');
        t.skip('playwright is not installed'); return;
      }
      if (!browser) {
        const why = `chromium could not launch: ${launchError && launchError.message}`;
        if (required) assert.fail(`PW_E2E_REQUIRED=1 but ${why}`);
        t.skip(why); return;
      }

      const context = await browser.newContext({
        viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch,
        deviceScaleFactor: vp.deviceScaleFactor || 1, colorScheme: scheme, acceptDownloads: true,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const errors = watchErrors(page);
      const checkpoint = (label) => assert.deepEqual(errors, [], `${label}: console/page errors`);

      try {
        // 1. Clothing home (the jewelry is index.html since 2026-12-02)
        await page.goto(`${base}/clothing.html`, { waitUntil: 'networkidle' });
        await assertDisclaimer(page, 'home');
        await assertNoHScroll(page, 'home');
        if (scheme === 'dark') {
          const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          const [r, g, b] = bg.match(/\d+/g).map(Number);
          assert.ok(r + g + b < 3 * 128, `dark mode: body background is light (${bg})`);
        }
        checkpoint('home');

        // 2. Shop via the hero CTA, then filter by a category chip
        await page.locator('[data-home-cta="hero_shop"]').click();
        await page.waitForURL(/shop\.html/);
        await page.waitForSelector('#shop-grid a.card');
        const before = await page.locator('#shop-grid a.card').count();
        assert.ok(before > 0, 'shop shows pieces');
        // prefer dresses (a garment that needs several body measurements for
        // step 5; the first chip is now accessories, whose belt needs only two),
        // else the first non-"All" chip with a non-zero count
        const chips = page.locator('#f-cat .chip[data-cat]:not([data-cat=""])');
        const nChips = await chips.count();
        assert.ok(nChips > 0, 'shop has category chips');
        let chosen = null;
        const dress = page.locator('#f-cat .chip[data-cat="dress"]');
        if (await dress.count()) {
          const dc = Number((await dress.locator('.chip__count').innerText()).trim());
          if (dc > 0 && dc < before) chosen = dress;
        }
        for (let i = 0; i < nChips && !chosen; i++) {
          const c = chips.nth(i);
          const count = Number((await c.locator('.chip__count').innerText()).trim());
          if (count > 0 && count < before) { chosen = c; break; }
        }
        chosen ??= chips.first();
        const cat = await chosen.getAttribute('data-cat');
        await chosen.click();
        await page.waitForFunction((c) => {
          const b = document.querySelector(`#f-cat .chip[data-cat="${c}"]`);
          return b && b.getAttribute('aria-pressed') === 'true';
        }, cat);
        const after = await page.locator('#shop-grid a.card').count();
        assert.ok(after > 0 && after <= before, `category filter "${cat}" narrows results (${before} -> ${after})`);
        assert.match(page.url(), new RegExp(`cat=${cat}`), 'filter is reflected in the URL');
        await assertNoHScroll(page, 'shop');
        await assertDisclaimer(page, 'shop');
        checkpoint('shop');

        // 3. Product: open the first filtered piece and configure it
        await page.locator('#shop-grid a.card').first().click();
        await page.waitForURL(/product\.html\?id=/);
        await page.waitForSelector('#pd-body:not([hidden])');
        const priceBefore = (await page.locator('#pd-price').innerText()).trim();
        assert.ok(priceBefore.length > 0, 'product shows a price');
        const note = await page.locator('#pd-price-note').innerText();
        assert.match(`${note} ${await page.locator('#pd-body').innerText()}`, /estimate/i, 'price says it is an estimate');
        // pick a non-default tailoring option, if the piece has one
        // (the options re-render on change, so target one input by name+value)
        const pick = async (scope) => {
          const target = await page.locator(`${scope} input[type="radio"]:not(:checked)`).first()
            .evaluate((el) => ({ name: el.name, value: el.value })).catch(() => null);
          if (!target) return null;
          const sel = `${scope} input[name="${target.name}"][value="${target.value}"]`;
          // inputs are visually hidden; click the visible label like a shopper would
          await page.locator(sel).locator('xpath=ancestor::label[1]').click();
          assert.ok(await page.locator(sel).isChecked(), `${scope}: ${target.name}=${target.value} stays selected`);
          return target;
        };
        await pick('#pd-options');
        await pick('#pd-colours');
        await page.locator('#pd-qty-plus').click();
        assert.equal(await page.locator('#pd-qty').inputValue(), '2', 'quantity steps to 2');
        await assertNoHScroll(page, 'product');
        checkpoint('product configure');

        // 4. Add to cart
        await page.locator('#pd-add').click();
        const stored = await page.evaluate(() => localStorage.getItem('pw.cart.v1'));
        assert.ok(stored && JSON.parse(stored), 'cart saved to localStorage');
        checkpoint('add to cart');

        // 5. Measure: start, fill the first few fields (mid-range), skip one
        await page.goto(`${base}/measure.html`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#measure-app [data-act="start"]');
        await page.locator('#measure-app [data-act="start"]').click();
        let saved = 0;
        for (let i = 0; i < 3; i++) {
          await page.waitForSelector('#ms-input');
          const hint = await page.locator('#ms-hint').innerText();
          const m = hint.match(/([\d.]+)\s*to\s*([\d.]+)/);
          const v = m ? Math.round((Number(m[1]) + Number(m[2])) / 2) : 80;
          const label = await page.locator('#ms-h').innerText();
          await page.locator('#ms-input').fill(String(v));
          await page.locator('[data-next]').click();
          // an out-of-range warning asks to confirm with a second click
          await page.waitForTimeout(50);
          if (await page.locator('#ms-h').count() && (await page.locator('#ms-h').innerText()) === label
              && await page.locator('[data-next]').count()) {
            await page.locator('[data-next]').click();
          }
          saved++;
        }
        await page.waitForSelector('[data-act="skip"]');
        await page.locator('[data-act="skip"]').click();
        const prof = await page.evaluate(() => JSON.parse(localStorage.getItem('pw.measure.v1') || 'null'));
        const values = prof && prof.values ? Object.values(prof.values).filter((x) => x != null) : [];
        assert.ok(values.length >= saved, `measurements saved (${values.length} of ${saved})`);
        await assertNoHScroll(page, 'measure');
        await assertDisclaimer(page, 'measure');
        checkpoint('measure');

        // 6. Cart: line present, partial measurement status
        await page.goto(`${base}/cart.html`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#cart-filled:not([hidden])');
        assert.equal(await page.locator('#cart-lines > li').count(), 1, 'one cart line');
        assert.match(await page.locator('#cart-summary').innerText(), /estimate|deposit/i, 'summary shows estimate and deposit');
        const measureText = await page.locator('#cart-measure').innerText();
        assert.match(measureText, /\d+ of \d+|Complete/i, 'cart shows measurement progress');
        await assertNoHScroll(page, 'cart');
        await assertDisclaimer(page, 'cart');
        checkpoint('cart');

        // 7. Request your quote: validation first, then a real download
        await page.locator('#cart-submit').click();
        assert.equal(await page.locator('#c-name-error').isHidden(), false, 'empty form shows a name error');
        await page.locator('#c-name').fill('Test Client');
        await page.locator('#c-email').fill('client@example.com');
        await page.locator('#c-terms').check();
        assert.match(await page.locator('#cart-submit').innerText(), /Request your quote/i, 'checkout is always a quote request (deposit only after the quote)');
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('#cart-submit').click(),
        ]);
        const name = download.suggestedFilename();
        assert.match(name, /\.json$/i, `order file is JSON (${name})`);
        const path = await download.path();
        const file = JSON.parse(readFileSync(path, 'utf8'));
        const order = file.order || file;
        assert.ok(order, 'order file has an order');
        const fileText = JSON.stringify(file);
        assert.match(fileText, /PW-/, 'order file carries the order number');
        await page.waitForSelector('#cart-done:not([hidden])');
        assert.match(await page.locator('#cart-done-number').innerText(), /^PW-/, 'confirmation shows the order number');
        assert.equal(await page.locator('#cart-done-file').innerText(), name, 'confirmation names the downloaded file');
        checkpoint('request quote');
      } finally {
        await context.close();
      }
    });
  }
}
