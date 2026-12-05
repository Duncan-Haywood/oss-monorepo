"""Tests for check_irs_underpayment_rates.py, on made-up copies of the IRS pages' layout."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import check_irs_underpayment_rates as c  # noqa: E402

PAGE = """<h3>Current year 2026 quarterly interest rates</h3><h4>2026 interest rates by category</h4>
<table><tr><th>Interest categories</th><th>4th quarter (Oct&ndash;Dec)</th><th>3rd quarter</th>
<th>2nd quarter</th><th>1st quarter</th></tr>
<tr><td>Non-corporate overpayment</td><td>7%</td><td>7%</td><td>6%</td><td>7%</td></tr>
<tr><td>Underpayment (corporate and non-corporate)</td><td>7%</td><td>7%</td><td>6%</td><td>7%</td></tr>
</table><h4>2025 interest rates by category</h4><table>
<tr><td>Underpayment (Corporate and Non-Corporate)</td><td>7%</td><td>7%</td><td>7%</td><td>7%</td></tr></table>"""
NEWS = "<a>Interest rates increase for the first quarter of 2027</a> IR-2026-144, Nov. 24, 2026"
TABLE = 'export const UNDERPAYMENT_RATES = {\n  "2025-1": 0.07, "2025-2": 0.07, "2025-3": 0.07, "2025-4": 0.07,\n  "2026-1": 0.07, "2026-2": 0.06, "2026-3": 0.07, "2026-4": 0.07,\n};\n'


def test_page_rows_read_fourth_quarter_first():
    r = c.page_rates(PAGE)
    assert r["2026-2"] == 0.06 and r["2026-1"] == 0.07 and r["2025-4"] == 0.07
    assert len(r) == 8


def test_newsroom_title_names_the_quarter():
    assert c.announced_quarters(NEWS) == {"2027-1"}


def test_announced_quarter_missing_from_the_table_is_reported():
    probs = c.compare("t", c.table_rates(TABLE), c.page_rates(PAGE), c.announced_quarters(NEWS))
    assert len(probs) == 1 and "2027-1" in probs[0]


def test_a_wrong_rate_is_reported_and_a_complete_table_passes():
    wrong = TABLE.replace('"2026-2": 0.06', '"2026-2": 0.07')
    probs = c.compare("t", c.table_rates(wrong), c.page_rates(PAGE), set())
    assert probs == ["t: 2026-2 is 7.00% in the table, 6.00% on irs.gov"]
    full = TABLE.replace("};", '  "2027-1": 0.08,\n};')
    assert c.compare("t", c.table_rates(full), c.page_rates(PAGE), c.announced_quarters(NEWS)) == []


def test_main_on_saved_pages(tmp_path):
    (tmp_path / "p.html").write_text(PAGE)
    (tmp_path / "n.html").write_text(NEWS)
    (tmp_path / "t.ts").write_text(TABLE)
    args = ["--page", str(tmp_path / "p.html"), "--newsroom", str(tmp_path / "n.html"), "--table", str(tmp_path / "t.ts")]
    assert c.main(args) == 1
    (tmp_path / "t.ts").write_text(TABLE.replace("};", '  "2027-1": 0.08,\n};'))
    assert c.main(args) == 0


def test_the_engines_tables_parse():
    for path in c.TABLES:
        t = c.table_rates(path.read_text())
        assert t["2026-2"] == 0.06 and t["2027-1"] == 0.08
