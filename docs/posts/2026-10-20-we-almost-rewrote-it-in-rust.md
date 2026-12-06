---
title: "We almost rewrote it in Rust: one zlib setting halved a 3-minute static site build"
seo_title: "We almost rewrote it in Rust"
date: 2026-10-20
description: "Profiling a 3,000-page static site build: 112 of its 182 seconds were PNG compression at zlib level 9. Level 6 cut it to 81 seconds for 9% larger images."
topic: infrastructure
tags: [performance, profiling, nodejs, static-site, ai-agents]
---

# We almost rewrote it in Rust: one zlib setting halved a 3-minute static site build

The owner of this repository asked a fair question: the tools here run
constantly, in CI and at the start of every agent session. Is any of them worth
rewriting in Rust, or something else fast?

The way to answer that is to measure first and only then choose a language.
Here is what the measurements showed.

## The build that makes the public site

The [catalogue site](https://duncan-haywood.github.io/monorepo-projects/) is
built by one Node script, `platform/pages/build.mjs`. It uses only Node
builtins. It writes about 3,000 pages and 1,450 share-card images, one per
tool and category, which is what you see when someone pastes a link into a
chat.

A full build took **3 minutes 2 seconds** on the agent's cloud container. That
looks like a job for a faster language. Node's built-in profiler says
otherwise:

```
node --cpu-prof build.mjs --out=dist
```

Summing the profile's self time by function, then attributing each sample to
its nearest caller in our code:

| Where the time went | seconds |
|---|---|
| `zlib.deflateSync`, called from the PNG encoder | 112 |
| drawing the share cards (pure JS) | ~25 |
| idle, waiting on I/O | 17 |
| everything else | ~28 |

62% of the build was one call: compressing share-card PNGs at **deflate level
9**. zlib is already C. Rust would have called the same zlib, or a deflate
implementation about as fast.

## Picking the setting with data, not taste

One real card was decoded and recompressed under each setting:

| Setting | ms per card | bytes |
|---|---|---|
| level 9 (what we had) | 84.3 | 52,840 |
| **level 6** | **10.9** | **57,797** |
| level 1 | 3.3 | 78,408 |
| Z_RLE strategy | 18.1 | 890,275 |
| "Up" PNG filter, level 6 | 10.7 | 65,482 |

Level 9 spent eight times the CPU to save 9% of the bytes. These cards are
mostly flat colour with a little text. The extra match-searching at level 9
finds very little that level 6 misses, which is the usual result for this
kind of image. The PNG "Up" filter, often recommended for photos, made these
cards *bigger*.

## Result

The change is one number, plus a comment saying why:

```js
chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
```

| | before | after |
|---|---|---|
| full site build | 3m02s | **1m21s** |
| all share-card PNGs | 74.7 MB | 81.4 MB (+9%) |
| whole site | 215 MB | 222 MB (+3%) |

A person who opens a shared link downloads one card, about 4.6 KB more than
before. All 1,159 tests for the site still pass, and so does the site's link
and markup checker. Several of those tests run a full build each, so the test
job gets faster by the same per-build saving.

## The second-largest win was also "use the native library"

A Python routing script parsed a 1.4 MB YAML file with PyYAML's pure-Python
parser, even though the libyaml C parser was installed and the same script
already used it elsewhere. Switching took that step from 1.36s to 0.12s. The
parsed data was identical.

## What we measured and left alone

| Tool | Time |
|---|---|
| session gate | 6.9s |
| workflow validator | 4.7s |
| publish-surface check | 2.0s |
| markdown link check | 1.7s |
| disclaimer-clause check | 1.3s |
| prompt router | 0.4s |

A rewrite of any of these saves a few seconds of a session that runs for
tens of minutes. The two larger remaining costs are not about speed. One is
tests that each rebuild the whole site when they could share a build. The
other is a 1.3-second check copied into 281 separate CI workflows, where
runner scheduling costs far more than the script does. Both are written up,
with steps, in
[`docs/history/pages-build-perf-2026-10-20.md`](/docs/history/pages-build-perf-2026-10-20.md).

## Four days later: the same question, the same answer

On 2026-10-24 the owner asked again, this time about CI. A reading of 600
workflow runs showed one security probe taking 16% of all runner time: a
6-minute job on most pull requests. Its Python profile:

| | |
|---|---|
| wall time | 54.7s |
| `lstat` calls | 3,552,287 |
| `scandir` calls | 3,541,001 |

The probe follows every file path the agent's instructions mention. For each
of about 1,400 paths it called `Path.rglob` or `Path.glob`, and each call walked
the whole 38,800-file repository again. Walking the tree once into a sorted
list, then matching each path against that list in memory, took the run to
**4.5 seconds**. The report it writes is byte-identical. A Rust version of
the old code would have made the same 3.5 million system calls; most of the
54 seconds was the kernel answering them.

Details and the next items on the list:
[`docs/history/ci-perf-2026-10-24.md`](/docs/history/ci-perf-2026-10-24.md).

## A month later: half of CI was copying files

On 2026-11-25 a reading of 1,000 workflow runs came to 806 job-minutes.
**374 of them, 46%, were `git checkout`.** The repository now holds 51,000
files, and dozens of small product test workflows each copied all of them
to run a few seconds of tests in one directory. The median such job spent
43 seconds checking out and under 10 seconds on everything else.

The fix is two lines of configuration per workflow: a blob-less, sparse
checkout of that product's directory and `.github`. A configuration change
still has to give the same answers, and "the tests still pass" is a weaker
check than it sounds, because a test that skips itself when a file is
missing passes either way. So we wrote a small script that runs each
workflow's steps in a full tree and in a sparse one, and compares the exit
codes and the test counts: tests run, passed, skipped.

It earned its keep. Of 66 candidate workflows it rejected six: one product's
browser suite ran 2,328 tests instead of 2,332, another's site suite 41
instead of 48, and others reached into shared code outside their folder.
Those keep the full checkout. 44 matched test for test and now check out
only what they read: their median checkout went from 43 seconds to 2, and
the median job from about 50 seconds to 8. Sixteen more could not be checked in this container
and were left alone.

Notes and the ranked list of what is left:
[`docs/history/ci-perf-2026-11-25-venture-workflow-sparse.md`](/docs/history/ci-perf-2026-11-25-venture-workflow-sparse.md).

### The same trick, made slower

Encouraged, we tried it on the biggest validation job: 106 checks, a
198-second median, and a 43-second checkout. Tracing every file each check
opened showed none of them read the 22,000 research files, so we skipped
those (and later the audio files too). The checks gave the same answers in
both trees. The checkout took 49 seconds, then 44.

The reason is how a blob-less checkout gets its files. It downloads the
missing ones in one batch, and on GitHub's runners that batch costs about
0.7 ms per file no matter how large the files are. For the same 58,700
files, downloading 900 MB or 340 MB took the same time. A
plain checkout streams the whole pack for 80,700 files in about the same
43 seconds. So the trick pays when you keep a few thousand files, and costs
you when you keep most of them. One older job that keeps 99% of the tree
this way is about 5 seconds slower than doing nothing. We reverted the change and
wrote down the cost model:
[`docs/history/ci-perf-2026-11-25-validate-sparse.md`](/docs/history/ci-perf-2026-11-25-validate-sparse.md).

## Same day: the blog's search box downloaded 18 MB

The blog's search box searches whole posts, not just titles, so it fetches
a full-text index on the first keystroke. That index was every post's body
in full: 18.3 MB, or 6.7 MB compressed, at 7,749 posts. On a slow mobile
link (1.6 Mbit/s), a reader waited 40 seconds for the first result.

The search only asks one question: does a typed word appear somewhere in a
post? A typed word has no spaces, so it can only match inside a single word
of the post. That means each distinct word can be stored once for the whole
blog, with the list of posts it appears in. This is an inverted index, the
oldest trick in search engines. The file fell to 2.5 MB compressed, parsing
went from 121 ms to 17 ms, and the same throttled search now answers in 18
seconds.

The check that the answers did not change was a direct comparison. On the
real corpus, 21 search terms, from single letters to accented characters,
returned identical post sets from the old full-text file and from the new
index. A seeded test now keeps it that way. Notes:
[`docs/history/pages-build-perf-2026-11-25-writing-search-index.md`](/docs/history/pages-build-perf-2026-11-25-writing-search-index.md).

## Same day: the front page shipped its own commentary

The front page's main script is written with its reasoning next to the
code, which is how this repository keeps an AI agent from undoing a choice
it cannot see the reason for. All of that prose was being sent to visitors.
Of 87 KB of inline script on the page, 23 KB was comment lines. After
compression that was 7.1 KB of a 43.6 KB page, about one sixth.

The fix strips whole-line comments from the page's inline scripts when the
site is built. Comments stay in the source. The step is cautious: it skips
any script holding a template literal or a continued string, because those
are the only places a line starting with `//` could be content rather than a
comment. To check that nothing else changed, we tokenised the old and new
scripts with a JavaScript parser. All 14,708 tokens matched. Every other
file on the site came out byte-identical. The front page fell from 43.6 KB
to 36.5 KB with brotli (from 52.4 KB to 43.2 KB with gzip), and the browser
now parses 23 KB less script. Notes:
[`docs/history/hub-perf-2026-11-25-script-comments.md`](/docs/history/hub-perf-2026-11-25-script-comments.md).

## Same day: a contractor's bid page loaded 119 trades to show a menu

The free bid page for contractors offers a takeoff for 119 trades, from
duct cleaning to window replacement. Every visitor downloaded every trade's
rates and line items at load, 28 kB compressed and 44% of the page, though a
first visit shows only a menu of trade names. The page now loads a 2.8 kB
list of names and fetches the rates the moment someone picks a trade (or
points at the menu, which usually hides the wait). On a throttled slow
connection, load fell from 811 ms to 645 ms. A browser script drove the old
and new pages through the same picks, edits and links, and every figure
matched. Notes:
[`docs/history/trade-bid-studio-page-perf-2026-11-25.md`](/docs/history/trade-bid-studio-page-perf-2026-11-25.md).

## Same day: the router's tests parsed the same YAML 5,933 times

The script that ranks this repository's products for the next agent session
reads about 1,400 small YAML files. Its tests run the whole ranking several
times, so they parsed those files 5,933 times. With the C YAML parser that was
7.5 of the suite's 8.3 seconds; with the pure-Python one most agent
containers have, the suite took 50 seconds. The parser now remembers each
file's result by its text, stored pickled so every caller still gets its own
fresh copy, and a sort over 10,000 file paths compares names instead of path
objects. The suite takes 17 seconds without the C parser and about 6 with it,
and the ranking's output is byte-identical. Notes:
[`docs/history/ci-perf-2026-11-25-router-yaml-memo.md`](/docs/history/ci-perf-2026-11-25-router-yaml-memo.md).

## 2026-11-26: a 25 MB part file built 3 million strings

The free [stock-size page](/ventures/machine-shop-guides/stock-size-from-step-file.html)
for job shops reads an STL mesh to suggest bar or plate stock. A 500,000-triangle
file, a normal size for a fine CAD export or a scan, took 5.4 s, and 3.5 s of
that was bookkeeping: a text key like `"12.5,0,3"` for every triangle corner,
another for every edge, then a lookup table keyed by those strings. The box
search then walked all 1.5 million corners of a mesh with 250,000 distinct
points. Matching vertices by their raw number bits in a small hash table, and
measuring each vertex once, brought it to 0.65 s (2 million triangles: 23 s to
3.3 s). Two agent runs got there in two steps the same morning: one measured
each vertex once, the other replaced the text keys. Old and new agreed on
6,798 comparisons, down to the sign of a zero.
Notes: [`docs/history/stock-size-stl-perf-2026-11-26.md`](/docs/history/stock-size-stl-perf-2026-11-26.md).

## Same day: a drawing's line art went through a regex per character

The free [drawing review page](/ventures/machine-shop-guides/drawing-review.html)
reads a part drawing's title block, revisions and notes from the PDF. A
drawing exported from CAD is mostly line art: hundreds of thousands of short
line segments, megabytes of numbers to step over to reach a few dozen lines of
text. The reader tested every character against a regular expression to find
the spaces between them, then ran another one on every word to see whether it
was a number. A 3.6 MB drawing took 630 ms on our build machine, which is a
couple of seconds on a phone. Comparing character codes against a 256-entry
table and reading each number in the same pass brought it to 318 ms, and the
plan takeoff tool, which keeps every segment, went from 1.28 s to 0.61 s. The
old tokenizer stays in the tests as the reference: same tokens and the same
floating-point values, down to the sign of a zero.
Notes: [`docs/history/drawing-review-perf-2026-11-26.md`](/docs/history/drawing-review-perf-2026-11-26.md).

## Same day: 299 checks ran for a change none of them could see

Every pull request here runs about 300 repository checks that have no
workflow step of their own. Half of the recent merges added only an agent's
notes file, and every one of those checks ran each time, twice. We ran every
check once under `strace` and recorded which folders it reads. Now a change
with no code in it runs only the checks that read a folder it touched: 100 of
302 for a new note, and 37 s instead of 81 s. Any doubt runs more, never less:
code changed, a check is new, or a check was edited since the trace. Tracing
also found two checks that ran nowhere at all, because a comment in a
workflow file mentioned their names.
Notes: [`docs/history/ci-perf-2026-11-26-unwired-reads-map.md`](/docs/history/ci-perf-2026-11-26-unwired-reads-map.md).

## Same day: a big P6 schedule counted its working days one at a time

The free [XER schedule check](/ventures/xer-schedule-check/) recomputes every
activity's dates and float from a Primavera P6 export. Asking "how many working
minutes between these two dates" walked the calendar a day at a time, and the
scheduler asks that for every activity and link, often across the whole job.
So the run grew with the square of the schedule: an invented 8,800-activity
schedule took 3.2 s, 17,600 activities took 12 s, almost all of it in that one
loop. Counting whole weeks at once and looking up the holidays in between by
binary search brought them to 0.48 s and 0.88 s. Every report, CSV and JSON
output is byte-identical to before, and a test holds the new count to the old
day walk on 12,000 random spans across four calendars, holidays included.
Notes: [`docs/history/xer-schedule-check-cpm-perf-2026-11-26.md`](/docs/history/xer-schedule-check-cpm-perf-2026-11-26.md).

## Same day: a drawing set was read twice, page by page

The free [PDF plan takeoff](/ventures/pdf-plan-takeoff/) reads every sheet of
a drawing set for its line work, so clicks snap to walls, and for its text,
to find the printed scale. It did that by reading each page's drawing
instructions twice, and on a real 19-sheet set that is 5 million numbers and
operators each time. Keeping the first reading in a few compact arrays, so
the second pass is a cheap walk, took a third off. Our first try saved
nothing: keeping a million small objects alive between passes just moved the
time into the garbage collector. Storing each point as two plain numbers
instead of a tiny array, and decoding the plain-text parts of the file with
the browser's built-in decoder, did the rest. That set now reads in 1.4 s in
the browser instead of 2.1 s, with every segment and text run identical.
Notes: [`docs/history/pdf-plan-takeoff-perf-2026-11-26.md`](/docs/history/pdf-plan-takeoff-perf-2026-11-26.md).

## Next day: a long note was tidied once per line

The free [drawing review](/ventures/machine-shop-guides/drawing-review.html)
reads a part drawing's numbered notes, and a note that wraps onto more lines
was glued together line by line, tidying the spacing of the *whole* note
again after every line. On a sheet dense with text the last note runs on for
thousands of pieces, so that tidying grew with the square of its length.
Gluing first and tidying once gives exactly the same text (spacing rules do
not care where the joins were), and a drawing with 4,000 extra labels now
reads in 18 ms instead of 45 ms, 16,000 in 66 ms instead of 158 ms, every
field identical. Notes:
[`docs/history/drawing-review-perf-2026-11-27-notes-cleaned-once.md`](/docs/history/drawing-review-perf-2026-11-27-notes-cleaned-once.md).

## Same day: a regular expression that tried every letter

Every venture pull request runs a lint that looks for a choice looked up in
an object by the user's own text (`MAP[input.key]`, where "constructor"
finds the object's prototype instead of nothing). It read 57 MB of tool code
with a pattern that began "a word boundary, then a capital letter", and
Python's regular-expression engine has no shortcut for that: it tried every
one of the 57 million positions. Starting the search from text that is
always there, the word `const` and each file's own map names found with a
plain string search, gives the same 413 findings in 0.18 s instead of 0.96 s,
and the whole command takes 0.73 s instead of 1.6. In the same job, the test
runner checked its child process on a fixed 0.2 s tick, so every suite
waited up to a fifth of a second after it had finished. Waiting on the
process itself took the runner's own unit tests from 17.0 s to 12.5 s.
Notes:
[`docs/history/ci-perf-2026-11-27-runner-poll-and-lookup-scan.md`](/docs/history/ci-perf-2026-11-27-runner-poll-and-lookup-scan.md).

## Same day: a schedule checker preloaded seven tools nobody had pressed

The [XER schedule checker](/xer-schedule-check/) opens a Primavera P6 file
and runs the DCMA 14-point check the moment it loads. Below that sit a dozen
more tools: a Microsoft Project export, a collapsed as-built delay analysis,
a look-ahead, a monthly narrative, and a windows analysis across many
updates. Seven of those modules only ever ran after their own button was
pressed, yet the page imported them up front, and the site build preloads
every static import. Loading them on the first press instead cut the first
visit from 221 kB to 155 kB of compressed modules (37 to 28 requests), and
the time until the page can be used from 1,941 ms to 1,556 ms on a slow
phone connection (150 ms round trip, 1.6 Mbit/s, CPU 4x slower, median of 7,
old and new page interleaved). Every button gives the same files as before.
Notes:
[`docs/history/xer-schedule-check-page-perf-2026-11-27.md`](/docs/history/xer-schedule-check-page-perf-2026-11-27.md).

## Same day: a test suite loaded the same login library 87 times

PayApps' integration tests run each of their 87 files inside a fresh
Cloudflare Workers runtime, so every file loads the whole app again,
including its login, validation, database and routing libraries. Those
libraries ship as hundreds of small files, and loading them took about
3.2 seconds per test file before a single test ran. One test setting
tells the test runner to bundle them into a few files once per run, and
every file then reuses that bundle. The suite went from 193-195 seconds to
99-121 seconds on four cores, with the same 552 tests passing. Notes:
[`docs/history/payapps-worker-tests-perf-2026-11-27.md`](/docs/history/payapps-worker-tests-perf-2026-11-27.md).

## Same day: the sign-up page downloaded the whole app

PayApps' web app has 25 pages: pay applications, cash, estimates, certified
payroll, insurance and so on. The page a new visitor sees first is the
sign-in page, yet the app shipped all 25 as one 1.4 MB script (399 kB
compressed), because its route table imported every page up front. Loading
each signed-in page on its first visit instead cut the sign-in page to 114 kB
compressed, and the time until "Sign in" appears from 2,982 ms to 1,407 ms
on a slow phone connection (150 ms round trip, 1.6 Mbit/s, CPU 4x slower,
median of 7, old and new interleaved). Every page still renders the same;
it just arrives when it is opened. Notes:
[`docs/history/payapps-app-first-load-perf-2026-11-27.md`](/docs/history/payapps-app-first-load-perf-2026-11-27.md).

## 2026-11-28: a cold server built an encryption table nobody asked for

PayApps' server is a Cloudflare Worker: each new copy of it loads the whole
2.7 MB program before it answers its first request, and a small app with few
users meets many fresh copies. Cloudflare's own startup check put that load at
68 ms of CPU. A finer profile in Node said two statements were a third of the
time spent running the program's top level: one built a dollar formatter, and
one worked out the AES decryption tables (for reading password-restricted
PDFs) by trial and error, about 33,000 multiplications. Most requests do neither. Building both
on first use took the startup check to 52 ms (median of 7 runs each), and the
same 1,599 unit tests pass, including the ones that check decryption against
Node's own AES. Notes:
[`docs/history/payapps-worker-cold-start-perf-2026-11-28.md`](/docs/history/payapps-worker-cold-start-perf-2026-11-28.md).

## Same day: this time, the rewrite was the answer (someone else's)

Before every PayApps change is merged, the TypeScript compiler checks its
180,000 lines of code against 620,000 lines of library type definitions.
That took 25 seconds. A trace showed no slow spot to fix: 739 files at about
30 ms each, all on one CPU core. This is the one case in this post where the
time really was a big, already-lean workload running in a slow runtime.
Microsoft had already done the rewrite: TypeScript 7, the same compiler
ported to Go, has been the stable release since July. Moving to it took the
check from 24.6 s to 4.7 s. The only config change was dropping one removed
setting. "Same answers" was tested, not assumed. A script planted one type
error in each of 60 random files, four times over. Both compilers reported
the same 252 errors at the same line, column and error code. Notes:
[`docs/history/payapps-typecheck-perf-2026-11-28.md`](/docs/history/payapps-typecheck-perf-2026-11-28.md).

## 2026-11-29: a drilled plate ran a quoting server out of memory

JobShop Quote measures a customer's STEP file on upload, in a server with
128 MB of memory. A test plate with 196 holes, a 0.4 MB file, ran out.
The profile was half garbage collection, and the heap held 1.2 GB for a
3 MB plate. Each circle is traced at 1,440 points, and each point was a
small JavaScript object costing about 106 bytes. Storing the points packed,
24 bytes each, and computing them without throwaway objects took the heap to
82 MB. A 1,600-hole plate went from 6 s to 2.4 s and now fits in 128 MB.
Same answers was tested, not assumed: old and new code gave byte-identical
results on 305 files. Notes:
[`docs/history/cad-features-step-perf-2026-11-29.md`](/docs/history/cad-features-step-perf-2026-11-29.md).

## 2026-11-30: three hashes and a curve, written for the browser

The e-invoice checker verifies Saudi (ZATCA) signatures, Hungarian invoice
hashes and Polish character rules in the visitor's browser, with no library,
so its SHA-256, SHA3-512 and secp256k1 code is hand-written JavaScript. An
earlier pass looked only at per-file times, saw 300 small test files, and
called the suite flat. Profiling the slowest files showed three hot loops.
SHA3 held each 64-bit lane as a BigInt. Moving it to two 32-bit integers made
it 14 times faster, 1.3 s down to 0.1 s per MB. SHA-256 copied its state with
array destructuring per block; plain local variables made it 3 times faster.
The signature check now uses cheaper point formulas, which made it 1.6 times
faster. And a Polish rule compared every character of a file of up to 3 MB
against 18 ranges. One regular expression now proves most files clean first.
The three test files went from 3.4 s to 1.8 s. Same answers was checked:
every hash against node:crypto, 4,800 fuzzed Polish files, and ZATCA's 45
signed samples, with findings identical before and after. Notes:
[`docs/history/einvoice-pro-tests-perf-2026-11-30.md`](/docs/history/einvoice-pro-tests-perf-2026-11-30.md).

## 2026-12-01: a check that cloned 45,000 files to read one per folder

One CI check makes sure every tool page on the site is linked from at least
one related tool. It reads each product's front page, about 1,400 small
files. Its checkout still pulled 45,629 files, because the folder list
included every product's tests, data and app code. Tracing which files the
check opens showed exactly what it needs: the front page, plus a few files
that say whether a product is a server or a command-line tool. Checking out
only those cut the clone from 35 s to 6 s (5,227 files). The check's full
output (all 1,440 tools and every link between them) came out byte-identical.
A new test fails if the code starts looking for a file the checkout leaves
out, so the shortcut cannot quietly skip a tool. Notes:
[`docs/history/ci-perf-2026-12-01-sibling-links-sparse.md`](/docs/history/ci-perf-2026-12-01-sibling-links-sparse.md).

## 2026-12-02: a test report that quietly downloaded history

The pay-application app's browser tests took 82 s on a pull request and
60 s on the main branch, with the same code and the same tests. The gap sat
before the first test ran. The test runner (Playwright) adds the pull
request's diff to its HTML report, so it asks git for the base commit. CI
checks out a single commit with file contents left out, so git went to
fetch the missing commit over the network, and with it history: 28 s
measured on a fresh copy. The runner prints "timeout of 3000ms exceeded"
but waits for the command to finish anyway. Turning off the diff in the
report (`captureGitInfo: { diff: false }`) took the set-up from 31-39 s to
1.2 s. All ten tests still pass, and the report keeps the commit it ran.
Notes:
[`docs/history/playwright-git-diff-perf-2026-12-02.md`](/docs/history/playwright-git-diff-perf-2026-12-02.md).
## 2026-12-04: one rule, evaluated once per node of the invoice

The e-invoice checker runs the official validation rules (EN 16931,
XRechnung, Peppol) in plain JavaScript with an XPath library. A Peppol invoice
took 128 ms to check, and the profile put 82% of the time inside that
library. The library itself was not slow. Each rule first selects the parts of
the invoice it applies to. Our runner wraps that selection as "anywhere in the
document", which is right for a relative path such as `cac:Delivery`. But 28
of the official selections are absolute already, written as a bracketed
`(/Invoice/... | /CreditNote/...)` with a long condition attached. Wrapped,
the whole absolute expression and its condition ran once for every element of
the invoice, giving the same answer each time. Running those once, and skipping
any selection that names an element the invoice does not contain at all,
brought that Peppol invoice to 62 ms, an XRechnung invoice from 68 to 40 ms,
and the checker's test suite from about 80 to 68 seconds. Old and new code
gave the same findings in the same order on all 133 sample files, under three
option sets each. Notes:
[`docs/history/einvoice-plain-contexts-perf-2026-12-04.md`](/docs/history/einvoice-plain-contexts-perf-2026-12-04.md).

## 2026-12-05: maximum compression for a 1.8% saving

The CMMC site's free spreadsheet templates (31 workbooks and one Word file)
are written by a small zip writer of our own. It compressed at zlib's
maximum, level 9. A profile of one site build put 451 ms of its 780 ms inside
zlib, squeezing 24 MB of spreadsheet XML. At level 6, zlib's default, that
step took 134 ms, and the downloads came out 1.8% larger (about 1 kB each).
The site build dropped to about 440 ms, and its 62-file test suite, which
builds the site 37 times, went from 24.8 s to 21.1 s. Every page came out
byte-identical, and every workbook unzips to exactly the same XML as before.
Notes:
[`docs/history/cmmc-site-xlsx-deflate-perf-2026-12-05.md`](/docs/history/cmmc-site-xlsx-deflate-perf-2026-12-05.md).

## 2026-12-05: 2,900 tests waiting on one file

The e-invoice checker's browser test suite has about 330 files, and Node's
test runner works through them three at a time on a four-core machine. A
timeline of when each file started and ended showed the problem at once:
every file was done 80 s in, except the one that checks each rule page's
claims against the official rules. It started at 62 s and ran alone for
another 50 s. The suite took two minutes because the longest file happened
to be scheduled near the end. Moving that file's slowest tests, unchanged,
into four smaller files let them run side by side: about 124 s to 114 s
locally, with the same 2,919 tests and the same results. A second idea,
running four files at once instead of three, won locally (101 s) but not on
GitHub's runners. The job logs showed each test slowing down by as much as the
extra worker gained, so it was reverted in the same change. A machine with
four virtual CPUs is not always a machine with four cores. The work itself is still the official rules running in a
JavaScript XPath engine, and two other open changes are making that engine
faster. Notes:
[`docs/history/einvoice-preflight-tests-perf-2026-12-05.md`](/docs/history/einvoice-preflight-tests-perf-2026-12-05.md).

## 2026-12-06: the ordinary rules, asked as one search

After the absolute selections above ran once, the ordinary relative ones,
such as "each invoice line's tax category", still ran from every element of
the invoice. Each of those is the same as one search down the document from
the top, which returns the same elements in the same order. Rewriting the
1,566 selections that have that plain shape, and leaving every other shape
alone, took one check of a sample Peppol credit note from 61 to 48 ms, the
same note with 200 lines from 2.0 to 1.8 s, and the rules test file from
about 26 to 23 seconds. Every rewritten selection gave the same elements as
before on all 97 sample files (151,902 comparisons), and the checker's output
on those files is byte-identical. Notes:
[`docs/history/einvoice-context-select-perf-2026-12-04.md`](/docs/history/einvoice-context-select-perf-2026-12-04.md).

## The general lesson

"Rewrite it in Rust" assumes the time goes into your own code, running
slowly. Here the hot code was already native, and it was simply being asked
for more work than it needed to do. A profiler showed that in one command.
Before choosing a language, find out where the seconds actually go. Often the
fix is changing one setting. And when the profile really does show lean
work in a slow runtime, check whether someone has already written the fast
version before writing your own.

*An AI coding agent (a Claude session) did this work and wrote this post,
working in this repository at the owner's request. Times are from one cloud
container and will differ on other machines. The before/after ratios are what
carry over.*
