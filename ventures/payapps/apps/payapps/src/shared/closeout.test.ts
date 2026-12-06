import { describe, expect, it } from "vitest";
import {
  type CloseoutItemFacts,
  type CompanyCloseoutInput,
  closeoutDateProblem,
  closeoutOverdueByJob,
  closeoutOverdueText,
  closeoutReadiness,
  closeoutStatus,
  retainageReleaseEmail,
  STANDARD_CLOSEOUT_ITEMS,
  standardItemsToAdd,
  summarizeCloseout,
} from "./closeout";
import { summarizePunchList } from "./punch-list";

const TODAY = "2026-11-26";
const item = (over: Partial<CloseoutItemFacts> = {}): CloseoutItemFacts => ({
  kind: "warranty",
  title: "Warranty letter",
  requiredBy: null,
  dueOn: null,
  sentOn: null,
  acceptedOn: null,
  acceptedBy: null,
  waivedNote: null,
  ...over,
});
const noPunch = summarizePunchList([], TODAY);
const held = { heldCents: 125_000, lastApplication: 7, workComplete: true };
const job = {
  name: "Riverside Clinic",
  number: "24-118",
  gcName: "Harbor Builders",
  gcPmName: "Dana Ruiz",
  gcPmEmail: "dana@harbor.example",
};
const from = { name: "Luis Ortega", company: "Ortega Electric" };

describe("closeout status", () => {
  it("reads accepted, then not required, then sent, then overdue, else to send", () => {
    expect(closeoutStatus(item(), TODAY)).toBe("missing");
    expect(closeoutStatus(item({ dueOn: "2026-11-25" }), TODAY)).toBe("overdue");
    expect(closeoutStatus(item({ dueOn: TODAY }), TODAY)).toBe("missing");
    expect(closeoutStatus(item({ dueOn: "2026-11-01", sentOn: "2026-11-20" }), TODAY)).toBe("sent");
    expect(closeoutStatus(item({ waivedNote: "  " }), TODAY)).toBe("missing");
    expect(closeoutStatus(item({ waivedNote: "Not bonded" }), TODAY)).toBe("waived");
    expect(closeoutStatus(item({ waivedNote: "x", acceptedOn: TODAY }), TODAY)).toBe("accepted");
  });

  it("counts not-required items out of the share delivered", () => {
    const s = summarizeCloseout(
      [item({ sentOn: TODAY }), item({ waivedNote: "n/a" }), item(), item({ acceptedOn: TODAY })],
      TODAY,
    );
    expect(s).toMatchObject({
      total: 4,
      sent: 1,
      accepted: 1,
      waived: 1,
      toSend: 1,
      delivered: false,
    });
    expect(s.deliveredPct).toBe(66);
    // 29 of 50 is 58%: (29 / 50) * 100 is 57.99999999999999 in floating point, so a floor of the
    // ratio times 100 showed 57%.
    const many = [
      ...Array.from({ length: 29 }, () => item({ sentOn: TODAY })),
      ...Array.from({ length: 21 }, () => item()),
    ];
    expect(summarizeCloseout(many, TODAY).deliveredPct).toBe(58);
    expect(summarizeCloseout([item({ waivedNote: "n/a" })], TODAY)).toMatchObject({
      deliveredPct: null,
      delivered: false,
    });
  });

  it("checks dates in order and never in the future", () => {
    expect(closeoutDateProblem({ sentOn: "2026-11-27", acceptedOn: null }, TODAY)).toMatch(
      /future/,
    );
    expect(closeoutDateProblem({ sentOn: "2026-11-20", acceptedOn: "2026-11-19" }, TODAY)).toMatch(
      /before the date sent/,
    );
    expect(closeoutDateProblem({ sentOn: null, acceptedOn: "2026-11-19" }, TODAY)).toBeNull();
    // Sent and not accepted yet is the normal state, not a date problem (2026-12-01 red-team guard).
    expect(closeoutDateProblem({ sentOn: "2026-11-20", acceptedOn: null }, TODAY)).toBeNull();
    expect(
      closeoutDateProblem({ sentOn: "2026-11-20", acceptedOn: "2026-11-20" }, TODAY),
    ).toBeNull();
  });

  it("adds only the standard kinds a job lacks", () => {
    expect(standardItemsToAdd([])).toHaveLength(STANDARD_CLOSEOUT_ITEMS.length);
    const rest = standardItemsToAdd(["warranty", "other"]);
    expect(rest.map((i) => i.kind)).not.toContain("warranty");
    expect(rest).toHaveLength(STANDARD_CLOSEOUT_ITEMS.length - 1);
  });
});

