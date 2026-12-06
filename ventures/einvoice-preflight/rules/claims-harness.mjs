// Shared setup for the tests that check rule pages' claims against the official rules
// (rules.test.mjs and rules/claims-*.test.mjs). The claims tests are split across files so
// `node --test` runs them side by side: in one file they took 23 of its 25 s (2026-12-06), five times
// the next slowest test file in this venture.
import fs from "node:fs";
import { SOURCES, loadRules, official, officialChecks } from "./build.mjs";

export { SOURCES, official, officialChecks };
export const rules = loadRules();
export const byId = new Map(rules.map((r) => [r.id, r]));

// The corrected XML is checked against the official rules themselves, where the engine is
// installed (`npm i --no-save slimdom fontoxpath`; plain-schematron.test.mjs skips the same way).
export const { runPlain, plainAvailable } = await import("../plain-node.mjs");
export const engine = plainAvailable() ? false : "npm i --no-save slimdom fontoxpath (rules are in ../plain/)";

// examples/ubl-invoice.xml is an XRechnung invoice. The shipped example is complete since
// 2026-12-01 (it passes KoSIT's rules); these tests start from it as it was before, without the
// seller contact, the buyer's street and post code and the delivery, so it fails BR-DE-2 (no
// seller contact) and BR-DE-9 (no buyer post code).
export const example = fs.readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8")
  .replace(/\n      <cac:Contact>[\s\S]*?<\/cac:Contact>/, "")
  .replace("        <cbc:StreetName>Hafenstrasse 5</cbc:StreetName>\n", "")
  .replace("        <cbc:PostalZone>20457</cbc:PostalZone>\n", "")
  .replace("  <cac:Delivery><cbc:ActualDeliveryDate>2026-08-21</cbc:ActualDeliveryDate></cac:Delivery>\n\n", "");
export const fired = async (xml) => (await runPlain(xml)).findings.map((f) => f.rule);
export const part = (xml, tag) => xml.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`))[0];
