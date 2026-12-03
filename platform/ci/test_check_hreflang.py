"""Tests for check_hreflang.py: each check fires on a minimal tree and stays quiet on a good set."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import check_hreflang as ch  # noqa: E402

SITE = "https://example.invalid/app/"


def page(lang, links, canonical=None, body=""):
    head = "".join(f'<link rel="alternate" hreflang="{c}" href="{h}">' for c, h in links)
    if canonical:
        head += f'<link rel="canonical" href="{canonical}">'
    return f'<!doctype html><html lang="{lang}"><head>{head}</head><body>{body}</body></html>'


def tree(tmp_path, files):
    ventures = tmp_path / "ventures"
    for name, text in files.items():
        p = ventures / "app" / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf8")
    return ventures, ch.Tree(ventures.resolve())


def found(ventures, t, name):
    return sorted(c for c, _ in ch.problems(ventures / "app" / name, t))


GOOD = [("en", SITE + "a.html"), ("de", SITE + "b"), ("x-default", SITE + "a.html")]


def test_reciprocal_set_is_clean(tmp_path):
    v, t = tree(tmp_path, {"a.html": page("en", GOOD), "b.html": page("de", GOOD)})
    assert found(v, t, "a.html") == []
    assert found(v, t, "b.html") == []  # extensionless URL maps to b.html


def test_missing_return_and_self(tmp_path):
    v, t = tree(tmp_path, {
        "a.html": page("fr", [("en", "b.html")]),
        "b.html": page("en", []),
    })
    assert found(v, t, "a.html") == ["return", "self"]
    assert found(v, t, "b.html") == []  # no set declared, nothing to judge


def test_missing_target(tmp_path):
    v, t = tree(tmp_path, {"a.html": page("en", [("en", "a.html"), ("nl", SITE + "gone")])})
    assert found(v, t, "a.html") == ["missing"]


def test_lang_mismatch_ignores_region(tmp_path):
    links = [("en", "a.html"), ("fr-BE", "b.html"), ("nl", "c.html")]
    v, t = tree(tmp_path, {
        "a.html": page("en", links), "b.html": page("fr", links), "c.html": page("de", links),
    })
    assert found(v, t, "a.html") == ["lang"]  # c.html says nl but is de; fr-BE vs fr is fine


def test_duplicate_and_bad_code(tmp_path):
    v, t = tree(tmp_path, {
        "a.html": page("en", [("en", "a.html"), ("en", "b.html"), ("en_GB", "a.html")]),
        "b.html": page("en", [("en", "a.html"), ("en", "b.html")]),
    })
    assert "duplicate" in found(v, t, "a.html")
    assert "code" in found(v, t, "a.html")


def test_non_canonical_page_skipped_and_target_flagged(tmp_path):
    links = [("en", "en/"), ("de", "de/")]
    v, t = tree(tmp_path, {
        "index.html": page("en", links, canonical=SITE + "en/"),  # a chooser canonicalised to en/
        "en/index.html": page("en", [("en", SITE + "en/"), ("de", SITE + "de/")]),
        "de/index.html": page("de", [("en", SITE + "en/"), ("de", SITE + "de/"), ("x-default", SITE)]),
    })
    assert found(v, t, "index.html") == []
    assert found(v, t, "en/index.html") == []
    assert found(v, t, "de/index.html") == ["canonical"]  # x-default names the chooser


def test_other_hosts_and_body_links_ignored(tmp_path):
    v, t = tree(tmp_path, {
        "a.html": page("en", [("en", "a.html"), ("de", "https://elsewhere.example/de")],
                       body='<a href="b.html" hreflang="de">Deutsch</a>'),
    })
    assert found(v, t, "a.html") == []


def test_main_exit_codes(tmp_path, capsys):
    empty = tmp_path / "empty"
    empty.mkdir()
    assert ch.main(["--root", str(empty)]) == 2
    assert ch.main(["--root", str(ch.ROOT / "ventures" / "einvoice-preflight"), "--quiet"]) == 0
    assert "with hreflang sets" in capsys.readouterr().out
