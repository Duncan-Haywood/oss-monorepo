// Which reason code (MDT-113) does France's life-cycle message accept with which status?
// Runs FNFE-MPE's own BR-FR-CDV rules (plain/cdar-fr.json, Schematron 1.4.0.04) on FNFE's
// example 213 message (fixtures/fr-fnfe/cdar/UC2_..._213_Rejetee.xml) with the status and the
// reason swapped: every one of the 51 codes in BR-FR-CDV-CL-09's list against each status
// that has its own reason list, plus a B2G refusal (sender GlobalID 9999 under scheme 0238,
// as the rule's test reads it). A pair is "accepted" when no BR-FR-CDV-CL-09 id fires.
//   NODE_PATH=<dir with slimdom and fontoxpath> node eval/cdar-reason-matrix.mjs [--json]
// Feeds facture-electronique-rejetee-refusee.html; facture-electronique-rejetee-refusee.test.mjs
// re-derives the same lists from the rule tests without running them.
import { readFileSync } from "node:fs";
import { runPlain } from "../plain-node.mjs";

const here = (p) => new URL(`../${p}`, import.meta.url);
const base = readFileSync(here("fixtures/fr-fnfe/cdar/UC2_F202500004_02-CDV-213_Rejetee.xml"), "utf8");
const rules = JSON.parse(readFileSync(here("plain/cdar-fr.json"), "utf8"));
const all = [];
const walk = (o) => {
  if (Array.isArray(o)) o.forEach(walk);
  else if (o && typeof o === "object") {
    if (o.id === "BR-FR-CDV-CL-09_MDT-113") all.push(...o.text.split(":").slice(-1)[0].match(/[A-Z][A-Z0-9_]{3,}/g));
    Object.values(o).forEach(walk);
  }
};
walk(rules.patterns);
const CODES = [...new Set(all)];

const STATUSES = ["200", "206", "207", "208", "210", "210-B2G", "213", "221", "501"];
const message = (status, reason) => {
  const code = status.replace("-B2G", "");
  let x = base
    .replace("<ram:ProcessConditionCode>213", `<ram:ProcessConditionCode>${code}`)
    .replace("<ram:ReasonCode>DOUBLON", `<ram:ReasonCode>${reason}`);
  if (status.endsWith("-B2G")) {
    x = x.replace("<ram:SenderTradeParty>", '<ram:SenderTradeParty>\n<ram:GlobalID schemeID="0238">9999</ram:GlobalID>');
  }
  return x;
};

const matrix = {};
let runs = 0;
for (const s of STATUSES) {
  matrix[s] = [];
  for (const c of CODES) {
    const r = await runPlain(message(s, c));
    runs++;
    if (r.status !== "ok") throw new Error(`${s} ${c}: ${r.status}`);
    const cl09 = r.findings.map((f) => f.rule).filter((id) => id.startsWith("BR-FR-CDV-CL-09"));
    if (!cl09.length) matrix[s].push(c);
  }
}
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ codes: CODES.length, runs, accepted: matrix }, null, 1));
} else {
  console.log(`${CODES.length} codes x ${STATUSES.length} statuses = ${runs} runs`);
  for (const [s, list] of Object.entries(matrix)) console.log(`${s}\t${list.length}\t${list.join(" ")}`);
}
