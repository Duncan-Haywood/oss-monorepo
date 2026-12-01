import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE, noteText, parseLines, reconcile } from "./pencil.mjs";

test("sample: hand-worked totals", () => {
  const { lines, errors } = parseLines(SAMPLE.lines);
  assert.deepEqual(errors, []);
  assert.equal(lines.length, 5);
  const r = reconcile({ lines, retainage: SAMPLE.retainage });
  assert.deepEqual(r.errors, []);
  // Ours: 18,400 + 22,000 + 6,250 + 2,100 + 4,800 = 53,550.00
  assert.equal(r.oursCents, 5_355_000);
  // GC: 14,720 + 0 + 6,250 + 2,100 + 5,100 = 28,170.00
  assert.equal(r.gcCents, 2_817_000);
  assert.equal(r.changeCents, -2_538_000);
  // Retainage 10%: 5,355.00 and 2,817.00; net payment change -25,380 + 2,538 = -22,842.00
  assert.equal(r.oursRetCents, 535_500);
  assert.equal(r.gcRetCents, 281_700);
  assert.equal(r.netChangeCents, -2_284_200);
  assert.equal(r.changedCount, 3);
  const text = r.findings.map((f) => f.text).join("\n");
  assert.match(text, /Stored materials cut on item 4/);
  assert.match(text, /higher than yours on item 7 \(\$300\.00/);
  assert.match(text, /2 line\(s\) cut by \$25,680\.00 in all\. Cut work is not lost: \$3,680\.00 of work/);
  assert.match(text, /You disagree with 1 cut/);
});

test("blank, dash and same mean as billed", () => {
  const { lines } = parseLines("1, A, 1,000.00\n2, B, 500, -\n3, C, 250, same, 100");
  assert.deepEqual(lines.map((l) => [l.gcWorkCents, l.gcStoredCents]), [[100_000, 0], [50_000, 0], [25_000, 10_000]]);
  const r = reconcile({ lines });
  assert.equal(r.changedCount, 0);
  assert.match(r.findings[0].text, /left every line as billed/);
  assert.match(noteText(r, { gc: "Acme" }), /no lines were revised/);
});

test("tab-separated paste and a disagreement reason holding commas", () => {
  const { lines, errors } = parseLines("2\tDuct, level 1\t10000\t6000\tdisagree: inspected 3/14, photos sent");
  assert.deepEqual(errors, []);
  assert.equal(lines[0].description, "Duct, level 1");
  assert.equal(lines[0].reason, "inspected 3/14, photos sent");
  const r = reconcile({ lines, retainage: "5%" });
  assert.equal(r.netChangeCents, -400_000 + 20_000);
  assert.match(r.findings.map((f) => f.text).join(" "), /Item 2: cut by a quarter or more/);
  const note = noteText(r, { project: "Pine St", period: "April" });
  assert.match(note, /official pay application \(April\) for Pine St, revised/);
  assert.match(note, /- Item 2, Duct, level 1: work this period \$10,000\.00 to \$6,000\.00/);
  assert.match(note, /\$6,000\.00, \$5,700\.00 after retainage/);
  assert.match(note, /do not agree with these cuts[\s\S]*- Item 2: inspected 3\/14, photos sent/);
});

test("zero approved is called out; small cuts are not", () => {
  const { lines } = parseLines("1, Trim, 4,000, 0\n2, Paint, 10,000, 9,000");
  const r = reconcile({ lines });
  const text = r.findings.map((f) => f.text).join("\n");
  assert.match(text, /Item 1: the GC approved none of the \$4,000\.00/);
  assert.doesNotMatch(text, /Item 2:/);
  assert.match(noteText(r), /stays in each line's balance to finish/);
});

test("bad input is reported, not guessed", () => {
  const { lines, errors } = parseLines("1, A, abc, 100\n2, B\n3, C, 100, 0x10\n4, D, 1, 2, 3, 4, 5");
  assert.equal(lines.length, 0);
  assert.equal(errors.length, 4);
  assert.match(errors[0], /"abc" is not your figure/);
  assert.match(errors[2], /"0x10" is not the GC's work figure/);
  assert.deepEqual(reconcile({ lines: [], retainage: "120" }).errors, ['"120" is not a retainage rate.']);
});

test("disagree on an unchanged line is noted, not disputed", () => {
  const { lines } = parseLines("1, A, 100, 100, disagree");
  const r = reconcile({ lines });
  assert.match(r.findings.map((f) => f.text).join(" "), /nothing to dispute/);
  assert.doesNotMatch(noteText(r), /do not agree/);
});
