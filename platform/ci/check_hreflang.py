#!/usr/bin/env python3
"""Report venture pages whose `<link rel="alternate" hreflang>` sets are broken.

Search engines drop an hreflang annotation they cannot confirm, so a set that
points at a missing page, is not returned by the page it names, or names a
page in another language than it claims does nothing for the translated pages
it was written for. Each page's head is read without a network: links are
resolved against the page (relative) or mapped from the site's URL space
(`https://marisstella.app/<venture>/<path>`, or the build's
`https://example.invalid/` placeholder) to `ventures/<venture>/<path>`, trying
`<path>`, `<path>.html` and `<path>/index.html`.

Checks, per page that declares at least one hreflang alternate:

  missing      an alternate resolves to no file in the tree
  return       the alternate's page does not list this page back (Google:
               "if two pages don't both point to each other, the tags will
               be ignored")
  self         the page does not list itself
  lang         the alternate's `<html lang>` is another language than its
               hreflang value says (region and script subtags ignored)
  duplicate    one hreflang value names two different pages
  code         a value that is not `x-default` or a language[-region] shape
  canonical    the alternate's page names another page as its canonical
               (search engines read hreflang only between canonical URLs)

A page whose own canonical names another page is skipped: its alternates are
read from the canonical page instead.

Links whose host is neither the site nor the placeholder, or whose first path
segment is not a directory under `ventures/`, are skipped and counted.

    python3 platform/ci/check_hreflang.py [--root DIR] [--only CHECK,...]  # exit 1 if any found
"""
import argparse
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[2]
SITE_HOSTS = {"marisstella.app", "www.marisstella.app", "example.invalid"}
STRIP = re.compile(r"<script\b.*?</script\b[^>]*>|<style\b.*?</style\b[^>]*>|<!--.*?-->", re.S | re.I)
LINK_TAG = re.compile(r"<link\b[^>]*>", re.I)
ATTR = re.compile(r"""([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))""")
HTML_LANG = re.compile(r"<html\b[^>]*?\slang\s*=\s*[\"']?([A-Za-z0-9-]+)", re.I)
CODE = re.compile(r"^(x-default|[a-z]{2,3}(-[A-Za-z]{4})?(-([A-Za-z]{2}|[0-9]{3}))?)$", re.I)
TEMPLATE = ("${", "{{", "<%", "{%")
CHECKS = ("missing", "return", "self", "lang", "duplicate", "code", "canonical")


def attrs(tag: str) -> dict:
    out = {}
    for m in ATTR.finditer(tag):
        out[m.group(1).lower()] = next(g for g in m.groups()[1:] if g is not None)
    return out


def head_of(text: str) -> str:
    """The part of the page before <body> (hreflang belongs in the head)."""
    text = STRIP.sub("", text)
    cut = re.search(r"<body\b", text, re.I)
    return text[: cut.start()] if cut else text


def alternates(text: str):
    """([(hreflang, href)], canonical href or None) from the page head."""
    out, canonical = [], None
    for tag in LINK_TAG.findall(head_of(text)):
        a = attrs(tag)
        rel = a.get("rel", "").lower().split()
        if "alternate" in rel and "hreflang" in a and "href" in a:
            out.append((a["hreflang"].strip(), a["href"].strip()))
        elif "canonical" in rel and "href" in a and canonical is None:
            canonical = a["href"].strip()
    return out, canonical


def html_lang(text: str):
    m = HTML_LANG.search(text)
    return m.group(1).lower() if m else None


def candidates(base: Path):
    if base.suffix:
        return [base]
    return [base, base.with_name(base.name + ".html"), base / "index.html"]


def resolve(href: str, page: Path, ventures: Path):
    """Return (path or None, status): status is 'ok', 'missing' or 'skip'."""
    if any(t in href for t in TEMPLATE):
        return None, "skip"
    parts = urlsplit(href)
    if parts.scheme in ("http", "https"):
        if parts.hostname not in SITE_HOSTS:
            return None, "skip"
        rel = unquote(parts.path).lstrip("/")
        first = rel.split("/", 1)[0]
        if not first or not (ventures / first).is_dir():
            return None, "skip"
        base = ventures / rel
    elif parts.scheme or href.startswith("//"):
        return None, "skip"
    else:
        path = unquote(parts.path)
        if not path:
            return page.resolve(), "ok"
        base = (ventures / path.lstrip("/")) if path.startswith("/") else (page.parent / path)
    if str(base).endswith("/") or base.is_dir():
        base = base / "index.html"
    for c in candidates(base):
        if c.is_file():
            return c.resolve(), "ok"
    return base, "missing"


