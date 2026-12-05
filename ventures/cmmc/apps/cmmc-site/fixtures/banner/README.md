# fixtures/banner: sources for the CMMC login banner page

Read 1 Dec 2026 for `/cmmc-login-banner` (`src/login-banner.mjs`). `test/login-banner.test.mjs` pins each
file's sha256 and finds every quotation on the page in one of them, word for word (whitespace folded).

| File | Source | How it was made |
|---|---|---|
| `nist-sp-800-171r2-3.1.9.txt` | NIST SP 800-171 Rev. 2 PDF, `https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf` | `pdftotext -layout`, requirement 3.1.9 and its discussion, line breaks joined and the page footer between them dropped |
| `ms-interactive-logon-message-text.txt` | Microsoft Learn, "Interactive logon: Message text for users attempting to log on", `https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/interactive-logon-message-text-for-users-attempting-to-log-on` (page last updated 2017-04-19) | article text from its title to "Additional resources", tags stripped, one block per line; the site's "Feedback" and "Summarize this article" buttons removed |
| `openbsd-sshd-config-banner.txt` | OpenBSD manual page `sshd_config(5)`, `https://man.openbsd.org/sshd_config` | the `Banner` entry, tags stripped, whitespace folded |

| `mscp-os_policy_banner_loginwindow_enforce.yaml.txt` | NIST macOS Security Compliance Project, `https://github.com/usnistgov/macos_security/blob/main/rules/os/os_policy_banner_loginwindow_enforce.yaml`, commit `cc1cc8c857fab06877e7fc5cb52ae217efdea1fc` (CC BY 4.0) | the rule file as cloned, byte for byte; read 2 Dec 2026. `.txt` so Biome does not reformat it |
| `mscp-os_policy_banner_ssh_enforce.yaml.txt` | same project, `rules/os/os_policy_banner_ssh_enforce.yaml`, same commit | as above |

Apple's support guides still answered 429 (rate limited) on 2 Dec 2026, so the macOS steps come from NIST's macOS
Security Compliance Project, which is written with Apple and whose two banner rules map to AC.L2-3.1.9. The work
is licensed CC BY 4.0; the page credits it in its source list.
