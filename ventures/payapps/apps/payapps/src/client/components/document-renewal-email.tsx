// "Email GCs" on a company document (license, W-9, bonding letter...): one draft a GC holding it (or
// holding the document it renews), from the document as typed (src/shared/document-renewal-email.ts).
// Nothing is sent from PayApps: the contractor edits each draft, attaches the file (Files on the row),
// then copies it or opens it in their mail program. "Record as sent today" saves this document's holders
// with today's date for that GC's jobs (the list "Sent to…" edits), so the pay application knows the GC
// has it. The draft card is the insurance page's (GcDraft).
import type { CompanyDocumentDto, ProjectDto } from "@shared/api/types";
import {
  type BatchRenewalEmail,
  documentRenewalEmails,
  pendingRenewalEmails,
} from "@shared/document-renewal-email";
import { holdersAfterSend } from "@shared/insurance-renewal-email";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, orgPath } from "../lib/api";
import { ErrorText } from "./error";
import { GcDraft } from "./insurance-renewal-email";

export function DocumentEmailsPanel({
  orgId,
  doc,
  all,
  from,
  today,
  canEdit,
  onSaved,
}: {
  orgId: string;
  doc: CompanyDocumentDto;
  all: CompanyDocumentDto[];
  from: { name: string; company: string };
  today: string;
  canEdit: boolean;
  onSaved: () => void | Promise<void>;
}) {
  const projects = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => api<{ items: ProjectDto[] }>(orgPath(orgId, "/projects")),
  });
  const save = useMutation({
    mutationFn: (projectIds: string[]) =>
      api(orgPath(orgId, `/documents/${encodeURIComponent(doc.id)}/holders`), {
        method: "PUT",
        body: { holders: holdersAfterSend(doc.holders, projectIds, today) },
      }),
    onSuccess: onSaved,
  });
  if (projects.isLoading) return <p className="text-sm">Loading jobs…</p>;
  const emails = documentRenewalEmails(doc, all, projects.data?.items ?? [], from, today);
  if (emails.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        No GC to email: record the jobs that hold this document ("Sent to…") first.
      </p>
    );
  }
  return (
    <div className="space-y-4" data-testid="document-emails">
      <p className="text-xs text-slate-500">
        {emails[0]?.kind === "renewal"
          ? "One draft for each GC that held the document this renews."
          : "One draft for each GC recorded as holding this document."}{" "}
        Edit before sending and attach the file (Files on this row): the draft does not mention an
        attachment. It states only what was typed here, and PayApps does not check a license with
        the state board.
        {doc.kind === "w9" &&
          " A signed W-9 shows your taxpayer identification number: send it the way the GC asks for tax forms."}
      </p>
      <ErrorText error={projects.error ?? save.error} />
      {emails.map((e) => (
        <GcDraft
          key={e.gcName}
          email={e}
          canEdit={canEdit}
          pending={save.isPending}
          onMarkSent={() => save.mutate(e.projectIds)}
          what={`the ${doc.name}`}
          toPlaceholder="the GC's address for subcontractor documents"
        />
      ))}
    </div>
  );
}

/**
 * "Renewals to send" (company documents, part 5): every renewed document some GC has not been sent
 * yet, one combined draft a GC (src/shared/document-renewal-email.ts, pendingRenewalEmails). "Record
 * as sent today" adds that GC's waiting jobs to each document it names, so the GC drops off the list.
 * Nothing shows until a renewal is waiting.
 */
export function PendingRenewalsPanel({
  orgId,
  all,
  from,
  today,
  canEdit,
  onSaved,
}: {
  orgId: string;
  all: CompanyDocumentDto[];
  from: { name: string; company: string };
  today: string;
  canEdit: boolean;
  onSaved: () => void | Promise<void>;
}) {
  const projects = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => api<{ items: ProjectDto[] }>(orgPath(orgId, "/projects")),
  });
  const save = useMutation({
    mutationFn: async (email: BatchRenewalEmail) => {
      // One PUT a document: each replaces that document's whole holder list.
      for (const item of email.documents) {
        const doc = all.find((d) => d.id === item.id);
        if (!doc) continue;
        await api(orgPath(orgId, `/documents/${encodeURIComponent(doc.id)}/holders`), {
          method: "PUT",
          body: { holders: holdersAfterSend(doc.holders, item.projectIds, today) },
        });
      }
    },
    onSuccess: onSaved,
  });
  if (!projects.data) return null;
  const emails = pendingRenewalEmails(all, projects.data.items, from, today);
  if (emails.length === 0) return null;
  const docIds = new Set(emails.flatMap((e) => e.documents.map((d) => d.id)));
  const docCount = docIds.size;
  const hasW9 = all.some((d) => d.kind === "w9" && docIds.has(d.id));
  return (
    <section className="card space-y-3" data-testid="pending-renewals">
      <details>
        <summary className="cursor-pointer font-semibold">
          Renewals to send: {emails.length} {emails.length === 1 ? "GC" : "GCs"}, {docCount}{" "}
          {docCount === 1 ? "document" : "documents"}
        </summary>
        <p className="mt-2 text-xs text-slate-500">
          One draft for each GC that held a document you have since renewed, naming every renewed
          document it has not been sent yet. Edit before sending and attach the files (Files on each
          row): the draft does not mention attachments. It states only what was typed here, and
          PayApps does not check a license with the state board. "Record as sent today" ticks those
          jobs on each renewed document.
          {hasW9 &&
            " A signed W-9 shows your taxpayer identification number: send it the way the GC asks for tax forms."}
        </p>
        <ErrorText error={save.error} />
        <div className="mt-3 space-y-4">
          {emails.map((e) => (
            <div
              key={`${e.gcName}:${e.documents.map((d) => d.id).join(",")}`}
              className="space-y-1"
            >
              <p className="text-xs text-slate-600">
                For {e.gcName}: {e.documents.map((d) => d.name).join(", ")}
              </p>
              <GcDraft
                email={e}
                canEdit={canEdit}
                pending={save.isPending}
                onMarkSent={() => save.mutate(e)}
                what={e.documents.length === 1 ? `the ${e.documents[0]?.name}` : "these documents"}
                toPlaceholder="the GC's address for subcontractor documents"
              />
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
