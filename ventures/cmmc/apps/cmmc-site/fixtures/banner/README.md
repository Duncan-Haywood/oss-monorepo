# fixtures/banner: sources for the CMMC login banner page

Read 1 Dec 2026 for `/cmmc-login-banner` (`src/login-banner.mjs`). `test/login-banner.test.mjs` pins each
file's sha256 and finds every quotation on the page in one of them, word for word (whitespace folded).

| File | Source | How it was made |
|---|---|---|
| `nist-sp-800-171r2-3.1.9.txt` | NIST SP 800-171 Rev. 2 PDF, `https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf` | `pdftotext -layout`, requirement 3.1.9 and its discussion, line breaks joined and the page footer between them dropped |
| `ms-interactive-logon-message-text.txt` | Microsoft Learn, "Interactive logon: Message text for users attempting to log on", `https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/interactive-logon-message-text-for-users-attempting-to-log-on` (page last updated 2017-04-19) | article text from its title to "Additional resources", tags stripped, one block per line; the site's "Feedback" and "Summarize this article" buttons removed |
| `openbsd-sshd-config-banner.txt` | OpenBSD manual page `sshd_config(5)`, `https://man.openbsd.org/sshd_config` | the `Banner` entry, tags stripped, whitespace folded |

Apple's support pages answered 429 (rate limited) from the session, so the page gives no macOS steps.
