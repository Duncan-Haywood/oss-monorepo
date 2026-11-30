# VSME Report Builder

Free, private browser tool for small EU suppliers whose customers or banks ask for ESG data: fill in energy, emissions, workforce, safety and pay figures and get a draft **VSME Basic Module** report (disclosures B1 to B11), a completeness check per disclosure, and flags where the figures contradict each other.

**Live tool:** https://marisstella.app/vsme-report-builder/

After using this, you have a draft sustainability report to send a customer, with the gaps named, which used to mean reading a 100-page standard and building a spreadsheet.

- `calc.mjs`: the engine (field list, completeness, consistency checks, derived figures, Markdown report). `node --test` runs its tests.
- Blank is "not reported", never zero; a typed 0 is a reported zero.
- Emission factors are not supplied: the tool asks you to name the source.

**Limits (read before relying on it).** Written 2026-10-26 from secondary summaries of EFRAG's VSME standard (December 2024); the standard's own text could not be fetched from the build host, so datapoint wording and required fields are ours. On 2026-11-30 (quality round 126) the B3 and B9 formulas were checked against EFRAG's post-consultation text (SR TEG paper 05-02, 26 September 2024): the accident rate is now per 200,000 hours as that text defines it (it was per million hours, five times too high), and GHG intensity (total GHG / turnover) is now computed. No real SME's report has been run through it. B2, B4, B5 and B6 are shallow. The Comprehensive Module is not covered. Next: check each datapoint against the standard's text, add the optional Scope 2 market-based figure and the micro-undertaking thresholds, and try it on a real supplier questionnaire.

**No warranty.** Free and as-is; not legal, tax, accounting or compliance advice. Nothing leaves your browser. See `VENTURE.yaml`.

## Known gaps

From the 2026-11-30 audit ([`portfolio/quality/audits/2026-11-30-vsme-report-builder.json`](../../portfolio/quality/audits/2026-11-30-vsme-report-builder.json)), checked against the same EFRAG text: the form does not yet ask for B8 employee turnover rate, country of the employment contract or the number of non-employees; B10 whether pay is above the applicable minimum wage; or B5 the area (ha) of sites in or near biodiversity-sensitive areas. A disclosure can show "complete" without them. The December 2024 standard's own text has not been compared line by line.
