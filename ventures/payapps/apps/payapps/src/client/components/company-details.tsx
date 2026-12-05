// The company's own mailing address and telephone, saved once and filled into the "your address"
// and "telephone" blanks of every state waiver and notice (src/shared/company-contact.ts).
import type { CompanyDto } from "@shared/api/types";
import { COMPANY_CONTACT_KEYS } from "@shared/company-contact";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api, orgPath } from "../lib/api";
import { ErrorText } from "./error";

export const companyQuery = (orgId: string) => ({
  queryKey: ["company", orgId],
  queryFn: () => api<CompanyDto>(orgPath(orgId, "/company")),
});

export function CompanyDetailsCard({ orgId, canEdit }: { orgId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const company = useQuery(companyQuery(orgId));
  const [form, setForm] = useState({ mailingAddress: "", phone: "" });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (company.data) {
      setForm({
        mailingAddress: company.data.mailingAddress ?? "",
        phone: company.data.phone ?? "",
      });
    }
  }, [company.data]);
  const save = useMutation({
    mutationFn: () => api<CompanyDto>(orgPath(orgId, "/company"), { method: "PATCH", body: form }),
    onSuccess: async (d) => {
      qc.setQueryData(["company", orgId], d);
      setSaved(true);
      // Every form's prefill reads the company's address: refetch the open ones.
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["waivers"] }),
        qc.invalidateQueries({ queryKey: ["notices"] }),
        qc.invalidateQueries({ queryKey: ["miller-notice"] }),
      ]);
    },
  });

  return (
    <form
      className="card space-y-2"
      aria-label="Company details"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        save.mutate();
      }}
    >
      <h2 className="font-semibold">Company details</h2>
      <p className="text-sm text-slate-600">
        Your company's mailing address and phone, saved once. PayApps fills them into the "your
        address" and "telephone" blanks of the state lien waivers and notices (Arizona, Florida,
        Michigan, Missouri, Ohio, Texas, Wyoming and the Miller Act notice). You can still change
        them on any one form.
      </p>
      <ErrorText error={company.error ?? save.error} />
      <label className="block text-sm">
        <span className="text-slate-600">Mailing address</span>
        <textarea
          className="input"
          rows={3}
          maxLength={300}
          value={form.mailingAddress}
          disabled={!canEdit}
          placeholder={"123 Main St\nSpringfield, IL 62701"}
          onChange={(e) => setForm({ ...form, mailingAddress: e.target.value })}
        />
      </label>
      <label className="block text-sm">
        <span className="text-slate-600">Telephone</span>
        <input
          className="input"
          type="tel"
          maxLength={40}
          value={form.phone}
          disabled={!canEdit}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
      </label>
      {saved && (
        <p role="status" className="text-sm text-slate-700">
          Saved. New waivers and notices start with it.
        </p>
      )}
      {canEdit ? (
        <button className="btn" type="submit" disabled={save.isPending || company.isLoading}>
          Save company details
        </button>
      ) : (
        <p className="text-xs text-slate-500">An admin of this company can change these.</p>
      )}
    </form>
  );
}

/**
 * On a waiver or notice that asks the company's address or phone and finds none saved: where to
 * save it once, so the next form starts with it.
 */
export function CompanyAddressHint(props: {
  orgId: string;
  fields: readonly { key: string }[];
  prefill: Record<string, string | number>;
}) {
  const asks = props.fields.filter((f) => COMPANY_CONTACT_KEYS.includes(f.key));
  if (asks.length === 0 || asks.some((f) => props.prefill[f.key] !== undefined)) return null;
  return (
    <p className="text-xs text-slate-600">
      Tired of typing your address?{" "}
      <Link to="/orgs/$orgId/team" params={{ orgId: props.orgId }} className="underline">
        Save it once in Company details
      </Link>{" "}
      and every waiver and notice starts with it.
    </p>
  );
}
