import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE, escalate, parseLines, requestText } from "./escalation.mjs";

const run = (over = {}) => {
  const { lines, errors } = parseLines(over.lines ?? SAMPLE.lines);
  assert.deepEqual(errors, []);
  return escalate({ ...SAMPLE, ...over, lines });
};

test("sample: hand-worked adjustments", () => {
  const r = run();
  assert.deepEqual(r.errors, []);
  const by = Object.fromEntries(r.lines.map((l) => [l.description, l.amountCents]));
  // Rebar 300 -> 330 is +10%; 5% threshold, excess only: 5% of 84,000.00 = 4,200.00
  assert.equal(by.Rebar, 420_000);
  // Copper 410 -> 512.5 is +25%; excess 20%, capped at 15%: 15% of 46,500.00 = 6,975.00
  assert.equal(by["Copper wire"], 697_500);
  // Conduit 250 -> 260 is +4%: inside the threshold
  assert.equal(by.Conduit, 0);
  // Lumber 280 -> 238 is -15%; two-way, excess -10%: -980.00
  assert.equal(by.Lumber, -98_000);
  assert.equal(r.subtotalCents, 1_019_500);
  assert.equal(r.markupCents, 0);
  assert.equal(r.totalCents, 1_019_500);
  assert.equal(r.deadline, "2026-12-10");
  const text = r.findings.map((f) => f.text).join("\n");
  assert.match(text, /Copper wire: the index moved 25%, but the cap holds the adjustment to 15% of the line, \$6,975\.00/);
  assert.match(text, /Conduit: the 4% change is inside the 5% threshold/);
  assert.match(text, /Notice: 30 days from 2026-11-10 is 2026-12-10/);
  const note = requestText(r, SAMPLE);
  assert.match(note, /Re: Pine Street Medical Office, change order request, material price escalation \(Exhibit C/);
  assert.match(note, /a 5% threshold, with only the change beyond it adjusted, increases capped at 15% of each material's cost, decreases credited the same way/);
  assert.match(note, /- Copper wire: \$46,500\.00 in our bid; index 410 at bid, 512\.5 now \(\+25%\); adjustment \+15% \(capped\) = \$6,975\.00/);
  assert.match(note, /- Lumber: \$9,800\.00 in our bid; index 280 at bid, 238 now \(-15%\); adjustment -10% = -\$980\.00/);
  assert.doesNotMatch(note, /Conduit/);
  assert.match(note, /Total: \$10,195\.00/);
});

test("full mode pays the whole change once past the threshold; one-way ignores decreases", () => {
  const r = run({ mode: "full", twoWay: false, cap: "" });
  const by = Object.fromEntries(r.lines.map((l) => [l.description, l.amountCents]));
  assert.equal(by.Rebar, 840_000); // 10% of 84,000.00
  assert.equal(by["Copper wire"], 1_162_500); // 25% of 46,500.00, no cap
  assert.equal(by.Lumber, 0);
  assert.match(r.findings.map((f) => f.text).join(" "), /Lumber: the price fell 15%\. Under a one-way clause nothing is credited/);
});

test("markup only on a net increase; a net decrease is a deduct", () => {
  const up = run({ markup: "10", cap: "" });
  // excess: rebar 4,200 + copper 20% of 46,500 = 9,300 - lumber 980 = 12,520.00; markup 1,252.00
  assert.equal(up.subtotalCents, 1_252_000);
  assert.equal(up.markupCents, 125_200);
  assert.equal(up.totalCents, 1_377_200);
  const down = escalate({ lines: parseLines("Lumber, 10,000, 300, 240").lines, threshold: "5", twoWay: true, markup: "10" });
  assert.equal(down.totalCents, -150_000); // -20% less 5% = -15%
  assert.equal(down.markupCents, 0);
  assert.match(down.findings[0].text, /deduct change order/);
});

test("nothing past the threshold says so; bad input is reported", () => {
  const r = escalate({ lines: parseLines("Steel, 5,000, 100, 103").lines, threshold: "5" });
  assert.equal(r.totalCents, 0);
  assert.match(r.findings[0].text, /nothing to request/);
  assert.match(requestText(r, { gc: "Acme" }), /not requesting an adjustment/);
  const p = parseLines("Steel, 5,000, 0, 103\nCopper, x, 1, 2\nOnly, three, fields\nTab\t1000\t100\t110");
  assert.equal(p.errors.length, 3);
  assert.equal(p.lines.length, 1);
  assert.equal(p.lines[0].costCents, 100_000);
  assert.deepEqual(escalate({ lines: p.lines, threshold: "x" }).errors, ['"x" is not a threshold percent.']);
  assert.match(escalate({ lines: p.lines, noticeDays: "30", changeDate: "Nov 10" }).errors[0], /is not a date/);
});
