"""Tests for roadmap_claim.py: parsing, and create-only claims against a real local remote."""
import calendar
import contextlib
import importlib.util
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import roadmap_claim as rc  # noqa: E402

ROADMAP = """# App: Roadmap

## Done
- Something shipped

## Next (suite, by promise)

- QuickBooks, part 5: an item per schedule-of-values line
- Backup packets, part 2: PDFs encrypted with an empty user password;
  HEIC and WebP photos
- Notarization block / state-specific forms; GC portal export formats

## Open questions
- not an item
"""

NUMBERED = """## Next

3. **launch** Deploy pipeline (`provision`, D1 migrations on deploy) and a
   `docs/DEPLOY.md`.
4. Billing, part 2: the 10-page cap per RFQ.
"""


def run(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True)


class ParseTest(unittest.TestCase):
    def test_next_items_bullets_joined(self):
        items = rc.next_items(ROADMAP)
        self.assertEqual([n for n, _ in items], [1, 2, 3])
        self.assertIn("HEIC and WebP photos", items[1][1])

    def test_numbered_keeps_roadmap_numbers(self):
        items = rc.next_items(NUMBERED)
        self.assertEqual([n for n, _ in items], [3, 4])
        self.assertEqual(rc.slugify(items[1][1]), "billing-part-2")
        self.assertTrue(rc.slugify(items[0][1]).startswith("launch-deploy-pipeline"))

    def test_inline_next_here_when_no_next_heading(self):
        text = ("## Milestones\n\n6. **Roof.** In order:\n"
                "   - hips: **done** (`hiproof.mjs`). Next here: draw the lines on the plan view\n"
                "     (no outline yet), and courses;\n"
                "   - angled sides, refused today;\n"
                "   - siding: **done**. Next here: the band under the rake, and vented soffit\n"
                "     panels (sizing reads the framed roof).\n"
                "7. **Proof.** Compare one list.\n")
        self.assertEqual(rc.next_items(text), [
            (1, "draw the lines on the plan view (no outline yet), and courses"),
            (2, "the band under the rake, and vented soffit panels (sizing reads the framed roof)")])
        # A `## Next` heading wins, even an empty one: inline notes are then history.
        self.assertEqual(rc.next_items("## Next\n\n## Done\n- x. Next here: old\n"), [])

    def test_slug_before_colon(self):
        self.assertEqual(rc.slugify("QuickBooks, part 5: an item per line"), "quickbooks-part-5")

    def test_gate_reads_conditional_items(self):
        self.assertEqual(rc.gate("CSV export of retainage, if people ask"), "waits on demand")
        self.assertEqual(rc.gate("Textura columns (once a customer asks)"), "waits on demand")
        self.assertEqual(rc.gate("Saved crews; if shops ask for it"), "waits on demand")
        self.assertEqual(rc.gate("California waivers, once an official copy is reachable (leginfo 403)"),
                         "waits on a source")
        self.assertEqual(rc.gate("GCPay import: no public spec for the columns"), "waits on a source")
        self.assertEqual(rc.gate("**launch** sender domain and deploy (owner step)"), "owner step")
        # Phrasings the first list missed (twenty run records, 2026-11-26), from real Next items.
        for text, why in (("Getting started, part 6: once real companies are counted", "waits on demand"),
                          ("other portals (Siteline) if customers bill through them", "waits on demand"),
                          ("Next: whatever the first shops ask of the report.", "waits on demand"),
                          ("check it on a scanned drawing once a shop sends one", "waits on demand"),
                          ("AS9100D's additions once a source is in hand", "waits on a source"),
                          ("check the SCC clauses against EUR-Lex once it answers", "waits on a source"),
                          ("the reminder email goes out only once the owner onboards it", "owner step"),
                          ("part 2 done: the owner runs the workflow once", "owner step"),
                          ("History, part 3: waivers outside a pay app, if those ever exist",
                           "waits on evidence"),
                          ("a side-by-side viewer, if opening two tabs proves a chore",
                           "waits on evidence"),
                          # einvoice-preflight #5 as of 2026-11-26: nine records called it "free".
                          ("Polish KSeF, part 3 (part 1 done 2026-11-26: PL templates): the "
                           "native-speaker read of the Polish templates and workspace (Must do above), "
                           "and a Polish-language version of einvoice-site, only if Polish accountants "
                           "are a market worth the site's space", "waits on a person"),
                          ("a Polish site, only if Polish accountants are a market", "waits on evidence"),
                          ("a native German reviewer for the templates", "waits on a person"),
                          ("the lien waiver text after a lawyer's review", "waits on a person"),
                          # cmmc #6 (2026-11-26): --bets called it free; the asker is no _WHO word.
                          ("C3PAO evidence binder export, if assessors ask for them there",
                           "waits on demand"),
                          ("a Procore sync once a prime requests one", "waits on demand"),
                          # payapps #11 (2026-11-27): eight cloud sessions were sent to it.
                          ("Backup packets, part 3: check it on a Windows PC and an Android phone "
                           "with a real iPhone photo", "waits on a device"),
                          ("test the scan on a real phone", "waits on a device"),
                          ("verify the print layout on an iPad", "waits on a device"),
                          # einvoice-preflight #4 (2026-11-27): eight sessions were sent to it.
                          ("Accountant client dashboard, part 4 (part 3, the schedule, done "
                           "2026-11-27): client names in the email only with the DPA Annex III "
                           "change and the 30-day notice (pro/README.md); and the failing rules "
                           "grouped by seller once the run history stores a seller id, if "
                           "accountants ask", "legal step"),
                          ("name the mail provider, which needs the notice in DPA 4.2", "legal step")):
            self.assertEqual(rc.gate(text), why, text)
        self.assertEqual(rc.gate_match("Saved crews; if shops ask for it (part 2)"),
                         ("waits on demand", "if shops ask for it"))
        for free in ("QuickBooks, part 5: an item per schedule-of-values line",
                     "Job costing: lines picked by class when a company tracks jobs by class",
                     "Reminder email once the invoice is past due",
                     "Owner dashboard: a shop owner sees every quote",
                     "Ask-for-payment email when an invoice is overdue",
                     "Native app wrapper for the reader (Capacitor)",
                     "Show the total only if the rows add up",
                     "Retry the upload if it asks for a new token",
                     "Ask-for-quote form that emails the shop",
                     "Waiver text, agent-approved (no attorney review; open checks listed there)",
                     "Phone layout for the daily report on narrow screens",
                     "HEIC from Chrome, Edge and Firefox through WebCodecs",
                     "check the layout on phones at 375 px",
                     "Retainage on a real job's pay app",
                     # payapps: a lien notice is the product, not a contract change.
                     "the 90-day notice drafted from a federal job"):
            self.assertIsNone(rc.gate(free), free)

    def test_gate_reads_each_open_ask(self):
        # Wordings ten run records (2026-11-26) saw listed as free though they wait on customers.
        for gated in ("Portal formats, part 4: other portals (Siteline) if customers bill through them",
                      "Getting started, part 6: once real companies are counted, change the step",
                      "History, part 3: history for waivers outside a pay app, if those ever exist",
                      "Win/loss, part 4 (by month done 2026-11-25). Next: whatever the first shops ask.",
                      "Import, part 4 (dates done 2026-11-26): check the headers once shops send real files",
                      "Hosting, part 3: the owner runs the workflow once; then point the site's CTA at /app",
                      # einvoice-preflight #1 and jobshop-quote #3, both listed "free" on 2026-11-28.
                      "Hosting, part 3: the owner supplies the Impressum address; then point the CTA at /app",
                      "launch (first deploy done 2026-11-27) the deploy workflow is ported to oss-monorepo; "
                      "run the deploy once, onboard the sender domain",
                      # payapps #25, --bets' "free" pick for 14 sessions (2026-11-28 to 29): "the
                      # next bond date" inside a done note is history, not a "next, ..." ask.
                      "State bond claims part 2 (part 1, the next bond date on the cash page, done "
                      "2026-11-27; MA and OR added 2026-11-27, part 2d); more states, each read from "
                      "the statute page, if contractors mark public jobs"):
            self.assertIsNotNone(rc.gate(gated), gated)
        # Gated only when every open ask waits: one free ask leaves the item free, and the
        # history in the item (done notes, "X is done") is not an ask.
        mixed = ("Policies, part 2 (calendar done 2026-11-26): an import of an existing policy binder "
                 "from .docx files; the manual as a PDF if shops ask for one")
        self.assertIsNone(rc.gate(mixed))
        # A bare "next" that opens a sub-clause of a done note still starts an open ask.
        self.assertEqual(rc.open_asks("Export (CSV done 2026-11-26; next the XLSX file for the bank)"),
                         ["the XLSX file for the bank"])
        # A state clause is history, but a conditional one is still an open ask.
        self.assertEqual(rc.open_asks("the workflow is ported to oss-monorepo; add the CSV export now"),
                         ["add the CSV export now"])
        self.assertEqual(len(rc.open_asks("check the totals once the Worker is deployed there")), 1)
        self.assertEqual([h and h[0] for _, h in rc.ask_gates(mixed)], [None, "waits on demand"])
        history = ("Job costing, part 3 is done (2026-11-26): lines picked by class when a company "
                   "tracks jobs by class. Next, if people ask: a class and its sub-classes together. "
                   "Purchase orders read as commitments are done (2026-11-26)")
        self.assertEqual(rc.gate(history), "waits on demand")
        self.assertEqual(len(rc.open_asks(history)), 1)
        # jobshop-quote #17, --bets' only "free" pick for ~20 sessions (2026-11-28 to 29): its
        # "free" asks were all history ("... since <date>", a done note's leftover bracket, a
        # bug report whose fix closes the sentence); its real asks all wait on shops.
        fai = ("Balloons: a leader since 2026-11-29 (fai-text-leaders); next, if shops ask, a "
               "leader to a far feature (rows found are ballooned since 2026-11-28; a click "
               "balloon done 2026-11-28, fai-click-balloons). The clicked balloons make a scan "
               "workable, and a PDF with no text layer opens the screen since 2026-11-28 "
               "(fai-scanned-drawing); text read by a third pass, done 2026-11-29 (fai-ocr-down: "
               "the scan drafts it once; the third pass adds nothing). The draft missed its Ra 63 "
               "row, because the reader glued two callouts; a string drawn back now starts a new "
               "line, done 2026-11-29 (fai-surface-finish).")
        self.assertEqual(rc.gate(fai), "waits on demand")
        self.assertEqual(len(rc.open_asks(fai)), 1)
        # A sentence closed by a done clause still keeps an ask it names with "next".
        self.assertEqual(rc.open_asks("CSV export done 2026-11-28; next, the XLSX file for the bank. "
                                      "PDF done 2026-11-29"), ["the XLSX file for the bank"])
        # "since" without a date, or with a condition, is not history.
        self.assertEqual(len(rc.open_asks("rebuild the rows changed since the last import")), 1)
        # Statute abbreviations are not sentence ends.
        self.assertEqual(len(rc.open_asks("Waivers, if asked: move the day once Miss. Code Ann. "
                                          "§ 1-3-67 is read")), 1)

    def test_hosts_in_finds_named_hosts_not_files(self):
        text = ("Wyoming (wyoleg.gov serves the bill; see `ROADMAP.md`, index.html, pdf.js, "
                "e.g. docs.oasis-open.org/ubl, mail ops@acme.com, https://example.com/x) and "
                "ksef.podatki.gov.pl. Then wyoleg.gov again.")
        self.assertEqual(rc.hosts_in(text), ["wyoleg.gov", "docs.oasis-open.org", "ksef.podatki.gov.pl"])
        self.assertEqual(rc.hosts_in("Node.js and package.json only"), [])
        self.assertEqual(rc.hosts_in("mail to rfq.marisstella.app, the worker on x.workers.dev"), [])

    def test_refused_hosts_gate_an_ask_only_when_all_refuse(self):
        # 2026-11-26 friction: items whose source host the proxy refuses were listed [free],
        # while a host once recorded as refused answered the next session.
        item = "California waivers from leginfo.legislature.ca.gov (Civil Code 8132)"
        self.assertIsNone(rc.gate_match(item))
        self.assertEqual(rc.gate_match(item, {"leginfo.legislature.ca.gov": "blocked"})[0],
                         "waits on a source")
        self.assertIsNone(rc.gate_match(item, {"leginfo.legislature.ca.gov": "ok"}))
        # The site's own bot check gates it too (2026-11-27).
        self.assertEqual(rc.gate_match(item, {"leginfo.legislature.ca.gov": "refused"})[0],
                         "waits on a source")
        self.assertIsNone(rc.gate_match(item, {}))  # not probed: unknown, not refused
        both = "Read dir.ca.gov or downloads.leginfo.legislature.ca.gov for the form"
        self.assertIsNone(rc.gate_match(both, {"dir.ca.gov": "blocked",
                                               "downloads.leginfo.legislature.ca.gov": "ok"}))
        mixed = "A weekly email line for each job and its waivers; the statute text from wyoleg.gov"
        self.assertIsNone(rc.gate_match(mixed, {"wyoleg.gov": "blocked"}))
        self.assertEqual(rc.host_line(both, {"dir.ca.gov": "blocked"}),
                         "hosts (probed now): dir.ca.gov (blocked), "
                         "downloads.leginfo.legislature.ca.gov (not probed)")

    def test_parse_claims_newest_generation(self):
        ls = ("a\trefs/heads/claim/payapps/history-part-3\n"
              "b\trefs/heads/claim/payapps/history-part-3--2\n"
              "c\trefs/heads/claim/other/history-part-3\n")
        self.assertEqual(rc.parse_claims(ls, "payapps"), {"history-part-3": (2, "b")})


