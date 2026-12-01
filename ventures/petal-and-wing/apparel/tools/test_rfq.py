"""Tests for rfq.py. Run from apparel/tools: python3 -m unittest test_rfq (or plain python3 -m unittest)."""
import contextlib, io, json, sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rfq  # noqa: E402
import wardrobe as W  # noqa: E402

EX = W.ROOT / "examples"


def quiet(fn, *a, **k):
    with contextlib.redirect_stdout(io.StringIO()) as out:
        res = fn(*a, **k)
    return res, out.getvalue()


class PacketTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.d, self.out = quiet(rfq.packet, EX / "sample-order.json", self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def test_files(self):
        for f in ("maker/order-sheet.html", "maker/rfq-email.md", "maker/techpacks/001-DR-001.html",
                  "maker/techpacks/002-DR-001.html", "internal/estimate.json", "quotes-template.json"):
            self.assertTrue((self.d / f).is_file(), f)
        self.assertTrue(str(self.d).startswith(str(self.root)))

    def test_email_asks_for_every_quote_field_per_line(self):
        md = (self.d / "maker/rfq-email.md").read_text()
        for want in ("Unit price", "Setup", "Lead time", "MOQ", "Fabric sourcing", "Line 1: DR-001", "Line 2: DR-001",
                     "Floor length", "Low cowl back", "Knee"):
            self.assertIn(want, md)
        self.assertEqual(md.count("| Unit price (USD) |"), 2)

    def test_maker_files_hide_client_name_and_our_costing(self):
        for f in (self.d / "maker").rglob("*"):
            if f.is_file():
                t = f.read_text()
                self.assertNotIn("Sample Client", t, f)
                self.assertNotIn("Unit cost", t, f)
                self.assertNotIn("+40%", t, f)
        tp = (self.d / "maker/techpacks/001-DR-001.html").read_text()
        self.assertIn("Production route", tp)
        self.assertIn("Full bust", tp)  # client measurements still reach the maker

    def test_estimate_matches_wardrobe_cost(self):
        est = json.loads((self.d / "internal/estimate.json").read_text())
        self.assertTrue(est["estimate"])
        p = W.load(["DR-001"])[0]
        c = W.cost(p, "mtm_factory", qty=2, selected={"length": "knee"})
        self.assertEqual(est["lines"][1]["est_unit_cost"], [round(c["low"]["unit_cost"], 2), round(c["high"]["unit_cost"], 2)])

    def test_template_refuses_until_filled(self):
        with self.assertRaises(rfq.RFQError):
            rfq.load_quotes(self.d / "quotes-template.json")

    def test_bad_lines(self):
        for bad in ({"piece": "NOPE-1"}, {"piece": "DR-001", "options": {"length": "ankle"}},
                    {"piece": "DR-001", "route": "moon"}, {"piece": "DR-001", "qty": 0}):
            f = self.root / "bad.json"
            f.write_text(json.dumps({"client": {"name": "X"}, "lines": [bad]}))
            with self.assertRaises(rfq.RFQError, msg=bad):
                quiet(rfq.packet, f, self.root)

    def test_store_order_shape(self):
        store = {"schemaVersion": 1, "number": "PW-20261201-0001", "route": "atelier_one_off", "markup": 0.5,
                 "client": {"name": "Ada", "unit": "in", "measurements": {"bust": 36}},
                 "lines": [{"kind": "apparel", "id": "DR-001", "qty": 1, "options": {}},
                           {"kind": "jewelry", "id": "RING-1", "qty": 1}]}
        n = rfq.normalize_order(store)
        self.assertEqual(n["ref"], "PW-20261201-0001")
        self.assertEqual(len(n["lines"]), 1)
        self.assertEqual(n["client"]["measurements"], {"Full bust": 91.4})


class QuotesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.qdir = Path(self.tmp.name) / "quotes"
        self.real = json.loads((EX / "sample-quotes.example.json").read_text())
        del self.real["_example"]
        self.real["maker"] = {"ref": "maker-t", "name": "test"}
        self.f = Path(self.tmp.name) / "q.json"
        self.f.write_text(json.dumps(self.real))

    def tearDown(self):
        self.tmp.cleanup()

    def test_example_is_never_written(self):
        recs, out = quiet(rfq.merge_quotes, EX / "sample-quotes.example.json", self.qdir)
        self.assertFalse(self.qdir.exists())
        self.assertIn("EXAMPLE", out)
        self.assertEqual(len(recs), 2)

    def test_actual_cost_math(self):
        recs, out = quiet(rfq.merge_quotes, self.f, self.qdir)
        self.assertEqual(recs[0]["actual_unit_cost"], 640 + 300)
        p = W.load(["DR-001"])[0]
        cons = rfq.shell_consumption(p, {"length": "knee"})
        self.assertAlmostEqual(recs[1]["actual_unit_cost"], round(150 + 120 / 2 + cons * 38, 2))
        self.assertIn("within estimate", out)

    def test_merge_and_replace(self):
        quiet(rfq.merge_quotes, self.f, self.qdir)
        quiet(rfq.merge_quotes, self.f, self.qdir)  # same rfq/maker/line replaces, not duplicates
        saved = json.loads((self.qdir / "DR-001.json").read_text())
        self.assertEqual(len(saved["quotes"]), 2)
        self.real["maker"]["ref"] = "maker-u"
        self.f.write_text(json.dumps(self.real))
        quiet(rfq.merge_quotes, self.f, self.qdir)
        self.assertEqual(len(json.loads((self.qdir / "DR-001.json").read_text())["quotes"]), 4)

    def test_dry_run(self):
        quiet(rfq.merge_quotes, self.f, self.qdir, dry_run=True)
        self.assertFalse(self.qdir.exists())

    def test_flags_and_rejects(self):
        self.real["lines"][0].update(unit_price=5, setup=0, moq=10, lead_time_weeks=[20, 30])
        self.f.write_text(json.dumps(self.real))
        recs, _ = quiet(rfq.merge_quotes, self.f, self.qdir, dry_run=True)
        self.assertEqual(recs[0]["status"], "below estimate")
        self.assertTrue(any("MOQ" in x for x in recs[0]["flags"]))
        self.assertTrue(any("lead time" in x for x in recs[0]["flags"]))
        for patch in ({"currency": "EUR"}, {"maker": {"ref": "Bad Ref!"}}):
            bad = {**self.real, **patch}
            self.f.write_text(json.dumps(bad))
            with self.assertRaises(rfq.RFQError):
                quiet(rfq.merge_quotes, self.f, self.qdir)
        self.real["lines"][0]["unit_price"] = -1
        self.f.write_text(json.dumps(self.real))
        with self.assertRaises(rfq.RFQError):
            quiet(rfq.merge_quotes, self.f, self.qdir)

    def test_cli_exit_codes(self):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(rfq.main(["quotes", str(EX / "sample-quotes.example.json")]), 0)
            self.assertEqual(rfq.main(["quotes", str(self.f), "--dry-run"]), 0)
            self.assertEqual(rfq.main(["quotes", str(Path(self.tmp.name) / "missing.json")]), 1)


if __name__ == "__main__":
    unittest.main()
