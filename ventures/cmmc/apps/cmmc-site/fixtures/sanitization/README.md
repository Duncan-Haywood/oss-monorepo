# Media sanitization sources

Saved 2026-11-30 for `src/media-sanitization.mjs` (the free media sanitization log). All three are
works of the US government. `test/media-sanitization.test.mjs` checks the log's columns and the
certificate sheet against them, so the template cannot drift from what NIST lists.

- `nist-sp-800-88r2-4.6-appendix-c.txt`: SP 800-88 Rev. 2 (September 2025), section 4.6 (the
  details a certificate of sanitization should record) and the text of the Appendix C sample form.
- `nist-sp-800-88r2-faq-q6-q8.txt`: the Rev. 2 FAQ (16 July 2026), Q6 (no multi-pass overwrite)
  and Q8 (degaussing is a purge technique, not destroy, and can fail on flash).
- `csrc-sp-800-88r1-withdrawn.txt`: the CSRC page for Rev. 1 says it was withdrawn on
  26 September 2025 and superseded by Rev. 2.
