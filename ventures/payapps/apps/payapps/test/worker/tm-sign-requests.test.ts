// Signing a T&M ticket through an emailed link (/tm-tickets/:id/sign-request, /api/tm-sign/:token):
// the email and its link, the signer's view (no prices), signing once, the ticket recording where
// the signature came from, the history, and every way a link stops working.
import { env } from "cloudflare:workers";
import type { JobEventDto, ProjectDto, TmRemoteSignDto, TmTicketDto } from "@shared/api/types";
import { addDays } from "@shared/tm-tickets";
import { createAppContext, testFakes } from "@worker/context";
import { tmSignRequests, user } from "@worker/db/schema";
import {
  SIGN_REQUEST_THROTTLE,
  sendSignRequestExpiryReminders,
} from "@worker/services/payapps/tm-sign-requests";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { SIGNATURE_JPEG_B64 } from "../fixtures/signature-jpeg";
import { addToOrg, api, BASE, call, createTestUser, setupTenant, testDb } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);
const day = (n: number) => addDays(today(), -n);

async function job() {
  const t = await setupTenant("owner");
  const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
    method: "POST",
    as: t.userId,
    expect: 201,
    json: {
      name: "Mesa Clinic TI",
      gcName: "Copper State Builders",
      originalContractSumCents: 10_000_000,
    },
  });
  const project = `/api/orgs/${t.orgId}/projects/${p.id}`;
  const tm = `${project}/tm-tickets`;
  const ticket = await call<TmTicketDto>(tm, {
    method: "POST",
    as: t.userId,
    expect: 201,
    json: {
      workDate: day(1),
      description: "Relocate two duplex receptacles at the nurse station per the super",
      location: "Level 2, grid C-4",
      directedBy: "Dana Ortiz",
      labor: [{ trade: "Journeyman electrician", workers: 2, hoursEach: 3.5, rateCents: 9850 }],
      material: [{ description: "3/4 in EMT", quantity: 40, unit: "ft", unitCostCents: 87 }],
      equipment: [],
    },
  });
  return { ...t, as: t.userId, project, projectId: p.id, tm, ticket };
}

const signerEmail = () => `super-${crypto.randomUUID().slice(0, 8)}@builder.example`;

/** Sends a request and returns the token from the email's link. */
async function send(tm: string, as: string, ticketId: string, email = signerEmail()) {
  const before = testFakes.email.sent.length;
  const t = await call<TmTicketDto>(`${tm}/${ticketId}/sign-request`, {
    method: "POST",
    as,
    expect: 201,
    json: { signerName: "Dana Ortiz", signerEmail: email },
  });
  const mail = testFakes.email.sent.slice(before).find((m) => m.to.includes(email));
  const token = mail?.text.match(/\/sign\/tm\/([A-Za-z0-9_-]{43})/)?.[1] ?? "";
  return { ticket: t, mail, token, email };
}

const sign = (over: Record<string, unknown> = {}) => ({
  signedName: "Dana Ortiz",
  signedTitle: "Superintendent",
  signedOn: today(),
  signatureJpeg: SIGNATURE_JPEG_B64,
  confirm: true,
  ...over,
});

/** One ticket as the job's T&M log shows it. */
async function getTicket(tm: string, as: string, id: string) {
  const log = await call<{ items: TmTicketDto[] }>(tm, { as });
  const t = log.items.find((x) => x.id === id);
  if (!t) throw new Error(`ticket ${id} not in the log`);
  return t;
}

const post = (token: string, json: unknown) =>
  api(`/api/tm-sign/${token}`, { method: "POST", json, headers: { Origin: BASE } });

