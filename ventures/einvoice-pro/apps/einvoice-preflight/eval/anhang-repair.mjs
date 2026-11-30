// The attachment repair (repair-attachments.mjs) on the free edition's attachment bench
// (ventures/einvoice-preflight/anhang-bench.mjs, the 16 files behind e-rechnung-anhang.html):
// which of the 12 attachment mistakes come back with no INV-073/INV-074 finding, which are left
// for a person, and whether the repair raised any finding the file did not have.
//
//   node eval/anhang-repair.mjs
//
// Run 2026-11-30: 7 of 12 mistakes repaired (image/jpg, application/PDF, a repeated name, a
// case-only name, no file name, no MIME code, no TypeCode 916); 5 left as written and said
// (a Word file, a ZIP, no document reference, broken base64, a Word file sent as a PDF); 0 new
// findings; the 4 correct files unchanged. The bench's "image/jpg" photo carries PDF bytes, so
// it is retyped application/pdf: the content decides, not the label.
import { variants } from "../../../../einvoice-preflight/anhang-bench.mjs";
import { repairCii } from "../repair-cii.mjs";

const att = (fs) => fs.filter((e) => ["INV-073", "INV-074"].includes(e.rule)).map((e) => e.rule + (e.severity === "warning" ? "w" : ""));
let fixed = 0;
let left = 0;
let added = 0;
for (const [label, xml] of variants()) {
  const r = repairCii(xml);
  const before = att(r.before);
  const after = att(r.remaining);
  const fresh = r.remaining.filter((e) => !r.before.some((b) => b.rule === e.rule && b.message === e.message) && !["INV-073", "INV-074"].includes(e.rule));
  added += fresh.length;
  if (before.length && !after.length) fixed += 1;
  else if (before.length) left += 1;
  console.log(`${label} | before ${before.join(",") || "-"} | after ${after.join(",") || "-"} | ${r.changes.map((c) => `${c.path} -> ${c.to}`).join("; ") || "unchanged"}${fresh.length ? ` | NEW ${fresh.map((e) => e.rule).join(",")}` : ""}`);
}
console.log(`\n${fixed} repaired, ${left} left for a person, ${added} new findings`);
