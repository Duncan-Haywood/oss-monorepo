"""Tests for runcost.py: token sums, pricing, timing, attaching and reporting."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import promptctl
import runcost

PRICING = runcost.load_pricing()


def _usage(inp=10, out=100, read=1000, w5=0, w1=200, thinking=0, speed="standard"):
    return {"input_tokens": inp, "output_tokens": out, "cache_read_input_tokens": read,
            "cache_creation_input_tokens": w5 + w1, "speed": speed,
            "cache_creation": {"ephemeral_5m_input_tokens": w5, "ephemeral_1h_input_tokens": w1},
            "output_tokens_details": {"thinking_tokens": thinking}}


def _assistant(ts, mid, model="claude-opus-5-5", usage=None, blocks=None, **extra):
    return {"type": "assistant", "timestamp": ts, "sessionId": "s1", "uuid": f"u-{ts}",
            "message": {"id": mid, "model": model, "usage": usage or _usage(),
                        "content": blocks or [{"type": "text", "text": "ok"}]}, **extra}


def _user(ts, text=None, tool_id=None):
    content = text if text is not None else [{"type": "tool_result", "tool_use_id": tool_id}]
    return {"type": "user", "timestamp": ts, "sessionId": "s1", "message": {"content": content}}


class Transcript:
    def __init__(self, *files: list[dict]) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.paths = []
        for i, entries in enumerate(files):
            path = Path(self._tmp.name) / f"t{i}.jsonl"
            path.write_text("\n".join(json.dumps(e) for e in entries) + "\nnot json\n")
            self.paths.append(path)

    def close(self) -> None:
        self._tmp.cleanup()


class MeasureTest(unittest.TestCase):
    def setUp(self) -> None:
        tool = {"type": "tool_use", "id": "toolu_1", "name": "Bash"}
        self.t = Transcript([
            _user("2026-10-16T00:00:00Z", "please do the thing"),
            # one response written twice (two content blocks, same usage): counted once
            _assistant("2026-10-16T00:00:30Z", "msg_1", blocks=[{"type": "thinking"}]),
            _assistant("2026-10-16T00:00:31Z", "msg_1", blocks=[tool]),
            _user("2026-10-16T00:02:31Z", tool_id="toolu_1"),
            _assistant("2026-10-16T00:03:01Z", "msg_2", model="claude-sonnet-5-5",
                       usage=_usage(inp=5, out=50, read=0, w5=100, w1=0)),
            _user("2026-10-16T00:13:01Z", "thanks, one more"),
            _assistant("2026-10-16T00:13:31Z", "msg_3", model="<synthetic>"),
            {"type": "attachment", "timestamp": "2026-10-16T00:14:00Z"},
        ])

    def tearDown(self) -> None:
        self.t.close()

    def test_tokens_dedupe_and_split_by_model(self) -> None:
        u = runcost.measure(self.t.paths, PRICING)
        self.assertEqual(set(u["models"]), {"claude-opus-5-5", "claude-sonnet-5-5"})
        opus = u["models"]["claude-opus-5-5"]
        self.assertEqual(opus["requests"], 1)
        self.assertEqual((opus["input"], opus["output"], opus["cache_read"], opus["cache_write_1h"]),
                         (10, 100, 1000, 200))
        self.assertEqual(u["tools"], {"Bash": 1})
        self.assertEqual(u["primary_model"], "claude-opus-5-5")

    def test_api_equivalent_uses_list_prices(self) -> None:
        u = runcost.measure(self.t.paths, PRICING)
        opus = (10 * 4 + 100 * 20 + 1000 * 0.20 + 200 * 8) / 1e6
        sonnet = (5 * 2 + 50 * 10 + 100 * 2.5) / 1e6
        self.assertAlmostEqual(u["models"]["claude-opus-5-5"]["api_equivalent_usd"], round(opus, 4))
        self.assertAlmostEqual(u["totals"]["api_equivalent_usd"], round(opus + sonnet, 4), places=4)
        self.assertTrue(u["totals"]["api_equivalent_complete"])

    def test_timing_separates_model_tool_and_waiting(self) -> None:
        tm = runcost.measure(self.t.paths, PRICING)["time"]
        # model: 30s + 1s + 30s (+30s to the synthetic reply) ; tool: 120s ; waiting: 600s
        self.assertEqual(tm["tool_minutes"], 2.0)
        self.assertEqual(tm["waiting_on_human_minutes"], 10.0)
        self.assertAlmostEqual(tm["model_minutes"], round((30 + 1 + 30 + 30) / 60, 2))
        self.assertEqual(tm["human_prompts"], 2)
        self.assertEqual(tm["active_minutes"], round(tm["model_minutes"] + tm["tool_minutes"], 2))

    def test_since_slices_one_pr_out_of_a_session(self) -> None:
        u = runcost.measure(self.t.paths, PRICING, since=runcost.parse_ts("2026-10-16T00:03:00Z"))
        self.assertEqual(set(u["models"]), {"claude-sonnet-5-5"})

    def test_stall_is_counted_not_timed(self) -> None:
        t = Transcript([_user("2026-10-16T00:00:00Z", "go"),
                        _assistant("2026-10-16T02:00:00Z", "m")])
        try:
            tm = runcost.measure(t.paths, PRICING)["time"]
        finally:
            t.close()
        self.assertEqual((tm["stalls"], tm["active_minutes"]), (1, 0.0))

    def test_unknown_model_is_flagged_not_priced(self) -> None:
        t = Transcript([_assistant("2026-10-16T00:00:00Z", "m", model="claude-future-9")])
        try:
            u = runcost.measure(t.paths, PRICING)
        finally:
            t.close()
        self.assertIsNone(u["totals"]["api_equivalent_usd"])
        self.assertTrue(any("claude-future-9" in n for n in u["not_counted"]))

    def test_subagent_files_add_tokens_and_their_own_minutes(self) -> None:
        sub = [_assistant("2026-10-16T00:01:00Z", "sub_1", model="claude-haiku-5-5", isSidechain=True),
               _assistant("2026-10-16T00:04:00Z", "sub_2", model="claude-haiku-5-5", isSidechain=True)]
        t = Transcript([_user("2026-10-16T00:00:00Z", "go")], sub)
        try:
            u = runcost.measure(t.paths, PRICING)
        finally:
            t.close()
        self.assertEqual(u["models"]["claude-haiku-5-5"]["requests"], 2)
        self.assertEqual(u["time"]["subagent_minutes"], 3.0)


class PricingTest(unittest.TestCase):
    def test_haiku_long_prompt_rate_card(self) -> None:
        short = {"input": 1000, "output": 0, "cache_read": 0, "cache_write_5m": 0, "cache_write_1h": 0}
        long = {**short, "input": 200_000}
        self.assertAlmostEqual(runcost.price_request("claude-haiku-5-5", short, False, PRICING), 1000 * 0.10 / 1e6)
        self.assertAlmostEqual(runcost.price_request("claude-haiku-5-5", long, False, PRICING), 200_000 * 0.50 / 1e6)

    def test_fast_mode_multiplier(self) -> None:
        u = {"input": 0, "output": 1_000_000, "cache_read": 0, "cache_write_5m": 0, "cache_write_1h": 0}
        self.assertAlmostEqual(runcost.price_request("claude-opus-5-5", u, True, PRICING), 40.0)

    def test_every_row_has_every_rate(self) -> None:
        for model, rates in PRICING["models"].items():
            for key in ("input", "output", "cache_write_5m", "cache_write_1h", "cache_read"):
                self.assertIsInstance(rates[key], (int, float), f"{model}.{key}")


    def test_cache_read_multipliers_match_the_pricing_page(self) -> None:
        # Pricing page footnotes: cache hits are 0.05x base input on Opus 5.5 and Sonnet 5.5,
        # 0.025x on Fable/Mythos 5.1 and 5.2, 0.1x elsewhere (Sonnet 5.5 was 0.1x here until 2026-11-12).
        m = PRICING["models"]
        for model in ("claude-opus-5-5", "claude-sonnet-5-5"):
            self.assertAlmostEqual(m[model]["cache_read"], 0.05 * m[model]["input"], msg=model)
        for model in ("claude-fable-5-2", "claude-mythos-5-2", "claude-fable-5-1", "claude-mythos-5-1"):
            self.assertAlmostEqual(m[model]["cache_read"], 0.025 * m[model]["input"], msg=model)


class AttachAndReportTest(unittest.TestCase):
    def test_attach_fills_nulls_validates_and_reports(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "prompts"
            (root / "runs").mkdir(parents=True)
            rec = json.loads(json.dumps(promptctl.RECORD_FIELDS))
            rec.update({"date": "2026-10-16", "session": "x", "track": "ventures",
                        "prompt_version": 0, "outcome": "success", "merged": True,
                        "tokens_out": 7})  # a value already there is kept
            path = root / "runs" / "2026-10-16-x.json"
            path.write_text(json.dumps(rec))
            t = Transcript([_user("2026-10-16T00:00:00Z", "go"),
                            _assistant("2026-10-16T00:01:00Z", "m")])
            try:
                usage = runcost.measure(t.paths, PRICING)
            finally:
                t.close()
            runcost.human_equivalent(usage, 2, "one engineer, half a morning", PRICING)
            out = runcost.attach(path, usage)
            self.assertEqual(out["tokens_out"], 7)
            self.assertEqual(out["tokens_in"], 10 + 1000 + 200)
            self.assertEqual(out["models_seen"], ["claude-opus-5-5"])
            self.assertEqual(out["usage"]["human_equivalent"]["usd"], 200.0)
            self.assertGreater(out["usage"]["leverage"], 1)
            self.assertEqual(promptctl.validate_usage("r", out["usage"]), [])
            r = runcost.report(root)
            self.assertEqual(r["records_with_usage"], 1)
            self.assertEqual(r["by_model"]["claude-opus-5-5"]["successful"], 1)

    def test_by_project_sums_hours_and_counts_unestimated_runs(self) -> None:
        def rec(projects: list[str], hours: float | None) -> dict:
            usage = {"human_equivalent": {"hours": hours}} if hours is not None else None
            return {"projects": projects, "usage": usage}
        r = runcost.by_project([rec(["a", "b"], 150), rec(["a"], 60), rec(["a"], None), rec([], 5)])
        self.assertEqual(r["records"], 4)
        self.assertEqual(r["records_with_hours"], 3)
        self.assertEqual(list(r["projects"]), ["a", "b"])
        self.assertEqual(r["projects"]["a"], {"runs": 3, "runs_with_hours": 2, "human_hours": 210.0})
        self.assertEqual(r["over"], {"20": 2, "200": 1, "300": 0})

    def test_hand_typed_usage_is_rejected(self) -> None:
        self.assertTrue(promptctl.validate_usage("r", {"measured_by": "by hand", "totals": {}}))
        self.assertTrue(promptctl.validate_usage("r", ["not", "an", "object"]))
        # the one pre-tool record (no measured_by) is left alone
        self.assertEqual(promptctl.validate_usage("r", {"input_tokens": 1, "cost_usd": 0.1}), [])

    def test_usage_without_a_human_estimate_validates(self) -> None:
        t = Transcript([_user("2026-10-16T00:00:00Z", "go"), _assistant("2026-10-16T00:01:00Z", "m")])
        try:
            usage = runcost.measure(t.paths, PRICING)
        finally:
            t.close()
        self.assertEqual(promptctl.validate_usage("r", usage), [])

    def test_estimate_needs_a_basis(self) -> None:
        with self.assertRaises(SystemExit):
            runcost.human_equivalent({"totals": {}}, 1, "  ", PRICING)



class ToolTimeTest(unittest.TestCase):
    """Where tool time went: categories, overlap split, waste, public-safe helper names."""

    def test_categorize_reads_the_program_not_its_arguments(self) -> None:
        cases = {
            "cd /repo && grep -n 'derive.py' prompts/*.md | head": "reading",
            "python3 prompts/derive.py fetch --limit 300": "building",
            "python3 platform/ci/land_pr.py checks --ready --wait 1800": "ci_wait",
            "git fetch -q origin main && git log -1": "git_pr",
            "FOO=1 timeout 600 python3 -m pytest prompts/test_runcost.py -q": "testing",
            "sed -i 's/a/b/' f.py": "editing",
            "cat > out.md <<EOF\ngit push\nEOF": "editing",
            "python3 - <<'EOF'\nimport subprocess; subprocess.run(['git','push'])\nEOF": "shell_other",
        }
        for cmd, want in cases.items():
            self.assertEqual(runcost.categorize("Bash", {"command": cmd}), want, cmd)
        self.assertEqual(runcost.categorize("Read", {}), "reading")
        self.assertEqual(runcost.categorize("Agent", {}), "subagents")
        self.assertEqual(runcost.categorize("mcp__memory__memory_read", {}), "tools_other")

    def test_helper_key_never_carries_command_text(self) -> None:
        # Any text after the program name must stay out of the key; a stand-in, not a credential.
        key = runcost.helper_key("Bash", {"command": "curl -H 'X-Note: PLACEHOLDER_VALUE' https://x"})
        self.assertEqual(key, "curl")
        self.assertNotIn("PLACEHOLDER", key)
        self.assertEqual(runcost.helper_key("Bash", {"command": "python3 platform/ci/land_pr.py merge --x"}),
                         "land_pr.py merge")
        self.assertEqual(runcost.helper_key("Bash", {"command": "sed -i 's/a/b/' f.py"}), "sed")
        self.assertEqual(runcost.helper_key("mcp__memory__memory_read", {}), "memory")

    def test_overlap_is_split_and_waste_flagged(self) -> None:
        read = {"type": "tool_use", "id": "t1", "name": "Read", "input": {"file_path": "/a"}}
        test = {"type": "tool_use", "id": "t2", "name": "Bash", "input": {"command": "python3 -m pytest x"}}
        again = {"type": "tool_use", "id": "t3", "name": "Read", "input": {"file_path": "/a"}}
        t = Transcript([
            _user("2026-10-16T00:00:00Z", "go"),
            _assistant("2026-10-16T00:00:10Z", "m1", blocks=[read, test]),
            _user("2026-10-16T00:01:10Z", tool_id="t1"),
            {"type": "user", "timestamp": "2026-10-16T00:03:10Z", "sessionId": "s1",
             "message": {"content": [{"type": "tool_result", "tool_use_id": "t2", "is_error": True}]}},
            _assistant("2026-10-16T00:03:20Z", "m2", blocks=[again]),
            _user("2026-10-16T00:03:50Z", tool_id="t3"),
            _assistant("2026-10-16T00:04:00Z", "m3"),
        ])
        try:
            u = runcost.measure(t.paths, PRICING)
        finally:
            t.close()
        cats = u["time_by_category"]
        # minute 0-1 shared by two calls, minute 1-3 the test alone, then 0.5 min of reading
        self.assertAlmostEqual(cats["testing"]["minutes"], 2.5)
        self.assertAlmostEqual(cats["reading"]["minutes"], 1.0)
        self.assertEqual(cats["reading"]["calls"], 2)
        self.assertAlmostEqual(sum(c["minutes"] for c in cats.values()), u["time"]["tool_minutes"])
        self.assertAlmostEqual(u["waste"]["failed"]["minutes"], 2.5)
        self.assertAlmostEqual(u["waste"]["repeated"]["minutes"], 0.5)
        self.assertEqual(u["slow_helpers"]["pytest"]["category"], "testing")

    def test_sinks_ranks_recent_timed_records(self) -> None:
        with tempfile.TemporaryDirectory() as d:
            runs = Path(d) / "runs"
            runs.mkdir()
            def rec(name, first, cats, helpers=None):
                (runs / f"{name}.json").write_text(json.dumps({"usage": {
                    "first": first, "tools": {"Bash": 3}, "time": {"model_minutes": 1, "tool_minutes": 2},
                    **({"time_by_category": cats, "slow_helpers": helpers or {},
                        "waste": {"failed": {"minutes": 1, "calls": 1}}} if cats else {})}}))
            rec("a", "2026-12-04T00:00:00Z", {"ci_wait": {"minutes": 10, "calls": 1}, "reading": {"minutes": 2, "calls": 5}},
                {"land_pr.py checks": {"minutes": 10, "calls": 1, "category": "ci_wait"}})
            rec("b", "2026-12-03T00:00:00Z", {"reading": {"minutes": 4, "calls": 9}})
            rec("old", "2026-10-01T00:00:00Z", {"testing": {"minutes": 99, "calls": 1}})
            rec("v1", "2026-12-04T00:00:00Z", None)
            r = runcost.sinks(Path(d), days=14, now=runcost.parse_ts("2026-12-05T00:00:00Z"))
        self.assertEqual((r["runs"], r["runs_timed"]), (3, 2))
        self.assertEqual(list(r["categories"]), ["ci_wait", "reading"])
        self.assertEqual(r["categories"]["ci_wait"]["median_per_run"], 5.0)
        self.assertEqual(r["helpers"]["land_pr.py checks"]["minutes_per_call"], 10.0)
        self.assertEqual(r["tool_calls_all_runs"]["Bash"], 9)
        self.assertEqual(r["waste"]["failed"]["minutes"], 2)


if __name__ == "__main__":
    unittest.main()
