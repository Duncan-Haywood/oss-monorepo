"""Tests for polish_next.py: ordering polish notes and marking taken items."""

from __future__ import annotations

import subprocess
import tempfile
import unittest
from pathlib import Path

import polish_next as pn


class PolishNextTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        notes = {
            "polish-2026-11-26-zeta.md": "# Z\n\n## Still weakest, next\n\n1. zeta one\n2. zeta two\n\n## After\nx\n",
            "polish-2026-11-26-alpha.md": "# A\n\nPicked item 2 of \"Still weakest\" in\n`polish-2026-11-26-zeta.md`.\n\n## Still weakest, next\n\n1. alpha one\n",
            "polish-2026-11-25-old.md": "# O\n\nno list\n",
        }
        for name, text in notes.items():
            (self.dir / name).write_text(text)

    def tearDown(self):
        self.tmp.cleanup()

    def test_commit_order_beats_alphabetical(self):
        history = ["polish-2026-11-26-alpha.md", "polish-2026-11-26-zeta.md"]
        names = [p.name for p in pn.ordered_notes(self.dir, history)]
        self.assertEqual(names[:2], history)
        self.assertEqual(names[-1], "polish-2026-11-25-old.md")

    def test_uncommitted_note_is_newest(self):
        names = [p.name for p in pn.ordered_notes(self.dir, ["polish-2026-11-25-old.md"])]
        # both are uncommitted and alpha cites zeta, so alpha is the newer
        self.assertEqual(names[:2], ["polish-2026-11-26-alpha.md", "polish-2026-11-26-zeta.md"])

    def test_section_stops_at_next_heading(self):
        body = pn.still_weakest((self.dir / "polish-2026-11-26-zeta.md").read_text())
        self.assertIn("zeta two", body)
        self.assertNotIn("After", body)
        self.assertIsNone(pn.still_weakest("# no list\n"))

    def test_citation_across_lines_marks_item(self):
        marks = pn.taken(pn.ordered_notes(self.dir, []))
        self.assertEqual(marks, {"polish-2026-11-26-zeta.md": {2: "polish-2026-11-26-alpha.md"}})

    def test_multiple_items(self):
        p = self.dir / "polish-2026-11-27-b.md"
        p.write_text('Picked items 1 and 3 of "Still weakest" in `docs/reports/polish-2026-11-26-alpha.md`.')
        marks = pn.taken([p])
        self.assertEqual(sorted(marks["polish-2026-11-26-alpha.md"]), [1, 3])

    def test_carried_twin_shares_a_mark(self):
        # 2026-11-29: item 2 of the older note was carried as item 1 of the newer one; one run
        # took each number and both built the same still (PRs #20422, #20429).
        lathe = ("Shop load in the stills has one busy machine and an idle lathe. A turned part on\n"
                 "   the lathe (a 303 stainless bar job) would show two machines loaded")
        old = self.dir / "polish-2026-11-29-old.md"
        old.write_text(f"# O\n\n## Still weakest, next\n\n1. markup item that is long enough to key on\n2. {lathe}.\n")
        new = self.dir / "polish-2026-11-29-new.md"
        new.write_text(f"# N\n\n## Still weakest, next\n\n1. {lathe} (carried, item 2 of the last note).\n"
                       "2. Carried: a colleague replying still opens a new RFQ, and so on and on.\n")
        notes = [new, old]
        marks = pn.twin_marks(notes, {old.name: {2: "open PR #1"}})
        self.assertIn("same item as 2 of polish-2026-11-29-old.md", marks[new.name][1])
        self.assertEqual([(n, i) for n, i, _ in pn.open_items(notes, marks)],
                         [(new.name, 2), (old.name, 1)])
        # and the other way: a claim on the newer note's number covers the older one's
        marks = pn.twin_marks(notes, {new.name: {1: "claim branch, 3 min old"}})
        self.assertIn(2, marks[old.name])

    def test_new_and_carried_lead_ins_twin(self):
        # 2026-11-30: "4. New: the rate card ..." was carried as "3. Carried: the rate card ...";
        # the lead-ins differed, the twin was missed, and a run claimed an item an open PR held.
        rate = "the rate card shows 0% scrap on a per-foot row with a bar length, where scrap does not"
        old = self.dir / "polish-2026-11-29-old.md"
        old.write_text(f"## Still weakest, next\n\n4. New: {rate}\n   price the line.\n")
        new = self.dir / "polish-2026-11-29-new.md"
        new.write_text(f"## Still weakest, next\n\n3. Carried: {rate}\n   price the line.\n")
        marks = pn.twin_marks([new, old], {new.name: {3: "open PR #20518"}})
        self.assertIn(4, marks[old.name])

    def test_short_items_do_not_twin(self):
        a = self.dir / "polish-2026-11-29-a.md"
        a.write_text("## Still weakest, next\n\n1. fix it\n")
        b = self.dir / "polish-2026-11-29-b.md"
        b.write_text("## Still weakest, next\n\n1. fix it\n")
        self.assertEqual(pn.twin_marks([a, b], {a.name: {1: "x"}}), {a.name: {1: "x"}})

    def test_short_form_and_lower_case_citations_mark_items(self):
        # ~40 of 120 citing sentences in the notes use one of these forms (2026-11-28)
        p = self.dir / "polish-2026-11-27-b.md"
        p.write_text("Track: polish/0. Item 1 of\n`docs/reports/polish-2026-11-26-zeta.md`.\n"
                     'Also item 2 of "still weakest" in `polish-2026-11-26-alpha.md`.\n')
        self.assertEqual(pn.taken([p]), {"polish-2026-11-26-zeta.md": {1: p.name},
                                         "polish-2026-11-26-alpha.md": {2: p.name}})

    def test_item_carried_into_own_list_is_not_taken(self):
        p = self.dir / "polish-2026-11-27-b.md"
        p.write_text("Item 1 of `polish-2026-11-26-zeta.md`.\n\n## Still weakest\n\n"
                     "1. new thing\n2. Item 2 of `polish-2026-11-26-zeta.md` is still open.\n")
        self.assertEqual(pn.taken([p]), {"polish-2026-11-26-zeta.md": {1: p.name}})

    def test_open_pr_bodies_mark_items(self):
        import json
        from unittest import mock
        items = [{"number": 20159, "title": "polish: x", "author_association": "OWNER",
                  "body": "Item 1 of `docs/reports/polish-2026-11-26-zeta.md`."},
                 {"number": 7, "title": "unrelated", "body": None, "author_association": "OWNER"},
                 {"number": 8, "title": "fork", "author_association": "NONE",  # a fork cannot hide items
                  "body": "Item 2 of `docs/reports/polish-2026-11-26-zeta.md`."}]
        run = mock.Mock(return_value=mock.Mock(returncode=0, stdout=json.dumps({"items": items})))
        got = pn.open_pr_marks("o/r", run=run)
        self.assertEqual(got, {"polish-2026-11-26-zeta.md": {1: "open PR #20159"}})
        self.assertIn("repo:o/r is:pr is:open", " ".join(run.call_args[0][0]))

    def test_open_pr_search_failure_is_none(self):
        from unittest import mock
        self.assertIsNone(pn.open_pr_marks(None))
        run = mock.Mock(return_value=mock.Mock(returncode=1, stdout=""))
        self.assertIsNone(pn.open_pr_marks("o/r", run=run))
        self.assertIsNone(pn.open_pr_marks("o/r", run=mock.Mock(side_effect=OSError)))

    def test_citing_note_goes_above_the_note_it_cites(self):
        # Git says zeta is newer, but alpha cites zeta, so alpha was written later.
        history = ["polish-2026-11-26-zeta.md", "polish-2026-11-26-alpha.md"]
        names = [p.name for p in pn.ordered_notes(self.dir, history)]
        self.assertEqual(names[:2], ["polish-2026-11-26-alpha.md", "polish-2026-11-26-zeta.md"])

    def test_next_open_skips_taken_items(self):
        (self.dir / "polish-2026-11-26-alpha.md").write_text(
            "# A\n\nPicked item 1 of \"Still weakest\" in `polish-2026-11-26-zeta.md`.\n")
        notes = pn.ordered_notes(self.dir, ["polish-2026-11-26-alpha.md", "polish-2026-11-26-zeta.md"])
        got = pn.next_open(notes, pn.taken(notes))
        self.assertEqual(got, ("polish-2026-11-26-zeta.md", 2, "zeta two"))

    def test_next_open_none_when_all_taken(self):
        (self.dir / "polish-2026-11-26-alpha.md").write_text(
            "# A\n\nPicked items 1 and 2 of \"Still weakest\" in `polish-2026-11-26-zeta.md`.\n")
        notes = pn.ordered_notes(self.dir, ["polish-2026-11-26-alpha.md", "polish-2026-11-26-zeta.md"])
        self.assertIsNone(pn.next_open(notes, pn.taken(notes)))


    def test_shallow_boundary_commit_adds_are_skipped(self):
        # a shallow clone's boundary commit "adds" every note; only real adds count
        from unittest import mock
        out = "@aaa\n\ndocs/reports/polish-b.md\n@bbb\n\ndocs/reports/polish-a.md\n"
        run = mock.Mock(return_value=mock.Mock(stdout=out))
        with mock.patch.object(pn, "shallow_boundary", return_value={"bbb"}), \
                mock.patch.object(pn.subprocess, "run", run):
            self.assertEqual(pn.commit_order(self.dir), ["polish-b.md"])


