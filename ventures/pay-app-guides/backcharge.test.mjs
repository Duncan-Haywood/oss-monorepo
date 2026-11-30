import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE, letterText, parseItems, review } from "./backcharge.mjs";

test("parses amounts, descriptions and responses; backup is the default", () => {
  const p = parseItems("1,800.00, GC labor to reset frames, accept 600\n$450, cleanup\n2400\tpaint\tdispute: not ours\nabc, x\n300, dispute");
  assert.deepEqual(p.items, [
    { cents: 180_000, description: "GC labor to reset frames", response: "partial", acceptCents: 60_000, note: "" },
    { cents: 45_000, description: "cleanup", response: "backup", acceptCents: 0, note: "" },
    { cents: 240_000, description: "paint", response: "dispute", acceptCents: 0, note: "not ours" },
    { cents: 30_000, description: "no description given", response: "dispute", acceptCents: 0, note: "" },
  ]);
  assert.deepEqual(p.errors, ['Line 4: "abc" is not an amount.']);
});

test("a dispute reason keeps its own commas and semicolons", () => {
  const p = parseItems("2,400.00, patch wall, dispute: signed off 2026-02-20; damage came after, by the drywall sub");
  assert.equal(p.items[0].response, "dispute");
  assert.equal(p.items[0].description, "patch wall");
  assert.equal(p.items[0].note, "signed off 2026-02-20, damage came after, by the drywall sub");
});

test("accepting more than the charge, or a non-amount, is an error", () => {
  assert.match(parseItems("500, x, accept 600").errors[0], /accepting \$600\.00 of a \$500\.00 charge/);
  assert.match(parseItems("500, x, accept lots").errors[0], /not an amount to accept/);
  assert.equal(parseItems("500, x, accept 500").items[0].response, "accept");
});

test("the sample splits into accepted, disputed and waiting on backup, by hand", () => {
  const r = review({ ...SAMPLE, items: parseItems(SAMPLE.items).items });
  // 450 + 2,400 + 1,800 + 3,150 = 7,800 claimed; accepted 450 + 600 = 1,050;
  // disputed 2,400 + 1,200 = 3,600; backup 3,150.
  assert.equal(r.claimed, 780_000);
  assert.equal(r.accepted, 105_000);
  assert.equal(r.disputed, 360_000);
  assert.equal(r.pending, 315_000);
  assert.equal(r.accepted + r.disputed + r.pending, r.claimed);
  assert.equal(r.respondBy, "2026-03-22");
  assert.ok(r.findings.some((f) => f.level === "high" && /by 2026-03-22/.test(f.text)));
  assert.ok(r.findings.some((f) => /no written notice/.test(f.text)));
  assert.ok(r.findings.some((f) => /do not sign an unconditional waiver/.test(f.text)));
});

test("the respond-by date crosses months and years", () => {
  const items = parseItems("100, x").items;
  assert.equal(review({ items, received: "2026-12-28", respondDays: "7" }).respondBy, "2027-01-04");
  assert.equal(review({ items, received: "2028-02-25", respondDays: "5" }).respondBy, "2028-03-01");
  assert.equal(review({ items, received: "2026-02-25", respondDays: "" }).respondBy, "");
});

test("bad inputs are errors, not numbers", () => {
  assert.deepEqual(review({ items: [] }).errors, ["Enter at least one backcharge item: amount, what it is for, and your response."]);
  const items = parseItems("100, x").items;
  assert.equal(review({ items, received: "3/12/2026" }).errors.length, 1);
  assert.equal(review({ items, respondDays: "2.5" }).errors.length, 1);
  assert.equal(review({ items, respondDays: "0" }).errors.length, 1);
});

test("notice and cure findings follow the answers", () => {
  const items = parseItems("100, x, dispute").items;
  const texts = (o) => review({ items, ...o }).findings.map((f) => f.text).join(" ");
  assert.match(texts({ notice: "no" }), /no written notice/);
  assert.match(texts({ notice: "yes", cure: "no" }), /not given a chance to fix it/);
  assert.match(texts({ notice: "unknown" }), /Find out whether the GC gave written notice/);
  assert.doesNotMatch(texts({ notice: "yes", cure: "yes" }), /notice before|chance to fix/);
  // Everything decided: no ask for backup.
  assert.doesNotMatch(texts({ notice: "yes", cure: "yes" }), /Ask for the backup/);
});

test("the letter accepts, disputes and asks, and never concedes the disputed money", () => {
  const r = review({ ...SAMPLE, items: parseItems(SAMPLE.items).items });
  const l = letterText(r, SAMPLE);
  assert.match(l, /^Harbor Builders, we have reviewed your backcharge \(backcharge notice BC-07\) on Elm St clinic: 4 items totaling \$7,800\.00\./);
  assert.match(l, /We accept \$1,050\.00, as a deduction from our next payment:\n- final cleanup of level 2: \$450\.00\n- GC labor to reset door frames: \$600\.00 of the \$1,800\.00 charged/);
  assert.match(l, /We dispute \$3,600\.00:\n- patch and paint corridor wall damaged by others: \$2,400\.00\. Our work was complete and signed off on 2026-02-20, the damage came after\.\n- GC labor to reset door frames: the remaining \$1,200\.00/);
  assert.match(l, /please send the backup[^\n]*\n- crane time: \$3,150\.00/);
  assert.match(l, /no record of written notice/);
  assert.match(l, /do not deduct the \$6,750\.00 that is disputed or awaiting backup/);
  assert.match(l, /does not waive any of our rights/);
  assert.doesNotMatch(l, /unconditional/i);
});

test("an all-accepted backcharge reads as accepted, with no hold request", () => {
  const r = review({ items: parseItems("200, cleanup, accept").items, notice: "yes", cure: "yes", backup: "yes" });
  const l = letterText(r);
  assert.match(l, /^we have reviewed your backcharge: 1 item totaling \$200\.00\./);
  assert.doesNotMatch(l, /dispute|do not deduct/);
  assert.equal(letterText(review({ items: [] })), "");
});