LAUNCH = """## Done
- Shipped

## Must do before a public launch

- Run `app-deploy` once (by hand; docs/DEPLOY.md; an agent may dispatch it) and, at launch,
  let it run on every merge
- Owner: Paddle secrets and a notification destination
- Done 2026-11-26: operator filled in
- Done 2026-11-27 (site-open): the guides point at sign-up. Left: set `PAID_PLANS_ON` the day
  checkout is live
- Dutch explanations, part 1 (2026-11-27, dutch-part-1): every rule has a Dutch template
- Document control, part 3b: master list import (2026-11-28, master-list-import). Reads the
  list a shop keeps now
- A native German reviewer for the explanation templates
- ~~Re-check each official deadline source directly~~ done 2026-11-27
  (launch-re-check): every statement re-read against the official text
- Launch review done 2026-11-27 ([docs/LAUNCH-REVIEW.md](docs/LAUNCH-REVIEW.md)): margins re-derived

## Next
- Billing, part 2 if people ask
"""


class LaunchListTest(unittest.TestCase):
    """2026-11-27: thirty-odd runs found every Next item gated while launch work sat unlisted."""

    def test_launch_items_drop_done_owner_and_shipped_entries(self):
        items = rc.launch_items(LAUNCH)
        self.assertEqual(len(items), 3, items)
        self.assertTrue(items[0].startswith("Run `app-deploy` once"))
        self.assertIn("let it run on every merge", items[0])
        self.assertEqual(items[1], "set `PAID_PLANS_ON` the day checkout is live")
        self.assertIn("native German", items[2])
        self.assertEqual(rc.launch_items(ROADMAP), [])

    def test_drop_landed_removes_items_naming_a_merged_slug(self):
        items = ["Part 3b: master list import, 2026-11-28 slug document-master-list-import",
                 "Run `app-deploy` once"]
        self.assertEqual(rc.drop_landed(items, {"document-master-list-import"}), items[1:])
        self.assertEqual(rc.drop_landed(items, set()), items)

    def test_landed_slugs_reads_bracketed_merge_subjects(self):
        with tempfile.TemporaryDirectory() as d:
            run(Path(d), "init", "-q", "-b", "main")
            for msg in ("cmmc: import a master list [document-master-list-import] (#20049)",
                        "docs: no slug here (#1)"):
                run(Path(d), "-c", "user.email=a@b", "-c", "user.name=a", "commit", "-q",
                    "--allow-empty", "-m", msg)
            self.assertEqual(rc.landed_slugs(d), {"document-master-list-import"})

    def test_launch_marks_gate_and_free(self):
        rows = rc.launch_marks(rc.launch_items(LAUNCH), {}, {}, 0.0, 3600)
        self.assertEqual([m.split(":")[0] for _, _, m in rows],
                         ["free", "waits on a source", "waits on a person"])
        self.assertEqual(rows[0][0], "run-app-deploy-once-by")
        live = {"app-deploy-first-run": (100, "claim")}
        rows = rc.launch_marks(rc.launch_items(LAUNCH)[:1], live, {}, 200.0, 3600)
        self.assertEqual(rows[0][2], "claimed: app-deploy-first-run")


