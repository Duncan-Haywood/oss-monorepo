// Controlled-data markings in an RFQ: CUI banners, export-control notices (ITAR, EAR, DoD
// distribution statements) and the DFARS cybersecurity clauses (252.204-7012, -7019, -7020, -7021,
// -7025) that flow CMMC down to a job shop.
//
// Two reasons to look. Our Terms ("Controlled data") ask shops not to upload CUI or ITAR/EAR
// technical data, and a buyer's packet can carry it without the estimator noticing; when a "stop"
// marking is found the RFQ page says so, offers to remove the file or the email text, and the AI
// reader is not used on it (services/rfq, extractRfq). And a DoD flow-down decides whether the shop
// can take the job at all: a 7021 or 7025 clause needs a current CMMC status at the level the
// solicitation names, posted in SPRS, before award, so it is worth knowing before an hour goes into
// the quote.
//
// This reads words, not intent. A marking found is a reason for a person to look, never a ruling
// that a file is or is not controlled; a file with no marking can still be controlled. Phrases that
// say the opposite ("No ITAR", "non-CUI", "Distribution Statement A") are reported as "check", not
// "stop", or not at all.

export type ControlledKind = "cui" | "export" | "dod-clause";
/** "stop": the Terms ask that it not be uploaded. "check": a requirement to read before quoting. */
export type ControlledSeverity = "stop" | "check";

export interface ControlledSource {
  /** "subject", "body" (the email text) or "file". */
  kind: "subject" | "body" | "file";
  /** The file's id, for "file". */
  fileId?: string;
  /** What the page calls it: "Subject", "Email text" or the file name. */
  name: string;
  text: string | null;
}

export interface ControlledMark {
  rule: string;
  kind: ControlledKind;
  severity: ControlledSeverity;
  /** What was found, in a few words: "CUI banner", "DFARS 252.204-7021 (CMMC)". */
  label: string;
  /** What it means for the shop, one or two sentences. */
  why: string;
  source: { kind: ControlledSource["kind"]; fileId?: string; name: string };
  /** The line it was found on, cut to about 140 characters. */
  excerpt: string;
  /** How many times the rule matched in this source. */
  count: number;
  /** The phrase says the opposite ("No ITAR", "non-CUI"): reported as "check". */
  negated: boolean;
}

interface Rule {
  id: string;
  kind: ControlledKind;
  severity: ControlledSeverity;
  re: RegExp;
  label: (m: RegExpExecArray) => string;
  why: string;
  /** Skip a match (Distribution Statement A, EAR99 under an ECCN rule). */
  skip?: (m: RegExpExecArray) => boolean;
}

const CUI_WHY =
  "Controlled unclassified information. Our Terms ask that CUI not be uploaded: keep it in your " +
  "own controlled system and remove it here.";
const EXPORT_WHY =
  "Export-controlled technical data. Our Terms ask that ITAR or EAR technical data not be " +
  "uploaded: keep it in your own controlled system and remove it here.";
const DIST_WHY =
  "DoD distribution statements B to F limit who may receive the document (controlled technical " +
  "information, a kind of CUI). Our Terms ask that it not be uploaded.";

