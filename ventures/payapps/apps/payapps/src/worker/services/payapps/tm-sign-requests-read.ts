// The latest emailed signature request per T&M ticket, as the log and the ticket show it. Kept apart
// from tm-sign-requests.ts (which writes, and imports the ticket service) so the ticket service can
// read requests without an import cycle.
import type { TmSignRequestDto } from "@shared/api/types";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { AppContext } from "../../context";
import { allInChunks } from "../../db/in-chunks";
import { tmSignRequests, user } from "../../db/schema";

type RequestRow = typeof tmSignRequests.$inferSelect;

export function signRequestDto(
  r: RequestRow,
  sentByName: string | null,
  now: Date,
): TmSignRequestDto {
  const expired = r.status === "pending" && r.expiresAt.getTime() <= now.getTime();
  return {
    id: r.id,
    signerName: r.signerName,
    signerEmail: r.signerEmail,
    status: expired ? "expired" : r.status,
    emailSent: r.emailSent,
    sentByName,
    sentAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    signedAt: r.signedAt ? r.signedAt.toISOString() : null,
  };
}

/** Ticket id -> its newest request, for one job (or one ticket of it). */
export async function signRequestsByTicket(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  ticketId?: string,
): Promise<Map<string, TmSignRequestDto>> {
  const list = await ctx.db
    .select()
    .from(tmSignRequests)
    .where(
      and(
        eq(tmSignRequests.orgId, orgId),
        eq(tmSignRequests.projectId, projectId),
        ...(ticketId ? [eq(tmSignRequests.ticketId, ticketId)] : []),
      ),
    )
    .orderBy(desc(tmSignRequests.createdAt))
    .all();
  const newest = new Map<string, RequestRow>();
  for (const r of list) if (!newest.has(r.ticketId)) newest.set(r.ticketId, r);
  const ids = [
    ...new Set([...newest.values()].map((r) => r.sentBy).filter((x): x is string => !!x)),
  ];
  const names =
    ids.length === 0
      ? []
      : await allInChunks(ids, (slice) =>
          ctx.db
            .select({ id: user.id, name: user.name })
            .from(user)
            .where(inArray(user.id, slice))
            .all(),
        );
  const byId = new Map(names.map((u) => [u.id, u.name]));
  const now = ctx.now();
  return new Map(
    [...newest].map(([id, r]) => [
      id,
      signRequestDto(r, r.sentBy ? (byId.get(r.sentBy) ?? null) : null, now),
    ]),
  );
}