class ClaimRaceTest(unittest.TestCase):
    """Two clones of one remote: the second claim of an item loses; a stale one is retaken."""

    @classmethod
    def setUpClass(cls):
        # The remote and its two clones are built once and copied per test. Building them
        # in setUp took six git calls per test, 6.7 s of the suite's 17.5 s over 61 tests
        # (2026-12-02, docs/history/ci-perf-2026-12-02-roadmap-claim-template-repo.md).
        cls._template = tempfile.TemporaryDirectory()
        t = Path(cls._template.name)
        bare, a = t / "origin.git", t / "a"
        run(t, "init", "-q", "--bare", "-b", "main", str(bare))
        run(t, "clone", "-q", str(bare), str(a))
        (a / "apps" / "payapps").mkdir(parents=True)
        (a / "apps" / "payapps" / "ROADMAP.md").write_text(ROADMAP)
        run(a, "add", "-A")
        run(a, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "base")
        run(a, "push", "-q", "origin", "HEAD:refs/heads/main")
        run(t, "clone", "-q", str(bare), str(t / "b"))

    @classmethod
    def tearDownClass(cls):
        cls._template.cleanup()

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name)
        bare, self.a, self.b = t / "origin.git", t / "a", t / "b"
        self.bare = bare
        src = Path(self._template.name)
        for name in ("origin.git", "a", "b"):
            shutil.copytree(src / name, t / name, symlinks=True)
        # Each clone's origin URL is the template's absolute path: point it at this test's
        # copy, or a push here would land in the template every later test starts from.
        for clone in (self.a, self.b):
            cfg = clone / ".git" / "config"
            text = cfg.read_text()
            new = text.replace(str(src / "origin.git"), str(bare))
            assert new != text and str(src) not in new, f"origin URL not repointed in {cfg}"
            cfg.write_text(new)
        # No public copy unless a test makes one: the real repository must not leak in.
        self.public = mock.patch.object(rc, "PUBLIC_ROOT", t / "no-public-repo")
        self.public.start()
        # No live probes: every listing curled the three canary hosts (egress_line), about
        # 0.4 s a call through a proxy and up to 6 s where a host hangs, and the answer
        # depended on the network. Tests that want probe results mock probe_hosts itself,
        # which this setting does not reach (2026-11-30, docs/history/ci-perf-2026-11-30-unwired-hermetic-probes.md).
        self.no_probe = mock.patch.dict(os.environ, {"ROADMAP_CLAIM_PROBE": "off"})
        self.no_probe.start()
        # No live portfolio/work/tasks.yaml: --bets parsed the real 56 kB file with PyYAML on
        # every listing (0.12 s each, about 4 s of the suite), and its open tasks leaked into the
        # output. The test that wants unblockers points TASKS_YAML at its own file.
        self.tasks = mock.patch.object(rc, "TASKS_YAML", t / "no-tasks.yaml")
        self.tasks.start()

    def tearDown(self):
        self.tasks.stop()
        self.no_probe.stop()
        self.public.stop()
        self.tmp.cleanup()

    def test_app_moved_to_this_repository_is_read_and_claimed_here(self):
        # PayApps moved to ventures/payapps on 2026-11-27; the private copy goes stale.
        t = Path(self.tmp.name)
        pub = t / "public"
        run(t, "clone", "-q", str(t / "origin.git"), str(pub))
        app = pub / "ventures" / "payapps" / "apps" / "payapps"
        app.mkdir(parents=True)
        (app / "ROADMAP.md").write_text(NUMBERED)
        missing = t / "no-private-clone"
        with mock.patch.object(rc, "PUBLIC_ROOT", pub):
            self.assertEqual(rc.app_home("payapps", str(missing)), (str(pub), app))
            self.assertEqual(rc.app_home("cmmc", str(missing)), (str(missing), missing / "apps" / "cmmc"))
            # Work outside any app is claimed under the track's name, here, with no --repo.
            self.assertEqual(rc.app_home("process", str(missing)), (str(pub), pub / "prompts" / "process"))
            # A venture with no apps/ layer is claimed here too, unless the private clone has it.
            story = pub / "ventures" / "hearth-and-horizon"
            story.mkdir(parents=True)
            self.assertEqual(rc.app_home("hearth-and-horizon", str(missing)), (str(pub), story))
            (missing / "apps" / "hearth-and-horizon").mkdir(parents=True)
            self.assertEqual(rc.app_home("hearth-and-horizon", str(missing)),
                             (str(missing), missing / "apps" / "hearth-and-horizon"))
            shutil.rmtree(missing)
            code, out = self.main(missing)
            self.assertEqual(code, 0, out)
            self.assertIn("lives in this repository (ventures/payapps/apps/payapps)", out)
            self.assertIn("billing-part-2", out)
            self.assertNotIn("quickbooks-part-5", out)
            code, out = self.main(missing, "--claim", "4")
            self.assertEqual(code, 0, out)
            self.assertIn("CLAIMED claim/payapps/billing-part-2", out)
            bets = t / "bets.md"
            bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                            "| 1 | **Pay apps** | `ventures/payapps/apps/payapps` |\n"
                            "| 2 | **CMMC** | new `private-monorepo/apps/cmmc` |\n")
            code, out = self.main(missing, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("listing only the bets whose app is in this repository", out)
        self.assertIn("payapps: 2 Next, free and not gated: #3; 1 live claim(s)", out)
        self.assertIn(f"claims in {pub}", out)
        self.assertIn("cmmc: not in this clone", out)
        self.assertRegex(out, r"Start here: bet #1 payapps, item #3 ")

    def main(self, repo, *argv, now=None, run=None, app="payapps"):
        """Each clone stands for one session (run tag = its path) unless `run` says otherwise."""
        buf = io.StringIO()
        patch = mock.patch.object(rc.time, "time", lambda: now) if now else contextlib.nullcontext()
        env = mock.patch.dict(os.environ, {"ROADMAP_CLAIM_RUN": run or str(repo)})
        # Hermetic: --bets would read the live Actions API (deploy_health.py) for red deploys.
        deploys = mock.patch.object(rc, "print_red_deploys", lambda *a, **k: [])
        stalled = mock.patch.object(rc, "print_stalled_bet_prs", lambda *a, **k: 0)
        gates = mock.patch.object(rc, "print_gates_down", lambda *a, **k: False)
        with patch, env, deploys, stalled, gates, contextlib.redirect_stdout(buf):
            code = rc.main([*([app] if app else []), "--repo", str(repo), *argv])
        return code, buf.getvalue()

    def test_second_claim_loses_and_list_shows_it(self):
        self.assertEqual(self.main(self.a, "--claim", "2")[0], 0)
        code, out = self.main(self.b, "--claim", "2")
        self.assertEqual(code, 4, out)
        self.assertIn("TAKEN", out)
        self.assertEqual(self.main(self.b, "--claim", "1")[0], 0)
        _, listing = self.main(self.b)
        self.assertIn("[CLAIMED", listing)
        self.assertIn("[free] notarization", listing)
        # The claim branch carries no files, so no path-filtered CI runs on it.
        tree = run(self.a, "ls-remote", "origin", "refs/heads/claim/payapps/backup-packets-part-2").stdout
        sha = tree.split()[0]
        run(self.a, "fetch", "-q", "origin", sha)
        self.assertEqual(run(self.a, "ls-tree", sha).stdout, "")

    def test_locked_fetch_never_reads_a_live_claim_as_stale(self):
        # 2026-12-01: `promptctl.py measure` held shallow.lock, the claim fetch failed
        # silently, and every claim read as time 0: --bets said "0 live claim(s)" everywhere.
        self.assertEqual(self.main(self.a, "--claim", "2")[0], 0)
        lock = self.b / ".git" / "shallow.lock"
        lock.write_text("")
        with mock.patch.object(rc, "FETCH_WAITS", (0.01,)), \
                contextlib.redirect_stderr(io.StringIO()):
            code, out = self.main(self.b, "--claim", "2")
        self.assertEqual(code, 2, out)
        self.assertIn("CLAIMS UNREADABLE", out)
        ls = run(self.a, "ls-remote", "origin", "refs/heads/claim/payapps/*").stdout
        self.assertNotIn("--2", ls)  # no second generation pushed over the live claim
        # A lock that clears while the command waits: the retry reads the claim as taken.
        with mock.patch.object(rc, "FETCH_WAITS", (0.01,)), \
                mock.patch.object(rc.time, "sleep", lambda _s: lock.unlink(missing_ok=True)), \
                contextlib.redirect_stderr(io.StringIO()) as err:
            code, out = self.main(self.b, "--claim", "2")
        self.assertEqual(code, 4, out)
        self.assertIn("TAKEN", out)
        self.assertIn("retrying in", err.getvalue())

    def test_listing_marks_gated_items_and_sums_up(self):
        roadmap = self.a / "apps" / "payapps" / "ROADMAP.md"
        roadmap.write_text(ROADMAP.replace("Notarization block / state-specific forms; GC portal export formats",
                                           "Notarization block, if people ask; GC portal formats, if people ask"))
        _, listing = self.main(self.a)
        self.assertIn('[free, waits on demand: "if people ask"] notarization', listing)
        self.assertIn("Free and not gated: #1, #2", listing)
        code, out = self.main(self.a, "--claim", "3")
        self.assertEqual(code, 0, out)
        self.assertIn('reads as gated (waits on demand: "if people ask")', out)
        self.main(self.b, "--claim", "1")
        self.main(self.b, "--claim", "2")
        _, listing = self.main(self.a)
        self.assertIn("Free and not gated: none", listing)

    def test_part_slug_and_stale_retake(self):
        code, out = self.main(self.a, "--claim", "2", "--slug", "Backup packets part 2 HEIC", "--note", "HEIC only")
        self.assertEqual(code, 0, out)
        _, listing = self.main(self.b)
        self.assertIn("backup-packets-part-2-heic", listing)
        self.assertIn("HEIC only", listing)
        code, out = self.main(self.b, "--claim", "2", "--slug", "Backup packets part 2 HEIC",
                              now=rc.time.time() + 7 * 3600)
        self.assertEqual(code, 0, out)
        self.assertIn("backup-packets-part-2-heic--2", out)

    def test_claim_names_fresh_sibling_parts_of_the_same_item(self):
        code, _ = self.main(self.a, "--claim", "2", "--slug", "packets heic", "--note", "HEIC to JPEG")
        self.assertEqual(code, 0)
        code, out = self.main(self.b, "--claim", "2", "--slug", "packets heic convert")
        self.assertEqual(code, 0, out)
        self.assertIn("ALSO CLAIMED on item 2", out)
        self.assertIn("packets-heic (", out)
        self.assertIn("HEIC to JPEG", out)
        # Another item's claim is not a sibling.
        code, out = self.main(self.b, "--claim", "1")
        self.assertEqual(code, 0, out)
        self.assertNotIn("ALSO CLAIMED", out)

    def test_track_claim_lists_the_tracks_other_live_claims(self):
        # 2026-12-01: tool-friction-fixes and wait-for-dash-marker-own-claim, 7 min apart,
        # shared no word and built the same fix (PRs #20882, #20887).
        code, out = self.main(self.a, "--slug", "tool friction fixes", app="process")
        self.assertEqual(code, 0, out)
        self.assertNotIn("ALSO LIVE", out)
        code, out = self.main(self.b, "--slug", "wait for dash marker own claim", app="process")
        self.assertEqual(code, 0, out)
        self.assertIn("ALSO LIVE on process", out)
        self.assertIn("tool-friction-fixes (", out)
        # Product apps keep their Next-list output; the track listing is for track claims only.
        code, out = self.main(self.b, "--slug", "unrelated page", app="payapps")
        self.assertEqual(code, 0, out)
        self.assertNotIn("ALSO LIVE", out)

    def test_same_part_under_a_near_slug_is_refused(self):
        # 2026-11-26: jobshop-quote #10 claimed twice a minute apart under these two slugs.
        code, _ = self.main(self.a, "--claim", "2", "--slug", "page dates shop time zone")
        self.assertEqual(code, 0)
        code, out = self.main(self.b, "--claim", "2", "--slug", "pages shop time zone")
        self.assertEqual(code, 4, out)
        self.assertIn("NEAR", out)
        self.assertIn("page-dates-shop-time-zone (", out)
        # "part 2" and plurals are not what makes work different.
        self.assertEqual(self.main(self.a, "--slug", "inbound rfq email notify")[0], 0)
        self.assertEqual(self.main(self.b, "--slug", "inbound rfq emails part 2 notify")[0], 4)
        # --distinct takes it anyway; a different part is never near.
        code, out = self.main(self.b, "--claim", "2", "--slug", "pages shop time zone", "--distinct")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.main(self.b, "--claim", "2", "--slug", "packets heic convert")[0], 0)
        # A stale near claim does not block.
        code, _ = self.main(self.b, "--slug", "inbound rfq email part 3 notify",
                            now=rc.time.time() + 7 * 3600)
        self.assertEqual(code, 0)

    def test_a_slug_spelled_out_in_the_rivals_note_is_near(self):
        # 2026-11-30: one payapps "Not done:" note claimed 33 s apart under unrelated slugs.
        note = ("Job property type (residential new / residential remodel / commercial) preselects "
                "Missouri's statutory residential final waiver (ROADMAP Not done, Missouri lien waivers)")
        self.assertEqual(self.main(self.a, "--slug", "job-property-type", "--note", note)[0], 0)
        code, out = self.main(self.b, "--slug", "mo-residential-waiver-preselect")
        self.assertEqual(code, 4, out)
        self.assertIn("NEAR", out)
        self.assertIn("job-property-type (", out)
        # The other way round: my note spells out the rival's slug.
        self.assertEqual(self.main(self.a, "--slug", "spec register import")[0], 0)
        code, out = self.main(self.b, "--slug", "submittal log upload",
                              "--note", "import the spec register from a spreadsheet")
        self.assertEqual(code, 4, out)
        self.assertIn("spec-register-import (", out)
        # A two-word slug, or a note sharing fewer words, is not near.
        self.assertEqual(self.main(self.b, "--slug", "waiver preselect")[0], 0)
        self.assertEqual(self.main(self.b, "--slug", "residential takeoff roof pitch")[0], 0)

    def test_slug_in_note(self):
        words = rc.note_words("preselects Missouri's statutory residential final waiver")
        self.assertIn("preselect", words)
        self.assertTrue(rc.slug_in_note(rc.slug_words("mo-residential-waiver-preselect"), words))
        self.assertFalse(rc.slug_in_note(rc.slug_words("job-property-type"), words))
        self.assertFalse(rc.slug_in_note(rc.slug_words("waiver-preselect"), words))

    def test_two_port_claims_on_one_app_are_near(self):
        # P116, 2026-11-30: three runs ported the same three rules under three made-up slugs.
        self.assertEqual(self.main(self.a, "--slug", "port-fr-units-rules")[0], 0)
        code, out = self.main(self.b, "--slug", "einvoice-edition-drift-fr009-fr010-inv069")
        self.assertEqual(code, 4, out)
        self.assertIn("port-fr-units-rules (", out)
        self.assertEqual(self.main(self.b, "--slug", "port-units-fr-profile")[0], 4)
        # Non-port work beside it is untouched, and --distinct takes a second port part.
        self.assertEqual(self.main(self.b, "--slug", "packets heic convert")[0], 0)
        self.assertEqual(self.main(self.b, "--slug", "port-checks", "--distinct")[0], 0)

    def blind(self, repo, *argv):
        """Claim from `repo` as if its pre-push listing ran before every rival's push landed."""
        real, calls = rc.parse_claims, []

        def first_blind(ls, app):
            calls.append(1)
            return {} if len(calls) == 1 else real(ls, app)
        with mock.patch.object(rc, "parse_claims", first_blind):
            return self.main(repo, *argv)

    def test_same_second_near_claim_is_released_after_the_push(self):
        # Commit times have 1 s resolution (a tie goes to the lower sha, the same answer in both
        # runs); date a's claim 30 s back so the test knows which run was first.
        with mock.patch.dict(os.environ, {"GIT_COMMITTER_DATE": f"{int(rc.time.time()) - 30} +0000"}):
            self.assertEqual(self.main(self.a, "--claim", "2", "--slug", "page dates shop time zone")[0], 0)
        code, out = self.blind(self.b, "--claim", "2", "--slug", "pages shop time zone")
        self.assertEqual(code, 4, out)
        self.assertIn("NEAR (after the push)", out)
        self.assertIn("Released your claim", out)
        listing = self.main(self.b)[1]
        self.assertNotIn(" pages-shop-time-zone", listing)  # released: a tombstone, not a claim
        self.assertIn("page-dates-shop-time-zone", listing)
        # The first claimant keeps its claim when it re-checks.
        self.assertIn("YOURS", self.main(self.a, "--claim", "2", "--slug", "page dates shop time zone")[1])

    def test_same_second_sibling_part_is_shown_after_the_push(self):
        # 2026-11-26: payapps #12 spec-register and register-import, claimed 1 s apart.
        self.assertEqual(self.main(self.a, "--claim", "2", "--slug", "spec register",
                                   "--note", "register from the spec book")[0], 0)
        code, out = self.blind(self.b, "--claim", "2", "--slug", "register import")
        self.assertEqual(code, 0, out)
        self.assertIn("ALSO CLAIMED on item 2", out)
        self.assertIn("register from the spec book", out)

    def test_slug_words(self):
        self.assertEqual(rc.slug_words("backup-packets-part-2-heic"), {"backup", "packet", "heic"})
        self.assertEqual(rc.slug_words("access-class"), {"access", "class"})

    def test_listing_shows_part_claims_under_their_item(self):
        code, _ = self.main(self.a, "--claim", "3", "--slug", "state forms texas", "--note", "TX notary block")
        self.assertEqual(code, 0)
        _, listing = self.main(self.b)
        line = next(x for x in listing.splitlines() if x.strip().startswith("3."))
        self.assertIn("1 part(s) claimed", line)
        self.assertNotIn("[free]", line)
        self.assertIn("part state-forms-texas", listing)
        self.assertIn("TX notary block", listing)
        self.assertNotIn("Other claims", listing)
        # A stale part claim leaves the item free again.
        _, later = self.main(self.b, now=rc.time.time() + 7 * 3600)
        self.assertIn("[free] notarization", later)

    def merge(self, subject, ago=0):
        """A squash merge on origin/main whose subject is the PR title, `ago` seconds old."""
        when = f"@{int(rc.time.time()) - ago} +0000"
        env = {**os.environ, "GIT_COMMITTER_DATE": when, "GIT_AUTHOR_DATE": when}
        run(self.a, "fetch", "-q", "origin", "main")
        run(self.a, "checkout", "-q", "-B", "work", "FETCH_HEAD")
        (self.a / "f.txt").write_text(subject)
        run(self.a, "add", "-A")
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q",
                        "-m", subject], cwd=self.a, env=env, check=True, capture_output=True)
        run(self.a, "push", "-q", "origin", "HEAD:refs/heads/main")

    def test_merged_part_is_not_a_sibling_and_lists_as_merged(self):
        self.assertEqual(self.main(self.a, "--claim", "2", "--slug", "packets heic")[0], 0)
        self.assertEqual(self.main(self.a, "--claim", "2", "--slug", "packets heic convert")[0], 0)
        # The longer part merged; its title also contains the shorter slug, which stays open.
        self.merge("payapps: Packets HEIC convert, JPEG output (#12)")
        code, out = self.main(self.b, "--claim", "2", "--slug", "packets webp")
        self.assertEqual(code, 0, out)
        self.assertIn("packets-heic (", out)
        self.assertNotIn("packets-heic-convert", out)
        _, listing = self.main(self.b)
        self.assertIn("Merged claims (1; --all for notes): packets-heic-convert", listing)
        self.assertNotIn("MERGED packets-heic", listing)
        _, full = self.main(self.b, "--all")
        self.assertIn("MERGED packets-heic-convert", full)
        self.assertNotIn("MERGED packets-heic (", full)
        # Claiming a merged slug again says it is done.
        code, out = self.main(self.b, "--claim", "2", "--slug", "packets heic convert")
        self.assertEqual(code, 4, out)
        self.assertIn("DONE", out)

    def test_merged_whole_item_lists_as_merged(self):
        self.assertEqual(self.main(self.a, "--claim", "1")[0], 0)
        self.merge("QuickBooks, part 5: SOV lines")
        _, listing = self.main(self.b)
        self.assertIn("[MERGED] quickbooks-part-5", listing)

    def test_same_slug_merged_for_another_venture_stays_open(self):
        # 2026-11-27: jobshop-quote's [files-without-r2] (PR #19749) marked payapps' open claim
        # of the same slug MERGED while payapps' own PR was still open.
        for d in ("ventures/payapps/apps/payapps", "ventures/payapps/apps/payapps-site",
                  "ventures/jobshop-quote/apps/jobshop-quote"):
            (self.a / d).mkdir(parents=True)
            (self.a / d / ".keep").write_text("")
        self.assertEqual(self.main(self.a, "--claim", "2", "--slug", "files without r2")[0], 0)
        self.merge("jobshop-quote (bet #2): files in D1 when R2 is not bound [files-without-r2] (#19749)")
        _, full = self.main(self.a, "--all")
        self.assertNotIn("MERGED files-without-r2", full)
        # Its own venture's app (or a subject naming no app) still marks it.
        self.merge("payapps-site (bet #1): files without R2 on the pricing page [files-without-r2]")
        _, full = self.main(self.a, "--all")
        self.assertIn("MERGED files-without-r2", full)

    def test_foreign_subject(self):
        apps = {"payapps": "payapps", "payapps-site": "payapps", "jobshop-quote": "jobshop-quote",
                "jobshop-site": "jobshop-quote"}
        f = rc.foreign_subject
        self.assertTrue(f("jobshop-quote (bet #2): x", "payapps", apps))
        self.assertTrue(f("jobshop-quote-deploy: x", "payapps", apps))
        self.assertFalse(f("jobshop-site: x", "jobshop-quote", apps))
        self.assertFalse(f("payapps-deploy (bet #1): x", "payapps", apps))
        self.assertFalse(f("pay-app-guides (bet #1 front door): x", "payapps", apps))
        self.assertFalse(f("QuickBooks, part 5: SOV lines", "payapps", apps))
        self.assertFalse(f("jobshop-quote: x", None, apps))
        # An app with no public directory (private-monorepo) is foreign to every listed app.
        self.assertTrue(f("payapps: x", "grants", apps))

    def test_commit_before_the_claim_does_not_mark_it(self):
        self.merge("QuickBooks part 5 groundwork", ago=600)
        self.assertEqual(self.main(self.a, "--claim", "1")[0], 0)
        _, listing = self.main(self.b)
        self.assertNotIn("MERGED", listing)

    def test_lost_push_race_names_the_rival_claim(self):
        self.assertEqual(self.main(self.a, "--claim", "2", "--note", "HEIC only")[0], 0)
        # b listed the remote before a's push landed: it sees no claim, then its push is refused.
        with mock.patch.object(rc, "parse_claims", return_value={}):
            code, out = self.main(self.b, "--claim", "2")
        self.assertEqual(code, 4, out)
        self.assertIn("TAKEN: another run pushed refs/heads/claim/payapps/backup-packets-part-2", out)
        self.assertIn("HEIC only", out)
        self.assertNotIn("push failed", out)

    def test_failed_push_with_no_rival_says_push_failed(self):
        def refuse(*_a, **_k):
            rc.LAST_PUSH_ERR = "fatal: the remote end hung up unexpectedly"
            return False
        with mock.patch.object(rc, "push_claim", refuse):
            code, out = self.main(self.a, "--claim", "2")
        self.assertEqual(code, 2, out)
        self.assertIn("PUSH FAILED", out)
        self.assertIn("hung up unexpectedly", out)
        self.assertNotIn("TAKEN", out)

    def test_rerun_of_own_claim_says_yours_not_taken(self):
        self.assertEqual(self.main(self.a, "--claim", "1")[0], 0)
        code, out = self.main(self.a, "--claim", "1")
        self.assertEqual(code, 0, out)
        self.assertIn("YOURS", out)
        self.assertIn("(yours)", self.main(self.a)[1])
        # The same session in another clone is still the same claimant.
        self.assertIn("YOURS", self.main(self.b, "--claim", "1", run=str(self.a))[1])
        code, out = self.main(self.b, "--claim", "1")
        self.assertEqual(code, 4, out)
        self.assertIn("TAKEN", out)
        self.assertNotIn("(yours)", self.main(self.b)[1])

    def test_app_without_roadmap_takes_slug_claims(self):
        def other(repo, *argv):
            return self.main(repo, *argv, app="seller-books")
        code, out = other(self.a, "--slug", "legal pages", "--note", "terms and privacy")
        self.assertEqual(code, 0, out)
        self.assertIn("CLAIMED claim/seller-books/legal-pages", out)
        self.assertEqual(other(self.b, "--slug", "legal pages")[0], 4)
        code, listing = other(self.b)
        self.assertEqual(code, 0, listing)
        self.assertIn("has no ROADMAP.md", listing)
        self.assertIn("legal-pages", listing)
        self.assertEqual(other(self.b, "--claim", "1")[0], 2)

    def test_claim_zero_with_slug_is_a_new_item(self):
        # 2026-11-26 friction (3 runs): `--claim 0 --slug X` for work not on the Next list.
        code, out = self.main(self.a, "--claim", "0", "--slug", "new thing")
        self.assertEqual(code, 0, out)
        self.assertIn("claim/payapps/new-thing", out)
        code, out = self.main(self.b, "--claim", "99")
        self.assertEqual(code, 2, out)
        self.assertIn("pass --slug", out)

    def test_claim_with_a_slug_is_a_slug_only_claim(self):
        # 2026-11-26..27 friction (8 sessions): `--claim my-part` died on argparse's
        # "invalid int value"; a slug given to --claim now claims it as --slug would.
        code, out = self.main(self.a, "--claim", "new-thing", "--note", "x")
        self.assertEqual(code, 0, out)
        self.assertIn("not an item number", out)
        self.assertIn("claim/payapps/new-thing", out)
        with self.assertRaises(SystemExit):
            self.main(self.b, "--claim", "one-slug", "--slug", "another-slug")

    def test_bare_claim_with_slug_claims_the_slug(self):
        # 2026-12-04..06 friction (2 sessions): `--slug X --claim` died on argparse's
        # "expected one argument"; it now claims X, and bare --claim alone says what to pass.
        code, out = self.main(self.a, "--slug", "new thing", "--claim", "--note", "x")
        self.assertEqual(code, 0, out)
        self.assertIn("CLAIMED claim/payapps/new-thing", out)
        code, out = self.main(self.b, "--claim", "--slug", "new thing")
        self.assertEqual(code, 4, out)
        self.assertIn("TAKEN", out)
        with self.assertRaises(SystemExit):
            self.main(self.b, "--claim")

    def test_number_used_twice_needs_a_slug(self):
        # jobshop-quote's Next numbered two items 15 (2026-11-27); --claim 15 took the second.
        roadmap = self.a / "apps" / "payapps" / "ROADMAP.md"
        roadmap.write_text("## Next\n\n15. Price lists, part 2: title block\n"
                           "15. Price lists, part 2c: bar lengths\n")
        code, out = self.main(self.a, "--claim", "15")
        self.assertEqual(code, 2, out)
        self.assertIn("numbered twice", out)
        self.assertIn("--slug price-lists-part-2c", out)
        code, out = self.main(self.a, "--claim", "15", "--slug", "price-lists-part-2c")
        self.assertEqual(code, 0, out)
        self.assertIn("CLAIMED claim/payapps/price-lists-part-2c", out)

    def test_bet_apps_prefers_the_app_path_over_other_quoted_files(self):
        row = ("| 3 | **E-invoice** | 3 | `ventures/einvoice-pro/apps/einvoice-preflight` (moved; deploy "
               "workflow `priv-einvoice-pro-deploy.yml`, manual dispatch) |\n")
        self.assertEqual(rc.bet_apps(row), [(3, "E-invoice", "einvoice-preflight")])

    def test_bets_overview_skips_a_bet_with_nothing_free(self):
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n"
                        "| 2 | **Books** | new `private-monorepo/apps/seller-books` |\n"
                        "| 3 | **Quotes** | `jobshop-quote` imported |\n"
                        "| 4 | **Missing** | `private-monorepo/apps/nowhere` |\n")
        quotes = self.a / "apps" / "jobshop-quote"
        quotes.mkdir()
        (quotes / "ROADMAP.md").write_text(NUMBERED)
        (self.a / "apps" / "seller-books").mkdir()
        self.assertEqual([a for _, _, a in rc.bet_apps(bets.read_text())],
                         ["payapps", "seller-books", "jobshop-quote", "nowhere"])
        _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertIn("payapps: 3 Next, free and not gated: #1, #2, #3; 0 live claim(s)", out)
        self.assertRegex(out, r"Start here: bet #1 payapps, item #[123] ")
        for n in ("1", "2", "3"):
            self.assertEqual(self.main(self.b, "--claim", n)[0], 0)
        code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("payapps: 3 Next, free and not gated: none (3 claimed); 3 live claim(s)", out)
        self.assertIn("seller-books: no ROADMAP.md", out)
        self.assertIn("nowhere: not in this clone", out)
        self.assertRegex(out, r"Start here: bet #3 jobshop-quote, item #[34] ")

    @unittest.skipUnless(importlib.util.find_spec("yaml"), "unblock_tasks reads tasks.yaml with PyYAML")
    def test_unblock_tasks_lists_open_unblocked_paid_bet_tasks(self):
        text = ("tasks:\n"
                "  - {id: a, direction: paid-bets, title: Move it, status: open}\n"
                "  - {id: b, direction: paid-bets, title: Wait, status: open, blocked_on: x}\n"
                "  - {id: c, direction: paid-bets, title: Done, status: done}\n"
                "  - {id: d, direction: other, title: Elsewhere, status: open}\n"
                "  - {id: e, direction: paid-bets, title: Check key, status: open}\n")
        self.assertEqual(rc.unblock_tasks(text), [("a", "Move it"), ("e", "Check key")])
        self.assertEqual(rc.unblock_tasks(": not yaml: ["), [])
        self.assertEqual(rc.unblock_tasks(""), [])
        tasks = Path(self.tmp.name) / "tasks.yaml"
        tasks.write_text(text)
        with mock.patch.object(rc, "TASKS_YAML", tasks):
            bets = Path(self.tmp.name) / "bets.md"
            bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                            "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n")
            code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("First look: work that unblocks every bet", out)
        self.assertIn("  - a: Move it", out)
        self.assertNotIn("Wait", out)
        self.assertLess(out.index("First look"), out.index("Bets in bets.md order"))
        self.assertRegex(out, r"Start here: bet #1 payapps, item #[123] ")

    def test_spread_rotates_the_top_choices_per_session(self):
        # 2026-11-26 friction (4 runs): every run got the same "Start here" item and lost the
        # claim race by seconds.
        opts = [1, 2, 3, 4, 5]
        self.assertEqual(rc.spread(opts, None), opts)
        self.assertEqual(rc.spread([7], "ab"), [7])
        picks = {rc.spread(opts, f"{i:010x}")[0] for i in range(9)}
        self.assertEqual(picks, {1, 2, 3})
        for i in range(9):
            out = rc.spread(opts, f"{i:010x}")
            self.assertEqual(sorted(out), opts)
            self.assertEqual(out[3:], [4, 5])
        self.assertEqual(rc.spread(opts, "0000000004"), rc.spread(opts, "0000000004"))

    def test_bets_overview_starts_on_a_free_launch_item(self):
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n")
        (self.a / "apps" / "payapps" / "ROADMAP.md").write_text(LAUNCH)
        code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("payapps: 1 Next, free and not gated: none", out)
        self.assertIn("launch list [free] Run `app-deploy` once", out)
        self.assertIn('launch list [waits on a person: "native German reviewer', out)
        self.assertIn("Start here: bet #1 payapps, its launch list", out)
        self.assertIn("--slug launch-run-app-deploy-once-by", out)
        # Every unclaimed launch item names its own claim slug, so rival runs collide on it.
        self.assertRegex(out, r"launch list \[free\] Run `app-deploy` once.*\(claim: --slug launch-")

    def test_bets_overview_spreads_parallel_runs(self):
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n")
        firsts = set()
        for run in ("s0", "s1", "s2", "s3", "s4", "s5"):
            _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None, run=run)
            m = re.search(r"Start here: bet #1 payapps, item #(\d)", out)
            self.assertTrue(m, out)
            self.assertIn("if it is taken", out)
            firsts.add(m.group(1))
        self.assertGreater(len(firsts), 1)

    def test_bets_overview_lists_growth_topics_when_nothing_is_free(self):
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n"
                        "\n"
                        "### 1. Pay apps\n\n- **Wedge:** pay apps.\n"
                        "- **Growth path:** job costing, RFIs (from\n  the GC side) and estimating.\n"
                        "- **Risks:** none\n")
        self.assertEqual(rc.growth_paths(bets.read_text()), {1: ["job costing", "RFIs", "estimating"]})
        for n in ("1", "2", "3"):
            self.assertEqual(self.main(self.b, "--claim", n)[0], 0)
        self.assertEqual(self.main(self.b, "--claim", "0", "--slug", "job-cost-codes-part-1")[0], 0)
        code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("job costing (1 live: job-cost-codes-part-1)", out)
        self.assertIn("RFIs (no live claim)", out)
        self.assertIn("Fewest live claims: bet #1 payapps (4)", out)
        self.assertRegex(out, r"Untouched topic: '(RFIs|estimating)'")
        self.assertIn("RFIs", out)
        _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None, run="r1")
        want = rc.spread(["RFIs", "estimating"], rc.hashlib.sha256(b"r1").hexdigest()[:10])[0]
        self.assertIn(f"Untouched topic: '{want}'", out)

    def test_growth_topic_marked_built_is_left_out(self):
        # 2026-12-01, four runs: grants' 'deadline reminders' stayed least-worked though it had
        # shipped (reminder emails, digest, calendar feed). "(built: ...)" now drops the topic.
        md = ("### 7. Grants\n\n- **Growth path:** checkout and plan limits, deadline reminders\n"
              "  (built: 14/7/3/1-day emails, digest; runs 2026-12-01), report drafting.\n"
              "### 8. Other\n\n- **Growth path:** a (Built: x), b (from the GC side).\n"
              "### 9. Done\n\n- **Growth path:** a (built: x).\n")
        paths = rc.growth_paths(md)
        self.assertEqual(paths[7], ["checkout", "plan limits", "report drafting"])
        self.assertEqual(paths[8], ["b"])
        self.assertEqual(paths[9], [])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc.growth_topics(9, "x", paths[9], None, 0.0, 3600.0)
            rc.growth_topics(7, "grants", paths[7], None, 0.0, 3600.0)
        self.assertIn("no open **Growth path:** topic for bet #9", buf.getvalue())
        self.assertIn("write `(built: <where>)` after it", buf.getvalue())

    def test_roadmap_done_counts_as_worked(self):
        # 2026-11-27 explore run: payapps moved from private-monorepo without its claim branches,
        # and --bets named 'estimating' and 'RFIs' untouched while its Done list held both.
        roadmap = ("# R\n\n## Done\n\n- RFI log (2026-11-26, every plan, rfi-log): sent to the GC.\n"
                   "  continued line about estimates\n"
                   "- Estimates, part 1 (2026-11-26, estimates-part-1): the bid.\n"
                   "- Job costing, part 1 (2026-11-26): costs.\n\n"
                   "## Next\n\n- Estimating takeoff from PDFs\n\n"
                   "## Open questions for the owner\n\n- RFIs priced?\n")
        done = rc.roadmap_done(roadmap)
        self.assertEqual(len(done), 3, done)
        self.assertEqual(rc.topic_done("estimating", done), 1)
        self.assertEqual(rc.topic_done("RFIs", done), 1)
        self.assertEqual(rc.topic_done("job costing", done), 1)
        self.assertEqual(rc.topic_done("subcontractor compliance documents", done), 0)
        self.assertEqual(rc.topic_words("estimating"), rc.topic_words("estimates"))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc.growth_topics(1, "payapps", ["RFIs", "estimating", "subcontractor compliance documents"],
                             None, 0.0, 3600.0, None, done)
        out = buf.getvalue()
        self.assertIn("RFIs (no live claim; 1 in ROADMAP Done)", out)
        self.assertIn("Untouched topic: 'subcontractor compliance documents'", out)
        self.assertIn("--slug subcontractor-compliance-documents-<part>", out)

    def test_roadmap_done_names_topic_in_its_own_words(self):
        # 2026-11-28 explore run: --bets named 'win rates' untouched beside five "Win/loss
        # analytics" bullets, and 'QuickBooks invoicing', 'policy templates' and 'supplier
        # flow-down' likewise. The topic's rarest word that the Done list holds is enough.
        done = rc.roadmap_done(
            "# R\n\n## Done\n\n"
            "- Rate card (2026-11-25): machine rates.\n"
            "- Rate-card import (2026-11-25): a CSV.\n"
            "- Win/loss analytics (2026-11-25): a page.\n"
            "- Win/loss analytics, part 2 (2026-11-25): by month.\n"
            "- QuickBooks Online, part 1 (2026-11-26): invoices.\n"
            "- Security policies (2026-11-26): drafts.\n"
            "- Suppliers, part 3: flow-down clauses.\n"
            "- Job page on a phone (2026-11-27)\n"
            "- Sample job (2026-11-25)\n"
            "- Job costing, part 1 (2026-11-26): costs.\n")
        self.assertEqual(rc.topic_done("win rates", done), 2)  # the two Win/loss, not Rate card
        self.assertEqual(rc.topic_done("QuickBooks invoicing", done), 1)
        self.assertEqual(rc.topic_done("policy templates", done), 1)
        self.assertEqual(rc.topic_done("supplier flow-down", done), 1)
        self.assertEqual(rc.topic_done("job costing", done), 1)  # "cost" is the key, not "job"
        self.assertEqual(rc.topic_done("AS9100 additions", done), 0)
        self.assertEqual(rc.topic_done("more sales platforms", done), 0)  # generic words alone
        self.assertEqual(rc.topic_words("policies"), rc.topic_words("policy"))

    def test_growth_topic_shipped_in_code_is_not_untouched(self):
        # 2026-11-29 friction (two runs): seller-books' 'mileage log' and 'quarterly estimated
        # tax' read untouched because its ROADMAP keeps only "Done (recent)"; the source holds
        # mileage.ts and estimated-tax.tsx. Tracked file basenames now count, tests left out.
        app = Path(self.tmp.name) / "app"
        for f in ("src/worker/importers/mileage.ts", "src/client/routes/estimated-tax.tsx",
                  "src/worker/mileage.test.ts", "test/inventory.ts", "src/client/app.tsx"):
            (app / f).parent.mkdir(parents=True, exist_ok=True)
            (app / f).write_text("x\n")
        subprocess.run(["git", "init", "-q", str(app)], check=True)
        subprocess.run(["git", "-C", str(app), "add", "."], check=True)
        stems = rc.source_stems(app)
        self.assertEqual(stems, ["app", "estimated-tax", "mileage"])
        self.assertEqual(rc.topic_hits("mileage log", stems), ["mileage"])
        self.assertEqual(rc.topic_hits("quarterly estimated tax", stems), ["estimated-tax"])
        self.assertEqual(rc.topic_hits("inventory and cost of goods", stems), [])
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc.growth_topics(5, "seller-books", ["mileage log", "inventory and cost of goods"],
                             None, 0.0, 3600.0, None, [], stems)
        self.assertIn("mileage log (no live claim; source files: mileage)", out.getvalue())
        self.assertIn("Untouched topic: 'inventory and cost of goods'", out.getvalue())
        # With every topic touched, one named in source files is not "least-worked, 0 merged"
        # ahead of one with a merged claim's worth of nothing (PR #20449's record, 2026-11-29).
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc.growth_topics(5, "seller-books", ["quarterly estimated tax", "mileage log"],
                             None, 0.0, 3600.0, None, ["mileage log: trips"], stems)
        self.assertIn("Least-worked topic (1 merged claim(s), ROADMAP Done item(s) or source file(s)",
                      out.getvalue())

    def test_growth_topic_with_merged_claims_is_not_untouched(self):
        # 2026-11-27 friction (eight runs): "Untouched topic: 'PDF to ZUGFeRD conversion'" in the
        # same output that listed 8 merged claims on it. Untouched now means no claim at all.
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n"
                        "\n"
                        "### 1. Pay apps\n\n- **Wedge:** pay apps.\n"
                        "- **Growth path:** job costing and estimating.\n"
                        "- **Risks:** none\n")
        for n in ("1", "2", "3"):
            self.assertEqual(self.main(self.b, "--claim", n)[0], 0)
        self.assertEqual(self.main(self.b, "--claim", "0", "--slug", "job-cost-codes")[0], 0)
        self.merge("payapps: job cost codes (job-cost-codes) (#40)")
        for run in ("s0", "s1", "s2", "s3"):
            code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None, run=run)
            self.assertEqual(code, 0, out)
            self.assertIn("job costing (no live claim; 1 merged)", out)
            self.assertIn("Untouched topic: 'estimating'", out)
            self.assertNotIn("Untouched topic: 'job costing'", out)
        # Once every free topic has merged work, name the least-worked one, with its count.
        self.assertEqual(self.main(self.b, "--claim", "0", "--slug", "estimating-takeoff")[0], 0)
        self.merge("payapps: estimating takeoff (estimating-takeoff) (#41)")
        self.assertEqual(self.main(self.b, "--claim", "0", "--slug", "estimating-bid-forms")[0], 0)
        self.merge("payapps: estimating bid forms (estimating-bid-forms) (#42)")
        _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertNotIn("Untouched topic", out)
        self.assertIn("Least-worked topic (1 merged claim(s)", out)
        self.assertIn("'job costing'", out)

    def test_bets_overview_sends_a_run_to_the_least_crowded_wedge(self):
        # 2026-11-26 friction (6 runs): every bet's Next items waited, the fallback named a
        # "growth path" bets.md does not have, and three runs piled onto payapps.
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n"
                        "| 2 | **Quotes** | `private-monorepo/apps/jobshop-quote` |\n\n"
                        "## The evidence\n\n### 1. Pay apps\n\n- **Job:** bill.\n"
                        "- **Wedge:** pay apps + retainage at about\n  $99/mo, growing into job costing.\n"
                        "- **Risks:** many.\n\n### 2. Quotes\n\n- **Wedge:** email in, quote out.\n")
        self.assertEqual(rc.bet_wedges(bets.read_text()),
                         {1: "pay apps + retainage at about $99/mo, growing into job costing.",
                          2: "email in, quote out."})
        quotes = self.a / "apps" / "jobshop-quote"
        quotes.mkdir()
        (quotes / "ROADMAP.md").write_text(NUMBERED)
        for n in ("1", "2", "3"):
            self.assertEqual(self.main(self.b, "--claim", n)[0], 0)
        for n in ("3", "4"):
            self.assertEqual(self.main(self.a, "--claim", n, app="jobshop-quote")[0], 0)
        self.assertEqual(self.main(self.b, "--slug", "extra", app="payapps")[0], 0)
        code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("payapps: 3 Next, free and not gated: none (3 claimed);", out)
        self.assertIn("Fewest live claims: bet #2 jobshop-quote (2)", out)
        self.assertNotIn("wait on demand", out)
        self.assertIn("Wedge (bets.md): email in, quote out.", out)
        self.assertNotIn("growth path", out)

    def test_bets_overview_says_why_nothing_is_free(self):
        # 2026-11-26..27 friction (8 runs): "free and not gated: none" on every bet, then 10 to
        # 20 minutes reading ROADMAPs to learn that nearly every item waited on demand.
        bets = Path(self.tmp.name) / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n")
        (self.a / "apps" / "payapps" / "ROADMAP.md").write_text(
            "## Next\n\n- Unit-price billing if people ask\n- Joint checks if GCs ask for them\n"
            "- Lien deadlines\n")
        self.assertEqual(self.main(self.b, "--claim", "3")[0], 0)
        code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("free and not gated: none (2 waits on demand, 1 claimed);", out)
        self.assertIn("2 of 3 Next items wait on demand, so a bet's work now is demand itself", out)

    def test_front_door_subjects_count_each_bets_demand_side(self):
        # 2026-11-28 friction: with every Next item waiting on demand, runs took ~15 slug_dupe
        # and ls probes to see which bet's front door was already crowded.
        doors = rc.front_door_subjects([
            "pay-app-guides (bet #1 front door): free submittal log [submittal-log-template] (#19958)",
            "seller-books (bet #5) front door: Facebook Marketplace taxes page [fb-taxes] (#19959)",
            "reseller front doors (bet #5): nine calculators link to sign-up [calculator-ctas] (#19884)",
            "bets' front doors: outbound citation check [outbound-links] (#19912)",
            "payapps (bet #1): Reverb import [reverb] (#1)",
            "docs: a post about the front door of bet #3 (#2)",
        ])
        self.assertEqual(doors, {1: ["submittal-log-template"], 5: ["fb-taxes", "calculator-ctas"]})

    def test_front_door_counts_site_scopes_pages_and_added_pages(self):
        # 2026-11-28: bet #2's ~20 marketing-site PRs a week never said "front door", so --bets
        # counted 1 and sent every run to bet #2 as the least-worked demand side.
        subjects = [
            "jobshop-site (bet #2): RFQ review checklist for machine shops, free CSV [rfq-review] (#1)",
            "jobshop-quote (bet #2): how to quote CNC turning guide, priced by the engine [turning] (#2)",
            "seller-books (bet #5): sales tax for resellers page [sales-tax-page] (#3)",
            "residential-takeoff (bet #6): framing lumber waste factor, measured [waste] (#4)",
            "payapps (bet #1): a new job page leads with the schedule of values [new-job] (#5)",
            "payapps (bet #1): every signed-in page fits a phone [phone-width] (#6)",
            "einvoice-pro (bet #3): land the move into ventures/einvoice-pro [work:move] (#7)",
            "docs: a guide page for nobody's bet [no-bet] (#8)",
        ]
        added = [[], [], [], ["ventures/wall-framing-takeoff/lumber-waste-factor.html"],
                 ["prompts/runs/x.json"], ["ventures/payapps/apps/payapps/src/a.ts"],
                 [f"ventures/einvoice-pro/apps/einvoice-site/p{i}.html" for i in range(50)], []]
        doors = rc.front_door_subjects(subjects, added)
        self.assertEqual(doors, {2: ["rfq-review", "turning"], 5: ["sales-tax-page"], 6: ["waste"]})
        self.assertTrue(rc.is_front_door("cmmc (bet #4): cost estimator",
                                         ["ventures/cmmc/apps/cmmc-site/src/cost.ts"]))

    def test_bets_overview_tallies_front_doors_when_demand_gates_everything(self):
        t = Path(self.tmp.name)
        bets = t / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | new `private-monorepo/apps/payapps` |\n"
                        "| 2 | **Quotes** | `private-monorepo/apps/jobshop-quote` |\n")
        (self.a / "apps" / "payapps" / "ROADMAP.md").write_text(
            "## Next\n\n- Unit-price billing if people ask\n- Joint checks if GCs ask for them\n")
        (self.a / "apps" / "jobshop-quote").mkdir()
        (self.a / "apps" / "jobshop-quote" / "ROADMAP.md").write_text("## Next\n\n- STEP files if shops ask\n")
        pub = t / "public"
        run(t, "init", "-q", "-b", "main", str(pub))
        for subj in ("pay-app-guides (bet #1 front door): lien waiver form [lien-waiver-form]",
                     "payapps (bet #1) front door: invoice template [invoice-template]"):
            run(pub, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q",
                "--allow-empty", "-m", subj)
        with mock.patch.object(rc, "PUBLIC_ROOT", pub), mock.patch.object(rc, "bet_venture", lambda a, r: a), mock.patch.object(rc, "open_pr_titles", lambda r: None):
            code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertEqual(code, 0, out)
        self.assertIn("by bet: #1 2 (invoice-template, lien-waiver-form); #2 0. Open PRs unchecked", out)
        self.assertIn("Fewest front-door PRs: bet #2.", out)
        self.assertNotIn("shallow-since", out)
        # 2026-11-28: eight bet #5 front-door PRs were open while the merged-only tally still
        # named bet #5 the least worked; open PRs now count toward the pick.
        opened = ["quotes-site (bet #2) front door: RFQ checklist [rfq-a]",
                  "quotes-site (bet #2) front door: tolerance page [tol-b]",
                  "jobshop-quote (bet #2): STEP import [step]",
                  "payapps (bet #1): retainage [ret]"]
        with mock.patch.object(rc, "PUBLIC_ROOT", pub), mock.patch.object(rc, "bet_venture", lambda a, r: a), mock.patch.object(rc, "open_pr_titles", lambda r: opened):
            code, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertIn("#1 2 (invoice-template, lien-waiver-form); #2 0 + 2 open (rfq-a, tol-b).", out)
        self.assertRegex(out, r"Fewest front-door PRs \(merged and open\): bet #[12]\.")
        # 2 + 0 against 0 + 2 is a tie: parallel sessions split between the two bets instead of
        # every one taking the same front door (2026-11-28 friction, seller-books pile-up).
        picks = set()
        for run_id in ("s0", "s1", "s2", "s3", "s4", "s5"):
            with mock.patch.object(rc, "PUBLIC_ROOT", pub), mock.patch.object(rc, "bet_venture", lambda a, r: a), \
                    mock.patch.object(rc, "open_pr_titles", lambda r: opened):
                _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None, run=run_id)
            picks.add(re.search(r"Fewest front-door PRs \(merged and open\): bet #(\d)", out).group(1))
            # One "Start here", led by the front door; the product item is the alternative.
            self.assertEqual(out.count("Start here"), 1, out)
            self.assertIn("  Or a new product item: fewest live claims: bet #", out)
        self.assertEqual(picks, {"1", "2"})
        # 2026-12-01: a bet still built in private-monorepo lands its front doors there, so
        # this log read it as 0 and least worked; it is named, not counted or picked.
        with mock.patch.object(rc, "PUBLIC_ROOT", pub), \
                mock.patch.object(rc, "bet_venture", lambda a, r: a if a == "payapps" else None), \
                mock.patch.object(rc, "open_pr_titles", lambda r: None):
            _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
        self.assertIn("by bet: #1 2 (invoice-template, lien-waiver-form). Open PRs unchecked", out)
        self.assertIn("Fewest front-door PRs: bet #1.", out)
        self.assertIn("Not counted (built outside this repository; search that repository's PRs): "
                      "#2 jobshop-quote.", out)

    def test_not_done_notes_come_from_done_entries_newest_first(self):
        # 2026-11-29 to 30: with every Next item waiting on demand, runs found their work in the
        # "Not done:" notes of Done entries after 10 to 25 minutes of reading.
        roadmap = ("## Done\n\n"
                   "- Lien deadlines (2026-11-20, lien-panel): due dates per state.\n"
                   "  Not done: holidays, public jobs. Tests in test/x.\n"
                   "- Sample job (2026-11-27): a first-run job. Not done: a checklist like X's.\n"
                   "- Bond claims (2026-11-28): Still not done: Vermont (done below).\n"
                   "## Next\n\n- Joint checks. Not done: everything\n")
        notes = rc.not_done_notes(roadmap)
        self.assertEqual([(n, note) for n, _, note in notes],
                         [(5, "a checklist like X's"), (3, "holidays, public jobs")])
        self.assertEqual(notes[1][1], "Lien deadlines")

    def test_not_done_notes_drop_items_a_later_entry_or_claim_closed(self):
        # 2026-11-30: five runs took "Not done:" notes a newer Done entry had already shipped
        # (seller-books' "a return in a later year") or an open PR held, then released the claim.
        roadmap = ("## Done\n\n"
                   '- "Returned to the store" in a later year (2026-11-30, return-later-year): done.\n'
                   '- "Returned to the store" on a lot item (2026-11-29, return-to-store): a lot.\n'
                   "  Not done: a return in a later year than the purchase (it belongs to that year),\n"
                   "  a refund above the lot. Tests in x.\n"
                   "- Certified payroll, part 3e: New Jersey MW-562 (2026-11-29, nj-mw562): a form.\n"
                   "- RFI files (2026-11-29, rfis-part-2-attachments): files per RFI.\n"
                   "- State bond claims, Colorado (2026-11-28, bond-co): dates. Not done: New Jersey,\n"
                   "  files attached to a notice, a record (landed next entry), a getting-started\n"
                   "  checklist, the count landed in digest-jobs.\n")
        notes = {n: note for n, _, note in rc.not_done_notes(roadmap, ["getting-started-checklist"])}
        # Topic words keep "New Jersey" (payroll, not bond claims) and the RFI files match out.
        self.assertEqual(notes, {4: "a refund above the lot", 9: "New Jersey, files attached to a notice"})

    def test_not_done_notes_drop_items_a_fresh_claims_note_or_slug_names(self):
        # 2026-12-01: one run was sent to three "Not done:" notes in a row that fresh claims held,
        # each named in words the claim's slug alone lacked (the note had them, or the entry title).
        roadmap = ("## Done\n\n"
                   "- A state picker and the job's street address (2026-12-01, new-job-state-picker-address):\n"
                   "  a list. Not done: the waiver and notice panels' own \"Job's state\" boxes (`waivers.tsx`,\n"
                   "  `lien-notices.tsx`) are still two-letter inputs; the address does not yet prefill the\n"
                   "  state forms' property-description blanks.\n"
                   "- Work order series (2026-12-01, work-order-prefix): a prefix. Not done: a preview of the\n"
                   "  next number beside the fields (the hint names the first one only), and the series in the\n"
                   "  settings CSV import and export.\n"
                   "- Lien waivers: Georgia part 2, the 90 days (2026-11-26): a clock.\n"
                   "  Not done: weekends and holidays (90 calendar days are counted).\n"
                   "- Joint checks (2026-11-25, joint-checks): a record. Not done: a joint check agreement form.\n")
        everything = {n: note for n, _, note in rc.not_done_notes(roadmap, ["new-job-state-picker-address"])}
        self.assertEqual(sorted(everything), [3, 7, 10, 12])  # the entry's own merged slug closes nothing
        live = [("waiver-notice-state-picker", "state picker in waiver and notice panels"),
                ("work-order-series-csv", "work order prefix/start in settings CSV import+export; next-number preview"),
                ("waiver-clock-holidays", "Georgia/Mississippi waiver clock: 90/60-day end and copy deadline step "
                                          "back past weekends and federal holidays"),
                ("lien-deadline-more-states", "Iowa and Kansas lien deadlines")]
        notes = {n: note for n, _, note in rc.not_done_notes(roadmap, ["new-job-state-picker-address"], live)}
        self.assertEqual(notes, {3: "the address does not yet prefill the state forms' property-description blanks",
                                 12: "a joint check agreement form"})

    def test_not_done_notes_skip_quoted_citations_and_honour_slug_citations(self):
        # 2026-12-01: jobshop's ROADMAP quoted 15 closed notes ('the work order entry's first "Not
        # done: a shop setting for the first number or a prefix"') and --bets listed each quote as
        # a fresh gap under the entry that had closed it; payapps' "closes the first "Not done" note
        # of new-job-state-picker-address" left that entry's first item offered (four sessions).
        roadmap = ("## Done\n\n"
                   "- Work order series (2026-12-01, work-order-prefix; the work order entry's first\n"
                   '  "Not done: a shop setting for the first number or a prefix"). A prefix field.\n'
                   "- Panels pick a state (2026-12-01, waiver-picker; closes the first \"Not done\" note\n"
                   "  of new-job-state-picker-address below). A list.\n"
                   "- A state picker and the job's street address (2026-11-30, new-job-state-picker-address):\n"
                   "  a list. Not done: the waiver panels' own boxes are inputs; the address does not prefill\n"
                   "  the property blanks.\n"
                   "- Joint checks (2026-11-29, joint-checks; closes part of the \"Not done\" of work-orders).\n"
                   "- Work orders (2026-11-28, work-orders): numbers. Not done: a shop setting for the first\n"
                   "  number or a prefix; an invoice PDF.\n")
        notes = {n: note for n, _, note in rc.not_done_notes(roadmap)}
        self.assertEqual(notes, {7: "the address does not prefill the property blanks",
                                 11: "an invoice PDF"})

    def test_not_done_notes_strong_match_needs_no_topic_word(self):
        # 2026-12-01: --bets offered cmmc's "a Cost column in the site's free NCR log template" after
        # the entry above had shipped it, and "a cost objective that fills its months" while a fresh
        # claim held it: the item's topic word ("cost") was its own, so a second one was asked for.
        roadmap = ("## Done\n\n"
                   "- NCR log template cost column (2026-12-01, ncr-log-template-cost, marketing site): the\n"
                   "  first one. Not done: a per-org label.\n"
                   "- Cost of nonconforming parts (2026-12-01, ncr-cost): totals. Not done: a Cost column in the\n"
                   "  site's free NCR log template (its formula columns sit after); a cost objective that fills\n"
                   "  its months from the log by itself rather than by copying; a per-org currency label.\n")
        live = [("objective-from-ncr-log", "quality objective whose monthly results fill from the NCR log "
                                           "(cost or count), the ncr-cost Not done")]
        notes = {n: note for n, _, note in rc.not_done_notes(roadmap, [], live)}
        self.assertEqual(notes, {3: "a per-org label", 5: "a per-org currency label"})
        # Three shared words are still not enough without a topic word (the RFI files case).
        self.assertFalse(rc._covered("files attached to a notice",
                                     [rc._note_keys("RFI files attachments")], rc._note_keys("State bond claims")))

    def test_claimed_by_slug_needs_the_items_own_words(self):
        topic = rc._note_keys("A state picker and the job's street address")
        self.assertTrue(rc._claimed_by_slug("the waiver and notice panels' state boxes", "waiver-notice-state-picker", topic))
        # Only the entry's title matches: its own slug does not close its notes.
        self.assertFalse(rc._claimed_by_slug("a preview of the next number", "new-job-state-picker-address", topic))
        self.assertFalse(rc._claimed_by_slug("state boxes", "state-picker", topic))  # "picker" is not the item's

    def test_two_word_slug_holds_the_item_it_names(self):
        topic = rc._note_keys("Implemented with no evidence")
        item = "evidence per assessment objective (a file tagged to 3.1.1[a] rather than the requirement)"
        self.assertTrue(rc._claimed_by_slug(item, "evidence-per-objective", topic))
        # Two words lost in a long item are not that item.
        self.assertFalse(rc._claimed_by_slug("files attached through other tabs to a policy or provider evidence objective",
                                             "evidence-objective", topic))
        # A topic word does not stand in for one of the item's own.
        self.assertFalse(rc._claimed_by_slug("files attached through other tabs", "evidence-files", topic))
        roadmap = ("## Done\n\n- Implemented with no evidence (2026-12-01, x): flagged. Not done: evidence per assessment\n"
                   "  objective (a file tagged to 3.1.1[a]), the line in the SSP's self-assessment summary.\n")
        notes = [note for _, _, note in rc.not_done_notes(roadmap, [], [("evidence-per-objective", "")])]
        self.assertEqual(notes, ["the line in the SSP's self-assessment summary"])

    def test_bets_overview_names_not_done_gaps_when_front_doors_are_crowded(self):
        t = Path(self.tmp.name)
        bets = t / "bets.md"
        bets.write_text("| # | Bet | Where |\n|---|---|---|\n"
                        "| 1 | **Pay apps** | `private-monorepo/apps/payapps` |\n")
        (self.a / "apps" / "payapps" / "ROADMAP.md").write_text(
            "## Done\n\n- Sample job (2026-11-27): first run. Not done: a getting-started checklist.\n"
            "\n## Next\n\n- Unit-price billing if people ask\n")
        pub = t / "public"
        run(t, "init", "-q", "-b", "main", str(pub))
        run(pub, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q",
            "--allow-empty", "-m", "payapps (bet #1) front door: invoice template [invoice-template]")
        with mock.patch.object(rc, "PUBLIC_ROOT", pub), mock.patch.object(rc, "bet_venture", lambda a, r: a), mock.patch.object(rc, "open_pr_titles", lambda r: None):
            _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
            self.assertIn('Or a gap a past run left: "Not done:" notes in ROADMAP Done entries, by bet: '
                          "#1 payapps 1.", out)
            self.assertIn(":3 (Sample job): not done: a getting-started checklist", out)
            self.assertNotIn("front door is crowded", out)
            self.assertIn("Fewest front-door PRs: bet #1.", out)
            with mock.patch.object(rc, "CROWDED", 1):
                _, out = self.main(self.a, "--bets", "--bets-md", str(bets), app=None)
            # Crowded: the product gap leads "Start here" and the page comes last (15 sessions,
            # 2026-12-01..02, probed for an unclaimed page before taking a gap).
            start = next(line for line in out.splitlines() if line.startswith("Start here"))
            self.assertIn("every bet's front door is crowded (the least worked, bet #1, has 1 front-door PRs", start)
            self.assertIn("start with a product gap", start)
            self.assertNotIn("Fewest front-door PRs", out)
            gaps = out.index('Gaps past runs left (start with one): "Not done:" notes')
            self.assertLess(gaps, out.index("Or a new product item"))
            self.assertLess(out.index("Or a new product item"), out.index("Or a front-door page"))

    def test_stalled_bet_prs_lead_the_listing(self):
        # 2026-11-29: ten finished bet PRs sat open 4-19 h while --bets sent runs to new pages.
        tsv = ("20101\t2026-11-28T12:08:33Z\tfalse\twall-framing-takeoff (bet #6 front door): template\n"
               "20331\t2026-11-29T07:02:31Z\tfalse\tjobshop-site (bet #2 front door): 5-axis\n"
               "19267\t2026-11-26T07:35:36Z\ttrue\tpaid apps (2/2): bet #1 guidance\n"
               "19553\t2026-11-27T02:18:33Z\tfalse\tbets: SMB owner-profile sweep\n"
               "18000\t2026-11-20T00:00:00Z\tfalse\tParked: bet #3 page (do not merge)\n"
               "20292\t2026-11-29T03:23:45Z\tfalse\tpayapps (bet #1): lien deadline in Pennsylvania\n"
               "bad line\n")
        rows = rc.parse_pr_rows(tsv)
        self.assertEqual(len(rows), 6)
        now = rc.calendar.timegm((2026, 11, 29, 7, 30, 0, 0, 0, 0))
        self.assertEqual([r["number"] for r in rc.stalled_bet_prs(rows, now)], [20101, 20292])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=rows), 2)
        out = buf.getvalue()
        self.assertIn("Finish first: 2 open bet PR(s) quiet 2+ h", out)
        self.assertIn("  - #20101 (last moved 19 h ago) wall-framing-takeoff", out)
        self.assertLess(out.index("#20101"), out.index("#20292"))
        # A session tag rotates the head, so parallel runs do not all take the oldest PR.
        firsts = set()
        for tag in ("0", "1", "2", "3"):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc.print_stalled_bet_prs(Path("."), now, rows=rows, tag=tag)
            firsts.add(re.search(r"  - #(\d+)", buf.getvalue()).group(1))
        self.assertEqual(firsts, {"20101", "20292"})
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=[]), 0)
        self.assertEqual(buf.getvalue(), "")
        # open_pr_titles reads the same (cached) search.
        with mock.patch.object(rc, "open_bet_prs", lambda r: rows):
            self.assertIn("payapps (bet #1): lien deadline in Pennsylvania", rc.open_pr_titles(Path(".")))
        with mock.patch.object(rc, "open_bet_prs", lambda r: None):
            self.assertIsNone(rc.open_pr_titles(Path(".")))

    def test_stalled_bet_prs_skip_ones_a_newer_pr_relanded(self):
        # 2026-11-29: #20159 and #20161 were listed after #20358 and #20356 re-landed them.
        rows = rc.parse_pr_rows(
            "20159\t2026-11-28T15:00:00Z\tfalse\tpolish(seller-books, bet #5): sized fields [seller-books-sized-fields]\n"
            "20161\t2026-11-28T15:00:00Z\tfalse\teinvoice-preflight (bet #3 front door): Gutschrift [gutschrift-e-rechnung]\n"
            "20107\t2026-11-28T15:00:00Z\tfalse\tresidential-takeoff (bet #6): drywall guide [drywall-takeoff-guide]\n"
            "20200\t2026-11-28T15:00:00Z\tfalse\tpayapps (bet #1): lien page [lien-page]\n"
            "20358\t2026-11-29T09:00:00Z\ttrue\tpolish(seller-books, bet #5): re-landed [seller-books-sized-fields]\n")
        relands = rc.parse_pr_rows(
            "20356\t2026-11-29T09:27:04Z\tfalse\teinvoice-preflight (bet #3): re-landed from PR #20161 on today's main\n"
            "20100\t2026-11-28T09:00:00Z\tfalse\tolder PR, same slug cannot supersede a newer one [lien-page]\n")
        now = rc.calendar.timegm((2026, 11, 29, 10, 0, 0, 0, 0, 0))
        self.assertEqual([r["number"] for r in rc.stalled_bet_prs(rows, now, relands)], [20107, 20200])
        self.assertEqual(rc.superseded(rows[0], rows), 20358)   # open draft re-land, same slug
        self.assertEqual(rc.superseded(rows[1], relands), 20356)  # merged re-land names the number
        self.assertIsNone(rc.superseded(rows[3], relands))
        # "#201610" must not match #20161.
        self.assertIsNone(rc.superseded(rows[1], rc.parse_pr_rows("20400\t2026-11-29T09:00:00Z\tfalse\tsee #201610\n")))

    def test_a_reland_slug_and_a_reland_claim_hide_the_original(self):
        # 2026-12-01: #21087 re-landed #21000 as [qbo-customer-picker-reland] while another run
        # merged main into #21000 itself; neither was visible to the other.
        rows = rc.parse_pr_rows(
            "21000\t2026-12-01T13:00:00Z\tfalse\tjobshop-quote (bet #2): picker [qbo-customer-picker]\n"
            "21001\t2026-12-01T13:00:00Z\tfalse\tpayapps (bet #1): lien page [lien-page]\n"
            "21002\t2026-12-01T13:00:00Z\tfalse\tcmmc (bet #4): banner [login-banner]\n"
            "21087\t2026-12-01T17:00:00Z\tfalse\tjobshop-quote (bet #2): re-land the picker [qbo-customer-picker-reland]\n")
        self.assertEqual(rc.title_slug(rows[3]["title"]), "qbo-customer-picker")
        self.assertEqual(rc.title_slug("x [reland-lien-page]"), "lien-page")
        self.assertEqual(rc.title_slug("x [relander]"), "relander")
        self.assertEqual(rc.superseded(rows[0], rows), 21087)
        now = rc.calendar.timegm((2026, 12, 1, 18, 0, 0, 0, 0, 0))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=rows, claimed={21001}), 1)
        out = buf.getvalue()
        self.assertIn("Being re-landed by another run, not listed: #21001.", out)
        self.assertIn("--slug reland-<N>", out)
        self.assertIn("  - #21002", out)
        self.assertNotIn("  - #21000", out)
        self.assertNotIn("  - #21001", out)
        self.assertTrue(rc.RELAND_SLUG.match("reland-21000--2"))
        self.assertFalse(rc.RELAND_SLUG.match("reland-pages"))

    def test_finish_first_hides_work_main_already_holds_and_spreads_the_rest(self):
        # 2026-12-01/02: #21090 re-landed #21000 and was listed after #21000 merged itself;
        # and three runs lost reland-<N> claims "0 min" after reading the same first PR.
        rows = rc.parse_pr_rows(
            "21090\t2026-12-01T15:00:00Z\tfalse\tjobshop-quote (bet #2): re-land PR #21000 picker\n"
            "21091\t2026-12-01T15:00:00Z\tfalse\tpayapps (bet #1): re-land the lien page [lien-page-reland]\n"
            "21092\t2026-12-01T15:01:00Z\tfalse\tcmmc (bet #4): follow-up to #21000 [login-banner]\n"
            "21093\t2026-12-01T15:02:00Z\tfalse\tcmmc (bet #4): offboarding [offboarding]\n"
            "21094\t2026-12-01T15:03:00Z\tfalse\tcmmc (bet #4): mobile devices [mobile-devices]\n")
        landed = ({21000, 21050}, {"lien-page"})
        self.assertEqual(rc.on_main(rows[0], landed), 21000)
        self.assertEqual(rc.on_main(rows[1], landed), "lien-page")
        self.assertIsNone(rc.on_main(rows[2], landed))  # not a re-land: names #21000, is new work
        now = rc.calendar.timegm((2026, 12, 1, 18, 0, 0, 0, 0, 0))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=rows, claimed=set(),
                                                      landed=landed), 3)
        out = buf.getvalue()
        self.assertIn("Already on main, not listed: #21090 (#21000 merged), #21091 ([lien-page] merged)", out)
        self.assertNotIn("  - #21090", out)
        firsts = set()
        for tag in ("0000000000", "0000000001", "0000000002"):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc.print_stalled_bet_prs(Path("."), now, rows=rows, claimed=set(), landed=landed, tag=tag)
            firsts.add(re.search(r"  - #(\d+)", buf.getvalue()).group(1))
        self.assertEqual(firsts, {"21092", "21093", "21094"})

    def test_finish_first_flags_a_pr_main_may_already_hold(self):
        # 2026-12-06: #21552 [seller-books-org-prefetch] was listed after #21544
        # [seller-books-signed-in-prefetch] put the same feature on main.
        t0 = rc.calendar.timegm((2026, 12, 5, 0, 0, 0, 0, 0, 0))
        row = {"number": 21552, "updated": t0, "title":
               "seller-books (bet #5): fetch the shop pages' code from the shop picker [seller-books-org-prefetch]"}
        public = "ventures/seller-books/apps/seller-books/src/client/routes/public.tsx"
        files = [public, "docs/history/x.md", "prompts/runs/r.json"]
        busy = [(t0 + i, f"seller-books (bet #5): engine rule page {i} (#{100 + i})", {public}) for i in range(5)]
        dup = (t0 + 99, "perf(seller-books): shop pages load before the click [seller-books-signed-in-prefetch] (#21544)",
               {public})
        self.assertIsNone(rc.main_overlap(row, files, busy))  # a busy file, common words only
        self.assertEqual(rc.main_overlap(row, files, busy + [dup]), (dup[1], public))
        self.assertIsNone(rc.main_overlap(row, files[1:], busy + [dup]))  # docs and records don't count
        self.assertIsNone(rc.main_overlap(dict(row, updated=t0 + 100), files, busy + [dup]))  # merged before
        log = mock.Mock(returncode=0, stdout=(
            "\x00200\tabc\tperf: shop prefetch (#21544)\n\nventures/a/x.tsx\nREADME.md\n"
            "\x00100\t\tshallow root (#1)\n\nventures/a/x.tsx\nventures/a/y.tsx\n"))
        with mock.patch.object(rc, "git", lambda *a, **k: log):
            self.assertEqual(rc.main_changes(Path("."), 0), [(200, "perf: shop prefetch (#21544)", {"ventures/a/x.tsx"})])
        rows = rc.parse_pr_rows("21552\t2026-12-05T00:00:00Z\tfalse\t" + row["title"] + "\n")
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc.print_stalled_bet_prs(Path("."), t0 + 10 * 3600, rows=rows, claimed=set(),
                                     landed=(set(), set()), overlaps={21552: (dup[1], public)})
        self.assertIn("same work? main has since changed public.tsx in: perf(seller-books)", buf.getvalue())

    def test_landed_on_main_reads_numbers_and_slugs(self):
        log = mock.Mock(returncode=0, stdout="cmmc: banner [login-banner] (#21002)\n"
                                              "jobshop: picker [qbo-customer-picker-reland] (#21087)\nno pr here\n")
        with mock.patch.object(rc, "git", lambda *a, **k: log):
            self.assertEqual(rc.landed_on_main(Path(".")),
                             ({21002, 21087}, {"login-banner", "qbo-customer-picker"}, {}))

    def test_a_merged_reland_hides_the_pr_it_relanded(self):
        # 2026-12-06: #21605, #21674, #21678 led "Finish first" after their re-lands merged.
        log = mock.Mock(returncode=0, stdout=(
            "jobshop-site (bet #2 front door): stainless, re-land of PR #21678 [reland-21678] (#21794)\n"
            "einvoice (bet #3): Sammelrechnung [reland-21605] (#21810)\n"
            "cmmc (bet #4): follow-up to #21500 [banner-2] (#21811)\n"))
        with mock.patch.object(rc, "git", lambda *a, **k: log):
            landed = rc.landed_on_main(Path("."))
        self.assertEqual(landed[2], {21678: 21794, 21605: 21810})  # a follow-up is not a re-land
        rows = rc.parse_pr_rows(
            "21678\t2026-12-05T20:00:00Z\tfalse\tjobshop-site (bet #2 front door): stainless [how-to-quote-stainless]\n"
            "21605\t2026-12-05T20:00:00Z\tfalse\teinvoice-preflight (bet #3 front door): Sammelrechnung [e-rechnung-sammelrechnung]\n"
            "21500\t2026-12-05T20:00:00Z\tfalse\tcmmc (bet #4): login banner [banner]\n")
        self.assertEqual(rc.on_main(rows[0], landed), 21794)
        self.assertEqual(rc.on_main(rows[1], landed), 21810)
        self.assertIsNone(rc.on_main(rows[2], landed))
        now = rc.calendar.timegm((2026, 12, 6, 12, 0, 0, 0, 0, 0))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=rows, claimed=set(),
                                                      landed=landed, overlaps={}), 1)
        out = buf.getvalue()
        self.assertIn("#21678 (#21794 merged), #21605 (#21810 merged)", out)
        self.assertIn("  - #21500", out)

    def test_finish_first_leaves_prs_older_than_two_days_to_triage(self):
        # 2026-11-29: #18927 led "Finish first" for 104 h; its doc was already on main.
        rows = rc.parse_pr_rows(
            "18927\t2026-11-25T10:00:00Z\tfalse\tdocs: PayApps opening balance (bet #1)\n"
            "20292\t2026-11-29T03:00:00Z\tfalse\tpayapps (bet #1): lien deadline\n")
        now = rc.calendar.timegm((2026, 11, 29, 18, 0, 0, 0, 0, 0))
        self.assertEqual([r["number"] for r in rc.stalled_bet_prs(rows, now)], [18927, 20292])
        self.assertEqual([r["number"] for r in rc.stalled_bet_prs(rows, now, max_age=rc.STALE_S)], [20292])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=rows), 1)
        out = buf.getvalue()
        self.assertNotIn("#18927", out)
        self.assertIn("1 more quiet 48+ h", out)
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_stalled_bet_prs(Path("."), now, rows=rows[:1]), 0)
        self.assertIn("1 bet PR(s) quiet 48+ h", buf.getvalue())
        self.assertNotIn("Finish first", buf.getvalue())

    def test_near_least_spreads_ties_but_keeps_a_clear_leader(self):
        counts = {1: 8, 2: 7, 3: 9, 4: 14, 5: 7}
        firsts = {rc.near_least(list(counts), counts.get, f"{i:x}0")[0] for i in range(16)}
        self.assertEqual(firsts, {2, 5, 1})  # 7, 7, 8: within a quarter of 7 (at least 1)
        self.assertEqual(rc.near_least(list(counts), counts.get, None)[:3], [2, 5, 1])
        self.assertEqual(sorted(rc.near_least(list(counts), counts.get, "ab")), [1, 2, 3, 4, 5])
        lead = {1: 0, 2: 5, 3: 5}
        self.assertEqual({rc.near_least([1, 2, 3], lead.get, f"{i:x}")[0] for i in range(16)}, {1})
        self.assertEqual(rc.near_least([], len, "ab"), [])

    def test_listing_probes_named_hosts(self):
        road = self.a / "apps" / "payapps" / "ROADMAP.md"
        road.write_text(ROADMAP.replace("- Notarization block", "- Wyoming waivers from wyoleg.gov\n- Notarization block"))
        seen = []

        def fake(hosts, timeout=6):
            seen.append(sorted(hosts))
            return {"wyoleg.gov": "blocked"}
        with mock.patch.object(rc, "probe_hosts", fake):
            _, out = self.main(self.a)
            self.assertEqual(seen, [["wyoleg.gov"], sorted(rc.CANARY_HOSTS)])
            self.assertNotIn("NO OUTSIDE HOSTS", out)  # the canaries were not blocked
            self.assertIn('[free, waits on a source: "wyoleg.gov: blocked in this session"]', out)
            self.assertIn("hosts (probed now): wyoleg.gov (blocked)", out)
            self.assertIn("Free and not gated: #1, #2, #4", out)
            _, out = self.main(self.a, "--no-probe")
            self.assertEqual(len(seen), 2)
            self.assertIn("Free and not gated: #1, #2, #3, #4", out)

    def test_egress_line_only_when_every_canary_is_blocked(self):
        # 2026-11-29: four runs probed host after host before learning the proxy refused all.
        blocked = {h: "blocked" for h in rc.CANARY_HOSTS}
        self.assertIn("NO OUTSIDE HOSTS", rc.egress_line(blocked))
        self.assertIsNone(rc.egress_line({**blocked, "law.cornell.edu": "ok"}))
        self.assertIsNone(rc.egress_line({**blocked, "en.wikipedia.org": "refused"}))  # the site answered
        self.assertIsNone(rc.egress_line({}))  # ROADMAP_CLAIM_PROBE=off: unknown, say nothing
        with mock.patch.object(rc, "probe_hosts", lambda hosts, timeout=6: {h: "blocked" for h in hosts}):
            _, out = self.main(self.a)
            self.assertIn("NO OUTSIDE HOSTS", out)
            _, out = self.main(self.a, "--no-probe")
            self.assertNotIn("NO OUTSIDE HOSTS", out)

    def test_release(self):
        self.main(self.a, "--claim", "3")
        slug = rc.slugify(rc.next_items(ROADMAP)[2][1])
        self.assertEqual(self.main(self.a, "--release", slug)[0], 0)
        self.assertEqual(self.main(self.b, "--claim", "3")[0], 0)

    def test_release_works_when_origin_refuses_branch_deletes(self):
        # The cloud proxy drops branch deletes ("send-pack: unexpected disconnect"; eleven run
        # records, 2026-11-25..29), so a release is a fast-forward to a tombstone commit.
        hook = self.bare / "hooks" / "update"
        hook.write_text('#!/bin/sh\ncase "$3" in 0000000000000000000000000000000000000000) '
                        'echo "deletes refused" >&2; exit 1;; esac\nexit 0\n')
        hook.chmod(0o755)
        self.main(self.a, "--claim", "3")
        slug = rc.slugify(rc.next_items(ROADMAP)[2][1])
        code, out = self.main(self.a, "--release", slug)
        self.assertEqual((code, out.strip()), (0, "released"))
        self.assertIn(f"[free] {slug}", self.main(self.b)[1])
        self.assertEqual(self.main(self.a, "--release", slug)[0], 2)  # nothing left to release
        code, out = self.main(self.b, "--claim", "3")
        self.assertEqual(code, 0, out)
        self.assertIn(f"{slug}--2", out)

    def test_reland_claims_reads_every_branch_in_one_fetch(self):
        # 2026-12-06: a fetch per reland branch (129 of them, ~1 s each) ran --bets past the
        # 120 s foreground timeout. One fetch now reads them all; same slug in two apps is fine.
        now = time.time()
        def claim(ref, msg, when):
            env = dict(os.environ, GIT_AUTHOR_DATE=f"@{int(when)} +0000",
                       GIT_COMMITTER_DATE=f"@{int(when)} +0000", GIT_AUTHOR_NAME="t",
                       GIT_AUTHOR_EMAIL="t@example.invalid", GIT_COMMITTER_NAME="t",
                       GIT_COMMITTER_EMAIL="t@example.invalid")
            sha = subprocess.run(["git", "-C", str(self.a), "commit-tree", "HEAD^{tree}", "-p", "HEAD",
                                  "-m", msg], capture_output=True, text=True, env=env, check=True).stdout.strip()
            run(self.a, "push", "-q", "origin", f"{sha}:refs/heads/{ref}")
        claim("claim/payapps/reland-100", "claim reland-100", now - 60)
        claim("claim/cmmc/reland-100", "claim reland-100", now - 60)
        claim("claim/payapps/reland-200", "claim reland-200", now - 7 * 3600)  # stale
        claim("claim/payapps/reland-300--2", rc.RELEASED + "reland-300", now - 60)
        claim("claim/payapps/reland-400--2", "claim reland-400", now - 60)
        claim("claim/payapps/other-500", "claim other", now - 60)
        calls = []
        real = rc.git
        def counting(repo, *args, **kw):
            calls.append(args[0])
            return real(repo, *args, **kw)
        with mock.patch.object(rc, "git", counting):
            self.assertEqual(rc.reland_claims(self.b, now), {100, 400})
        self.assertEqual(calls.count("fetch"), 1)
        with mock.patch.object(rc, "git", counting):
            calls.clear()
            self.assertEqual(rc.reland_claims(self.b, now), {100, 400})
        self.assertEqual(calls.count("fetch"), 0)  # already here: no fetch at all


