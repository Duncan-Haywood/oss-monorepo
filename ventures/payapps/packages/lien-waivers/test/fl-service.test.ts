import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  FL_MAIL_ON_MAILING,
  FL_RETURN_REASON_LABELS,
  FL_RETURN_REASONS,
  FL_SERVICE_METHOD_LABELS,
  FL_TIER_LABELS,
  FL_TIERS,
  flNoticeService,
  flReminderRecipients,
  flServiceText,
} from "../src/index.ts";

// The same snapshot as fl-notice.test.ts: §§ 713.06(2) and 713.18, Florida Senate, 2026-11-27.
const ALL = readFileSync(new URL("../sources/fl-713-06.txt", import.meta.url), "utf8")
  .split("\n")
  .filter((l) => !l.startsWith("#"))
  .join(" ")
  .replace(/\s+/g, " ");
const SRC = readFileSync(new URL("../src/fl-service.ts", import.meta.url), "utf8");

test("every phrase fl-service.ts quotes is in the statute's text", () => {
  // The header comment's quotes, and those inside the template strings flServiceText prints.
  const header = SRC.slice(SRC.indexOf("/**"), SRC.indexOf("*/")).replace(/\n \* /g, " ");
  const printed = [...SRC.matchAll(/`[^`]*`/g)].map((m) => m[0]).join(" ");
  const quoted = [...`${header} ${printed}`.matchAll(/"([^"]{12,})"/g)].map((m) => m[1]);
  assert.ok(quoted.length >= 8, `found ${quoted.length} quotes`);
  for (const q of quoted) {
    if (q.includes("${")) continue;
    assert.ok(ALL.includes(q), `not in the snapshot: ${q}`);
  }
});

test("the mail services and methods are the ones § 713.18 names", () => {
  assert.ok(ALL.includes("by registered, Global Express Guaranteed, or certified mail"));
  for (const m of FL_MAIL_ON_MAILING) {
    const label = FL_SERVICE_METHOD_LABELS[m].replace(" mail", "").toLowerCase();
    assert.ok(ALL.toLowerCase().includes(label), m);
  }
  assert.ok(ALL.includes("By hand delivery to the person to be served"));
  assert.ok(ALL.includes("By common carrier delivery service"));
  assert.ok(ALL.includes("By posting on the site of the improvement"));
});

const FIRST = "2026-03-01"; // + 40 = 2026-04-10, + 45 = 2026-04-15

test("certified mail within 40 days is served the day it is mailed", () => {
  const s = flNoticeService(FIRST, { method: "certified-mail", on: "2026-04-10" });
  assert.deepEqual(s, {
    serveBy: "2026-04-15",
    mailBy: "2026-04-10",
    servedOn: "2026-04-10",
    basis: "mailing",
    onTime: true,
  });
  assert.match(flServiceText(s), /§ 713\.18\(2\)/);
  // A delivery date after the 45 days does not undo service on mailing.
  const late = flNoticeService(FIRST, {
    method: "global-express-guaranteed",
    on: "2026-04-01",
    deliveredOn: "2026-04-20",
  });
  assert.equal(late.servedOn, "2026-04-01");
  assert.equal(late.onTime, true);
});

test("mail after the 40 days, or a carrier, is served when delivered", () => {
  const unknown = flNoticeService(FIRST, { method: "registered-mail", on: "2026-04-11" });
  assert.equal(unknown.basis, "delivery");
  assert.equal(unknown.servedOn, null);
  assert.equal(unknown.onTime, null);
  assert.match(flServiceText(unknown), /Enter the delivery date/);
  const inTime = flNoticeService(FIRST, {
    method: "registered-mail",
    on: "2026-04-11",
    deliveredOn: "2026-04-15",
  });
  assert.equal(inTime.onTime, true);
  const late = flNoticeService(FIRST, {
    method: "common-carrier",
    on: "2026-04-01",
    deliveredOn: "2026-04-16",
  });
  assert.equal(late.servedOn, "2026-04-16");
  assert.equal(late.onTime, false);
  assert.match(flServiceText(late), /complete defense/);
});

test("hand delivery and posting are served the day given; before work starts is in time", () => {
  assert.equal(flNoticeService(FIRST, { method: "hand-delivery", on: "2026-04-15" }).onTime, true);
  assert.equal(flNoticeService(FIRST, { method: "hand-delivery", on: "2026-04-16" }).onTime, false);
  const posted = flNoticeService(FIRST, { method: "posting", on: "2026-02-20" });
  assert.equal(posted.basis, "posting");
  assert.equal(posted.onTime, true);
  // The job history says which: a posted notice reads "Posted", a handed one "Served" (red team,
  // 2026-11-29: swapping the two escaped).
  assert.match(flServiceText(posted), /^Posted 2026-02-20, within the 45 days/);
  const handed = flNoticeService(FIRST, { method: "hand-delivery", on: "2026-04-16" });
  assert.match(flServiceText(handed), /^Served 2026-04-16, after the 45 days ended 2026-04-15/);
});

test("bad dates are refused", () => {
  assert.throws(() => flNoticeService(FIRST, { method: "posting", on: "2026-13-01" }), RangeError);
  assert.throws(
    () =>
      flNoticeService(FIRST, {
        method: "common-carrier",
        on: "2026-03-10",
        deliveredOn: "2026-03-09",
      }),
    RangeError,
  );
  assert.throws(() => flNoticeService("soon", { method: "posting", on: "2026-03-01" }), RangeError);
});

test("§ 713.18(3): a mailed or carried notice returned undelivered is served the day it went", () => {
  // Words of (3)(a)2. that the reasons stand for.
  for (const w of ["“refused,”", "“moved, not forwardable,”", "“unclaimed,”"]) {
    assert.ok(ALL.includes(w), w);
  }
  assert.ok(ALL.includes("is effective on the date of mailing or shipping"));
  assert.ok(ALL.includes("not delivered or deliverable through no fault of the person serving"));
  assert.deepEqual(
    [...FL_RETURN_REASONS],
    ["refused", "moved-not-forwardable", "unclaimed", "not-deliverable"],
  );
  assert.equal(FL_RETURN_REASON_LABELS["moved-not-forwardable"], "Moved, not forwardable");

  // Mailed after the 40 days (mail-by 2026-04-10) but within the 45: without (3) it waits on a
  // delivery that will never come; returned, it is served the day mailed.
  const waiting = flNoticeService(FIRST, { method: "certified-mail", on: "2026-04-12" });
  assert.equal(waiting.servedOn, null);
  const back = flNoticeService(FIRST, {
    method: "certified-mail",
    on: "2026-04-12",
    returned: "unclaimed",
  });
  assert.equal(back.basis, "returned");
  assert.equal(back.servedOn, "2026-04-12");
  assert.equal(back.onTime, true);
  assert.match(
    flServiceText(back),
    /^Returned undelivered: served as of the day mailed or shipped, 2026-04-12, within the 45 days \(§ 713\.18\(3\)\), if it went to the last address in the notice of commencement/,
  );

  // Shipping counts too: a carrier's package that came back refused.
  const shipped = flNoticeService(FIRST, {
    method: "common-carrier",
    on: "2026-04-01",
    returned: "refused",
  });
  assert.equal(shipped.servedOn, "2026-04-01");
  assert.equal(shipped.basis, "returned");

  // Late is still late: returned or not, mailed after the 45 days fails (§ 713.06(2)(a)).
  const late = flNoticeService(FIRST, {
    method: "registered-mail",
    on: "2026-04-16",
    returned: "moved-not-forwardable",
  });
  assert.equal(late.onTime, false);
  assert.match(
    flServiceText(late),
    /after the 45 days ended 2026-04-15 \(§ 713\.18\(3\)\).*complete defense/,
  );

  // Mailed within the 40 days, § 713.18(2) already serves it on mailing; that basis stands.
  const early = flNoticeService(FIRST, {
    method: "certified-mail",
    on: "2026-04-01",
    returned: "not-deliverable",
  });
  assert.equal(early.basis, "mailing");
  assert.equal(early.servedOn, "2026-04-01");
});

test("§ 713.18(3) is refused where it cannot apply", () => {
  for (const method of ["hand-delivery", "posting"] as const) {
    assert.throws(
      () => flNoticeService(FIRST, { method, on: "2026-04-01", returned: "refused" }),
      /Only a mailed or carried notice/,
    );
  }
  assert.throws(
    () =>
      flNoticeService(FIRST, {
        method: "certified-mail",
        on: "2026-04-12",
        deliveredOn: "2026-04-14",
        returned: "unclaimed",
      }),
    /no delivery date/,
  );
  assert.throws(
    () =>
      flNoticeService(FIRST, {
        method: "certified-mail",
        on: "2026-04-12",
        // @ts-expect-error: not a reason the statute names
        returned: "lost",
      }),
    RangeError,
  );
});

test("the tier decides whose copy the reminder waits on, as § 713.06(2)(a) says", () => {
  // The three sentences the tiers follow, word for word.
  assert.ok(
    ALL.includes(
      "A sub-subcontractor or a materialman to a subcontractor must serve a copy of the notice on the contractor as a prerequisite to perfecting a lien",
    ),
  );
  assert.ok(
    ALL.includes(
      "A materialman to a sub-subcontractor must serve a copy of the notice to owner on the contractor as a prerequisite to perfecting a lien",
    ),
  );
  assert.ok(
    ALL.includes(
      "A materialman to a sub-subcontractor shall serve the notice to owner on the subcontractor if the materialman knows the name and address of the subcontractor",
    ),
  );
  assert.deepEqual([...flReminderRecipients(null)], ["owner"]);
  assert.deepEqual([...flReminderRecipients(undefined)], ["owner"]);
  assert.deepEqual([...flReminderRecipients("contractor")], ["owner"]);
  assert.deepEqual([...flReminderRecipients("subcontractor")], ["owner", "contractor"]);
  // The subcontractor's copy turns on what the supplier knows, so it never holds the reminder open.
  assert.deepEqual([...flReminderRecipients("sub-subcontractor")], ["owner", "contractor"]);
  for (const t of FL_TIERS) assert.ok(FL_TIER_LABELS[t].length > 10, t);
});

test("the quotes in flReminderRecipients' comment are in the statute's text", () => {
  const at = SRC.indexOf("export function flReminderRecipients");
  const doc = SRC.slice(SRC.lastIndexOf("/**", at), at).replace(/\n \* /g, " ");
  const quoted = [...doc.matchAll(/"([^"]{12,})"/g)].map((m) => m[1]);
  assert.equal(quoted.length, 2);
  for (const q of quoted) assert.ok(ALL.includes(q), `not in the snapshot: ${q}`);
});