class ShallowBoundaryTest(unittest.TestCase):
    """A shallow clone's boundary commit "adds" every note; those are not dated by it."""

    def test_boundary_commit_does_not_date_notes(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, clone = Path(tmp) / "src", Path(tmp) / "clone"
            env = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"]
            git = lambda cwd, *a: subprocess.run(["git", *env, *a], cwd=cwd, check=True, capture_output=True, text=True)
            src.mkdir()
            git(src, "init", "-q", "-b", "main")
            (src / "docs" / "reports").mkdir(parents=True)
            for name in ("polish-2026-11-01-a.md", "polish-2026-11-02-b.md", "polish-2026-11-03-c.md"):
                (src / "docs" / "reports" / name).write_text("x\n")
                git(src, "add", ".")
                git(src, "commit", "-q", "-m", name)
            git(Path(tmp), "clone", "-q", "--depth=2", f"file://{src}", str(clone))
            self.assertTrue(pn.shallow_boundary(clone))
            # c and b are real adds; the boundary commit (b) would otherwise also "add" a
            self.assertEqual(pn.commit_order(clone), ["polish-2026-11-03-c.md"])
            self.assertEqual(pn.shallow_boundary(src), set())
            self.assertEqual(pn.commit_order(src), ["polish-2026-11-03-c.md", "polish-2026-11-02-b.md", "polish-2026-11-01-a.md"])


def _git(cwd, *args):
    return subprocess.run(["git", "-C", str(cwd), *args], capture_output=True, text=True, check=True)


class ClaimTest(unittest.TestCase):
    """--claim against a real bare remote: the second run for one item gets the next one."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name)
        self.bare, self.a, self.b = t / "origin.git", t / "a", t / "b"
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(self.bare)], check=True)
        for c in (self.a, self.b):
            subprocess.run(["git", "clone", "-q", str(self.bare), str(c)], check=True,
                           capture_output=True)
        _git(self.a, "-c", "user.name=t", "-c", "user.email=t@example.invalid",
             "commit", "-q", "--allow-empty", "-m", "base")
        _git(self.a, "push", "-q", "origin", "HEAD:refs/heads/main")
        for c in (self.a, self.b):
            _git(c, "fetch", "-q", "origin")
        self.note = "polish-2026-11-29-x.md"
        self.cands = [(self.note, 1, "one"), (self.note, 2, "two")]

    def tearDown(self):
        self.tmp.cleanup()

    def test_slug(self):
        self.assertEqual(pn.claim_slug("polish-2026-11-29-Jobshop x.md", 2),
                         "2026-11-29-jobshop-x-item-2")

    def test_second_run_takes_next_item(self):
        won = pn.take(self.cands, {}, root=self.a)
        self.assertEqual(won[:2], (self.note, 1))
        # run b has not read claims (its read raced a's push): the push itself must refuse
        won_b = pn.take(self.cands, {}, root=self.b)
        self.assertEqual(won_b[:2], (self.note, 2))
        self.assertIsNone(pn.take(self.cands, {}, root=self.b))
        claims = pn.read_claims(self.a)
        self.assertEqual(set(claims), {"2026-11-29-x-item-1", "2026-11-29-x-item-2"})

    def test_live_claim_marks_item_and_stale_one_does_not(self):
        d = Path(self.tmp.name) / "notes"
        d.mkdir()
        (d / self.note).write_text("# X\n\n## Still weakest\n\n1. one\n2. two\n")
        now = 10_000_000.0
        claims = {"2026-11-29-x-item-1": (1, int(now - 600), "m"),
                  "2026-11-29-x-item-2": (1, int(now - 7 * 3600), "m")}
        marks = pn.claim_marks([d / self.note], claims, now)
        self.assertEqual(list(marks[self.note]), [1])
        nxt = pn.next_open([d / self.note], marks)
        self.assertEqual(nxt[1], 2)


if __name__ == "__main__":
    unittest.main()
