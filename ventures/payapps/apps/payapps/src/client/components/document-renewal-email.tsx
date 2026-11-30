// "Email GCs" on a company document (license, W-9, bonding letter...): one draft a GC holding it (or
// holding the document it renews), from the document as typed (src/shared/document-renewal-email.ts).
// Nothing is sent from PayApps: the contractor edits each draft, attaches the file (Files on the row),
// then copies it or opens it in their mail program. "Record as sent today" saves this document's holders
// with today's date for that GC's jobs (the list "Sent to…" edits), so the pay application knows the GC
// has it. The draft card is the insurance page's (GcDraft).
import type { CompanyDocumentDto, ProjectDto } from "@shared/api/types";
import { documentRenewalEmails } from "@shared/document-renewal-email";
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
