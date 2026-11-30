// Document holders: which jobs' GCs have been sent each of the company's documents (the contractor's
// license, the W-9, the bonding letter...; src/shared/company-documents.ts has the rules), with the
// date it was sent when typed. Rows in company_document_projects; every query filters by org, and a
// job must belong to the same company as the document. The insurance page keeps certificate holders
// the same way (insurance-holders.ts).
import type { DocumentHolder } from "@shared/company-documents";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { AppContext } from "../context";
import { companyDocumentProjects, companyDocuments, projects } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";

/** One row a job, so the company's job limit bounds it; this caps one request. */
export const MAX_HOLDERS_PER_DOCUMENT = 500;

export interface DocumentHolderInput {
  projectId: string;
  sentOn?: string | null;
}

/** Every document's holders, by job name. */
export async function holdersByDocument(
  ctx: AppContext,
  orgId: string,
): Promise<Map<string, DocumentHolder[]>> {
  const rows = await ctx.db
    .select({
      documentId: companyDocumentProjects.documentId,
      projectId: companyDocumentProjects.projectId,
      sentOn: companyDocumentProjects.sentOn,
      projectName: projects.name,
      gcName: projects.gcName,
    })
    .from(companyDocumentProjects)
    .innerJoin(
      projects,
      and(
        eq(projects.id, companyDocumentProjects.projectId),
        eq(projects.orgId, companyDocumentProjects.orgId),
      ),
    )
    .where(eq(companyDocumentProjects.orgId, orgId))
    .orderBy(asc(projects.name));
  const out = new Map<string, DocumentHolder[]>();
  for (const r of rows) {
    const list = out.get(r.documentId) ?? [];
    list.push({
      projectId: r.projectId,
      projectName: r.projectName,
      gcName: r.gcName,
      sentOn: r.sentOn,
    });
    out.set(r.documentId, list);
  }
  return out;
}

/** Replaces the document's holders with `holders` (an empty list clears them). */
export async function setDocumentHolders(
  ctx: AppContext,
  orgId: string,
  documentId: string,
  userId: string,
  holders: DocumentHolderInput[],
): Promise<DocumentHolder[]> {
  const doc = await ctx.db
    .select({ id: companyDocuments.id })
    .from(companyDocuments)
    .where(and(eq(companyDocuments.id, documentId), eq(companyDocuments.orgId, orgId)))
    .get();
  if (!doc) throw notFound("Company document");
  const ids = [...new Set(holders.map((h) => h.projectId))];
  if (ids.length !== holders.length) throw badRequest("A job is listed twice");
  if (ids.length > MAX_HOLDERS_PER_DOCUMENT) {
    throw badRequest(`Up to ${MAX_HOLDERS_PER_DOCUMENT} jobs a document`);
  }
  if (ids.length > 0) {
    // In chunks: D1 caps bound parameters per statement.
    const found = new Set<string>();
    for (let i = 0; i < ids.length; i += 90) {
      const chunk = ids.slice(i, i + 90);
      const rows = await ctx.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.orgId, orgId), inArray(projects.id, chunk)));
      for (const r of rows) found.add(r.id);
    }
    if (found.size !== ids.length) throw notFound("Project");
  }
  const del = ctx.db
    .delete(companyDocumentProjects)
    .where(
      and(
        eq(companyDocumentProjects.orgId, orgId),
        eq(companyDocumentProjects.documentId, documentId),
      ),
    );
  const inserts = holders.map((h) =>
    ctx.db.insert(companyDocumentProjects).values({
      id: newId("cdh"),
      orgId,
      documentId,
      projectId: h.projectId,
      sentOn: h.sentOn ? h.sentOn : null,
      createdBy: userId,
    }),
  );
  // One batch: the old list is never half replaced.
  await ctx.db.batch([del, ...inserts]);
  return (await holdersByDocument(ctx, orgId)).get(documentId) ?? [];
}
