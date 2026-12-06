"""Tests for platform/ci/quality_audit.py (the quality-audit programme, portfolio/quality/)."""
import datetime as dt
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("quality_audit", Path(__file__).with_name("quality_audit.py"))
q = importlib.util.module_from_spec(spec)
spec.loader.exec_module(q)

FULL = {d: 3 for d in q.DIMENSIONS}
EV = {d: "ran the command and compared three outputs against the published table" for d in q.DIMENSIONS}


def audit(subject="ventures/ai-bookkeeper", stratum="venture", date="2026-11-07", **kw):
    a = {"_file": f"{date}-{subject.split('/')[-1]}.json", "date": date, "subject": subject, "stratum": stratum,
         "status": "audited", "professional": "a CPA", "scores": dict(FULL), "evidence": dict(EV),
         "defects": [], "fix_prs": [], "verdict": "fine"}
    a.update(kw)
    return a


POP = {"flagship": ["ventures/a", "ventures/b"], "venture": [f"ventures/{c}" for c in "abcdefgh"],
       "research": [f"research/r{i}" for i in range(10)], "platform": ["platform/p1", "platform/p2"]}


class QualityAuditTest(unittest.TestCase):
    def test_bar_needs_every_gate(self):
        assert q.meets_bar(FULL)
        for gate in q.GATES:
            assert not q.meets_bar({**FULL, gate: 2}), gate
        # a non-gate dimension below the bar is outweighed only while the median holds
        assert q.meets_bar({**FULL, "fitness": 1})
        assert not q.meets_bar({**FULL, "fitness": 1, "craft": 2, "domain": 2, "completeness": 2})


    def test_finished_is_completeness(self):
        assert q.finished(FULL) and not q.finished({**FULL, "completeness": 2})


    def test_wilson_known_values(self):
        lo, hi = q.wilson(40, 40)
        assert round(lo, 3) == 0.912 and hi == 1.0
        assert q.wilson(0, 0) == (0.0, 1.0)
        lo, hi = q.wilson(5, 10)
        assert round(lo, 3) == 0.237 and round(hi, 3) == 0.763


    def test_validate_accepts_good_and_names_problems(self):
        assert q.validate_audit(audit()) == []
        bad = audit(scores={**FULL, "craft": 5}, evidence={**EV, "claims": "ok"}, stratum="other", professional="")
        errs = "\n".join(q.validate_audit(bad))
        for needle in ("scores.craft", "evidence.claims", "stratum", "professional"):
            assert needle in errs
        assert any("date" in e for e in q.validate_audit(audit(_file="2026-11-08-ai-bookkeeper.json")))
        assert any("not a path" in e for e in q.validate_audit(audit(subject="ventures/no-such-thing-xyz", _file="2026-11-07-no-such-thing-xyz.json")))
        assert any("severity" in e for e in q.validate_audit(audit(defects=[{"severity": "huge", "what": "x"}])))
        assert any("fixed_by" in e for e in q.validate_audit(audit(defects=[{"severity": "low", "what": "x", "fixed_by": "u"}])))
        assert q.validate_audit(audit(fix_prs=["u"], defects=[{"severity": "low", "what": "x", "fixed_by": "u"}])) == []


    def test_private_flagship_subject_needs_no_public_path(self):
        # jobshop-quote is a flagship whose app lives in private-monorepo (round 108):
        # `sample` draws it as ventures/<name>, so validate must accept that path.
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            fy = Path(d) / "flagships.yaml"
            fy.write_text("flagships:\n  - venture: private-only-app-xyz\n    app: private-monorepo/apps/x\n")
            saved, q.FLAGSHIPS = q.FLAGSHIPS, fy
            try:
                ok = q.validate_audit(audit(subject="ventures/private-only-app-xyz", stratum="flagship", _file="2026-11-07-private-only-app-xyz.json"))
                bad = q.validate_audit(audit(subject="ventures/not-a-flagship-xyz", _file="2026-11-07-not-a-flagship-xyz.json"))
            finally:
                q.FLAGSHIPS = saved
        assert not any("not a path" in e for e in ok), ok
        assert any("not a path" in e for e in bad), bad

    def test_unauditable_needs_no_scores(self):
        assert q.validate_audit(audit(status="unauditable", scores={}, evidence={}, professional="")) == []



    def test_draw_is_reproducible_and_stratified(self):
        one = q.draw("2026-11-07", audits=[], pop=POP, today=dt.date(2026, 11, 7))
        assert one == q.draw("2026-11-07", audits=[], pop=POP, today=dt.date(2026, 11, 7))
        assert [p["stratum"] for p in one] == ["flagship", "venture", "venture", "research", "research", "platform"]
        assert one[0]["subject"] == "ventures/a"
        # a flagship is never drawn again in the venture stratum
        assert all(p["subject"] not in POP["flagship"] for p in one if p["stratum"] == "venture")
        assert len({p["subject"] for p in one}) == len(one)

    def test_draw_skips_research_when_k_research_is_zero(self):
        # the CLI passes k_research=0 while standalone research is paused (2026-11-25)
        picks = q.draw("2026-11-07", audits=[], pop=POP, today=dt.date(2026, 11, 7), k_research=0)
        assert [p["stratum"] for p in picks] == ["flagship", "venture", "venture", "platform"]


    def test_draw_rotates_flagships_and_skips_recent(self):
        done = [audit(subject="ventures/a", stratum="flagship", date="2026-11-01")]
        done += [audit(subject=f"research/r{i}", stratum="research", date="2026-11-01") for i in range(8)]
        picks = q.draw("x", audits=done, pop=POP, today=dt.date(2026, 11, 7))
        assert picks[0]["subject"] == "ventures/b"
        assert sorted(p["subject"] for p in picks if p["stratum"] == "research") == ["research/r8", "research/r9"]
        # a flagship audited within the week is not drawn again
        recent = [audit(subject=f, stratum="flagship", date="2026-11-05") for f in POP["flagship"]]
        assert all(p["stratum"] != "flagship" for p in q.draw("x", audits=recent, pop=POP, today=dt.date(2026, 11, 7)))
        assert q.draw("x", audits=recent, pop=POP, today=dt.date(2026, 11, 13))[0]["stratum"] == "flagship"
        # after the skip window they are eligible again
        later = q.draw("x", audits=done, pop=POP, today=dt.date(2027, 3, 1))
        assert len([p for p in later if p["stratum"] == "research"]) == 2


    def test_draw_skips_flagships_unchanged_since_their_audit(self):
        done = [audit(subject=f, stratum="flagship", date="2026-11-01") for f in POP["flagship"]]
        today = dt.date(2026, 11, 20)
        # a (the older tie-break) is untouched since its audit, so b is drawn instead
        changed = lambda s, since, f=None: s != "ventures/a"
        assert q.draw("x", audits=done, pop=POP, today=today, changed=changed)[0]["subject"] == "ventures/b"
        assert q.unchanged_flagships(POP, done, today, changed) == ["ventures/a"]
        # nothing changed: no flagship; unknown history (None) keeps the old rotation
        assert all(p["stratum"] != "flagship" for p in q.draw("x", audits=done, pop=POP, today=today, changed=lambda s, d, f=None: False))
        assert q.draw("x", audits=done, pop=POP, today=today, changed=lambda s, d, f=None: None)[0]["subject"] == "ventures/a"
        # never audited flagships are always due
        assert q.draw("x", audits=[], pop=POP, today=today, changed=lambda s, d, f=None: False)[0]["subject"] == "ventures/a"

    def test_subject_changed_reads_git(self):
        import subprocess, tempfile
        with tempfile.TemporaryDirectory() as d:
            env = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid", "GIT_COMMITTER_NAME": "t",
                   "GIT_COMMITTER_EMAIL": "t@example.invalid", "PATH": "/usr/bin:/bin"}
            def commit(path, day):
                Path(d, path).parent.mkdir(parents=True, exist_ok=True)
                Path(d, path).write_text(day)
                e = dict(env, GIT_AUTHOR_DATE=f"{day}T12:00:00Z", GIT_COMMITTER_DATE=f"{day}T12:00:00Z")
                subprocess.run(["git", "add", "-A"], cwd=d, env=e, check=True)
                subprocess.run(["git", "commit", "-qm", day], cwd=d, env=e, check=True)
            subprocess.run(["git", "init", "-q", "-b", "main"], cwd=d, check=True)
            ch = lambda s, since, f=None, ref="main": q.subject_changed(s, since, f, ref=ref, cwd=Path(d))
            commit("ventures/a/x", "2026-11-01")
            commit("ventures/b/x", "2026-11-10")
            assert ch("ventures/a", "2026-11-05") is False
            assert ch("ventures/b", "2026-11-05") is True
            assert ch("ventures/b", "2026-11-10") is True  # same day counts
            # the audit's own PR carried a fix: not a change since that audit
            Path(d, "ventures/c").mkdir()
            Path(d, "ventures/c/x").write_text("fixed")
            commit("portfolio/quality/audits/2026-11-12-c.json", "2026-11-12")
            assert ch("ventures/c", "2026-11-12", "2026-11-12-c.json") is False
            assert ch("ventures/c", "2026-11-12") is True
            commit("ventures/c/x", "2026-11-14")
            assert ch("ventures/c", "2026-11-12", "2026-11-12-c.json") is True
            # history that starts after the audit cannot say
            assert ch("ventures/a", "2026-10-01") is None
            assert ch("ventures/a", "2026-11-05", ref="nope") is None

    def test_draw_skips_subjects_rounds_in_flight_hold(self):
        today = dt.date(2026, 11, 19)
        first = q.draw("2026-11-19-d-0001", audits=[], pop=POP, today=today)
        assert first[0]["subject"] == "ventures/a"
        # replaying an open round's seed holds what it drew, so a second round gets the other flagship
        held = q.held_subjects([(76, "2026-11-19-d-0001")], [], pop=POP, today=today)
        assert held == {p["subject"] for p in first}
        second = q.draw("2026-11-19-e-0002", audits=[], pop=POP, today=today, exclude=held)
        assert second[0]["subject"] == "ventures/b"
        assert not held & {p["subject"] for p in second}
        # a third round replays both in round order and finds no flagship free
        held2 = q.held_subjects([(77, "2026-11-19-e-0002"), (76, "2026-11-19-d-0001")], [], pop=POP, today=today)
        assert {"ventures/a", "ventures/b"} <= held2
        third = q.draw("2026-11-19-f-0003", audits=[], pop=POP, today=today, exclude=held2)
        assert all(p["stratum"] != "flagship" for p in third)
        # stale, unseeded or undated claims hold nothing
        assert q.held_subjects([(34, "2026-11-10-c"), (60, None), (61, "custom")], [], pop=POP, today=today) == set()


    def test_summary_uses_latest_audit_and_reports_sampled_share(self):
        rows = [
            audit(subject="ventures/a", date="2026-11-01", scores={**FULL, "correctness": 1}),
            audit(subject="ventures/a", date="2026-11-07"),  # re-audit after a fix replaces the row
            audit(subject="ventures/b", scores={**FULL, "claims": 2}, defects=[{"severity": "high", "what": "x"}]),
            audit(subject="ventures/c", stratum="flagship"),
        ]
        s = q.summarize(rows)
        assert s["subjects"] == 3 and s["audits"] == 4
        assert s["strata"]["venture"]["n"] == 2 and s["strata"]["venture"]["meets_bar"] == 1
        assert s["sampled"]["n"] == 2  # the flagship is chosen, not sampled
        assert s["defects"]["high"] == 1
        assert s["rounds"]["2026-11-01"] == {"n": 1, "meets_bar": 0}
        md = q.render_md(s)
        assert "1 of 2" in md and "| `ventures/c` | flagship |" in md

    def test_topical_audits_are_reported_apart_and_do_not_skip_the_draw(self):
        rows = [
            audit(subject="ventures/a"),
            audit(subject="ventures/b", stratum="topical", scores={**FULL, "claims": 1}),
        ]
        s = q.summarize(rows)
        assert s["sampled"]["n"] == 1 and s["sampled"]["meets_bar"] == 1
        assert s["strata"]["topical"] == {"n": 1, "meets_bar": 0, "finished": 1, "ci": [0.0, 0.793]}
        assert "ventures/b" not in q.last_audited(rows) and "ventures/a" in q.last_audited(rows)


    def test_remote_audits_reads_a_ref_and_fails_soft(self):
        # a ref that does not exist must give [] (no crash), and files already local are not repeated
        assert q.remote_audits([], ref="no-such-ref-xyz") == []
        local = q.load_audits()
        extra = q.remote_audits(local, ref="HEAD")
        assert all(a["_file"] not in {l["_file"] for l in local} for a in extra)

    def test_with_main_marks_takes_fixes_merged_on_main(self):
        # queue read the checkout's audits, so a fix merged on main after the branch was cut stayed open
        # (doc_friction 2026-11-25, PR #19000 and #18388). Build a repo where main marked defect 0 fixed.
        import json, subprocess, tempfile
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            aud = root / "portfolio" / "quality" / "audits"
            aud.mkdir(parents=True)
            git = lambda *a: subprocess.run(["git", "-c", "user.email=t@t", "-c", "user.name=t", *a], cwd=root,
                                            check=True, capture_output=True)
            git("init", "-q", "-b", "main")
            base = audit(defects=[{"severity": "high", "what": "a"}, {"severity": "high", "what": "b"}])
            base.pop("_file")
            (aud / "x.json").write_text(json.dumps(base))
            git("add", "."); git("commit", "-qm", "base")
            git("branch", "work")
            on_main = json.loads(json.dumps(base))
            on_main["defects"][0]["fixed_by"] = "https://example.invalid/pr/1"
            on_main["fix_prs"] = ["https://example.invalid/pr/1"]
            (aud / "x.json").write_text(json.dumps(on_main))
            (aud / "y.json").write_text(json.dumps(dict(base, subject="ventures/other")))
            git("add", "."); git("commit", "-qm", "fix lands on main")
            git("checkout", "-q", "work")
            # this branch marked defect 1 itself; main does not have that mark
            mine = json.loads(json.dumps(base))
            mine["defects"][1]["fixed_by"] = "https://example.invalid/pr/2"
            (aud / "x.json").write_text(json.dumps(mine))
            git("commit", "-qam", "my mark")
            old_root, old_aud = q.ROOT, q.AUDITS
            q.ROOT, q.AUDITS = root, aud
            try:
                local = q.load_audits(aud)
                got, gained = q.with_main_marks(local, ref="main")
                assert gained == 1
                x = next(a for a in got if a["_file"] == "x.json")
                assert [bool(dd.get("fixed_by")) for dd in x["defects"]] == [True, True]  # main's and mine
                assert x["fix_prs"] == ["https://example.invalid/pr/1"]
                assert any(a["_file"] == "y.json" for a in got)  # main-only audit included
                assert q.with_main_marks(local, ref="no-such-ref-xyz") == (local, 0)  # fail-soft
            finally:
                q.ROOT, q.AUDITS = old_root, old_aud

    def test_free_seed_skips_seeds_already_used(self):
        assert q.free_seed("2026-11-10", []) == "2026-11-10"
        used = [audit(seed="2026-11-10"), audit(seed="2026-11-10-b"), audit(seed="2026-11-09")]
        assert q.free_seed("2026-11-10", used) == "2026-11-10-c"
        assert q.free_seed("2026-11-11", used) == "2026-11-11"

    def test_claim_seed_adds_a_random_tail_so_concurrent_draws_differ(self):
        assert q.claim_seed("2026-11-13-o", token="3fa2") == "2026-11-13-o-3fa2"
        seeds = {q.claim_seed("2026-11-13-o") for _ in range(20)}
        assert len(seeds) > 1 and all(s.startswith("2026-11-13-o-") for s in seeds)
        # the tail survives the claim-PR title parse, so a later run sees it as held
        assert q.free_seed("2026-11-13", [{"seed": "2026-11-13-3fa2"}, {"seed": "2026-11-13-b-0c1d"}]) == "2026-11-13-c"
        assert q.parse_round_titles(["quality: round 70 (seed 2026-11-13-p-3fa2)"]) == [(70, "2026-11-13-p-3fa2")]
        # the claim title sample prints is the one the open-round search reads back
        assert q.parse_round_titles([q.claim_title(71, "2026-11-19-c-0a1b")]) == [(71, "2026-11-19-c-0a1b")]
        # and two seeds that differ only in the tail draw different subjects
        pop = q.population()
        a = q.draw("2026-11-13-o-0001", audits=[], pop=pop)
        b = q.draw("2026-11-13-o-0002", audits=[], pop=pop)
        assert [x["subject"] for x in a if x["stratum"] == "venture"] != [x["subject"] for x in b if x["stratum"] == "venture"]

    def test_next_round_reads_post_names(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)
            assert q.next_round(p, ref="no-such-ref-xyz") == 1
            for n in ("2026-11-09-quality-audit-round-9.md", "2026-11-10-quality-audit-round-41.md", "2026-11-10-other.md"):
                (p / n).write_text("x")
            assert q.next_round(p, ref="no-such-ref-xyz") == 42

    def test_open_round_prs_count_toward_round_and_seed(self):
        titles = ["quality: round 60 (seed 2026-11-13-f), 0 of 4 at the bar; Turo fixed + post",
                  "quality fix: platform/agents toJson (control plane)", "Quality: Round 7", "polish: round 3 of x"]
        prs = q.parse_round_titles(titles)
        assert prs == [(60, "2026-11-13-f"), (7, None)]
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "2026-11-13-quality-audit-round-59.md").write_text("x")
            assert q.next_round(Path(d), ref="no-such-ref-xyz", in_flight=(60, 7)) == 61
        used = [audit(seed=f"2026-11-13{s}") for s in ("", "-b", "-c", "-d", "-e")]
        assert q.free_seed("2026-11-13", used + [{"seed": "2026-11-13-f"}]) == "2026-11-13-g"

    def test_flagship_subject_follows_the_paid_app(self):
        # Bets 3 and 6 kept `venture:` names of their frozen free editions after the 2026-11-27 moves, so the
        # rotation audited those and never the paid apps (reflection 4).
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            fy = Path(d) / "flagships.yaml"
            fy.write_text("flagships:\n"
                          "  - venture: free-edition\n    bet: 3\n    front_door: [free-edition]\n"
                          "    app: ventures/paid-pro/apps/free-edition\n    why: >-\n      text\n"
                          "  - venture: same\n    app: ventures/same/apps/same\n"
                          "  - venture: private-only\n    app: private-monorepo/apps/x\n"
                          "  - venture: no-app\n")
            assert q.flagship_subjects(fy) == ["ventures/paid-pro", "ventures/same", "ventures/private-only",
                                               "ventures/no-app"]
        pop = q.population()
        assert "ventures/einvoice-pro" in pop["flagship"] and "ventures/einvoice-preflight" not in pop["flagship"]

    def test_population_reads_the_repository(self):
        pop = q.population()
        assert pop["flagship"] and all(p.startswith("ventures/") for p in pop["flagship"])
        assert not any(p.split("/")[1].startswith("_") for p in pop["research"])