def primary(code: str) -> str:
    return code.split("-", 1)[0].lower()


class Tree:
    """Caches each page's alternates, html lang and canonical file."""

    def __init__(self, ventures: Path):
        self.ventures = ventures
        self.cache = {}

    def info(self, page: Path):
        if page not in self.cache:
            try:
                text = page.read_text(encoding="utf8")
            except (OSError, UnicodeDecodeError):
                text = ""
            alts = []
            found, canonical = alternates(text)
            for code, href in found:
                target, status = resolve(href, page, self.ventures)
                alts.append((code, href, target, status))
            canon = page
            if canonical:
                target, status = resolve(canonical, page, self.ventures)
                if status == "ok":
                    canon = target
            self.cache[page] = (alts, html_lang(text), canon)
        return self.cache[page]


def problems(page: Path, tree: Tree):
    """[(check, message)] for one page."""
    page = page.resolve()
    alts, _, canon = tree.info(page)
    if not alts or canon != page:
        return []
    out = []
    seen = {}
    has_self = False
    for code, href, target, status in alts:
        if not CODE.match(code):
            out.append(("code", f"hreflang={code!r} is not x-default or language[-region]"))
        key = code.lower()
        if status == "ok":
            if key in seen and seen[key] != target:
                out.append(("duplicate", f"hreflang={code} names two pages: {href}"))
            seen.setdefault(key, target)
        if status == "skip":
            continue
        if status == "missing":
            out.append(("missing", f"hreflang={code} {href}: no such page"))
            continue
        if target == page:
            has_self = True
            continue
        t_alts, t_lang, t_canon = tree.info(target)
        if t_canon != target:
            out.append(("canonical", f"hreflang={code} {href}: that page's canonical is {t_canon.name}"))
            continue
        if not any(s == "ok" and t == page for _, _, t, s in t_alts):
            out.append(("return", f"hreflang={code} {href}: that page does not link back"))
        if key != "x-default" and t_lang and primary(t_lang) != primary(code):
            out.append(("lang", f"hreflang={code} {href}: that page is lang={t_lang}"))
    if not has_self and any(s == "ok" for *_, s in alts):
        out.append(("self", "the page does not list itself among its alternates"))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=str(ROOT / "ventures"),
                    help="directory to scan; URLs map to ROOT/ventures")
    ap.add_argument("--only", default="", help=f"comma list of checks ({','.join(CHECKS)})")
    ap.add_argument("--quiet", action="store_true", help="print only the per-check counts")
    args = ap.parse_args(argv)
    only = {c for c in args.only.split(",") if c}
    if only - set(CHECKS):
        ap.error(f"unknown check(s): {sorted(only - set(CHECKS))}")
    tree = Tree((ROOT / "ventures").resolve())
    pages = with_sets = bad = 0
    counts = Counter()
    for page in sorted(Path(args.root).rglob("*.html")):
        if not {"node_modules", ".next"}.isdisjoint(page.parts):
            continue
        pages += 1
        alts, _, canon = tree.info(page.resolve())
        if alts and canon == page.resolve():
            with_sets += 1
        found = [(c, m) for c, m in problems(page, tree) if not only or c in only]
        if found:
            bad += 1
            for check, msg in found:
                counts[check] += 1
                if not args.quiet:
                    print(f"{page}: [{check}] {msg}")
    summary = ", ".join(f"{k} {counts[k]}" for k in CHECKS if counts[k]) or "none"
    print(f"{pages} pages, {with_sets} with hreflang sets, {bad} with problems ({summary})")
    if not pages:
        print(f"no pages under {args.root}: wrong --root? A scan of nothing is not a pass.")
        return 2
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