class RedDeployTest(unittest.TestCase):
    def test_gates_down_line_says_no_pr_can_merge(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertTrue(rc.print_gates_down(down=(12, "2026-12-02T22:35:00Z")))
        out = buf.getvalue()
        self.assertIn("GATES DOWN", out)
        self.assertIn("last 12+ PR run(s), since 2026-12-02T22:35:00Z", out)
        self.assertIn("Do not re-land", out)

    def test_gates_up_prints_nothing(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertFalse(rc.print_gates_down(down=()))
        self.assertEqual(buf.getvalue(), "")

    def test_a_bet_with_a_red_deploy_leads_the_listing(self):
        bets = [(1, "Pay apps", "payapps"), (2, "Quotes", "jobshop-quote")]
        buf = io.StringIO()
        red = {"jobshop-quote": ("priv-jobshop-quote-deploy.yml", 4, "2026-11-28T01:00:00Z")}
        with contextlib.redirect_stdout(buf):
            ranks = rc.print_red_deploys(bets, rc.DEFAULT_REPO, red=red, open_rows=None, claims=None)
        self.assertEqual(ranks, [2])
        self.assertNotIn("Open PR", buf.getvalue())
        self.assertIn("DEPLOY RED: bet #2 jobshop-quote: priv-jobshop-quote-deploy.yml failed 4 run(s)",
                      buf.getvalue())

    def test_an_open_fix_pr_is_named_next_to_the_red_deploy(self):
        bets = [(1, "Pay apps", "payapps"), (4, "CMMC", "cmmc")]
        red = {"cmmc": ("priv-cmmc-deploy.yml", 3, "2026-11-30T19:00:00Z")}
        rows = [{"number": 20797, "updated": 0, "draft": True, "title":
                 "cmmc-deploy (bet #4): unblock production; CA log test skips [cmmc-deploy-ca-log-sparse]"},
                {"number": 20800, "updated": 0, "draft": False, "title":
                 "payapps (bet #1): deploy a lien form [lien-form]"},
                {"number": 20801, "updated": 0, "draft": False, "title":
                 "seller-books (bet #40): deploy on merge [x]"}]
        buf = io.StringIO()
        with mock.patch.object(rc, "bet_venture", lambda app, repo: app), \
                contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_red_deploys(bets, rc.DEFAULT_REPO, red=red, open_rows=rows,
                                                    claims=None), [4])
        out = buf.getvalue()
        self.assertIn("Open PR #20797 names this deploy", out)
        self.assertNotIn("#20800", out)
        self.assertNotIn("#20801", out)

    def test_a_fresh_deploy_claim_is_named_when_no_pr_is_open_yet(self):
        # 2026-12-01: claim/payapps/payapps-deploy-red-dup-key existed minutes before PR #20995.
        bets = [(1, "Pay apps", "payapps")]
        red = {"payapps": ("priv-payapps-deploy.yml", 2, "2026-12-01T09:10:00Z")}
        at = lambda hm: calendar.timegm(time.strptime(f"2026-12-01T{hm}", "%Y-%m-%dT%H:%M"))
        info = {"payapps-deploy-red-dup-key": (at("09:30"), "claim payapps #- x {run aaaaaaaaaa}"),
                "payapps-deploy-red-url-stub": (at("01:00"), "claim payapps #- old fix"),
                "payapps-deploy-red-blob-nav": (at("09:20"), "claim payapps #- merged fix"),
                "retainage-deployment-notes": (at("09:40"), "claim payapps #- not a deploy word"),
                "lien-waiver-form": (at("09:41"), "claim payapps #- a feature")}
        merged = {"payapps-deploy-red-blob-nav": "payapps: ... [payapps-deploy-red-blob-nav]"}
        buf = io.StringIO()
        with mock.patch.object(rc, "bet_venture", lambda app, repo: app), \
                contextlib.redirect_stdout(buf):
            rc.print_red_deploys(bets, rc.DEFAULT_REPO, red=red, open_rows=[],
                                 claims=lambda home, app: (info, merged), now=at("09:35"))
        out = buf.getvalue()
        self.assertIn("Another run claimed the fix (payapps-deploy-red-dup-key (5 min ago))", out)
        for gone in ("url-stub", "blob-nav", "retainage", "lien"):
            self.assertNotIn(gone, out)
        # The claiming run itself is told to go ahead, not to leave it to itself.
        buf = io.StringIO()
        with mock.patch.object(rc, "bet_venture", lambda app, repo: app), \
                contextlib.redirect_stdout(buf):
            rc.print_red_deploys(bets, rc.DEFAULT_REPO, red=red, open_rows=[], tag="aaaaaaaaaa",
                                 claims=lambda home, app: (info, merged), now=at("09:35"))
        self.assertIn("--slug payapps-deploy-red-2026120109", buf.getvalue())

    def test_with_no_pr_or_claim_the_line_names_one_slug_to_claim_first(self):
        red = {"cmmc": ("priv-cmmc-deploy.yml", 3, "2026-11-30T19:05:00Z")}
        buf = io.StringIO()
        with mock.patch.object(rc, "bet_venture", lambda app, repo: app), \
                contextlib.redirect_stdout(buf):
            rc.print_red_deploys([(4, "CMMC", "cmmc")], rc.DEFAULT_REPO, red=red, open_rows=[],
                                 claims=lambda home, app: ({}, {}))
        self.assertIn("Claim it before reading the log", buf.getvalue())
        self.assertIn("`roadmap_claim.py cmmc --slug cmmc-deploy-red-2026113019`", buf.getvalue())
        self.assertEqual(rc.red_claim_slug("cmmc", ""), "cmmc-deploy-red")
        self.assertEqual(rc.deploy_fix_claims("not a time", {"a-deploy": (1, "")}), [])

    def test_an_owner_only_cause_is_an_owner_step_with_no_claim(self):
        # 2026-12-05: three runs in 25 minutes claimed jobshop-quote's red deploy and found the
        # repository's Cloudflare token rejected, which only the owner can replace.
        red = {"jobshop-quote": ("priv-jobshop-quote-deploy.yml", 2, "2026-12-05T22:26:20Z")}
        buf = io.StringIO()
        with mock.patch.object(rc, "bet_venture", lambda app, repo: app), \
                contextlib.redirect_stdout(buf):
            ranks = rc.print_red_deploys([(2, "Quotes", "jobshop-quote")], rc.DEFAULT_REPO, red=red,
                                         open_rows=[], claims=lambda home, app: ({}, {}),
                                         owner_cause=lambda wf: "Cloudflare token rejected")
        out = buf.getvalue()
        self.assertEqual(ranks, [2])
        self.assertIn('says "Cloudflare token rejected": only the owner can fix that', out)
        self.assertNotIn("--slug", out)

    def test_deploy_fix_prs_needs_both_the_bet_and_a_deploy(self):
        rows = [{"number": 1, "title": "cmmc (bet #4): a new SSP page [ssp]"},
                {"number": 2, "title": "process: deploy_health reads cmmc [x]"},
                {"number": 3, "title": "deploys (bet #4): retry token check [y]"},
                {"number": 4, "title": "cmmc-pro: deploy page [z]"}]
        self.assertEqual(rc.deploy_fix_prs(4, "cmmc", "cmmc", rows), [2, 3, 4])
        self.assertEqual(rc.deploy_fix_prs(4, "cmmc", "cmmc", None), [])

    def test_green_or_unreadable_prints_nothing(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(rc.print_red_deploys([(1, "Pay apps", "payapps")], rc.DEFAULT_REPO, red={}), [])
        self.assertEqual(buf.getvalue(), "")

    def test_bet_venture_maps_a_moved_app_to_its_venture(self):
        self.assertEqual(rc.bet_venture("payapps", rc.DEFAULT_REPO), "payapps")


class EditionDriftLine(unittest.TestCase):
    def test_port_first_named_for_a_bet_with_drift(self):
        rep = {"paid": "ventures/s/apps/tool", "rule_ids_free_only": {"INV-002": "x.mjs"}, "files": [{"file": "x.mjs"}]}
        import edition_drift
        with mock.patch.object(edition_drift, "pairs", return_value=[("tool", Path("f"), Path("p"))]), \
                mock.patch.object(edition_drift, "report", return_value=rep):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                rc.print_edition_drift([(3, "Tool", "tool"), (4, "Other", "other")])
        self.assertIn("Port first: bet #3 tool", out.getvalue())
        self.assertIn("1 rule id(s) and changes to 1 file(s)", out.getvalue())
        self.assertNotIn("other", out.getvalue())
        self.assertIn("--slug port-inv-002`", out.getvalue())

    def test_port_with_a_fresh_rival_claim_is_not_suggested(self):
        # Seven friction reports (2026-11-27..30) followed "Port first" into a live claim.
        rep = {"paid": "ventures/s/apps/tool", "rule_ids_free_only": {"INV-002": "x.mjs"}, "files": []}
        import edition_drift
        now = 1_000_000.0
        fresh = {"port-inv-002": (int(now) - 600, "claim tool #- port-inv-002: x {run aaaaaaaaaa}")}
        with mock.patch.object(edition_drift, "pairs", return_value=[("tool", Path("f"), Path("p"))]), \
                mock.patch.object(edition_drift, "report", return_value=rep):
            for growth, tag, want in [
                    ({"tool": (fresh, {})}, "bbbbbbbbbb", "Port claimed: bet #3 tool"),
                    ({"tool": (fresh, {"port-inv-002": "merged"})}, "bbbbbbbbbb", "Port first: bet #3 tool"),
                    ({"tool": (fresh, {})}, "aaaaaaaaaa", "Port first: bet #3 tool"),  # our own claim
            ]:
                out = io.StringIO()
                with contextlib.redirect_stdout(out):
                    rc.print_edition_drift([(3, "Tool", "tool")], growth, now, 6 * 3600, tag)
                self.assertIn(want, out.getvalue())
            # A stale claim (the run ended) is suggested again.
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                rc.print_edition_drift([(3, "Tool", "tool")], {"tool": (fresh, {})}, now + 7 * 3600,
                                       6 * 3600, "bbbbbbbbbb")
            self.assertIn("Port first: bet #3 tool", out.getvalue())

    def test_port_slug_is_derived_from_the_drift(self):
        self.assertEqual(rc.port_slug({"rule_ids_free_only": {"FR-009": "a", "INV-069": "b"}}), "port-fr-009")
        self.assertEqual(rc.port_slug({"rule_ids_free_only": {}, "files": [{"file": "page-engine.mjs"}]}),
                         "port-page-engine")
        self.assertEqual(rc.port_slug({}), "port-drift")

    def test_failure_never_breaks_bets(self):
        import edition_drift
        with mock.patch.object(edition_drift, "pairs", side_effect=OSError("boom")):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                rc.print_edition_drift([(3, "Tool", "tool")])
        self.assertIn("edition_drift skipped", out.getvalue())


if __name__ == "__main__":
    unittest.main()
