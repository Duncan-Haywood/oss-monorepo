# Employment Contract Checker

Free, private browser tool: paste a job offer or employment agreement and see the clauses that most often cost the signer (non-compete and non-solicit, invention assignment with no carve-out, signing-bonus repayment, forfeited bonus or commissions, equity buyback and short exercise windows, arbitration, long notice, salary that does not match what you were told), each with the change to ask for.

**Live tool:** https://marisstella.app/employment-contract-checker/

Open `index.html`. Tests: `node --test 'ventures/employment-contract-checker/**/*.test.mjs'`.

Not legal advice. It reads wording with fixed rules and does not decide enforceability in any state. See `VENTURE.yaml`.

## Known gaps

From the 2026-12-05 quality audit ([`portfolio/quality/audits/2026-12-05-employment-contract-checker.json`](../../portfolio/quality/audits/2026-12-05-employment-contract-checker.json)); the governing-law defects it found are fixed.

- A salary written without a `$` sign (`USD 165,000`) is not read, and a monthly or hourly figure is compared with the promised annual salary: both raise a false high finding. Check those by eye.
- State notes cover nine jurisdictions; Wyoming's 2025 non-compete ban and the wage-threshold states are not listed.
- "Any business that competes" is always read as broad scope, and any mention of "options" opens the equity checks.
