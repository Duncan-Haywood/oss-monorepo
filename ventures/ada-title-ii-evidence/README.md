# ADA Title II Website Accessibility Evidence

Small-city and special-district webmasters and IT staff can look up their exact ADA Title II website compliance date and turn an `axe-core` JSON scan into a dated evidence record, split into what WCAG 2.1 AA actually requires versus best-practice extras. The tool reports what the supplied automated test found and what date applies to the entity described; it does not claim that a site is compliant.

**Live tool:** https://marisstella.app/ada-title-ii-evidence/

## Run it

Open `deadline.html`, pick your entity type (a city, county, independent school district or other government, or a special district government such as a water or fire district) and, if it's not a special district, enter its population. A school district is not a special district under 28 CFR 35.104, so it uses its own population. It shows the exact date — April 26, 2027 for entities at or above 50,000 population, April 26, 2028 for everyone else — sourced to the Department of Justice's 2026 rule extension, with a link to the Federal Register notice and ada.gov's own fact sheet. **Copy result** hands the reading to an email or a council memo.

Open `index.html`, paste the JSON exported by axe-core against your site, and choose **Generate evidence record**. Findings are split into rules tagged `wcag2a`/`wcag2aa`/`wcag21a`/`wcag21aa` — the WCAG 2.1 AA set the DOJ rule actually adopts — and everything else, so a reader isn't left guessing which findings are the legal minimum and which are extra credit (WCAG 2.2, AAA, or axe's own best-practice rules). Use **Copy record** for a council memo or contractor handoff, or **Download .txt** for a dated file. No account, network call, or API key is required.

Everything runs in the browser. The JSON and the population figure you enter are never uploaded, and there are no cookies or analytics vendors. Both pages keep anonymous aggregate counts in localStorage (`report_generated`, `report_copied`, `report_downloaded` on the evidence page; `deadline_looked_up`, `deadline_copied` on the lookup), each with a visible opt-out. GitHub Sponsors is optional and does not change what the tool does.

**No warranty.** This tool is provided free and as-is, without warranty of any kind, express or implied. It is not legal, tax, financial, or compliance advice, and it does not replace a qualified professional. **You are responsible for reviewing and verifying its output before relying on it**, and for meeting any obligation it helps you prepare for. To the maximum extent permitted by law, the authors accept no liability for any loss or damage arising from its use. The deadline dates are read from a published federal rule (cited on the page) as of 2026-09-07; interim rules can change, so confirm the current date with your own counsel or ADA coordinator before relying on it.

## Opportunity assessment

The target user is a webmaster, IT lead, or accessibility coordinator at a small city, county, school district, water/fire/transit special district, or similar public entity — someone who searches "ADA title II deadline for my city" or "WCAG 2.1 AA government website checker" because the DOJ's April 2026 rule extension (pushing dates to April 2027/2028) is recent news most of this audience has not yet fully absorbed. That deadline is the distribution channel: it drives active search volume right now, and it recurs (state municipal leagues, ICMA, and school-IT mailing lists cover it), unlike a generic accessibility pitch with no forcing date. This niche is distinct from `shopify-a11y-evidence`: different regulation (ADA Title II vs. private commercial sites), different buyer (government IT vs. e-commerce merchants/agencies), and a different standard framing (WCAG 2.1 AA specifically, not axe's default rule set) — confirmed against `portfolio/pipeline/duplicate_check.py` before writing this up (no match above 0.14).

Positioning stays in the evidence lane this portfolio already uses successfully (`cra-evidence-desk`, `backup-verification-evidence`, `dns-configuration-evidence`): report what was tested and when, split by legal relevance, never a determination that the entity is or isn't compliant. The main risks are a reader treating either page as legal advice or the date as fixed forever (both pages state the caveat and link the primary source so the reader can re-verify), and axe-core's own coverage gap (most WCAG failures need manual/assistive-technology testing, which every mention of "automated testing typically finds a minority of issues" exists to flag). Low variable cost: static pages, no server, no per-user cost. Future revenue path, if this finds a buyer, would be a hosted multi-page crawl or a scheduled re-check tier — not needed for the free core to be useful.

## Known gaps

From the [2026-12-03 quality audit](../../portfolio/quality/audits/2026-12-03-ada-title-ii-evidence.json):

- The pages do not list the 28 CFR 35.201 exceptions (archived web content, preexisting conventional electronic documents, third-party content, individualized password-protected documents, preexisting social media posts).
- An unknown entity type falls through to the general-government path instead of being rejected.
