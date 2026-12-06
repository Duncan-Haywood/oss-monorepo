---
kind: note
date: 2026-12-03
---
# Hreflang sweep: 5,705 venture pages, 5 broken sets fixed

**Why.** The site drew 21 search referrals in 14 days (`node platform/counter/bet-traffic.mjs`,
2026-12-03), and bet #3 (e-invoice fix-and-explain) sells to German, French and Dutch speakers
through about 800 translated pages. A translated page reaches its searchers only if its
`<link rel="alternate" hreflang>` set is confirmed from both sides: Google ignores an annotation
the other page does not return. No sweep covered hreflang (the explore prompt's clean list did
not name it), so this run wrote one.

**The check.** `python3 platform/ci/check_hreflang.py` reads each page's head offline, maps
`https://marisstella.app/<venture>/...` and the build's `https://example.invalid/` placeholder to
`ventures/<venture>/...` (trying the path, `.html` and `/index.html`), and reports: alternates
that resolve to no file (`missing`), that do not link back (`return`), a set without the page
itself (`self`), an alternate whose `<html lang>` disagrees with its hreflang (`lang`, region
ignored), one value naming two pages (`duplicate`), malformed codes (`code`) and alternates whose
canonical is another page (`canonical`). A page canonicalised to another is skipped (the
`rules/` language chooser). `unwired_checks.py` runs it on every PR from now on. Tests:
`platform/ci/test_check_hreflang.py` (8).

**Result.** 801 pages carry a set; the 4-language rule pages (216 en, 216 fr, 203 de, 154 nl)
were all clean, each listing only languages that exist. Five pages were not:

| Page | Problem | Fix |
|---|---|---|
| `xrechnung-erstellen.html` (de), `creer-facture-electronique.html` (fr) | name `create.html` as English; it named nothing back | `create.html` now lists en, de, fr |
| `facture-peppol-belgique.html` (fr-BE), `peppol-factuur-controleren.html` (nl) | name `belgium-e-invoice-mandate.html` as English; no return | the Belgium page now lists en, fr-BE, nl |
| `bledy-faktury-ksef.html` (pl) | named `poland-ksef-e-invoice-mandate.html` as its English version, but one is a 21-error FA(3) test and the other a dates page: not translations | alternate dropped (in `build-bledy-ksef-page.mjs`, which writes the page); the visible links stay |

After: `801 with hreflang sets, 0 with problems`. Not checked: whether search engines had
already dropped these pairs (no Search Console access from this session), and the live site's
served HTML (the proxy refuses marisstella.app here).
