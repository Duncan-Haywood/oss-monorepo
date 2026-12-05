// The hub's "Do lien waivers need to be notarized?" section names the states whose statutory
// waiver forms carry a notary block. This checks that list against the forms PayApps prints
// (ventures/payapps/packages/lien-waivers), so the page cannot drift from the statute text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HUB, STATES, packagePresent, statutoryForms } from "./state-forms.mjs";

const hub = readFileSync(new URL(`./${HUB}`, import.meta.url), "utf8");
const listed = () => hub.match(/<section class="card" id="notary" data-notary-states="([A-Z ]+)">/)?.[1].split(" ") ?? [];
const pkgTest = packagePresent() ? test : test.skip;

pkgTest("the notary section names exactly the states whose statutory waiver forms carry a notary block", async () => {
  const pkg = await import("../payapps/packages/lien-waivers/src/index.ts");
  const withNotary = STATES.filter(([code]) =>
    statutoryForms(pkg, code).forms.some(({ form }) => /notar|sworn/i.test(JSON.stringify(form.body))),
  ).map(([code]) => code).sort();
  assert.deepEqual(listed().sort(), withNotary);
});

test("the notary section covers every hub state once, and the FAQ answers the question", () => {
  const start = hub.indexOf('id="notary"');
  const section = hub.slice(start, hub.indexOf("</section>", start));
  const names = STATES.map(([, name]) => name);
  for (const name of names) assert.ok(section.includes(name), `${name} missing from the notary section`);
  assert.equal(listed().length, 2);
  assert.match(section, /not legal advice/);
  assert.match(hub, /"name": "Do lien waivers need to be notarized\?"/);
  assert.match(hub, /<h3>Do lien waivers need to be notarized\?<\/h3>/);
});
