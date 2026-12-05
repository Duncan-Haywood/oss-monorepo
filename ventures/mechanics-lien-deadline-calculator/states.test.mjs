import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { STATE_RULES, lienDeadlines, formatDate } from "./calc.mjs";
import { build, codes, slugOf, HUB, EXAMPLE, lienRuleText, fieldsOf } from "./states.mjs";

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
// Visible text of a generated page: drop <style>/<script> blocks (closing tags may carry
// whitespace or attributes, `</script >`), strip tags until none remain, then decode
// entities with `&amp;` last so `&amp;#39;` stays literal text rather than becoming `'`.
const strip = (html, re) => {
  let prev;
  do { prev = html; html = html.replace(re, " "); } while (html !== prev);
  return html;
};
const text = (html) =>
  strip(strip(html, /<(style|script)\b[\s\S]*?<\/\1\b[^>]*>/gi), /<[^>]*>/g)
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

test("every generated page, the hub and the sitemap are current (node states.mjs)", () => {
  for (const [name, body] of Object.entries(build())) {
    assert.ok(existsSync(new URL(`./${name}`, import.meta.url)), `${name} missing: run node states.mjs`);
    assert.equal(read(name), body, `${name} is stale: run node states.mjs`);
  }
});

test("one page per place the calculator covers, all linked from the hub and the sitemap", () => {
  const all = codes();
  assert.equal(all.length, Object.keys(STATE_RULES).length);
  const hub = read(HUB);
  const sitemap = read("sitemap.xml");
  for (const c of all) {
    assert.match(hub, new RegExp(`href="${slugOf(c)}"`), c);
    assert.match(sitemap, new RegExp(slugOf(c)), c);
  }
  assert.match(read("index.html"), new RegExp(`href="${HUB}"`));
});

test("each page states the lien date its worked example computes, from calc.mjs", () => {
  for (const c of codes()) {
    const page = text(read(slugOf(c)));
    const r = lienDeadlines({ state: c, ...EXAMPLE });
    assert.ok(page.includes(`is ${formatDate(r.lien.safeDate)}`), `${c}: example lien date ${formatDate(r.lien.safeDate)} not on the page`);
    assert.ok(page.includes(STATE_RULES[c].citation), `${c}: citation missing`);
  }
});

test("spot checks against the statute reading in calc.mjs", () => {
  const ky = text(read("kentucky-mechanics-lien-deadline.html"));
  assert.ok(ky.includes("within 6 months after your last day furnishing labor or materials"));
  assert.ok(ky.includes("Fri, Dec 11, 2026")); // 6 months from 2026-06-12 is Sat Dec 12, so Friday
  const tx = text(read("texas-mechanics-lien-deadline.html"));
  assert.ok(tx.includes("by the 15th day of the 4th month after the month of your last day"));
  assert.ok(tx.includes("Thu, Oct 15, 2026"));
  const ca = text(read("california-mechanics-lien-deadline.html"));
  assert.ok(ca.includes("30 days after the owner records a notice of completion, whichever comes first"));
  assert.equal(lienRuleText(STATE_RULES.NV.lien), "90 days after the later of completion of the work of improvement and your last day furnishing labor or materials, or 40 days after the owner records a notice of completion, whichever comes first");
});

test("the calculator on each page asks only for what that state's rule reads", () => {
  for (const c of codes()) {
    const html = read(slugOf(c));
    const f = fieldsOf(c);
    for (const [key, id] of [["projectType", "project-type"], ["tier", "tier"], ["completion", "completion-date"], ["noc", "noc-date"]]) {
      assert.equal(html.includes(`id="${id}"`), f[key], `${c}: #${id}`);
      if (f[key]) assert.match(html, new RegExp(`<label for="${id}">`), `${c}: label for #${id}`);
    }
    assert.match(html, new RegExp(`state: "${c}"`));
  }
  assert.ok(fieldsOf("TX").projectType && !fieldsOf("TX").completion);
  assert.ok(fieldsOf("WA").tier && fieldsOf("GA").tier && !fieldsOf("FL").tier);
  assert.ok(fieldsOf("CA").noc && fieldsOf("OR").completion && !fieldsOf("OR").noc);
});

test("every page carries the disclaimer, privacy line, usage counter and an honest PayApps line", () => {
  for (const name of [HUB, ...codes().map(slugOf)]) {
    const html = read(name);
    assert.match(html, /No warranty/, name);
    assert.match(html, /not legal, tax, or financial advice/, name);
    assert.match(html, /Lien rights are lost by missing a deadline/, name);
    assert.match(html, /Everything runs in your browser/, name);
    assert.match(html, /record\("state_(page_[a-z]{2}|hub)_viewed"\)/, name);
    assert.match(html, /open now and free on one job, no card; lien waivers and the other paid modules are not on sale yet/, name);
    assert.match(html, /<link rel="canonical" href="\.\//, name);
    const title = /<title>([^<]+)<\/title>/.exec(html)[1];
    assert.ok(title.length <= 70, `${name}: title ${title.length} chars`);
    const desc = /<meta name="description" content="([^"]+)"/.exec(html)[1];
    assert.ok(desc.length <= 160, `${name}: description ${desc.length} chars`);
  }
});

test("the FAQPage JSON-LD matches each page's visible answers", () => {
  for (const c of codes()) {
    const html = read(slugOf(c));
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const faq = blocks.find((b) => b["@type"] === "FAQPage");
    assert.ok(faq, c);
    const visible = text(html);
    for (const qa of faq.mainEntity) {
      assert.ok(visible.includes(qa.name), `${c}: ${qa.name}`);
      assert.ok(visible.includes(qa.acceptedAnswer.text), `${c}: answer to ${qa.name}`);
    }
  }
});

test("the hub says which notice rule is which where a state has more than one", () => {
  const rowOf = (name) => text(read(HUB).split("<tr>").find((r) => r.includes(`>${name}</a>`)));
  assert.match(rowOf("Kentucky"), /within 120 days after your last day furnishing labor or materials \(commercial\); within 75 days after your last day furnishing labor or materials \(residential\)/);
  assert.match(rowOf("Texas"), /3rd month after each month of unpaid work \(commercial\); by the 15th day of the 2nd month after each month of unpaid work \(residential\)/);
  // Georgia's 30-day notice is owed only below the first tier; the hub must not read as if every sub owes it.
  assert.match(rowOf("Georgia"), /not required \(hired by the general contractor\); within 30 days after your first day furnishing labor or materials \(hired by a subcontractor, or supplying one\)/);
  for (const c of codes()) {
    const row = rowOf(STATE_RULES[c].name);
    assert.doesNotMatch(row, /materials; within/, `${c}: a notice rule without its label`);
  }
});

test("text() drops script blocks with loose closing tags and decodes &amp; once", () => {
  assert.equal(text('a<script>x</script >b<style>y</style\n>c').replace(/\s/g, ""), "abc");
  assert.equal(text("<<b>i>x").includes("<"), false);
  assert.equal(text("Tom&amp;#39;s &amp; Jo&#39;s"), "Tom&#39;s & Jo's");
});
