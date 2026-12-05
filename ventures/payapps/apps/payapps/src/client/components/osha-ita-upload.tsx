// The 300A as the CSV OSHA's Injury Tracking Application takes by file upload (src/shared/osha-ita.ts).
// Built here in the browser from the saved year's facts and totals, because the file needs the
// company's EIN and PayApps never keeps one: the EIN is held in this component's state only, never
// saved and never sent to PayApps.
import type { OshaYearDto } from "@shared/api/types";
import { type ItaEstablishment, itaCsv, itaProblems, itaRow } from "@shared/osha-ita";
import type { OshaSummary } from "@shared/osha-log";
import { useState } from "react";

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function itaEstablishment(
  s: OshaYearDto,
  companyName: string,
  ein: string,
): ItaEstablishment {
  return {
    year: s.year,
    establishmentName: s.establishmentName,
    ein,
    companyName,
    street: s.establishmentStreet,
    city: s.establishmentCity,
    state: s.establishmentState,
    zip: s.establishmentZip,
    naics: s.naics,
    peakEmployees: s.peakEmployees,
    averageEmployees: s.averageEmployees,
    hoursWorked: s.hoursWorked,
  };
}

export function OshaItaUpload(props: {
  settings: OshaYearDto;
  summary: OshaSummary;
  companyName: string;
  /** true when the company files the 300A electronically; null when not known. */
  mustFile: boolean | null;
  submitBy: string;
}) {
  const [ein, setEin] = useState("");
  const e = itaEstablishment(props.settings, props.companyName, ein);
  const problems = itaProblems(e, props.summary);
  const blocking = problems.filter((p) => p.blocking);
  const warnings = problems.filter((p) => !p.blocking);
  const year = props.settings.year;
  return (
    <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
      <h3 className="font-semibold">File the {year} summary with OSHA (file upload)</h3>
      <p className="text-slate-600">
        {props.mustFile
          ? `Your company files the 300A on OSHA's Injury Tracking Application by ${props.submitBy}. `
          : ""}
        This builds the CSV that the Injury Tracking Application's "Upload CSV" takes, in OSHA's
        Establishment and Form 300A format, from the facts saved above and the year's totals. Sign
        in at osha.gov/injuryreporting and upload it there; PayApps does not file it for you. You
        can try the file first on OSHA's test site (preview.osha.gov/injuryreporting/ita), which
        does not count as filing.
      </p>
      <label className="block max-w-xs">
        <span className="text-xs text-slate-500">Company EIN (not saved)</span>
        <input
          className="input"
          inputMode="numeric"
          autoComplete="off"
          placeholder="12-3456789"
          value={ein}
          onChange={(ev) => setEin(ev.target.value)}
        />
      </label>
      <p className="text-xs text-slate-500">
        The EIN goes into the file only: it is not saved and never sent to PayApps.
      </p>
      {blocking.length > 0 && (
        <div>
          <p className="text-amber-800">Before OSHA will take the file:</p>
          <ul className="list-disc pl-5 text-amber-800">
            {blocking.map((p) => (
              <li key={`${p.field}-${p.message}`}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div>
          <p className="text-slate-700">OSHA will question these; check them, then file:</p>
          <ul className="list-disc pl-5 text-slate-700">
            {warnings.map((p) => (
              <li key={`${p.field}-${p.message}`}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        className="btn"
        disabled={blocking.length > 0}
        onClick={() => download(itaCsv([itaRow(e, props.summary)]), `osha-ita-300a-${year}.csv`)}
      >
        Download the {year} 300A upload file (CSV)
      </button>
      <p className="text-xs text-slate-500">
        Upload the file as downloaded: opening and saving it in Excel drops the leading zeros of a
        ZIP code or EIN, and OSHA then rejects it. The establishment's name must match the one
        already on your ITA account, if you have filed before.
      </p>
    </div>
  );
}