describe("retainage readiness and the release email", () => {
  it("names every blocker, most important first", () => {
    const punch = summarizePunchList(
      [
        {
          number: 1,
          description: "a",
          location: null,
          source: null,
          listedOn: null,
          dueOn: null,
          completedOn: TODAY,
          completedBy: null,
          acceptedOn: null,
          acceptedBy: null,
          disputeNote: null,
        },
        {
          number: 2,
          description: "b",
          location: null,
          source: null,
          listedOn: null,
          dueOn: null,
          completedOn: null,
          completedBy: null,
          acceptedOn: null,
          acceptedBy: null,
          disputeNote: null,
        },
      ],
      TODAY,
    );
    const r = closeoutReadiness(summarizeCloseout([item({ dueOn: "2026-11-01" })], TODAY), punch, {
      heldCents: 50_000,
      lastApplication: 3,
      workComplete: false,
    });
    expect(r.ready).toBe(false);
    expect(r.blockers).toEqual([
      "The latest pay application sent (#3) does not bill the whole contract yet: bill the remaining work first.",
      "2 punch list items are not accepted yet (1 to fix, 1 awaiting the GC's back-check).",
      "1 close-out document is still to send (1 overdue).",
    ]);
    expect(
      closeoutReadiness(summarizeCloseout([], TODAY), noPunch, {
        heldCents: 0,
        lastApplication: null,
        workComplete: false,
      }).blockers,
    ).toHaveLength(2);
  });

  it("drafts the request only when nothing stands in the way, stating only what was entered", () => {
    const items = [
      item({
        title: "O&M manuals",
        sentOn: "2026-11-20",
        acceptedOn: "2026-11-24",
        acceptedBy: "Dana Ruiz",
      }),
      item({ kind: "as_builts", title: "As-built drawings", sentOn: "2026-11-21" }),
      item({
        kind: "consent_of_surety",
        title: "Consent of surety",
        waivedNote: "Job is not bonded",
      }),
    ];
    expect(retainageReleaseEmail(job, [item()], noPunch, held, from, TODAY)).toBeNull();
    expect(
      retainageReleaseEmail(job, items, noPunch, { ...held, workComplete: false }, from, TODAY),
    ).toBeNull();
    const email = retainageReleaseEmail(job, items, noPunch, held, from, TODAY);
    expect(email?.to).toBe("dana@harbor.example");
    expect(email?.subject).toBe(
      "Retainage release request: $1,250.00 (Riverside Clinic (job 24-118))",
    );
    expect(email?.body).toContain("Hello Dana Ruiz,");
    expect(email?.body).toContain("$1,250.00 as held on pay application #7");
    expect(email?.body).toContain(
      "- O&M manuals (sent 2026-11-20, accepted 2026-11-24 by Dana Ruiz)",
    );
    expect(email?.body).toContain("- As-built drawings (sent 2026-11-21)");
    expect(email?.body).toContain("- Consent of surety: Job is not bonded");
    expect(email?.body).not.toContain("punch list");
    expect(email?.body).toContain("Luis Ortega\nOrtega Electric");
  });
});

