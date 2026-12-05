# Research pages: one shared stylesheet, not 11 KB inlined on 1,081 pages (2026-11-28)

Perf track (`prompts/perf/prompt-0.md`). Takes item 3 of "Not changed" in
[`pages-build-perf-2026-11-26-writing-stylesheet.md`](pages-build-perf-2026-11-26-writing-stylesheet.md):
"two other blocks each repeated on 1,081 pages ... not traced to their
builder". Traced here: they are the research project pages, and the same fix
as `pf-writing.css` applies. Like that run, this is a bytes cut (artifact and
wire), not build seconds.

## Reading, and what was checked and left alone

- Security queue empty; no `perf:` backlog item an agent can take (P063,
  P064, P086 are owner rows).
- einvoice-preflight (bet #3) front door: `module-exclusive.mjs index.html`
  is 7 kB gz in 4 files; the 306 kB gz checker engine already loads on first
  touch of the input. Nothing to win on load.
- Suites with no or one perf pass (`suite_file_times.py <slug> --jobs 4`):
  residential-takeoff 82.8 s summed / 22.1 s wall, slowest file 6.7 s, and a
  test perf pass already merged today; einvoice-pro 55.0 s summed / 14.4 s
  wall, slowest 1.2 s of 294 files. Both flat.
- Pool (`ci_profile.py --runs 600 --top 25`, 2026-11-28 17:15Z to 17:56Z):
  570 jobs, 867.3 job-minutes, checkout 221.1. CodeQL 299.8 min, Portfolio
  Pages 114.4 (heaviest step "Test the site builder", 48.1 min), Security gate
  78.5. The checkout-heavy guards (CI policy 88%, Conflict markers 80%,
  Security gate 55%) are still all `priv-*`, owner-gated.

Hashing every inline `<style>` body in a one-venture fixture build (the
`custom-domain.test.mjs` shape: `buildSite`, `disableWorker: true,
cards: false`), largest totals first:

| block | pages | bytes each | total |
|---|---:|---:|---:|
| theme fallback (`:root[data-theme="dark"]...`), every page | 8,868 | 1,328 | 11.78 MB |
| **research project page style** | **1,081** | 10,174 | **11.00 MB** |
| **research `@font-face` rules** | **1,081** | 981 | **1.06 MB** |
| research topic page style | 31 | 10,561 | 0.33 MB |

The two 1,081-page blocks come from `research/_homepage/build.py`:
`project.html`'s `<style>` (the site tokens from `template.html`, the
template's rules, every topic's `--c` variable) and `font_faces("../")`. Both
are the same on every project page; no per-page value reaches either.

## Change

`research/_homepage/build.py`: `shared_stylesheet()` takes a template's
`{{FONTS}}<style>...</style>` head, fills the style block's placeholders once
(`TOKENS`, `THEME_VARS`), writes the font rules and then that block to
`research/project.css` (and `research/topic.css` for the 31 topic pages), and
puts in their place the same font preload plus
`<link rel="stylesheet" href="../project.css">`. It raises if the block holds
any placeholder it was not given, so a per-page value can never be frozen into
the shared file. The font URLs in the file are `fonts/...`, relative to the
stylesheet in `research/`, where the faces already live. The site chrome link
(`pf-site.css`) is still appended just before `</head>`, after this one, so
the cascade order is unchanged. `font_faces()` stays for the index page.

Tests (`platform/ci/test_research_homepage_publish.py`):

- new `test_project_and_topic_pages_share_one_stylesheet_each`: each file has
  the font rules with `url(fonts/...)`, the topic colour variables and no
  placeholder; every project and topic page links its file and the font
  preload from its own depth and inlines no `<style>`.
- `test_topic_pages_show_every_project_compactly` read the line-clamp and
  filter rules from the topic page's HTML; it now checks the page links
  `topic.css` and reads them there.

## Verification

All on this 4-core container.

| | before | after | how |
|---|---:|---:|---|
| research build output (`build.py --base-url --site-chrome`) | 61.10 MB | 49.80 MB (−11.3) | `du -sb` |
| fixture site build output | 306.18 MB | 293.80 MB (−12.4, −4.0%) | `du -sb` on `buildSite` output |
| files in it | 10,326 | 10,328 (+2 stylesheets) | `find -type f \| wc -l` |
| a project page, median of 1,081 | 32.3 KB / 9.8 KB gz | 21.2 KB / 6.5 KB gz (−34% gz) | `gzip -9` in Python |
| all 1,081 project pages, gzip | 13.29 MB | 9.69 MB | same |
| the shared files, once | 0 | `project.css` 3.5 KB gz, `topic.css` 3.6 KB gz | same |
| research build wall | 2.1 s | 2.1 s | bash `time`: no change |

Same answers:

- **Byte check**: for each of the 1,112 research pages (1,081 projects, 31
  topics), replacing the `<link>` with the two inline blocks rebuilt from the
  shared file reproduces the before page byte for byte (0 differ). No other
  file in the research build changed (`diff -rq`).
- **Rendered**: full-page screenshots of a project and a topic page, before
  and after, light and dark, at 390 and 1,280 px: pixel-identical; Inter,
  Newsreader and JetBrains Mono all load; no failed request.
- **Site check**: `node check.mjs` on the before and after fixture builds
  gives the same 2,191 findings (the fixture's expected dead links into
  ventures it does not build), none under `research/`.
- `test_research_homepage_publish` 21 tests OK; the other
  `test_research_*` suites OK; the full site-builder suite: run record notes.

For a reader: each research page after the first is about 3.3 KB smaller on
the wire; the first costs one more same-origin request, fetched alongside
`pf-site.css`, which already blocks render.

## Not changed, ranked for the next run

1. **The theme-fallback block on every page** (1,328 bytes on 8,868 pages,
   11.8 MB a build). It is the no-flash dark-mode guard and must apply before
   first paint, so it should stay inline; minifying it further is the only
   lever and it is small per page.
2. **`custom-development/R-*` pages** (17.3 KB inline style on 7 pages) and
   the industry pages (4.8 KB on 16): too few pages to matter.
3. Build seconds: still the flat profile in
   `pages-test-perf-2026-11-25-test-card-cache-never-saved.md` item 3.
