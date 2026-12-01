// Run: node --test store/lib/images.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { sanitizeSvg, imageFor, safeSrc, AI_LABEL } from './images.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PIECES = join(HERE, '..', '..', 'apparel', 'pieces');
const readJSON = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Nothing executable or linking may survive, whatever the casing or encoding.
function assertInert(out, label) {
  const low = out.toLowerCase();
  for (const bad of ['<script', 'foreignobject', 'javascript', 'href', '<iframe', '<img', '<a', '<style',
    '<use', '<image', '<animate', '<set', '<text', 'data:', '<!', '<?', 'url(http', 'expression', 'vbscript']) {
    assert.ok(!low.includes(bad), `${label}: output contains ${bad}: ${out}`);
  }
  assert.ok(!/\son[a-z]*\s*=/i.test(out), `${label}: event handler survived: ${out}`);
  assert.ok(!/\sstyle\s*=/i.test(out), `${label}: style attribute survived: ${out}`);
  // Every tag is an allowed shape element.
  for (const m of out.matchAll(/<\/?([A-Za-z]+)/g)) {
    assert.ok(['svg', 'g', 'defs', 'clipPath', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'].includes(m[1]), `${label}: <${m[1]}>`);
  }
}

const MALICIOUS = {
  script: '<svg viewBox="0 0 10 10"><script>alert(1)</script><path d="M0 0"/></svg>',
  scriptUpper: '<svg><SCRIPT type="text/javascript">alert(1)</SCRIPT><rect x="1"/></svg>',
  scriptHidingTags: '<svg><script>"</script><svg onload=alert(1)>"</script><circle r="1"/></svg>',
  scriptCdata: '<svg><script><![CDATA[alert(1)]]></script></svg>',
  unclosedScript: '<svg><path d="M0 0"/><script>alert(1)',
  foreignObject: '<svg><foreignObject width="100" height="100"><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror=alert(1)></body></foreignObject><rect/></svg>',
  foreignObjectMixedCase: '<svg><FoReIgNoBjEcT><iframe src="javascript:alert(1)"></iframe></FoReIgNoBjEcT></svg>',
  onload: '<svg onload="alert(1)" viewBox="0 0 1 1"><path d="M0 0"/></svg>',
  onloadUnquoted: '<svg onload=alert(1)><g onclick=alert(1) ONMOUSEOVER="x()"><rect onfocus = \'y()\'/></g></svg>',
  onloadSlash: '<svg/onload=alert(1)><path/onclick=alert(2) d="M0 0"/></svg>',
  hrefLink: '<svg><a href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>',
  xlinkHref: '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="data:image/svg+xml;base64,PHN2Zy8+"/><path xlink:href="javascript:alert(1)" href="javascript:alert(2)" d="M0 0"/></svg>',
  image: '<svg><image href="https://evil.example/x.png" onerror="alert(1)"/></svg>',
  animateHref: '<svg><a><animate attributeName="href" values="javascript:alert(1)"/><set attributeName="onmouseover" to="alert(1)"/><rect/></a></svg>',
  javascriptInFill: '<svg><path fill="javascript:alert(1)" d="M0 0"/></svg>',
  entityEncodedJs: '<svg><path fill="&#106;avascript&#58;alert(1)" clip-path="url(&#x6a;avascript:alert(1))" d="M0 0"/></svg>',
  externalUrl: '<svg><path fill="url(https://evil.example/track.svg#x)" clip-path="url( http://e.x/#a )" d="M0 0"/></svg>',
  styleAttr: '<svg style="background:url(javascript:alert(1))"><path style="behavior:url(x.htc)" d="M0 0"/></svg>',
  styleElement: '<svg><style>@import url(https://evil.example/a.css); *{fill:url(javascript:alert(1))}</style><path d="M0 0"/></svg>',
  attrBreakout: '<svg><path d="M0 0&quot; onload=&quot;alert(1)" fill=\'x"><script>alert(1)</script>\'/></svg>',
  quotedGt: '<svg><path d="M0 0 > <script>alert(1)</script>"/></svg>',
  comment: '<svg><!-- <script>alert(1)</script> --><path d="M0 0"/><!--><img src=x onerror=alert(1)>--></svg>',
  doctypeEntity: '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "<script>alert(1)</script>">]><svg>&x;<path d="M0 0"/></svg>',
  textNodes: '<svg><text x="0" y="0">&lt;script&gt;alert(1)&lt;/script&gt;</text>hello<path d="M0 0"/></svg>',
  htmlOutsideSvg: '<img src=x onerror=alert(1)><path d="M0 0"/><svg><path d="M1 1"/></svg>',
  iframe: '<svg><iframe srcdoc="<script>alert(1)</script>"></iframe></svg>',
  mathml: '<svg><math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math></svg>',
  nullByte: '<svg><scr\u0000ipt>alert(1)</scr\u0000ipt><path on\u0000load="x" d="M0 0"/></svg>',
  xmlnsHtml: '<svg xmlns="http://www.w3.org/1999/xhtml"><path d="M0 0"/></svg>',
  badId: '<svg><clipPath id="a&quot; onclick=&quot;x"><rect/></clipPath><g clip-path="url(#a)"/></svg>',
  danglingQuote: '<svg><path d="M0 0/><script>alert(1)</script>',
  nestedForeign: '<svg><g><foreignObject><svg><path d="M0 0"/></svg><script>alert(1)</script></foreignObject></g></svg>',
};

for (const [name, input] of Object.entries(MALICIOUS)) {
  test(`sanitizer neutralises: ${name}`, () => {
    const out = sanitizeSvg(input);
    assertInert(out, name);
    assert.equal(sanitizeSvg(out), out, `${name}: not idempotent`);
  });
}

test('sanitizer keeps shapes and safe attributes', () => {
  assert.equal(sanitizeSvg('<svg onload="x" viewBox="0 0 10 10"><script>x</script><path d="M0 0 L5 5" stroke-width="2" onclick="y"/></svg>'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0 L5 5" stroke-width="2"/></svg>');
  assert.equal(sanitizeSvg(MALICIOUS.badId), '<svg xmlns="http://www.w3.org/2000/svg"><clipPath><rect/></clipPath><g clip-path="url(#a)"/></svg>');
  assert.match(sanitizeSvg('<svg><clipPath id="c1"><rect/></clipPath><g clip-path="url(#c1)"><circle cx="1" cy="1" r="1"/></g></svg>'), /id="c1".*clip-path="url\(#c1\)".*<circle cx="1" cy="1" r="1"\/>/);
  assert.equal(sanitizeSvg(MALICIOUS.htmlOutsideSvg), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1"/></svg>');
  assert.equal(sanitizeSvg(MALICIOUS.unclosedScript), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>');
});

test('sanitizer handles junk input', () => {
  for (const v of [null, undefined, 42, {}, '', 'plain text', '<', '<<<>>>', '</svg>', '<svg']) {
    const out = sanitizeSvg(v);
    assert.equal(typeof out, 'string');
    assertInert(out, String(v));
  }
});

test('every catalogue flat survives sanitising unchanged in shape', () => {
  const files = readdirSync(PIECES).filter((f) => f.endsWith('.json'));
  assert.ok(files.length > 10);
  const count = (s, re) => (s.match(re) || []).length;
  for (const f of files) {
    const p = readJSON(join(PIECES, f));
    for (const [side, svg] of Object.entries(p.flats || {})) {
      const out = sanitizeSvg(svg);
      assertInert(out, `${p.id} ${side}`);
      for (const tag of ['path', 'rect', 'circle', 'ellipse', 'g', 'clipPath']) {
        const re = new RegExp(`<${tag}[\\s/>]`, 'g');
        assert.equal(count(out, re), count(svg, re), `${p.id} ${side}: <${tag}> count`);
      }
      assert.equal(count(out, /\sd="/g), count(svg, /\sd="/g), `${p.id} ${side}: d attrs`);
      assert.ok(out.includes('viewBox='), `${p.id} ${side}: viewBox`);
    }
  }
});

const piece = readJSON(join(PIECES, 'DR-001.json'));

test('imageFor returns a labelled AI image when one is listed', () => {
  const images = { images: { 'DR-001': { product: { src: 'img/lookbook/DR-001-product.webp', alt: 'Slip dress on an invisible mannequin', model: 'amazon.nova-canvas-v1:0' } } } };
  const r = imageFor(piece, 'product', images);
  assert.deepEqual(r, { src: 'img/lookbook/DR-001-product.webp', alt: `${AI_LABEL}: Slip dress on an invisible mannequin`, ai: true, label: AI_LABEL, model: 'amazon.nova-canvas-v1:0' });
  // flat "<id>-<kind>" keys and bare strings work too; alt defaults to the name
  const remote = { images: { 'DR-001-model': 'https://cdn.example.com/lb/DR-001-model.png' } };
  assert.equal(imageFor(piece, 'model', remote).ai, false, 'a remote host not on the allowlist is refused');
  const r2 = imageFor(piece, 'model', remote, { hosts: ['cdn.example.com'] });
  assert.equal(r2.src, 'https://cdn.example.com/lb/DR-001-model.png');
  assert.equal(r2.alt, `${AI_LABEL}: ${piece.name}`);
  assert.equal(r2.ai, true);
});

test('imageFor falls back to the sanitised flat', () => {
  const empty = readJSON(join(HERE, '..', 'data', 'images.json'));
  assert.deepEqual(empty.images, {});
  const r = imageFor(piece, 'product', empty);
  assert.equal(r.ai, false);
  assert.equal(r.svg, sanitizeSvg(piece.flats.front));
  assert.ok(!('src' in r));
  assert.equal(imageFor(piece, 'back', null).svg, sanitizeSvg(piece.flats.back));
  const evil = { id: 'X', name: 'x', flats: { front: MALICIOUS.foreignObject } };
  assertInert(imageFor(evil, 'product', {}).svg, 'evil flat');
  assert.equal(imageFor(null, 'product', null).svg, '');
});

test('imageFor rejects unsafe image sources and falls back', () => {
  for (const src of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html,<script>',
    '//evil.example/x.png', 'http://evil.example/x.png', 'https://evil.example/x.png" onerror="alert(1)', 'x.svg', 'a.png\njavascript:', 'vbscript:x']) {
    assert.equal(safeSrc(src), null, src);
    const r = imageFor(piece, 'product', { images: { 'DR-001': { product: { src } } } });
    assert.equal(r.ai, false, src);
  }
  assert.equal(safeSrc('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  // prototype keys are not lookups
  assert.equal(imageFor({ ...piece, id: '__proto__' }, 'product', { images: {} }).ai, false);
  // a hostile model string is dropped, the image still shows with its label
  const r = imageFor(piece, 'product', { images: { 'DR-001': { product: { src: 'a.png', model: '<script>' } } } });
  assert.equal(r.ai, true);
  assert.ok(!('model' in r));
});

test('try-on images never reach a public page unless marked private', () => {
  const images = { images: { 'DR-001': { tryon: { src: 'img/private/DR-001-tryon.webp' } } } };
  const pub = imageFor(piece, 'tryon', images);
  assert.equal(pub.ai, false);
  assert.ok(!('src' in pub));
  assert.equal(imageFor(piece, 'tryon', images, { private: true }).src, 'img/private/DR-001-tryon.webp');
});

test('safeSrc allows https only on listed hosts', () => {
  assert.equal(safeSrc('https://cdn.example.com/a.png'), null);
  assert.equal(safeSrc('https://cdn.example.com/a.png', ['CDN.example.com']), 'https://cdn.example.com/a.png');
  assert.equal(safeSrc('https://other.example/a.png', ['cdn.example.com']), null);
});