// Guards from the 2026-12-01 red-team run: the punch list count with one item left or one item
// accepted, where off-by-one and sign mutants escaped the tests above.
describe("readiness and the release email with a one-item punch list", () => {
  const punchItem = (over: { completedOn?: string | null; acceptedOn?: string | null }) => ({
    number: 1,
    description: "Trim at panel",
    location: null,
    source: null,
    listedOn: null,
    dueOn: null,
    completedOn: null,
    completedBy: null,
    acceptedOn: null,
    acceptedBy: null,
    disputeNote: null,
    ...over,
  });
  const sent = [item({ title: "Warranty letter", sentOn: "2026-11-20" })];

  it("one item accepted and one still to fix: one item is not accepted", () => {
    const punch = summarizePunchList(
      [
        punchItem({ completedOn: "2026-11-20", acceptedOn: "2026-11-21" }),
        { ...punchItem({}), number: 2 },
      ],
      TODAY,
    );
    expect(closeoutReadiness(summarizeCloseout(sent, TODAY), punch, held).blockers).toEqual([
      "1 punch list item is not accepted yet (1 to fix).",
    ]);
  });

  it("a single accepted punch item is named in the email", () => {
    const punch = summarizePunchList(
      [punchItem({ completedOn: "2026-11-20", acceptedOn: "2026-11-21" })],
      TODAY,
    );
    const email = retainageReleaseEmail(job, sent, punch, held, from, TODAY);
    expect(email?.body).toContain("Every punch list item on our scope has been accepted (1 item).");
  });
});

describe("closeoutOverdueByJob", () => {
  const doc = (over: Partial<CompanyCloseoutInput> = {}): CompanyCloseoutInput => ({
    projectId: "p1",
    projectName: "Clinic TI",
    projectNumber: "2207",
    gcName: "Harbor Builders",
    title: "Warranty letter",
    requiredBy: null,
    dueOn: "2026-11-20",
    sentOn: null,
    acceptedOn: null,
    waivedNote: null,
    ...over,
  });

  it("groups overdue documents by job, the longest overdue first, with the retainage held", () => {
    const jobs = closeoutOverdueByJob(
      [
        doc({ title: "Warranty letter", dueOn: "2026-11-23" }),
        doc({ title: "As-built drawings", dueOn: "2026-11-14", requiredBy: " Spec 01 78 00 " }),
        doc({ projectId: "p2", projectName: "Depot", projectNumber: null, dueOn: "2026-11-24" }),
      ],
      TODAY,
      new Map([["p1", 1_840_000]]),
    );
    expect(jobs.map((j) => j.projectId)).toEqual(["p1", "p2"]);
    expect(jobs[0]).toMatchObject({
      overdue: 2,
      daysOverdue: 12,
      retainageHeldCents: 1_840_000,
      oldest: { title: "As-built drawings", requiredBy: "Spec 01 78 00" },
    });
    expect(closeoutOverdueText(jobs[0] as never)).toBe(
      "Clinic TI (#2207, Harbor Builders): 2 close-out documents past due. Longest: As-built drawings (Spec 01 78 00), due 2026-11-14, 12 days ago. $18,400.00 retainage held on the job.",
    );
    expect(closeoutOverdueText(jobs[1] as never)).toBe(
      "Depot (Harbor Builders): 1 close-out document past due. Warranty letter, due 2026-11-24, 2 days ago.",
    );
  });

  it("leaves out documents sent, accepted, waived, not due yet or with no due date", () => {
    expect(
      closeoutOverdueByJob(
        [
          doc({ sentOn: "2026-11-21" }),
          doc({ sentOn: "2026-11-21", acceptedOn: "2026-11-22" }),
          doc({ waivedNote: "Not bonded" }),
          doc({ dueOn: TODAY }),
          doc({ dueOn: "2026-12-01" }),
          doc({ dueOn: null }),
        ],
        TODAY,
      ),
    ).toEqual([]);
    // A blank waiver note is not a waiver.
    expect(closeoutOverdueByJob([doc({ waivedNote: "  " })], TODAY)).toHaveLength(1);
  });

  it("states any retainage held, down to a cent, and none when nothing is held", () => {
    const text = (cents: number) => {
      const [j] = closeoutOverdueByJob([doc()], TODAY, new Map([["p1", cents]]));
      return j ? closeoutOverdueText(j) : "";
    };
    expect(text(1)).toMatch(/ \$0\.01 retainage held on the job\.$/);
    expect(text(0)).not.toContain("retainage");
  });

  it("says yesterday for one day overdue", () => {
    const [j] = closeoutOverdueByJob([doc({ dueOn: "2026-11-25" })], TODAY);
    expect(j && closeoutOverdueText(j)).toContain("due 2026-11-25, yesterday.");
  });
});