const RULES: Rule[] = [
  {
    id: "cui-banner",
    kind: "cui",
    severity: "stop",
    // "CUI" as a word in capitals, with or without the "//SP-CTI" category, plus the long form.
    re: /\bCUI(?:\/\/[A-Z0-9-]+(?:\/[A-Z0-9-]+)*)?\b|controlled unclassified information/gi,
    label: (m) =>
      /controlled/i.test(m[0]) ? "CUI named" : m[0] === "CUI" ? "CUI marking" : `${m[0]} marking`,
    why: CUI_WHY,
    // Lower-case "cui" is a word in other languages and in names; only the long form may be any case.
    skip: (m) => !/controlled/i.test(m[0]) && m[0] !== m[0].toUpperCase(),
  },
  {
    id: "fouo",
    kind: "cui",
    severity: "stop",
    re: /\bFOUO\b|for official use only|\bNOFORN\b/gi,
    label: (m) => (m[0].toUpperCase() === "NOFORN" ? "NOFORN marking" : "FOUO marking"),
    why: CUI_WHY,
    skip: (m) => /^(fouo|noforn)$/i.test(m[0]) && m[0] !== m[0].toUpperCase(),
  },
  {
    id: "itar",
    kind: "export",
    severity: "stop",
    re: /\bITAR\b|international traffic in arms regulations?|arms export control act|\b22\s*C\.?\s*F\.?\s*R\.?\s*(?:parts?\s*)?(?:12\d|130)\b|\bUSML\b/gi,
    label: () => "ITAR notice",
    why: EXPORT_WHY,
    skip: (m) => /^(itar|usml)$/i.test(m[0]) && m[0] !== m[0].toUpperCase(),
  },
  {
    id: "ear",
    kind: "export",
    severity: "stop",
    re: /export administration regulations?|\b15\s*C\.?\s*F\.?\s*R\.?\s*(?:parts?\s*)?7[3-7]\d\b|\bECCN\b[\s:#.-]*([0-9][A-E][0-9]{3}[A-Za-z0-9.]*)/gi,
    label: (m) => (m[1] ? `ECCN ${m[1]}` : "EAR notice"),
    why: EXPORT_WHY,
  },
  {
    id: "export-controlled",
    kind: "export",
    severity: "stop",
    re: /\bexport[- ]controlled\b|\bexport[- ]restricted\b|whose export is restricted|export of (?:this|these|the) (?:technical )?(?:data|document|drawing)s? (?:is|are) restricted/gi,
    label: () => "Export-control notice",
    why: EXPORT_WHY,
  },
  {
    id: "ear99",
    kind: "export",
    severity: "check",
    re: /\bEAR99\b/g,
    label: () => "EAR99",
    why:
      "EAR99 items are subject to the EAR but usually need no licence; check with the customer " +
      "whether the drawing's technical data is controlled before uploading more of it.",
  },
  {
    id: "distribution",
    kind: "export",
    severity: "stop",
    re: /distribution statement\s*([A-F])\b/gi,
    label: (m) => `Distribution Statement ${(m[1] ?? "").toUpperCase()}`,
    why: DIST_WHY,
    skip: (m) => (m[1] ?? "").toUpperCase() === "A",
  },
  {
    id: "dfars-7012",
    kind: "dod-clause",
    severity: "check",
    re: /252\.204[-‐‑–]7012\b/g,
    label: () => "DFARS 252.204-7012",
    why:
      "Safeguarding covered defense information: if the buyer sends CUI with the order, it must be " +
      "kept on systems that meet NIST SP 800-171, and cyber incidents reported to DoD within 72 hours.",
  },
  {
    id: "dfars-7019-7020",
    kind: "dod-clause",
    severity: "check",
    re: /252\.204[-‐‑–]70(19|20)\b/g,
    label: (m) => `DFARS 252.204-70${m[1]}`,
    why:
      "NIST SP 800-171 DoD assessment: a current assessment score must be posted in SPRS before " +
      "award.",
  },
  {
    id: "dfars-7021-7025",
    kind: "dod-clause",
    severity: "check",
    re: /252\.204[-‐‑–]70(21|25)\b/g,
    label: (m) => `DFARS 252.204-70${m[1]} (CMMC)`,
    why:
      "CMMC: the award needs a current CMMC status at the level the solicitation names, posted in " +
      "SPRS, with the annual affirmation. Check the level before you quote.",
  },
  {
    id: "cmmc",
    kind: "dod-clause",
    severity: "check",
    re: /\bCMMC\b(?:\s*(?:Level|L)\s*([123]))?/g,
    label: (m) => (m[1] ? `CMMC Level ${m[1]}` : "CMMC named"),
    why:
      "The buyer names CMMC: the award needs a current CMMC status at that level in SPRS. Check the " +
      "level before you quote.",
  },
  {
    id: "nist-800-171",
    kind: "dod-clause",
    severity: "check",
    re: /NIST\s*(?:SP\s*)?800[-‐‑–]171/gi,
    label: () => "NIST SP 800-171",
    why: "The buyer names NIST SP 800-171, the controls CUI must be kept under.",
  },
];

/** Words just before a match that turn it round: "No ITAR", "does not contain CUI", "non-CUI". */
const NEGATION_BEFORE =
  /\b(?:no|non|not|nor|without|free of|n't contain|contains? no)\b[\s\w/-]{0,12}$/i;
/** Words just after: "ITAR-free", "CUI: none", "ITAR: No". */
const NEGATION_AFTER = /^[\s:-]{0,3}(?:free|exempt|none|n\/a|no\b)/i;

const MAX_TEXT = 400_000;
const MAX_MARKS = 60;
const EXCERPT = 140;

function lineAround(text: string, at: number, len: number): string {
  const start = text.lastIndexOf("\n", at) + 1;
  const endNl = text.indexOf("\n", at + len);
  const end = endNl === -1 ? text.length : endNl;
  let line = text.slice(start, end).replace(/\s+/g, " ").trim();
  if (line.length > EXCERPT) {
    const rel = Math.max(0, at - start - 50);
    line = `${rel > 0 ? "…" : ""}${line.slice(rel, rel + EXCERPT).trim()}…`;
  }
  return line;
}

function negatedAt(text: string, at: number, len: number): boolean {
  const before = text.slice(Math.max(0, at - 40), at);
  // Only within the same line or sentence.
  const tail = before.split(/[\n.;]/).pop() ?? "";
  if (NEGATION_BEFORE.test(tail)) return true;
  return NEGATION_AFTER.test(text.slice(at + len, at + len + 12));
}

/** Every marking in the RFQ's subject, email text and files, one entry per rule and source. */
export function scanControlledData(sources: ControlledSource[]): ControlledMark[] {
  const marks: ControlledMark[] = [];
  for (const src of sources) {
    const text = (src.text ?? "").slice(0, MAX_TEXT);
    if (!text.trim()) continue;
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      let first: { m: RegExpExecArray; negated: boolean } | null = null;
      let firstPlain: { m: RegExpExecArray } | null = null;
      let count = 0;
      for (let m = rule.re.exec(text); m; m = rule.re.exec(text)) {
        if (m[0].length === 0) {
          rule.re.lastIndex++;
          continue;
        }
        if (rule.skip?.(m)) continue;
        count++;
        const negated = negatedAt(text, m.index, m[0].length);
        if (!first) first = { m, negated };
        if (!negated && !firstPlain) firstPlain = { m };
      }
      if (!first) continue;
      // One plain (not negated) match is enough to stop; the excerpt shows that one.
      const shown = firstPlain?.m ?? first.m;
      const negated = !firstPlain;
      marks.push({
        rule: rule.id,
        kind: rule.kind,
        severity: negated ? "check" : rule.severity,
        label: rule.label(shown),
        why: negated
          ? "The text says it is not controlled. Confirm with the customer before you rely on it."
          : rule.why,
        source: {
          kind: src.kind,
          ...(src.fileId ? { fileId: src.fileId } : {}),
          name: src.name,
        },
        excerpt: lineAround(text, shown.index, shown[0].length),
        count,
        negated,
      });
      if (marks.length >= MAX_MARKS) return marks;
    }
  }
  return marks;
}

/** True when some source carries a marking the Terms ask not to upload. */
export function hasStopMark(marks: ControlledMark[]): boolean {
  return marks.some((m) => m.severity === "stop");
}

/** The sources (by kind and file id) that carry a "stop" marking, for the remove buttons. */
export function stopSources(marks: ControlledMark[]): ControlledMark["source"][] {
  const seen = new Set<string>();
  const out: ControlledMark["source"][] = [];
  for (const m of marks) {
    if (m.severity !== "stop") continue;
    const key = `${m.source.kind}:${m.source.fileId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(m.source);
  }
  return out;
}

/** The warning on an RFQ that was read by rules because it carries a "stop" marking. */
export const CONTROLLED_RULES_NOTE =
  "Read by rules, not AI: this RFQ carries a CUI or export-control marking, so it was not sent " +
  "to the AI reader. Our Terms ask that such data not be uploaded; remove the marked files or " +
  "email text from the RFQ (Controlled data, above) and keep them in your own controlled system.";