describe("T&M signature by email link", () => {
  it("emails a link that shows the work without prices and signs the ticket once", async () => {
    const { tm, as, ticket, project } = await job();
    const { ticket: sent, mail, token, email } = await send(tm, as, ticket.id);
    expect(token).toHaveLength(43);
    expect(mail?.subject).toBe("Please sign T&M 1 for Mesa Clinic TI (Test Mechanical)");
    expect(mail?.text).toContain("Relocate two duplex receptacles");
    expect(mail?.text).not.toMatch(/\$|98\.50/);
    expect(mail?.replyTo).toMatch(/@example\.test$/);
    expect(sent.signRequest).toMatchObject({ status: "pending", signerEmail: email });

    // Only the token's hash is stored.
    const rows = await testDb()
      .select()
      .from(tmSignRequests)
      .where(eq(tmSignRequests.ticketId, ticket.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toContain(token);
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);

    // The view, signed out: work and quantities, never a price.
    const res = await api(`/api/tm-sign/${token}`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toMatch(/rateCents|unitCostCents|9850/);
    const view = JSON.parse(text) as TmRemoteSignDto;
    expect(view).toMatchObject({
      state: "open",
      contractorName: "Test Mechanical",
      projectName: "Mesa Clinic TI",
      gcName: "Copper State Builders",
      signerName: "Dana Ortiz",
    });
    expect(view.ticket.manHours).toBe(7);
    // Reading it twice changes nothing.
    expect((await call<TmRemoteSignDto>(`/api/tm-sign/${token}`)).state).toBe("open");

    // No drawn signature, or no confirmation, is refused.
    expect((await post(token, sign({ signatureJpeg: "" }))).status).toBe(400);
    expect((await post(token, sign({ confirm: false }))).status).toBe(400);
    // A refused date leaves the link open.
    expect((await post(token, sign({ signedOn: day(3) }))).status).toBe(400);

    const before = testFakes.email.sent.length;
    const signed = await post(token, sign());
    expect(signed.status).toBe(200);
    expect(((await signed.json()) as TmRemoteSignDto).state).toBe("signed");
    // The sender hears about it.
    const notice = testFakes.email.sent.slice(before);
    expect(notice.some((m) => /T&M 1 on Mesa Clinic TI was signed/.test(m.subject))).toBe(true);
    // The signer gets a copy of what they signed: quantities, their name and date, never prices,
    // with the same link, which keeps showing the signed ticket.
    const copy = notice.find((m) => m.to.includes(email));
    expect(copy?.subject).toBe("Your copy: T&M 1 for Mesa Clinic TI (Test Mechanical), signed");
    expect(copy?.text).toContain("Labor: Journeyman electrician, 2 × 3.5 h = 7 man-hours");
    expect(copy?.text).toContain("Material: 3/4 in EMT, 40 ft");
    expect(copy?.text).toContain(`Signed by Dana Ortiz, Superintendent, dated ${today()}`);
    expect(copy?.text).toContain(`/sign/tm/${token}`);
    expect(copy?.text).not.toMatch(/\$|98\.50|0\.87/);
    expect(copy?.html).not.toMatch(/\$|98\.50/);
    expect(copy?.replyTo).toMatch(/@example\.test$/);
    const kept = await call<TmRemoteSignDto>(`/api/tm-sign/${token}`);
    expect(kept.state).toBe("signed");
    expect(kept.signed).toMatchObject({ name: "Dana Ortiz", title: "Superintendent" });

    const after = await getTicket(tm, as, ticket.id);
    expect(after).toMatchObject({
      stage: "signed",
      signedName: "Dana Ortiz",
      signedTitle: "Superintendent",
      hasSignatureImage: true,
      signedRemotely: { email },
      signRequest: { status: "signed" },
    });

    // The PDF says where the signature came from.
    const pdf = new TextDecoder().decode(
      new Uint8Array(await (await api(`${tm}/${ticket.id}/ticket.pdf`, { as })).arrayBuffer()),
    );
    expect(pdf).toContain(`Signed through a link emailed to ${email}`);

    // Once only.
    const again = await post(token, sign());
    expect(again.status).toBe(409);

    // The job history: requested, then signed through the link (nobody signed in did it).
    const history = await call<{ items: JobEventDto[] } | JobEventDto[]>(`${project}/history`, {
      as,
    });
    const items = Array.isArray(history) ? history : history.items;
    const texts = items.map((e) => e.text);
    expect(texts).toContain(
      `T&M 1: signature requested from Dana Ortiz by a link emailed to ${email}`,
    );
    const signedRow = items.find((e) => e.action === "tm_ticket_signed");
    expect(signedRow?.text).toContain(`through the link emailed to ${email}`);
    expect(signedRow?.actor).toBeNull();

    // Unsigning clears where it came from.
    const unsigned = await call<TmTicketDto>(`${tm}/${ticket.id}/signature`, {
      method: "DELETE",
      as,
    });
    expect(unsigned.signedRemotely).toBeNull();
  });

  it("emails the signer their copy as a PDF without prices or notes, and the link downloads it", async () => {
    const { tm, as, ticket } = await job();
    await call(`${tm}/${ticket.id}`, {
      method: "PATCH",
      as,
      json: { notes: "Internal: push for 15% on this one" },
    });
    const { token, email } = await send(tm, as, ticket.id);
    // Nothing to download before it is signed.
    expect((await api(`/api/tm-sign/${token}/ticket.pdf`)).status).toBe(409);
    expect((await api(`/api/tm-sign/${"A".repeat(43)}/ticket.pdf`)).status).toBe(404);

    const before = testFakes.email.sent.length;
    expect((await post(token, sign())).status).toBe(200);
    const copy = testFakes.email.sent
      .slice(before)
      .find((m) => m.to.includes(email) && /^Your copy/.test(m.subject));
    expect(copy?.subject).toBe("Your copy: T&M 1 for Mesa Clinic TI (Test Mechanical), signed");
    expect(copy?.text).toContain(`/sign/tm/${token}`);
    expect(copy?.text).not.toMatch(/\$|98\.50/);
    expect(copy?.attachments).toHaveLength(1);
    const file = copy?.attachments?.[0];
    expect(file?.type).toBe("application/pdf");
    expect(file?.filename).toBe("tm-ticket-1-mesa-clinic-ti.pdf");
    const attached = new TextDecoder().decode(file?.content);
    expect(attached.startsWith("%PDF")).toBe(true);
    expect(attached).toContain("Relocate two duplex receptacles");
    expect(attached).toContain(`Signed through a link emailed to ${email}`);
    expect(attached).not.toMatch(/\$98\.50|98\.50\/h|Internal: push/);

    // The link downloads the same copy, kept out of caches.
    const res = await api(`/api/tm-sign/${token}/ticket.pdf`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("Content-Disposition")).toContain("tm-ticket-1-mesa-clinic-ti.pdf");
    const downloaded = new TextDecoder().decode(new Uint8Array(await res.arrayBuffer()));
    expect(downloaded).toContain("Relocate two duplex receptacles");
    expect(downloaded).not.toContain("Internal: push");

    // The contractor's own priced copy still has the prices and notes.
    const office = new TextDecoder().decode(
      new Uint8Array(await (await api(`${tm}/${ticket.id}/ticket.pdf`, { as })).arrayBuffer()),
    );
    expect(office).toContain("Internal: push");

    // Taken off the ticket by the contractor: no signed copy to give.
    await call(`${tm}/${ticket.id}/signature`, { method: "DELETE", as });
    expect((await api(`/api/tm-sign/${token}/ticket.pdf`)).status).toBe(409);
  });

  it("closes the link when the quantities change, a newer link is sent, or it is withdrawn", async () => {
    const { tm, as, ticket } = await job();
    const first = await send(tm, as, ticket.id);
    const second = await send(tm, as, ticket.id);
    expect((await call<TmRemoteSignDto>(`/api/tm-sign/${first.token}`)).state).toBe("canceled");
    expect((await post(first.token, sign())).status).toBe(410);

    // A rate change does not touch what is signed for; a quantity change does.
    await call(`${tm}/${ticket.id}`, {
      method: "PATCH",
      as,
      json: {
        labor: [{ trade: "Journeyman electrician", workers: 2, hoursEach: 3.5, rateCents: 9900 }],
      },
    });
    expect((await call<TmRemoteSignDto>(`/api/tm-sign/${second.token}`)).state).toBe("open");
    await call(`${tm}/${ticket.id}`, {
      method: "PATCH",
      as,
      json: {
        labor: [{ trade: "Journeyman electrician", workers: 2, hoursEach: 4, rateCents: 9900 }],
      },
    });
    expect((await call<TmRemoteSignDto>(`/api/tm-sign/${second.token}`)).state).toBe("changed");
    expect((await post(second.token, sign())).status).toBe(409);

    const third = await send(tm, as, ticket.id);
    const withdrawn = await call<TmTicketDto>(`${tm}/${ticket.id}/sign-request`, {
      method: "DELETE",
      as,
    });
    expect(withdrawn.signRequest?.status).toBe("canceled");
    expect((await post(third.token, sign())).status).toBe(410);

    // Signed on the device instead: the next link closes.
    const fourth = await send(tm, as, ticket.id);
    await call(`${tm}/${ticket.id}/signature`, {
      method: "PUT",
      as,
      json: { signedName: "Dana Ortiz", signedOn: today(), signatureJpeg: SIGNATURE_JPEG_B64 },
    });
    expect((await call<TmRemoteSignDto>(`/api/tm-sign/${fourth.token}`)).state).toBe("closed");
    // And a signed ticket gets no new link.
    expect(
      (
        await api(`${tm}/${ticket.id}/sign-request`, {
          method: "POST",
          as,
          json: { signerName: "Dana", signerEmail: signerEmail() },
        })
      ).status,
    ).toBe(409);
  });

  it("expires after 14 days", async () => {
    const { tm, as, ticket } = await job();
    const { token } = await send(tm, as, ticket.id);
    await testDb()
      .update(tmSignRequests)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(tmSignRequests.ticketId, ticket.id));
    expect((await call<TmRemoteSignDto>(`/api/tm-sign/${token}`)).state).toBe("expired");
    expect((await post(token, sign())).status).toBe(410);
    const t = await getTicket(tm, as, ticket.id);
    expect(t.signRequest?.status).toBe("expired");
  });

  it("reminds the sender once, two days before an unsigned link expires", async () => {
    const { tm, as, ticket } = await job();
    const { email } = await send(tm, as, ticket.id);
    const signedJob = await job();
    const done = await send(signedJob.tm, signedJob.as, signedJob.ticket.id);
    expect((await post(done.token, sign())).status).toBe(200);
    const changedJob = await job();
    await send(changedJob.tm, changedJob.as, changedJob.ticket.id);
    await call(`${changedJob.tm}/${changedJob.ticket.id}`, {
      method: "PATCH",
      as: changedJob.as,
      json: {
        labor: [{ trade: "Journeyman electrician", workers: 3, hoursEach: 3.5, rateCents: 9850 }],
      },
    });

    // Run the cron as if 13 days have passed: every link is inside its last two days.
    const later = new Date(Date.now() + 13 * 24 * 60 * 60 * 1000);
    const cronCtx = () => createAppContext(env, { now: () => later });
    const before = testFakes.email.sent.length;
    await sendSignRequestExpiryReminders(cronCtx());
    const mine = testFakes.email.sent
      .slice(before)
      .filter((m) => m.text.includes(email) && /not signed yet/.test(m.subject));
    expect(mine).toHaveLength(1);
    expect(mine[0]?.subject).toBe(
      "T&M 1 on Mesa Clinic TI is not signed yet: the link expires soon",
    );
    expect(mine[0]?.text).toContain("/tm-tickets");
    expect(mine[0]?.text).not.toMatch(/\/sign\/tm\//);
    // The signed and the changed tickets' links get none.
    const senders = await testDb()
      .select({ email: user.email })
      .from(user)
      .where(inArray(user.id, [signedJob.as, changedJob.as]));
    expect(senders).toHaveLength(2);
    expect(
      testFakes.email.sent
        .slice(before)
        .some(
          (m) => senders.some((x) => m.to.includes(x.email)) && /not signed yet/.test(m.subject),
        ),
    ).toBe(false);

    // A second run sends nothing more for the same link.
    const mid = testFakes.email.sent.length;
    await sendSignRequestExpiryReminders(cronCtx());
    expect(testFakes.email.sent.slice(mid).some((m) => m.text.includes(email))).toBe(false);

    // Not yet due: a fresh link three days from now is left alone.
    const fresh = await job();
    const f = await send(fresh.tm, fresh.as, fresh.ticket.id);
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const m2 = testFakes.email.sent.length;
    await sendSignRequestExpiryReminders(createAppContext(env, { now: () => soon }));
    expect(testFakes.email.sent.slice(m2).some((m) => m.text.includes(f.email))).toBe(false);
  });

  it("answers 404 for unknown or malformed links", async () => {
    for (const t of ["x", "A".repeat(43), "../../etc", "A".repeat(200)]) {
      expect((await api(`/api/tm-sign/${encodeURIComponent(t)}`)).status, t).toBe(404);
    }
    expect((await post("A".repeat(43), sign())).status).toBe(404);
  });

  it("lets only editors send, keeps to the company's job, and throttles per ticket", async () => {
    const { tm, as, ticket, orgId } = await job();
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    expect(
      (
        await api(`${tm}/${ticket.id}/sign-request`, {
          method: "POST",
          as: viewer.id,
          json: { signerName: "Dana", signerEmail: signerEmail() },
        })
      ).status,
    ).toBe(403);
    const other = await job();
    expect(
      (
        await api(`${other.tm}/${ticket.id}/sign-request`, {
          method: "POST",
          as: other.as,
          json: { signerName: "Dana", signerEmail: signerEmail() },
        })
      ).status,
    ).toBe(404);
    // A header-injection attempt in the address is refused.
    expect(
      (
        await api(`${tm}/${ticket.id}/sign-request`, {
          method: "POST",
          as,
          json: { signerName: "Dana", signerEmail: "a@b.example\r\nBcc: x@y.example" },
        })
      ).status,
    ).toBe(400);

    for (let i = 0; i < SIGN_REQUEST_THROTTLE.ticket.limit; i++) await send(tm, as, ticket.id);
    expect(
      (
        await api(`${tm}/${ticket.id}/sign-request`, {
          method: "POST",
          as,
          json: { signerName: "Dana", signerEmail: signerEmail() },
        })
      ).status,
    ).toBe(429);
  });
});