class RoundListing(unittest.TestCase):
    def test_older_rounds_are_one_count_not_a_list(self):
        prs = [(34, "2026-11-10-a1b2"), (150, "2026-12-05-j-2eef"), (82, "2026-11-19-i-58b7"),
               (156, "2026-12-06-0f0f"), (90, None)]
        txt = q.round_listing(prs, today=dt.date(2026, 12, 6))
        self.assertTrue(txt.startswith("150/2026-12-05-j-2eef, 156/2026-12-06-0f0f; plus 3 older"), txt)
        self.assertIn("rounds 34..90", txt)
        self.assertNotIn("2026-11-10-a1b2", txt)

    def test_none_and_only_fresh(self):
        self.assertEqual(q.round_listing([], today=dt.date(2026, 12, 6)), "none")
        self.assertEqual(q.round_listing([(7, "2026-12-06-aa")], today=dt.date(2026, 12, 6)), "7/2026-12-06-aa")


class PostLimits(unittest.TestCase):
    def test_sample_names_the_post_caps(self):
        self.assertIn("description 60 to 160", q.post_limits())


class ModeNote(unittest.TestCase):
    def test_sample_says_when_today_is_another_mode(self):
        import sys
        sys.path.insert(0, str(Path(__file__).parent))
        import quality_metrics as qm
        real = qm.mode_for
        try:
            qm.mode_for = lambda *a, **k: {"mode": "fix", "why": "w"}
            note = q.mode_note("2026-11-14", [])
            self.assertIn("`fix`", note)
            self.assertIn("Five modes", note)
            qm.mode_for = lambda *a, **k: {"mode": "sample", "why": "w"}
            self.assertIsNone(q.mode_note("2026-11-14", []))
        finally:
            qm.mode_for = real

    def _with_mode(self, mode, argv):
        import contextlib, io, sys
        sys.path.insert(0, str(Path(__file__).parent))
        import quality_metrics as qm
        real, real_fetch = qm.mode_for, q.fetch_main
        out = io.StringIO()
        try:
            qm.mode_for = lambda *a, **k: {"mode": mode, "why": "w"}
            q.fetch_main = lambda *a, **k: True  # no network in tests
            with contextlib.redirect_stdout(out):
                rc = q.main(argv)
        finally:
            qm.mode_for, q.fetch_main = real, real_fetch
        return rc, out.getvalue()

    def test_every_other_mode_names_its_command_and_post(self):
        import sys
        sys.path.insert(0, str(Path(__file__).parent))
        import quality_metrics as qm
        self.assertEqual(set(q.MODE_STEPS), set(qm.MODES) - {"sample"})
        for cmd, post in q.MODE_STEPS.values():
            self.assertTrue(cmd.startswith("python3 platform/ci/quality_audit.py "))
            self.assertIn("docs/posts/<date>-quality-", post)
        for mode in ("fix", "reaudit"):  # consolidated posts: extend first, new file only if none
            self.assertTrue(q.MODE_STEPS[mode][1].startswith("extend the subject's existing post"))

    def test_the_note_carries_each_modes_whole_checklist(self):
        # Nine runs (2026-11-20..12-01) stitched the claim, audit-file fields and post rule from the README.
        rc, out = self._with_mode("reaudit", ["sample"])
        for needed in ("claim <subject> --note reaudit", "prior_defects", "closed_by", "validate",
                       "extend the subject's existing post"):
            self.assertIn(needed, out)
        rc, out = self._with_mode("fix", ["sample"])
        for needed in ("queue --severity high", "claim <subject>", "fix_prs", "validate"):
            self.assertIn(needed, out)
        self.assertLess(out.index("claim <subject>"), out.index("fix_prs"), "claim before code")
        self.assertEqual(set(q.MODE_CHECKS), set(q.MODE_STEPS))

    def test_sample_withholds_the_draw_on_another_modes_day(self):
        # Five quality runs on 2026-11-17 reported the draw-versus-mode clash although a NOTE sat above the draw.
        rc, out = self._with_mode("census", ["sample"])
        self.assertEqual(rc, 0)
        self.assertIn("census --n 6", out)
        self.assertIn("quality-census-", out)
        self.assertNotIn("seed ", out)
        rc, out = self._with_mode("census", ["sample", "--anyway", "--offline"])
        self.assertEqual(rc, 0)
        self.assertIn("deviation", out)
        self.assertIn("seed ", out)


if __name__ == "__main__":
    unittest.main()
