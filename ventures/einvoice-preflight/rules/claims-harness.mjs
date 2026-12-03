// Shared by rules.test.mjs and the rules/claims-*.test.mjs files: the official-rules engine
// (plain-node.mjs) and the example invoice the claim tests start from. The claim tests were one
// 39 s file, the slowest in the suite by far; split in five, they run side by side
// (docs/history/einvoice-plain-absolute-contexts-perf-2026-12-03.md).
import fs from "node:fs";
import { loadRules } from "./build.mjs";

export const rules = loadRules();
// The corrected XML is checked against the official rules themselves, where the engine is
// installed (`npm i --no-save slimdom fontoxpath`; plain-schematron.test.mjs skips the same way).
// examples/ubl-invoice.xml is an XRechnung invoice that fails BR-DE-2 (no seller contact) and
// BR-DE-9 (no buyer post code); putting our snippets into it must silence those rules, and the
// BR-DE-18 Skonto lines must pass where the two usual mistakes fail.
export const { runPlain, plainAvailable } = await import("../plain-node.mjs");
export const engine = plainAvailable() ? false : "npm i --no-save slimdom fontoxpath (rules are in ../plain/)";
export const byId = new Map(rules.map((r) => [r.id, r]));
// The shipped example is complete since 2026-12-01 (it passes KoSIT's rules); these tests start from
// it as it was before, without the seller contact, the buyer's street and post code and the delivery.
export const example = fs.readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8")
  .replace(/\n      <cac:Contact>[\s\S]*?<\/cac:Contact>/, "")
  .replace("        <cbc:StreetName>Hafenstrasse 5</cbc:StreetName>\n", "")
  .replace("        <cbc:PostalZone>20457</cbc:PostalZone>\n", "")
  .replace("  <cac:Delivery><cbc:ActualDeliveryDate>2026-08-21</cbc:ActualDeliveryDate></cac:Delivery>\n\n", "");
export const fired = async (xml) => (await runPlain(xml)).findings.map((f) => f.rule);
export const part = (xml, tag) => xml.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`))[0];
