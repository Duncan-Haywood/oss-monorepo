// A later email in an emailed RFQ's thread (services/inbound, threadParent): the customer's model or
// drawing sent after the RFQ, and what they wrote above the quoted message, go onto that RFQ, from the same sender only, never onto a quoted or
// archived RFQ, never on a failed DMARC check, and a redelivery adds nothing.
import { env } from "cloudflare:workers";
import type { InboundEmailDto, RfqDetailDto, RfqDto } from "@shared/api";
import { createAppContext, testFakes } from "@worker/context";
import { rfqs, user } from "@worker/db/schema";
import { receiveEmail } from "@worker/services/inbound";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { DRAWING_TEXT, RFQ_EMAIL } from "../fixtures/rfq";
import { api, json, setupTenant, testDb } from "./helpers";

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const DANA = "dana.ortiz@example-robotics.test";

function message(opts: {
  messageId: string;
  from?: string;
  headers?: string[];
  files: { name: string; type: string; body: string }[];
  text?: string;
}) {
  const lines = [
    `From: Dana Ortiz <${opts.from ?? DANA}>`,
    "To: shop",
    "Subject: RFQ - brackets and spacers",
    `Message-ID: ${opts.messageId}`,
    ...(opts.headers ?? []),
    'Content-Type: multipart/mixed; boundary="b"',
    "",
    "--b",
    "Content-Type: text/plain; charset=utf-8",
    "",
    opts.text ?? RFQ_EMAIL,
  ];
  for (const f of opts.files) {
    lines.push(
      "--b",
      `Content-Type: ${f.type}; name="${f.name}"`,
      `Content-Disposition: attachment; filename="${f.name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      b64(f.body),
    );
  }
  lines.push("--b--");
  return new TextEncoder().encode(lines.join("\r\n"));
}

const DRAWING = { name: "BRK-1001.pdf", type: "application/pdf", body: DRAWING_TEXT };
const NOTES = { name: "BRK-1001-notes.txt", type: "text/plain", body: "Deburr all edges. Rev B." };

async function send(to: string, raw: Uint8Array, from = DANA, auth?: string) {
  return receiveEmail(createAppContext(env), {
    from,
    to,
    rawSize: raw.byteLength,
    raw,
    authenticationResults: auth,
  });
}

async function setup() {
  const t = await setupTenant();
  const dto = await json<InboundEmailDto>(
    api(t.path("/inbound-email/rotate"), { method: "POST", as: t.userId }),
  );
  if (!dto.address) throw new Error("no address");
  const first = await send(dto.address, message({ messageId: "<rfq1@x.test>", files: [DRAWING] }));
  if (!first.ok) throw new Error("refused");
  return { t, address: dto.address, rfqId: first.rfqId };
}

const reply = (messageId: string, extra: Partial<Parameters<typeof message>[0]> = {}) =>
  message({
    messageId,
    headers: ["In-Reply-To: <rfq1@x.test>", "References: <rfq1@x.test>"],
    text: "Here is the notes file I forgot.\r\n\r\n> earlier text",
    files: [DRAWING, NOTES],
    ...extra,
  });

describe("a later email in an emailed RFQ's thread", () => {
  it("adds its new files to the open RFQ, notes it, and a redelivery adds nothing", async () => {
    const { t, address, rfqId } = await setup();
    const r = await send(address, reply("<rfq2@x.test>"));
    expect(r).toEqual({ ok: true, rfqId, duplicate: false, followUp: true });

    const rfq = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    // The drawing it re-attached is the same bytes, so only the new file is stored.
    expect(rfq.files.map((f) => f.fileName)).toEqual(["BRK-1001.pdf", "BRK-1001-notes.txt"]);
    expect(rfq.intakeNotes).toEqual([
      `A later email in this thread from ${DANA} added BRK-1001-notes.txt and its message (at the end of the email text).`,
    ]);
    // Only the new line, not the quoted earlier text.
    expect(
      rfq.bodyText.endsWith(
        `--- Later email in this thread from ${DANA} ---\nHere is the notes file I forgot.`,
      ),
    ).toBe(true);
    expect(rfq.bodyText).not.toContain("> earlier text");
    const list = await json<{ items: RfqDto[] }>(api(t.path("/rfqs"), { as: t.userId }));
    expect(list.items).toHaveLength(1);

    const again = await send(address, reply("<rfq2@x.test>"));
    expect(again).toEqual({ ok: true, rfqId, duplicate: true, followUp: true });
    const after = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(after.files).toHaveLength(2);
    expect(after.intakeNotes).toHaveLength(1);
    expect(after.bodyText).toBe(rfq.bodyText);
  });

  it("adds a text-only reply's new text to the RFQ instead of opening another", async () => {
    const { t, address, rfqId } = await setup();
    // The AI read it already: the note asks for another read.
    await testDb().update(rfqs).set({ status: "extracted" }).where(eq(rfqs.id, rfqId));
    const text =
      "Make that 200 pcs of BRK-1001, and anodize clear.\r\n\r\nOn Tue, Nov 24, 2026 at 9:02 AM Shop <rfq@shop.test> wrote:\r\n> Thanks, we will quote it.";
    const r = await send(address, reply("<t1@x.test>", { files: [], text }));
    expect(r).toEqual({ ok: true, rfqId, duplicate: false, followUp: true });

    const rfq = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(rfq.files).toHaveLength(1);
    expect(rfq.bodyText.startsWith(RFQ_EMAIL.trim().slice(0, 40))).toBe(true);
    expect(
      rfq.bodyText.endsWith(
        `--- Later email in this thread from ${DANA} ---\nMake that 200 pcs of BRK-1001, and anodize clear.`,
      ),
    ).toBe(true);
    expect(rfq.bodyText).not.toContain("we will quote it");
    expect(rfq.intakeNotes).toEqual([
      `A later email in this thread from ${DANA} added its message (at the end of the email text). Press Re-extract to include it.`,
    ]);
    const list = await json<{ items: RfqDto[] }>(api(t.path("/rfqs"), { as: t.userId }));
    expect(list.items).toHaveLength(1);

    // A redelivery, and a reply that is only the quoted message, add nothing.
    const again = await send(address, reply("<t1@x.test>", { files: [], text }));
    expect(again).toEqual({ ok: true, rfqId, duplicate: true, followUp: true });
    const quoted = await send(
      address,
      reply("<t2@x.test>", { files: [], text: "> Make that 200 pcs\r\n> of BRK-1001" }),
    );
    expect(quoted).toEqual({ ok: true, rfqId, duplicate: true, followUp: true });
    const after = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(after.bodyText).toBe(rfq.bodyText);
    expect(after.intakeNotes).toHaveLength(1);
  });

  it("tells members who asked that files were added, once, not that a new RFQ arrived", async () => {
    const { t, address, rfqId } = await setup();
    await json<InboundEmailDto>(
      api(t.path("/inbound-email/notify"), { method: "PUT", as: t.userId, json: { notify: true } }),
    );
    const me = (await testDb().select().from(user).where(eq(user.id, t.userId)).get())?.email ?? "";
    const mine = (since: number) =>
      testFakes.email.sent.slice(since).filter((m) => m.to.includes(me));
    const before = testFakes.email.sent.length;
    await send(address, reply("<rfq2@x.test>"));
    const sent = mine(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe("Files added to an RFQ by email: RFQ - brackets and spacers");
    expect(sent[0]?.text).toContain(
      "its files were added to that RFQ, and its message to the end of the RFQ's email text.",
    );
    expect(sent[0]?.text).toContain('press "Extract with AI"');
    expect(sent[0]?.text).toContain(`/rfqs/${rfqId}`);
    expect(sent[0]?.text).toContain("Files: 1 stored");

    // A redelivery adds nothing and mails nobody.
    const mid = testFakes.email.sent.length;
    await send(address, reply("<rfq2@x.test>"));
    expect(mine(mid)).toHaveLength(0);
  });

  it("tells members who asked that a text-only reply was added, without its text", async () => {
    const { t, address, rfqId } = await setup();
    await testDb().update(rfqs).set({ status: "extracted" }).where(eq(rfqs.id, rfqId));
    await json<InboundEmailDto>(
      api(t.path("/inbound-email/notify"), { method: "PUT", as: t.userId, json: { notify: true } }),
    );
    const me = (await testDb().select().from(user).where(eq(user.id, t.userId)).get())?.email ?? "";
    const mine = (since: number) =>
      testFakes.email.sent.slice(since).filter((m) => m.to.includes(me));
    const text = "Make that 200 pcs, see https://evil.example.test/x\r\n\r\n> earlier text";
    const before = testFakes.email.sent.length;
    await send(address, reply("<n1@x.test>", { files: [], text }));
    const sent = mine(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe(
      "A reply was added to an RFQ by email: RFQ - brackets and spacers",
    );
    expect(sent[0]?.text).toContain("its message was added to the end of that RFQ's email text");
    expect(sent[0]?.text).toContain("Files: none");
    expect(sent[0]?.text).toContain('press "Re-extract"');
    expect(sent[0]?.text).toContain(`/rfqs/${rfqId}`);
    // A notice, not a relay: the buyer's words and link never go out from our domain.
    expect(sent[0]?.text).not.toContain("200 pcs");
    expect(sent[0]?.text).not.toContain("evil");

    // A redelivery, and a reply that is only the quoted message, mail nobody.
    const mid = testFakes.email.sent.length;
    await send(address, reply("<n1@x.test>", { files: [], text }));
    await send(address, reply("<n2@x.test>", { files: [], text: "> Make that 200 pcs" }));
    expect(mine(mid)).toHaveLength(0);
  });

  it("finds the RFQ through References when In-Reply-To names a later message", async () => {
    const { address, rfqId } = await setup();
    const r = await send(
      address,
      reply("<rfq3@x.test>", {
        headers: [
          "In-Reply-To: <shop-reply@shop.test>",
          "References: <rfq1@x.test> <shop-reply@shop.test>",
        ],
      }),
    );
    expect(r).toMatchObject({ ok: true, rfqId, followUp: true });
  });

  it("opens a new RFQ for another sender, a quoted or archived RFQ or a failed DMARC check", async () => {
    const { t, address, rfqId } = await setup();
    const other = "buyer@elsewhere.test";
    const fromOther = await send(address, reply("<o1@x.test>", { from: other }), other);
    expect(fromOther.ok && fromOther.rfqId).not.toBe(rfqId);

    const forged = await send(
      address,
      reply("<o2@x.test>"),
      DANA,
      "mx.cloudflare.net; spf=fail; dkim=none; dmarc=fail header.from=example-robotics.test",
    );
    expect(forged.ok && forged.rfqId).not.toBe(rfqId);

    const otherText = await send(address, reply("<o3@x.test>", { from: other, files: [] }), other);
    expect(otherText.ok && otherText.rfqId).not.toBe(rfqId);

    for (const status of ["quoted", "archived"] as const) {
      await testDb().update(rfqs).set({ status }).where(eq(rfqs.id, rfqId));
      const r = await send(address, reply(`<s-${status}@x.test>`));
      expect(r.ok && r.rfqId).not.toBe(rfqId);
    }
    const orig = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(orig.files).toHaveLength(1);
    expect(orig.intakeNotes).toEqual([]);
    expect(orig.bodyText).not.toContain("Later email");
  });

  it("adds a verified colleague's reply at the buyer's company domain, credited to them", async () => {
    const { t, address, rfqId } = await setup();
    const sam = "sam.lee@example-robotics.test";
    const pass = `mx.cloudflare.net; spf=pass smtp.mailfrom=${sam}; dkim=pass header.d=example-robotics.test; dmarc=pass header.from=example-robotics.test`;
    const r = await send(
      address,
      reply("<c1@x.test>", {
        from: sam,
        files: [],
        text: "Sam here: rev C is the one.\r\n\r\n> old",
      }),
      sam,
      pass,
    );
    expect(r).toEqual({ ok: true, rfqId, duplicate: false, followUp: true });
    const rfq = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(
      rfq.bodyText.endsWith(
        `--- Later email in this thread from ${sam} ---\nSam here: rev C is the one.`,
      ),
    ).toBe(true);
    expect(rfq.intakeNotes).toEqual([
      `A later email in this thread from ${sam} added its message (at the end of the email text).`,
    ]);
    const list = await json<{ items: RfqDto[] }>(api(t.path("/rfqs"), { as: t.userId }));
    expect(list.items).toHaveLength(1);
  });

  it("opens a new RFQ for an unverified colleague, a subdomain, or two people at a free mailbox", async () => {
    const { t, address, rfqId } = await setup();
    const sam = "sam.lee@example-robotics.test";
    // No Authentication-Results from Cloudflare: the colleague's address is only claimed.
    const claimed = await send(address, reply("<u1@x.test>", { from: sam }), sam);
    expect(claimed.ok && claimed.rfqId).not.toBe(rfqId);
    // SPF passes for the envelope but the From domain's DMARC fails: refused as forged.
    const spoof = await send(
      address,
      reply("<u2@x.test>", { from: sam }),
      sam,
      "mx.cloudflare.net; spf=pass smtp.mailfrom=sam.lee@example-robotics.test; dmarc=fail header.from=example-robotics.test",
    );
    expect(spoof.ok && spoof.rfqId).not.toBe(rfqId);
    const sub = "x@mail.example-robotics.test";
    const fromSub = await send(
      address,
      reply("<u3@x.test>", { from: sub }),
      sub,
      `mx.cloudflare.net; spf=pass smtp.mailfrom=${sub}; dmarc=pass header.from=mail.example-robotics.test`,
    );
    expect(fromSub.ok && fromSub.rfqId).not.toBe(rfqId);

    const ann = "ann.buyer@gmail.com";
    const first = await send(
      address,
      message({ messageId: "<g1@x.test>", from: ann, files: [DRAWING] }),
      ann,
    );
    if (!first.ok) throw new Error("refused");
    const bob = "bob.someone@gmail.com";
    const stranger = await send(
      address,
      reply("<g2@x.test>", {
        from: bob,
        headers: ["In-Reply-To: <g1@x.test>", "References: <g1@x.test>"],
      }),
      bob,
      `mx.cloudflare.net; spf=pass smtp.mailfrom=${bob}; dkim=pass header.d=gmail.com; dmarc=pass header.from=gmail.com`,
    );
    expect(stranger.ok && stranger.rfqId).not.toBe(first.rfqId);

    for (const id of [rfqId, first.rfqId]) {
      const orig = await json<RfqDetailDto>(api(t.path(`/rfqs/${id}`), { as: t.userId }));
      expect(orig.intakeNotes).toEqual([]);
      expect(orig.bodyText).not.toContain("Later email");
    }
  });

  it("still finds the sender's RFQ when the envelope is a mailing service's bounce address", async () => {
    const { address, rfqId } = await setup();
    const bounce = "bounces+123@mailer.example-esp.test";
    const r = await send(
      address,
      reply("<b1@x.test>"),
      bounce,
      `mx.cloudflare.net; spf=pass smtp.mailfrom=${bounce}; dkim=pass header.d=example-robotics.test; dmarc=pass header.from=example-robotics.test`,
    );
    expect(r).toMatchObject({ ok: true, rfqId, followUp: true });
  });
  it("shows what a later email added since the last read, and the parts a re-read keeps", async () => {
    const { t, address, rfqId } = await setup();
    const fresh = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(fresh.sinceRead).toBeNull(); // never read
    const ex = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfqId}/extract`), { method: "POST", as: t.userId }),
    );
    expect(ex.sinceRead).toBeNull();
    const brk = ex.parts.find((p) => p.partNumber === "BRK-1001");
    if (!brk) throw new Error("no BRK-1001");
    await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfqId}/parts/${brk.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { confirmed: true },
      }),
    );

    const text = "Make that 200 pcs of BRK-1001.\r\n\r\n> earlier text";
    await send(address, reply("<since1@x.test>", { text }));
    const rfq = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfqId}`), { as: t.userId }));
    expect(rfq.sinceRead).toEqual({
      text: `--- Later email in this thread from ${DANA} ---\nMake that 200 pcs of BRK-1001.`,
      fileNames: ["BRK-1001-notes.txt"],
      keptParts: ["BRK-1001"],
    });

    // A re-read takes it in: nothing is new any more.
    const again = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfqId}/extract`), { method: "POST", as: t.userId }),
    );
    expect(again.sinceRead).toBeNull();
  });
});
