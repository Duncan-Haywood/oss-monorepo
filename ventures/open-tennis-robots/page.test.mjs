import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const page = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

test("index page carries the disclaimer, privacy line, and sponsor link", () => {
  const html = page("index.html");
  assert.match(html, /No warranty/);
  assert.match(html, /not engineering or safety advice/i);
  assert.match(html, /Everything runs in your browser/);
  assert.match(html, /Nothing you type is uploaded/);
  assert.match(html, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(html, /Not affiliated with any ball machine maker/);
  assert.match(html, /no robot has been built yet/i);
});

test("JSON-LD parses and the FAQ matches the visible questions", () => {
  const html = page("index.html");
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  assert.equal(blocks[0]["@type"], "SoftwareApplication");
  assert.equal(blocks[0].offers.price, "0");
  assert.equal(blocks[1]["@type"], "FAQPage");
  assert.ok(blocks[1].mainEntity.length >= 6);
  for (const q of blocks[1].mainEntity) assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
});

test("SEO basics", () => {
  const html = page("index.html");
  assert.match(html, /<title>Tennis Robots/);
  assert.doesNotMatch(html, /<title>Open /);
  assert.match(html, /<meta name="description" content="[^"]{80,}/);
  assert.match(html, /<link rel="canonical" href="\.\/index\.html">/);
  assert.match(html, /<meta property="og:title"/);
  assert.match(html, /<html lang="en">/);
  assert.equal((html.match(/<h1>/g) || []).length, 1);
});

test("the study table is filled in, not a placeholder", () => {
  const html = page("index.html");
  assert.doesNotMatch(html, /STUDY_ROWS/);
  assert.doesNotMatch(page("README.md"), /STUDY_TABLE/);
  assert.ok((html.match(/<td class="n">\d+%<\/td>/g) || []).length >= 12);
});

test("every input is labelled and nothing is sent anywhere", () => {
  const html = page("index.html");
  const inputs = [...html.matchAll(/<(input|select|textarea)\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(inputs.length >= 8);
  for (const tag of inputs) {
    const id = tag.match(/\sid="([^"]+)"/)?.[1];
    assert.ok(/aria-label=/.test(tag) || (id && html.includes(`for="${id}"`)), `unlabelled: ${tag}`);
  }
  for (const f of ["index.html", "sim.mjs", "usage.mjs", "drill.mjs"]) {
    assert.doesNotMatch(page(f), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts/, f);
  }
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/);
});

test("module script imports only local files and parses", () => {
  const html = page("index.html");
  assert.deepEqual([...html.matchAll(/from "([^"]+)"/g)].map((m) => m[1]).sort(), ["./drill.mjs", "./sim.mjs", "./usage.mjs"]);
  const src = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new Function(src.replace(/^\s*import .*$/gm, "")));
});

// One-hop sibling link (platform/pages/siblings.mjs): the related-tool strip
// rotates and may never pair these two racquet-sport pages.
test("index links one hop to the pickleball-facility-pro-forma sibling", () => {
  assert.match(page("index.html"), /href="\.\.\/pickleball-facility-pro-forma\/"/);
});

test("the manufacturing package the page offers is committed next to it", () => {
  const html = page("index.html");
  // Absolute: the apex mirror serves only pages and scripts, and a relative link to a
  // zip makes it drop this tool and every sibling that links here.
  assert.match(html, /href="https:\/\/github\.com\/duncan-haywood\/oss-monorepo\/raw\/main\/ventures\/open-tennis-robots\/manufacturing\/collector-package\.zip"/);
  assert.ok(existsSync(new URL("./manufacturing/collector-package.zip", import.meta.url)));
  assert.ok(existsSync(new URL("./manufacturing/collector/bom.csv", import.meta.url)));
});

// One-hop sibling link (platform/pages/siblings.mjs): the related-tool strip
// rotates and may never pair the open-hardware robot pages.
test("index links one hop to the open-robot-mower sibling", () => {
  assert.match(page("index.html"), /href="\.\.\/open-robot-mower\/"/);
});

test("index links one hop to the open-floor-robots sibling", () => {
  assert.match(page("index.html"), /href="\.\.\/open-floor-robots\/"/);
});

// Quality round 124 (portfolio/quality/audits/2026-11-30-open-tennis-robots.json)
// caught surfaces that still said anyone may sell builds "with no royalty and no
// permission needed". On 2026-12-02 the design was closed (all rights reserved):
// no surface may still invite building or selling, or call it open source.
test("every surface matches the all-rights-reserved notice", () => {
  assert.match(page("LICENSE"), /All rights reserved/);
  assert.match(page("LICENSE"), /No right to use, copy, modify/);
  assert.match(page("pyproject.toml"), /license = \{text = "LicenseRef-AllRightsReserved"\}/);
  for (const name of ["index.html", "README.md", "llms.txt", "sell/README.md", "VENTURE.yaml", "pyproject.toml"]) {
    const text = page(name).split("\n").filter((l) => !l.startsWith("#") || name !== "VENTURE.yaml").join("\n");
    assert.doesNotMatch(text, /open[- ]source|FSL|Competing Use|\bMIT\b|turns MIT|free to build|no royalty|no permission needed|fork it|build your own .* from these/i, name);
    assert.doesNotMatch(text, /Open Tennis Robots/, name);
  }
  for (const name of ["index.html", "README.md", "llms.txt", "sell/README.md"]) {
    assert.match(page(name), /all rights reserved/i, name);
    assert.match(page(name), /written licence/, name);
  }
});

test("the page offers the two closed-design routes through the portfolio's contact address", () => {
  const html = page("index.html");
  assert.match(html, /href="mailto:hello@marisstella\.app\?subject=Licence%3A%20Tennis%20Robots"/);
  assert.match(html, /href="mailto:hello@marisstella\.app\?subject=Early%20access%3A%20Tennis%20Robots"/);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  assert.equal(blocks[0].name, "Tennis Robots");
  assert.equal(blocks[0].license, "https://github.com/duncan-haywood/oss-monorepo/blob/main/ventures/open-tennis-robots/LICENSE");
  assert.match(blocks[0].offers.description, /browser/);
  const faq = Object.fromEntries(blocks[1].mainEntity.map((q) => [q.name, q.acceptedAnswer.text]));
  assert.match(faq["Can I build my own tennis ball machine?"], /^Not from this design without a licence/);
  assert.match(faq["Can I sell tennis robots built from these designs?"], /^Only with a written licence/);
  assert.match(html, /not yet built and tested/);
});
