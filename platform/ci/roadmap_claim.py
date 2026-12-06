#!/usr/bin/env python3
"""Claim a private-monorepo ROADMAP "Next" item before building it (backlog P079).

Parallel ventures runs read the same app ROADMAP and pick the same top item within
minutes; the open-PR check at the start cannot see a PR opened ten minutes later
(2026-11-25: private-monorepo PRs 106, 107 and 108 all built one slice; 107 and 108
closed). A claim is a create-only branch `claim/<app>/<slug>` pushed to the clone's
origin, holding one parentless empty commit whose message names the item, so the
second run's push fails and it picks another item. No files, so no CI runs on it.

    python3 platform/ci/roadmap_claim.py payapps               # Next items, claimed or free
    python3 platform/ci/roadmap_claim.py payapps --claim 3     # claim item 3 (exit 4 if taken)
    python3 platform/ci/roadmap_claim.py payapps --claim 3 --slug backup-packets-part-2-heic \\
        --note "HEIC and WebP photos only"                     # claim one part of an item
    python3 platform/ci/roadmap_claim.py payapps --release <slug>   # give up your own claim
    python3 platform/ci/roadmap_claim.py --bets                # every bet's app: where to start

--repo defaults to /home/user/private-monorepo. An app whose code moved to this repository
(`ventures/<venture>/apps/<app>`, as PayApps did on 2026-11-27) is read and claimed here
instead, whatever --repo says, so its claims live on this repository's origin. A claim older than --stale-hours (6) is
shown as stale, and --claim on it takes a fresh generation (`<slug>--2`), since the run
that made it has ended. A claim whose slug a later commit subject on origin/main names
(the PR title, punctuation ignored) is shown as MERGED and is no sibling, unless the subject leads with an app of another venture (jobshop-quote's [files-without-r2] is not payapps'). A claim records a hash of the session id, so re-running --claim on
your own claim prints YOURS (exit 0), not TAKEN. An app with no ROADMAP.md, or work not on its Next list, takes --slug alone (`--claim 0 --slug X` and `--claim X` mean the same). A number the Next list uses twice is refused unless --slug names the one meant. A free item whose text says it waits ("if people ask", "once real companies are counted", "once ... reachable", "the owner runs", "if those ever exist", "on a Windows PC", "a real iPhone photo")
is listed as gated with the phrase quoted (an item that mixes asks is gated only when every
open ask waits; the listing names the open one), and the listing ends with the free, ungated item numbers. A --slug whose
words match a fresh rival claim's (pages-shop-time-zone vs page-dates-shop-time-zone), or that one claim's --note spells
out (a 3+ word slug, 3/4 of its words in the other claim's note; so pass --note), or a second port-* slug on an app, is
refused as NEAR (exit 4) unless --distinct; claims are read again after the push, so a near rival
that landed first in the same seconds releases yours (exit 4) and a same-item part shows as ALSO CLAIMED. Merged and stale claims not under an item are
summed up in one line each (--all lists them with notes). A refused claim push says TAKEN
(a rival holds the branch, exit 4) or PUSH FAILED (no one does; retry, exit 2). Exit codes: 0 ok, 2 usage or git error, 4 the item is already
claimed (pick another). --bets also lists each bet's open "Must do before a public launch"
bullets, gated like Next items, and starts a run on the first free one when its bet ranks at
or above the first free Next item. When no bet has a free, ungated item, --bets lists each bet's
`**Growth path:**` topics from bets.md with the live and merged claims on each, and names
the least-crowded bet's first topic with no live claim. Its front-door tally counts
merged PRs and open ones (GitHub search, as slug_dupe.py uses), so a bet whose pages are piling up
in open PRs is not named the least worked. Both picks (the free item and the
untouched topic) rotate per session among the first three, so parallel runs spread out.
It then lists the "Not done:" notes past runs left in ROADMAP Done entries (newest first, a
few per session), leaving out items a newer Done entry's title or a live or merged claim's slug already names.
When even the least-worked bet has CROWDED or more front-door PRs, those gaps lead "Start here"
and a front-door page is the last "or".
Hosts an item names (wyoleg.gov,
ksef.podatki.gov.pl) are probed through this session's proxy (egress_probe.py, a few seconds,
--no-probe skips): the listing shows each one's state, and an ask whose named hosts all refuse
is gated "waits on a source" for this session only, since egress differs per environment.
When three unrelated canary hosts are all blocked too, a NO OUTSIDE HOSTS line says the
session reaches no outside source at all, which an item that names no host cannot show.
A bet whose production deploy on main is red (deploy_health.py, the Actions API) is printed
first as DEPLOY RED, since nothing merged behind a red deploy is live (--no-probe skips it).
When the required PR gates fail to start on every recent PR (deploy_health.gates_down), a
GATES DOWN line follows and "Finish first" is left out, since no re-land could merge.
"""
from __future__ import annotations

import argparse
import calendar
import hashlib
import json
import os
import re
import secrets
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

PREFIX = "claim/"
DEFAULT_REPO = "/home/user/private-monorepo"
PUBLIC_ROOT = Path(__file__).resolve().parents[2]
BETS_MD = Path(__file__).resolve().parents[2] / "portfolio" / "monetization" / "bets.md"
ROUTING_JSON = Path(__file__).resolve().parents[2] / "prompts" / "routing.json"
TASKS_YAML = Path(__file__).resolve().parents[2] / "portfolio" / "work" / "tasks.yaml"
UNBLOCK_DIRECTION = "paid-bets"
CACHE = "refs/roadmap-claims/"
GEN = re.compile(r"^(?P<base>.+?)--(?P<n>\d+)$")
RUN = re.compile(r"\{run ([0-9a-f]{10})\}")
RELEASED = "released: "  # subject prefix of a release tombstone (release_ref)


def run_tag() -> str | None:
    """Short hash of this session's id, so a re-run can tell its own claim from a rival's.

    Six run records (2026-11-25..26) re-ran --claim to confirm a claim, got "TAKEN 0 min ago"
    for their own branch and read it as a lost race. Hashed: the id itself never leaves.
    """
    sid = (os.environ.get("ROADMAP_CLAIM_RUN") or os.environ.get("CLAUDE_CODE_REMOTE_SESSION_ID")
           or os.environ.get("CLAUDE_CODE_SESSION_ID"))
    return hashlib.sha256(sid.encode()).hexdigest()[:10] if sid else None


SPREAD = 3  # how many of the top free choices a run's pick is spread over


def spread(options: list, tag: str | None, width: int = SPREAD) -> list:
    """The first `width` options rotated by this session's tag, then the rest in order.

    "Start here" named the same first item to every run, so runs started minutes apart
    built the same slice: four records (2026-11-26) lost a claim race by 0 to 60 s
    (einvoice #5 by ~10 s, payapps item 3, two job-costing part 3 slices), one asking for
    "a jittered or per-run ordering". A stable per-session rotation keeps a re-run's pick
    the same and keeps the pick among the top few, so ranking still matters.
    """
    head, rest = options[:width], options[width:]
    if not tag or len(head) < 2:
        return list(options)
    k = int(tag, 16) % len(head)
    return head[k:] + head[:k] + rest


def is_mine(msg: str, tag: str | None) -> bool:
    m = RUN.search(msg)
    return bool(tag and m and m.group(1) == tag)


def git(repo: str, *args: str, check: bool = False, env: dict | None = None) -> subprocess.CompletedProcess:
    # input="": `git mktree` reads stdin and would otherwise wait on a terminal forever.
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, check=check,
                          input="", env={**os.environ, **(env or {})})


def slugify(text: str, words: int = 8) -> str:
    """Slug of an item's title: the text before its first colon, else its first words."""
    head = text.split(":", 1)[0] if ":" in text[:90] else text
    head = re.sub(r"\*\*|`|\[|\]\([^)]*\)", "", head)
    toks = re.findall(r"[a-z0-9]+", head.lower())[:words]
    return "-".join(toks)[:60].strip("-") or "item"


def next_items(roadmap: str) -> list[tuple[int, str]]:
    """(number, text) of the items under the first `## Next` heading, continuation lines joined.

    A numbered list keeps the ROADMAP's own numbers (jobshop-quote's Next starts at 3);
    bullets are numbered from 1.
    """
    items: list[tuple[int, str]] = []
    inside = found = False
    for line in roadmap.splitlines():
        if line.startswith("## "):
            if inside:
                break
            inside = line[3:].strip().lower().startswith("next")
            found = found or inside
            continue
        if not inside:
            continue
        m = re.match(r"^(?:[-*]|(\d+)\.)\s+(.*)", line)
        if m:
            items.append((int(m.group(1)) if m.group(1) else len(items) + 1, m.group(2).strip()))
        elif items and line.startswith((" ", "\t")) and line.strip():
            items[-1] = (items[-1][0], items[-1][1] + " " + line.strip())
    return items if found else inline_next(roadmap)


# wall-framing-takeoff (bet #6) keeps its open work as "Next here: ..." sentences inside its
# milestone list and has no `## Next` heading, so this tool listed 0 items and two runs on
# 2026-11-26 read the bet as exhausted. With no heading, those sentences are the items.
_INLINE = re.compile(r"\bNext here:\s*(.+?)(?:[.;](?=\s+[A-Z(*`])|[.;]?\s*$|\n\s*\n|\n\s*(?:[-*]|\d+\.)\s)",
                     re.S)


def inline_next(roadmap: str) -> list[tuple[int, str]]:
    """(number, text) of each "Next here: ..." sentence, for a ROADMAP with no `## Next` list."""
    return [(i, re.sub(r"\s+", " ", m.group(1)).strip().rstrip(";,."))
            for i, m in enumerate(_INLINE.finditer(roadmap), 1)]


# Items whose own text says they wait on something a session cannot supply. Twenty-odd run
# records (2026-11-25..26) found bet #1's [free] items were "if people ask", "once an official
# copy is reachable" or owner steps, and spent about ten minutes per run re-deriving that before
# dropping a bet. Twenty more (2026-11-26) found the first phrase list too narrow: "once real
# companies are counted", "if customers bill through them", "whatever the first shops ask",
# "once a source is in hand", "the owner runs the workflow once", "if those ever exist".
# "if assessors ask" (2026-11-26) was missed for want of the role in _WHO, so any subject
# followed by ask/request now counts. Phrases are matched in the item's text only; a miss just leaves it [free]. Bare "when" is not
# a condition word here: done-history text uses it descriptively ("when a company tracks ...").
_WHO = (r"(?:people|shops?|customers?|users?|GCs?|PMs?|admins?|companies|contractors?|subs?|"
        r"buyers?|sellers?|firms?|clients?|estimators?|someone|anyone|demand|usage|traffic)")
GATES = (
    ("waits on demand", re.compile(
        r"\b(?:if|once|when|until)\s+(?:a |an |the |any |more )?(?:people|shops?|customers?|users?|"
        r"contractors?|subs?|buyers?|sellers?|firms?|clients?|someone|anyone|demand)\s+"
        r"(?:asks?|requests?|wants?|needs?|shows?)\b|\bif asked\b|\bon request\b|"
        r"\bonce (?:usage|traffic)\b|\bonce [^.;()]{0,25}\bmeasured\b|"
        r"\b(?:if|once|until)\s+(?:[\w'-]+\s+){0,3}?" + _WHO + r"\b|"
        r"\bwhatever\b[^.;()]{0,30}\b(?:asks?|wants?|needs?)\b|"
        # Any asker: "if assessors ask for them there" (2026-11-26) named a role no list held.
        r"\b(?:if|once|until)\s+(?!it\b|this\b|that\b)(?:[\w'-]+\s+){0,3}?(?:asks?|requests?)\b", re.I)),
    ("waits on a source", re.compile(
        r"\bonce\b[^.;()]{0,60}\b(?:reachable|published|available|in hand|is live|goes live|"
        r"answers|(?:is|can be) read|has run)\b|\bthe day\b[^.;()]{0,40}\b(?:is|goes) live\b|\b403\b|\bwhen\b[^.;]{0,60}\bchanges?\b|\bno public (?:spec|format|columns?|schema|docs?)\b", re.I)),
    ("owner step", re.compile(
        r"\bowner[- ](?:only|steps?|actions?)\b|\bneeds the owner\b|"
        r"\b(?:once|until|after|when)\s+the owner\b|"
        # "the owner supplies the Impressum address" (einvoice-preflight #1, 2026-11-28).
        r"\bthe owner (?:runs|onboards|sets|adds|supplies|provides|gives|signs|registers|pays|"
        r"picks|chooses|approves|dispatches|creates|buys|enters|pastes|connects|names)\b|"
        r"\bonboard(?:s|ing)? the sender domain\b|(?:^|[.;(]\s*)owner:|"
        r"\b[A-Z][A-Z_]*_(?:TOKEN|SECRET|API_KEY)\b", re.I)),
    # Work only a person can honestly do: an agent's "native-speaker read" would be fabricated
    # (nine run records, 2026-11-26, on einvoice-preflight's Polish KSeF item).
    ("waits on a person", re.compile(
        r"\bnative[- ](?:\w+[- ])?(?:speakers?|reviewers?|readers?)\b|"
        r"(?<!no )\bhuman (?:reviewers?|translators?|read(?:er)?s?|review)\b|"
        r"(?<!no )\b(?:lawyer|attorney|accountant|CPA)(?:'s)? (?:review|read|sign-off)\b", re.I)),
    # A check only a physical device can do: payapps #11 ("check it on a Windows PC and an
    # Android phone with a real iPhone photo") was --bets' only free pick on 2026-11-27, and
    # eight sessions that day were sent to it from a cloud container with no such device.
    ("waits on a device", re.compile(
        r"\b(?:on|with|from) (?:a |an )?(?:real|physical) (?:[\w-]+ ){0,2}?(?:devices?|phones?|"
        r"iPhones?|iPads?|tablets?|PCs?|Macs?|printers?|scanners?|photos?)\b|"
        r"\bon (?:a |an )?(?:Windows PC|Mac(?:Book)?|iPhone|iPad|Android (?:phone|tablet|device))\b", re.I)),
    # A change to the customer contract: the einvoice DPA's sub-processor list takes 30 days'
    # notice (DPA 4.2), and binding customers to new terms is the owner's call, not a session's.
    # einvoice-preflight #4 ("client names ... only with the DPA Annex III change and the 30-day
    # notice") was --bets' only "free" pick for eight sessions on 2026-11-27. A bare "90-day
    # notice" is a lien notice in payapps, so the phrase must name the DPA.
    ("legal step", re.compile(
        r"\b(?:with|needs?|requires?|after|once) the (?:DPA|data processing agreement)\b"
        r"[^.;()]{0,40}\b(?:change|amendment|update|notice)\b|"
        r"\bnotice (?:in|under) (?:the )?DPA\b", re.I)),
    ("waits on evidence", re.compile(
        r"\bonly if\b[^.;()]{0,60}\b(?:a market|worth)\b|"
        r"\bif\b[^.;()]{0,60}?\b(?:ever|turns? up|shows? up|proves?|turns? out)\b|"
        r"\bif (?:the )?(?:counts?|numbers|data)\b", re.I)),
)


# Hosts named in an item's text. Reachability is per environment and changes (2026-11-26:
# docs.oasis-open.org recorded as refused answered the next session; malegislature.gov,
# listed blocked on 11-24, answered 200; ksef.podatki.gov.pl and GC-portal help pages refused
# while roadmap_claim listed their items as free), so it is probed live, never stored.
_TLDS = ("gov|com|org|net|edu|io|eu|int|mil|app|dev|co|info|uk|us|pl|de|fr|it|es|nl|be|at|ch|"
         "se|dk|no|fi|pt|ie|cz|ca|au|nz|jp|in")
_HOST = re.compile(r"(?<![@\w.-])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:" + _TLDS + r"))(?![\w-]|\.\w)",
                   re.I)
# Our own domains name where a product is served, not a source it waits on (jobshop-quote's
# rfq.marisstella.app inbound address); example.* are placeholders.
_NOT_HOSTS = re.compile(r"^(?:.*\.)?(?:example\.(?:com|org|net)|marisstella\.app|workers\.dev)$|^(?:e\.g|i\.e)$",
                        re.I)


def hosts_in(text: str) -> list[str]:
    """Distinct host names in an item's text, in order (example.com and friends left out)."""
    out: list[str] = []
    for m in _HOST.finditer(text):
        h = m.group(1).lower()
        if "." in h and not _NOT_HOSTS.match(h) and h not in out:
            out.append(h)
    return out


def probe_hosts(hosts, timeout: int = 6) -> dict[str, str]:
    """{host: "ok" | "blocked" | "refused" | "no answer"} through this session's proxy, in parallel.

    "refused" is the site's own 401/403/429 or bot check (egress_probe.classify): a run that
    trusts "ok" there plans work on pages it cannot read (2026-11-27, leginfo's Cloudflare check).

    ROADMAP_CLAIM_PROBE=off (or --no-probe) skips it, for tests and offline runs.
    """
    hosts = sorted(set(hosts))
    if not hosts or os.environ.get("ROADMAP_CLAIM_PROBE") == "off":
        return {}
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from concurrent.futures import ThreadPoolExecutor
    import egress_probe
    with ThreadPoolExecutor(max_workers=16) as ex:
        states = ex.map(lambda h: egress_probe.curl_probe(f"https://{h}/", timeout)[0], hosts)
    return dict(zip(hosts, states))


# Hosts nothing here depends on, probed once a listing to tell "this item's hosts refuse" from
# "this session reaches no outside host at all". Some environments refuse every CONNECT
# (even example.com); there an item that names no host (payapps #25's remaining states) still
# needs one, and four runs on 2026-11-29 spent three or four probes each learning that.
CANARY_HOSTS = ("en.wikipedia.org", "law.cornell.edu", "www.example.com")


def egress_line(reach: dict[str, str] | None = None) -> str | None:
    """A warning when every canary host is blocked by the proxy, else None (probed if not given)."""
    if reach is None:
        reach = probe_hosts(CANARY_HOSTS)
    if not reach or any(reach.get(h) != "blocked" for h in CANARY_HOSTS):
        return None
    return (f"NO OUTSIDE HOSTS: this session's proxy refuses every host tried ({', '.join(CANARY_HOSTS)}), "
            "so an item or page that needs an outside source (a statute, a standard, a government "
            "page) cannot be built here, even one that names no host. Take work whose sources are "
            "already in the repository (`egress_probe.py <host>` checks one).")


def host_gate(ask: str, reach: dict[str, str] | None) -> tuple[str, str] | None:
    """("waits on a source", "<host> refused here") when every host an ask names was refused."""
    hosts = hosts_in(ask)
    if not reach or not hosts or any(reach.get(h) in (None, "ok") for h in hosts):
        return None
    return "waits on a source", f"{', '.join(hosts)}: {reach[hosts[0]]} in this session"


def host_line(text: str, reach: dict[str, str] | None) -> str | None:
    """'hosts: a (ok), b (blocked)' for an item that names hosts, once they were probed."""
    hosts = hosts_in(text)
    if not reach or not hosts:
        return None
    return "hosts (probed now): " + ", ".join(f"{h} ({reach.get(h, 'not probed')})" for h in hosts)


_DONE = re.compile(r"\bdone(?: \d{4}-\d\d-\d\d)?\b", re.I)
# A clause that reports state rather than asks for work: "X is done", "the host is named",
# "the container stays the alternative".
# "is ported" / "is wired in" (2026-11-28: jobshop-quote #3's "the deploy workflow is ported to
# oss-monorepo" was its only "free" ask, so --bets sent runs to a launch item whose real asks are
# the owner's). A condition word before the verb ("once it is deployed") keeps the clause open.
_DONE_CLAUSE = re.compile(r"\b(?:is|are|was|were) (?:now )?(?:done|filled in|in place|named|recorded)\b|"
                          r"^(?:(?!\b(?:once|until|if|when|after|before)\b).)*?"
                          r"\b(?:is|are|was|were) (?:now )?(?:ported|wired in|deployed|shipped|merged)\b|"
                          r"^\W*done\b|\b(?:stays|remains)\b|\bsays so\b", re.I)
_NEXT = re.compile(r"\bnext\b\s*[:,]", re.I)
_BARE_NEXT = re.compile(r"(?:^|[;,:]\s*)next\b,?", re.I)


def _split(text: str) -> list[str]:
    """Clauses at bracket depth 0, cut at ';' and at '. ' before a capital or a bracket."""
    return [c for _, c in _split_sentences(text)]


def _split_sentences(text: str) -> list[tuple[int, str]]:
    """(sentence number, clause) for each clause _split would give."""
    out, buf, depth, n = [], [], 0, 0
    for i, ch in enumerate(text):
        depth += ch in "([" and 1 or (ch in ")]" and depth > 0 and -1 or 0)
        rest = text[i + 1:i + 3]
        # "Miss. Code Ann." and "Code Civ. Proc." are abbreviations, not sentence ends.
        abbrev = re.search(r"(?:^|\W)[A-Z][a-z]{0,3}$", text[:i])
        end = ch == "." and not abbrev and re.match(r"\s[A-Z(`*]", rest)
        if depth == 0 and (ch == ";" or end):
            out.append((n, "".join(buf)))
            buf = []
            n += bool(end)
        else:
            buf.append(ch)
    return [(k, c.strip()) for k, c in out + [(n, "".join(buf))] if c.strip()]


# State, not an ask: "a PDF with no text layer opens the screen with no drafted rows since
# 2026-11-28". Read with bracketed notes taken out and only where no condition or "next" opens
# work. jobshop-quote #17's only "free" asks were such clauses (plus a bracketed note left
# after "done <date>" and a bug report whose fix closed the sentence), so --bets sent about
# twenty sessions (2026-11-28 to 29) to an item whose every real ask is "if shops send/ask".
_SINCE = re.compile(r"\bsince \d{4}-\d\d-\d\d\b")
_OPENS = re.compile(r"\b(?:if|once|until|unless|next|then|todo|still)\b", re.I)


def _bare(clause: str) -> str:
    """A clause with its depth-0 bracket groups taken out."""
    out, last = [], 0
    for a, b in _parens(clause):
        out.append(clause[last:a])
        last = b
    return " ".join("".join(out + [clause[last:]]).split())


def _parens(clause: str) -> list[tuple[int, int]]:
    """(start, end) of each depth-0 bracket group in a clause."""
    spans, depth, start = [], 0, 0
    for i, ch in enumerate(clause):
        if ch in "([":
            start = i if depth == 0 else start
            depth += 1
        elif ch in ")]" and depth:
            depth -= 1
            if depth == 0:
                spans.append((start, i + 1))
    return spans


def open_asks(text: str) -> list[str]:
    """The parts of a Next item still to build: the history ("part 2 done ...") taken out.

    ROADMAP items mix what shipped with several open asks, each with its own condition. Text
    after the last "Next:" is the open part when there is one; bracketed notes that say "done"
    are dropped (a note that starts with "done" marks its clause done), keeping any "next, ..."
    inside them; a clause that says "is done" goes; and a clause with "done <date>" keeps only
    what follows it. Fragments under five words (a bare heading) go when anything else is left.
    """
    nexts = [m.end() for m in _NEXT.finditer(text)]
    text = text[nexts[-1]:] if nexts and not any(a < nexts[-1] < b for a, b in _parens(text)) else text
    asks: list[str] = []
    split = _split_sentences(text)
    # A sentence whose last clause is done, with no condition or "next" anywhere in it, is
    # history: "The draft missed its Ra 63 row ...; a string drawn ... now starts a new line,
    # done 2026-11-29 (fai-surface-finish)."
    closed = set()
    for k in {k for k, _ in split}:
        parts = [c for j, c in split if j == k]
        tail = _bare(parts[-1])
        dones = list(_DONE.finditer(tail))
        if dones and not tail[dones[-1].end():].strip(" :,.") and not any(
                _OPENS.search(_bare(c)) for c in parts):
            closed.add(k)
    for k, clause in split:
        if k in closed:
            continue
        kept, last, whole_done = [], 0, False
        for a, b in _parens(clause):
            inner = clause[a + 1:b - 1]
            if _DONE.search(inner):
                kept.append(clause[last:a])
                last = b
                # "(done ...)" up front, or a done note that ends the clause, closes the clause.
                whole_done |= bool(re.match(r"\W*done\b", inner, re.I)) or not clause[b:].strip(" .,")
                # A bare "next" counts only where it opens a sub-clause ("done; next the PDF"):
                # "the next bond date ... done" is history, and reading on from it made a dated
                # "added 2026-11-27" fragment payapps #25's only free ask, so --bets sent 14
                # sessions (2026-11-28 to 29) to an item that waits on demand.
                n = [m.end() for m in _NEXT.finditer(inner)] or [m.end() for m in
                                                                _BARE_NEXT.finditer(inner)]
                if n:
                    asks.extend(open_asks(inner[n[-1]:]) or [inner[n[-1]:].strip()])
        clause = " ".join("".join(kept + [clause[last:]]).split())
        # A trailing done note closes its clause, except a clause that names its own condition
        # ("next, if shops ask, a leader ... (... done 2026-11-28, ...)"): that ask is still open,
        # and gated, and dropping it left only history as the item's "free" asks.
        if whole_done and not (_OPENS.search(_bare(clause)) and _match(_bare(clause))):
            continue
        if _DONE_CLAUSE.search(clause):
            continue
        if _SINCE.search(_bare(clause)) and not _OPENS.search(_bare(clause)):
            continue
        dones = list(_DONE.finditer(clause))
        if dones:
            clause = clause[dones[-1].end():].strip(" :,.")
            # What is left after "done <date>" may be only its bracketed note ("(fai-ocr-down:
            # ...)"), which describes the done work.
            if not _bare(clause).strip(" :,.)"):
                clause = ""
        if clause:
            asks.append(clause)
    long = [a for a in asks if len(a.split()) >= 5]
    return long or asks


def gate_match(text: str, reach: dict[str, str] | None = None) -> tuple[str, str] | None:
    """(why, the phrase that says so) for an item whose every open ask waits, or None.

    Items mix done history with several open asks, each with its own condition (open_asks).
    One ask free leaves the item free: ten records (2026-11-26) found items gated by a tail
    clause alone ("the manual as a PDF if shops ask") or freed by history text.
    """
    gates = ask_gates(text, reach)
    return None if any(hit is None for _, hit in gates) else gates[0][1]


def _match(text: str) -> tuple[str, str] | None:
    """(why, the phrase that says so) for the first gate phrase in one ask, or None.

    The phrase is shown in the listing so a run can judge the gate without opening the
    ROADMAP: three records (2026-11-26) found only a tail clause gated ("PDF if shops ask").
    """
    for label, rx in GATES:
        m = rx.search(text)
        if m:
            end = re.search(r"[.;()]", text[m.end():])
            phrase = text[m.start():m.end() + (end.start() if end else 40)].strip(" ,:")
            return label, phrase[:60]
    return None


def ask_gates(text: str, reach: dict[str, str] | None = None) -> list[tuple[str, tuple[str, str] | None]]:
    """(ask, (why, phrase) or None) for each open ask; a "then ..." ask waits on the one before.

    With `reach` (probe_hosts), an ask whose named hosts all refused is gated too.
    """
    out: list[tuple[str, tuple[str, str] | None]] = []
    for ask in open_asks(text) or [text]:
        hit = _match(ask) or host_gate(ask, reach)
        if hit is None and out and re.match(r"\W*then\b", ask, re.I):
            hit = out[-1][1]
        out.append((ask, hit))
    return out


def gate(text: str) -> str | None:
    """Why an item waits ("waits on demand", "waits on a source", "owner step",
    "waits on a person", "waits on a device", "legal step", "waits on evidence"), or None."""
    hit = gate_match(text)
    return hit[0] if hit else None


def parse_claims(ls_remote: str, app: str) -> dict[str, tuple[int, str]]:
    """{slug: (generation, sha)} for the newest generation of each claimed slug of this app."""
    out: dict[str, tuple[int, str]] = {}
    lead = f"refs/heads/{PREFIX}{app}/"
    for line in ls_remote.splitlines():
        parts = line.split()
        if len(parts) != 2 or not parts[1].startswith(lead):
            continue
        name = parts[1][len(lead):]
        m = GEN.match(name)
        base, gen = (m["base"], int(m["n"])) if m else (name, 1)
        if base not in out or gen > out[base][0]:
            out[base] = (gen, parts[0])
    return out


def ref_name(app: str, slug: str, gen: int) -> str:
    return f"refs/heads/{PREFIX}{app}/{slug}" + (f"--{gen}" if gen > 1 else "")


class ClaimsUnreadable(RuntimeError):
    """The claim commits could not be fetched, so no claim's age is known."""


# Seconds to wait before each retry of a failed claim fetch (about 100 s in all): long
# enough for a parallel fetch that holds git's shallow.lock (`promptctl.py measure` holds
# it about 70 s) to finish, short enough that a dead proxy still ends the command.
FETCH_WAITS = (3, 7, 15, 30, 45)


def fetch_claims(repo: str, app: str, shas: set[str]) -> None:
    """Fetch the claim commits `shas`, retrying while git refuses; ClaimsUnreadable if it never works.

    A failed fetch used to pass silently: every claim commit was then missing, `git log`
    printed nothing, and each claim read as time 0, that is stale. --bets printed "0 live
    claim(s)" for all six bets and offered claimed gaps, and `--slug X` would have pushed a
    new generation over a live claim on X (process run 2026-12-01: `promptctl.py measure`
    held shallow.lock in the same clone, so `git fetch` failed with "shallow file has
    changed" / "Unable to create shallow.lock"). A sha still missing after a fetch that
    succeeded belongs to a branch deleted since ls-remote; it is left to read as gone.
    """
    def missing() -> bool:
        r = subprocess.run(["git", "-C", repo, "cat-file", "--batch-check"], capture_output=True,
                           text=True, input="".join(f"{s}^{{commit}}\n" for s in shas))
        return r.returncode != 0 or " missing" in r.stdout
    if not missing():
        return
    for wait in (0, *FETCH_WAITS):
        if wait:
            print(f"(claim fetch failed: {err[:160]}; retrying in {wait} s)", file=sys.stderr)
            time.sleep(wait)
        r = git(repo, "fetch", "-q", "--no-tags", "--depth=1", "origin",
                f"+refs/heads/{PREFIX}{app}/*:{CACHE}{app}/*")
        if r.returncode == 0 or not missing():
            return
        err = (r.stderr.strip().splitlines() or ["no error text"])[-1]
    raise ClaimsUnreadable(f"could not fetch {app}'s claim commits ({err[:200]}); another git "
                           f"fetch in this clone may hold shallow.lock: retry once it ends")


def claim_info(repo: str, app: str, claims: dict[str, tuple[int, str]]) -> dict[str, tuple[int, str]]:
    """{slug: (commit time, message)}, fetching the tiny claim commits once.

    `--depth=1`: only the claim commits themselves are read, and each is a child of a main
    commit. Without it, in a shallow clone, git also fetched every ancestor of every claim
    the clone lacked, down to the root: one `quality_audit.py queue` (49 quality-fix claims)
    took 413 s and grew a 1,251-commit clone to 25,968 commits and 6.45 GiB of packs
    (process run, 2026-12-01). With it, 49 claims cost about 7 s and 30 MB in a fresh
    depth-30 clone, and main's history is not cut: the new shallow boundaries are the claim
    commits, which main does not reach.
    """
    if not claims:
        return {}
    fetch_claims(repo, app, {sha for _, sha in claims.values()})
    info = {}
    for slug, (_, sha) in claims.items():
        r = git(repo, "log", "-1", "--format=%ct%x09%s", sha)
        ts, _, msg = r.stdout.strip().partition("\t")
        if msg.startswith(RELEASED):
            continue  # a released claim (release_ref) holds nothing; see unreleased()
        info[slug] = (int(ts) if ts.isdigit() else 0, msg)
    return info


def unreleased(claims: dict[str, tuple[int, str]],
               info: dict[str, tuple[int, str]]) -> dict[str, tuple[int, str]]:
    """The claims whose newest generation is not a release tombstone (claim_info drops those)."""
    return {s: v for s, v in claims.items() if s in info}


def release_ref(repo: str, ref: str, sha: str) -> subprocess.CompletedProcess:
    """Release the claim at `ref` (now at `sha`) by fast-forwarding it to a tombstone commit.

    Deleting the branch was the old release, and the cloud sessions' git proxy drops branch
    deletes ("send-pack: unexpected disconnect"): eleven run records from 2026-11-25 to 29
    left a dropped claim to go stale for 6 h, blocking the item for every other run, while
    ordinary pushes from the same sessions went through. The tombstone is a child of the
    claim commit with the same tree, so the push is a plain fast-forward; claim_info skips
    it, and the next claim on the slug takes the next generation as it does a stale one.
    A delete is still tried when the tombstone push fails (a local git with no proxy).
    """
    env = {"GIT_AUTHOR_NAME": "roadmap-claim", "GIT_AUTHOR_EMAIL": "roadmap-claim@invalid",
           "GIT_COMMITTER_NAME": "roadmap-claim", "GIT_COMMITTER_EMAIL": "roadmap-claim@invalid"}
    if git(repo, "cat-file", "-e", f"{sha}^{{commit}}").returncode != 0:
        git(repo, "fetch", "-q", "--no-tags", "--depth=1", "origin", f"{ref}:{CACHE}release-tmp")
    old = git(repo, "log", "-1", "--format=%s", sha).stdout.strip()
    made = git(repo, "commit-tree", f"{sha}^{{tree}}", "-p", sha, "-m", f"{RELEASED}{old}", env=env)
    if made.returncode == 0:
        r = git(repo, "push", "-q", f"--force-with-lease={ref}:{sha}", "origin",
                f"{made.stdout.strip()}:{ref}")
        if r.returncode == 0:
            return r
    return git(repo, "push", "-q", f"--force-with-lease={ref}:{sha}", "origin", f":{ref}")


def app_ventures(repo: str) -> dict[str, str]:
    """{app: venture} for every `ventures/<venture>/apps/<app>` directory in `repo`."""
    return {h.name: h.parent.parent.name for h in Path(repo).glob("ventures/*/apps/*") if h.is_dir()}


def foreign_subject(subject: str, app: str | None, apps: dict[str, str]) -> bool:
    """True when the subject leads with an app of another venture than `app`'s.

    Claim slugs are per app, but commit subjects are repository-wide: jobshop-quote's
    "[files-without-r2]" (PR #19749) marked payapps' open claim of the same slug MERGED on
    2026-11-27 while payapps' own PR #19755 was still open. A subject names its app first
    ("jobshop-quote (bet #2): ...", "payapps-site: ..."); the longest app name that the
    lead is or starts with decides. A lead naming no known app (pay-app-guides, a
    workflow, a plain title) stays a match, as before.
    """
    if not app or not apps:
        return False
    lead = re.split(r"[\s(:\[]", subject.strip().lower(), maxsplit=1)[0]
    names = [n for n in apps if lead == n or lead.startswith(n + "-")]
    if not names:
        return False
    other = max(names, key=len)
    mine = apps.get(app)
    return other != app and apps[other] != mine


def merged_claims(repo: str, info: dict[str, tuple[int, str]], branch: str = "main",
                  app: str | None = None) -> dict[str, str]:
    """{slug: subject} for claims whose slug a commit on origin/<branch> names since the claim.

    A claim branch outlives the work: nobody releases it after the PR merges, so for six
    hours every later claim on the same item listed the finished parts as ALSO CLAIMED, and
    runs read each one to see it was done (run records 2026-11-25). The CLAIMED line asks
    for the slug in the PR title, so a merge (squash) subject naming it marks the part done.
    Matching ignores case and punctuation: "Billing, part 2" names billing-part-2.
    Best effort: with no reachable main, nothing is marked merged.
    """
    stamps = [ts for ts, _ in info.values() if ts]
    if not stamps:
        return {}
    # Through fetch_ref, not `--depth=200`: in a shallow clone a depth fetch moves the
    # boundary to 200 commits behind the tip, so every --bets or claim cut a history that
    # measure or slug_dupe had deepened (976 -> 200 commits, 2026-11-29), and the front-door
    # tally then read "the clone's history starts" today. fetch_ref only moves it back.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import io
    import fetch_ref
    try:  # at least a day, as the old 200 commits gave; older history the clone has stays
        fetch_ref.fetch_ref(branch, cwd=repo, out=io.StringIO(), timeout=120)
    except subprocess.TimeoutExpired:
        pass  # read what the clone has
    log = git(repo, "log", f"refs/remotes/origin/{branch}", f"--since={min(stamps) - 3600}",
              "--format=%ct%x09%s")
    if log.returncode != 0:
        return {}
    commits = []
    for line in log.stdout.splitlines():
        ts, _, subject = line.partition("\t")
        if ts.isdigit():
            commits.append((int(ts), subject, "-" + re.sub(r"[^a-z0-9]+", "-", subject.lower()) + "-"))
    apps = app_ventures(repo) if app else {}
    commits = [c for c in commits if not foreign_subject(c[1], app, apps)]
    out = {}
    for ts, subject, norm in reversed(commits):  # oldest first, so the first merge names it
        hits = {s for s, (claimed, _) in info.items() if ts >= claimed - 60 and f"-{s}-" in norm}
        # A merged part (packets-heic-convert) also contains its item's slug (packets-heic);
        # credit only the longest claimed slug it names.
        for s in hits:
            if s not in out and not any(o != s and f"-{s}-" in f"-{o}-" for o in hits):
                out[s] = subject
    return out


def push_claim(repo: str, ref: str, message: str, base: str | None = None) -> bool:
    """Create-only push of a fresh claim commit; False if the ref already exists.

    The commit carries a random token so no other run can push the same sha (an identical
    sha would read "Everything up-to-date" and both runs would think they won). With no
    `base` it is an empty orphan commit; with one (quality_claim.py passes origin/main) it
    has `base` as parent and base's tree, so it changes no path against that branch.
    """
    env = {"GIT_AUTHOR_NAME": "roadmap-claim", "GIT_AUTHOR_EMAIL": "roadmap-claim@invalid",
           "GIT_COMMITTER_NAME": "roadmap-claim", "GIT_COMMITTER_EMAIL": "roadmap-claim@invalid"}
    tree = git(repo, "rev-parse", f"{base}^{{tree}}") if base else git(repo, "mktree", env=env)
    if tree.returncode != 0:
        return False
    parent = ["-p", base] if base else []
    made = git(repo, "commit-tree", tree.stdout.strip(), *parent,
               "-m", f"{message} ({secrets.token_hex(6)})", env=env)
    if made.returncode != 0:
        return False
    r = git(repo, "push", "-q", f"--force-with-lease={ref}:", "origin", f"{made.stdout.strip()}:{ref}")
    global LAST_PUSH_ERR
    LAST_PUSH_ERR = r.stderr.strip()
    return r.returncode == 0


LAST_PUSH_ERR = ""


def lost_or_failed(repo: str, app: str, slug: str, ref: str, tag: str | None, now: float) -> int:
    """After a refused claim push, say whether a rival holds the ref or the push itself failed.

    Three run records (2026-11-26) got "TAKEN ... (or the push failed)" and had to ls-remote
    and read the claim commit by hand to tell a lost race from a proxy disconnect.
    """
    ls = git(repo, "ls-remote", "origin", ref)
    sha = ls.stdout.split()[0] if ls.returncode == 0 and ls.stdout.strip() else ""
    if not sha:
        err = LAST_PUSH_ERR.splitlines()[-1] if LAST_PUSH_ERR else "no error text"
        print(f"PUSH FAILED: {ref} does not exist on origin, so no run holds it; the push itself "
              f"failed ({err[:200]}). Retry the same command.")
        return 2
    ts, msg = claim_info(repo, app, {slug: (0, sha)}).get(slug, (0, ""))
    if is_mine(msg, tag):
        print(f"YOURS: {slug} was claimed by this session {age(ts, now)}; nothing to do.")
        return 0
    print(f"TAKEN: another run pushed {ref} {age(ts, now)}: {RUN.sub('', msg).rstrip()}\n"
          f"Pick another item.")
    return 4


def refresh(repo: str, app: str) -> tuple[dict[str, tuple[int, str]], dict[str, tuple[int, str]]] | None:
    """(claims, info) read from origin again, or None if ls-remote fails."""
    ls = git(repo, "ls-remote", "origin", f"refs/heads/{PREFIX}{app}/*")
    if ls.returncode != 0:
        return None
    claims = parse_claims(ls.stdout, app)
    return claims, claim_info(repo, app, claims)


def sibling_claims(app: str, num: int | None, slug: str, info: dict[str, tuple[int, str]],
                   now: float, stale_s: float,
                   merged: dict[str, str] | None = None) -> list[tuple[str, tuple[int, str]]]:
    """Fresh, unmerged claims on the same Next item number under another slug, newest first."""
    if num is None:
        return []
    lead = f"claim {app} #{num} "
    out = [(s, (ts, m)) for s, (ts, m) in info.items()
           if s != slug and s not in (merged or {}) and m.startswith(lead) and ts and now - ts < stale_s]
    return sorted(out, key=lambda x: -x[1][0])


def track_rivals(slug: str, info: dict[str, tuple[int, str]], now: float, stale_s: float,
                 merged: dict[str, str], tag: str | None) -> list[tuple[str, tuple[int, str]]]:
    """Fresh, unmerged claims by other runs on the same track, newest first.

    Track work (`process --slug X`) is free-form, so two runs can fix the same thing under
    slugs that share no word: tool-friction-fixes and wait-for-dash-marker-own-claim, 7 min
    apart on 2026-12-01, both shipped the same slug_dupe and wait_for fixes (PRs #20882,
    #20887). near_claims cannot see that, so the claim lists the track's live claims instead.
    """
    out = [(s, (ts, m)) for s, (ts, m) in info.items()
           if s != slug and s not in merged and ts and now - ts < stale_s and not is_mine(m, tag)]
    return sorted(out, key=lambda x: -x[1][0])


FILLER = {"part", "a", "an", "the", "and", "of", "to", "for", "on", "in", "with"}


def slug_words(slug: str) -> set[str]:
    """A slug's content words: no "part", numbers or filler, plurals folded (pages -> page)."""
    out = set()
    for w in slug.split("-"):
        if w and not w.isdigit() and w not in FILLER:
            out.add(w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w)
    return out


def is_port(slug: str) -> bool:
    """A claim on porting free-edition drift into the paid twin (print_edition_drift)."""
    return slug.startswith("port-") or "edition-drift" in slug


def port_slug(rep: dict) -> str:
    """The one claim slug for an app's drift: its first missing rule id, else first file.

    Each run used to make up its own (port-fr-units-rules, einvoice-edition-drift-fr009-...,
    port-units-fr-profile: PRs #20539-#20541, 2026-11-30, the same three rules ported three
    times). Derived from the drift itself, so concurrent runs collide on one branch name, and
    the next run after a merge gets the next item's slug rather than a DONE one.
    """
    ids, files = rep.get("rule_ids_free_only") or {}, rep.get("files") or []
    head = next(iter(ids), None) or (Path(files[0]["file"]).stem if files else "drift")
    return "port-" + slugify(head)


CLAIM_NOTE = re.compile(r"^claim \S+ #\S+ \S+ \[(.*?)\]: ")


def note_words(text: str) -> set[str]:
    """A claim note's content words, folded as slug_words folds a slug's."""
    return slug_words("-".join(re.findall(r"[a-z0-9]+", text.lower())))


def slug_in_note(slug_set: set[str], note_set: set[str]) -> bool:
    """A slug of 3+ content words whose words a note mostly repeats (at least 3, and 3/4)."""
    shared = len(slug_set & note_set)
    return len(slug_set) >= 3 and shared >= 3 and shared / len(slug_set) >= 0.75


def near_claims(slug: str, info: dict[str, tuple[int, str]], now: float, stale_s: float,
                merged: dict[str, str], tag: str | None,
                note: str = "") -> list[tuple[str, tuple[int, str]]]:
    """Fresh, unmerged rival claims whose slug names the same work in other words.

    Slugs are free text, so a branch-name collision misses the same part named twice
    (2026-11-26: page-dates-shop-time-zone vs pages-shop-time-zone, a minute apart; both
    runs built it). Same content words, or at least 3/4 of them shared, counts as near.
    Two port claims on one app are near whatever their words (P116): the drift is one list,
    and runs porting it in parallel ported the same rules; --distinct takes a second part.
    A slug that one claim's note spells out also counts, either way round (2026-11-30:
    payapps job-property-type and mo-residential-waiver-preselect, 33 s apart, one "Not
    done:" note; the rival's note read "... preselects Missouri's statutory residential
    final waiver"; both runs built it and one PR was closed).
    """
    mine = slug_words(slug)
    my_note = note_words(note)
    out = []
    for s, (ts, m) in info.items():
        if s == slug or s in merged or not ts or now - ts >= stale_s or is_mine(m, tag):
            continue
        if is_port(slug) and is_port(GEN.sub(r"\g<base>", s)):
            out.append((s, (ts, m)))
            continue
        theirs = slug_words(GEN.sub(r"\g<base>", s))
        hit = CLAIM_NOTE.match(m)
        if slug_in_note(mine, note_words(hit.group(1)) if hit else set()) or slug_in_note(theirs, my_note):
            out.append((s, (ts, m)))
            continue
        if len(mine) < 2 or len(theirs) < 2:
            continue
        if mine == theirs or len(mine & theirs) / len(mine | theirs) >= 0.75:
            out.append((s, (ts, m)))
    return sorted(out, key=lambda x: -x[1][0])


def age(ts: int, now: float) -> str:
    mins = int((now - ts) / 60) if ts else -1
    return "age unknown" if mins < 0 else (f"{mins} min ago" if mins < 120 else f"{mins // 60} h ago")


def item_marks(app: str, items: list[tuple[int, str]], claims: dict[str, tuple[int, str]],
               info: dict[str, tuple[int, str]], merged: dict[str, str], now: float, stale_s: float,
               tag: str | None, reach: dict[str, str] | None = None
               ) -> tuple[list[tuple[int, str, str, str, list]], list[int]]:
    """([(number, slug, text, mark, part claims)], free-and-ungated numbers) for a Next list."""
    rows, open_now = [], []
    for i, text in items:
        slug = slugify(text)
        mark = "free"
        # Part claims (--claim N --slug X) rarely start with the item's slug, so match them by
        # the item number their message records. Two runs (2026-11-26) saw item 11 listed as
        # [free] beside a fresh part claim and claimed the same scope under a second slug.
        parts = [] if slug in merged else sibling_claims(app, i, slug, info, now, stale_s, merged)
        if slug in claims:
            ts, msg = info.get(slug, (0, ""))
            if slug in merged:
                mark = "MERGED"
            else:
                mark = ("STALE " if ts and now - ts >= stale_s else "CLAIMED ") + age(ts, now)
                mark += " (yours)" if is_mine(msg, tag) else ""
        elif parts:
            mark = f"{len(parts)} part(s) claimed: read the notes below before claiming another"
        elif any(c.startswith(slug + "-") and c not in merged for c in claims):
            mark = "a part is claimed: see below"
        hit = gate_match(text, reach)
        if mark == "free":
            if hit:
                mark = f'free, {hit[0]}: "{hit[1]}"'
            else:
                open_now.append(i)
        rows.append((i, slug, text, mark, parts))
    return rows, open_now


def why_none(rows: list[tuple[int, str, str, str, list]]) -> tuple[str, Counter]:
    """(" (12 waits on demand, 3 claimed)", tally) for a Next list with no free, ungated item.

    Eight run records (2026-11-26..27) read "free and not gated: none" on every bet, then spent
    10 to 20 minutes reading each ROADMAP to learn why: nearly every item waited on demand.
    """
    tally: Counter = Counter()
    for _, _, _, mark, _ in rows:
        m = re.match(r'free, ([^:]+):', mark)
        tally[m.group(1) if m else ("merged" if mark == "MERGED" else
                                   "stale claim" if mark.startswith("STALE") else "claimed")] += 1
    cells = ", ".join(f"{n} {k}" for k, n in tally.most_common())
    return (f" ({cells})" if cells else ""), tally


def track_names() -> set[str]:
    """Work that belongs to no app (a process or polish fix) is claimed under its track's name."""
    try:
        tracks = json.loads(ROUTING_JSON.read_text(encoding="utf-8"))["tracks"]
    except (OSError, ValueError, KeyError):
        tracks = {}
    return set(tracks) | {"quality-fix"}


def app_home(app: str, repo: str) -> tuple[str, Path]:
    """(git repo to claim in, app directory) for `app`.

    A track name (`process --slug X`) is claimed in this repository too: two runs on
    2026-11-29 found it looked for a private-monorepo clone unless given --repo . So is a
    top-level `ventures/<app>` that the private clone has no `apps/<app>` for.

    PayApps moved from private-monorepo to ventures/payapps on 2026-11-27; its private copy
    is due for removal, so a run that read the private ROADMAP and claimed there would build
    from stale text and race nobody. The public copy under ventures/*/apps/<app> wins.
    """
    root = PUBLIC_ROOT
    if (root / ".git").exists():
        hits = sorted(h for h in root.glob(f"ventures/*/apps/{app}") if h.is_dir())
        if hits:
            return str(root), hits[0]
        if app in track_names():
            return str(root), root / "prompts" / app
        # A venture with no apps/ layer (hearth-and-horizon, the free tools) is claimed here
        # too, unless the private clone has an app of that name: a creative run on 2026-11-30
        # got "no git clone at /home/user/private-monorepo" for `hearth-and-horizon --slug X`.
        top = root / "ventures" / app
        if top.is_dir() and not (Path(repo) / "apps" / app).is_dir():
            return str(root), top
    return repo, Path(repo) / "apps" / app


def bet_apps(bets_md: str) -> list[tuple[int, str, str]]:
    """(rank, bet name, app dir) from bets.md's ranking table; the app is the last cell's path.

    The cell can name other files too (bet #3's names its deploy workflow after the app), so the
    app is the first quoted path with an `apps/` part, else the last quoted name (2026-11-27).
    """
    out = []
    for line in bets_md.splitlines():
        m = re.match(r"^\|\s*(\d+)\s*\|\s*\*\*(.+?)\*\*", line)
        where = re.findall(r"`([^`]+)`", line.rsplit("|", 2)[-2]) if m and line.count("|") > 3 else []
        apps = [w for w in where if re.search(r"(?:^|/)apps/[^/]", w)]
        where = apps[:1] or where
        if m and where:
            out.append((int(m.group(1)), m.group(2), where[-1].rstrip("/").rsplit("/", 1)[-1]))
    return out


# "topic (built: evidence)" in a Growth path: the topic and its note, up to the separator before it.
BUILT_TOPIC = re.compile(r"[^;,()]*\(\s*built\b[^)]*\)", re.I)


def growth_paths(bets_md: str) -> dict[int, list[str]]:
    """{rank: [topic, ...]} from each `### N.` bet section's `**Growth path:**` bullet.

    "Open a new item from the bet's growth path" pointed at bets.md, where only bet #1 had
    one (inside its Wedge line), so runs read ROADMAPs by hand to invent an item and three
    picked the same payapps idea within 15 minutes (six friction reports, 2026-11-26).

    A topic followed by "(built: <evidence>)" is left out: grants' 'deadline reminders' stayed
    the least-worked topic after four runs on 2026-12-01 each spent 5 to 10 minutes learning it
    had shipped long ago (reminder emails, digest, calendar feed), since claims and file names
    could not show it. The run that finds a topic built marks it, and no later run reads it again.
    """
    out: dict[int, list[str]] = {}
    rank, buf = None, None
    for line in bets_md.splitlines() + [""]:
        head = re.match(r"^###\s+(\d+)\.", line)
        if buf is not None and (not line.startswith("  ") or head):
            text = BUILT_TOPIC.sub("", " ".join(buf))
            text = re.sub(r"\([^)]*\)", "", text)
            topics = [t.strip(" .") for t in re.split(r"[;,]|\band\b", text)]
            out[rank] = [t for t in topics if t]
            buf = None
        if head:
            rank = int(head.group(1))
        m = re.match(r"^- \*\*Growth path:\*\*\s*(.*)", line)
        if m and rank is not None:
            buf = [m.group(1)]
        elif buf is not None:
            buf.append(line.strip())
    return out


def bet_wedges(bets_md: str) -> dict[int, str]:
    """{rank: the bet's "**Wedge:**" bullet, one line} from bets.md's evidence sections.

    The wedge names what the product grows into ("growing into job costing, RFIs and
    estimating"), the place a run opens a new item when every Next item waits. Six records
    (2026-11-26) hit "no free, ungated item" and read bets.md by hand to find it.
    """
    out: dict[int, str] = {}
    rank, buf = None, None
    for line in bets_md.splitlines() + [""]:
        head = re.match(r"^#{2,4}\s+(\d+)\.\s", line)
        if buf is not None and (not line.strip() or line.lstrip().startswith(("- ", "#"))):
            out[rank] = " ".join(" ".join(buf).split())
            buf = None
        if head:
            rank = int(head.group(1))
        elif line.startswith("#"):
            rank = None
        m = re.match(r"^\s*-\s+\*\*Wedge:\*\*\s*(.*)$", line)
        if m and rank is not None and rank not in out:
            buf = [m.group(1)]
        elif buf is not None and line.strip():
            buf.append(line.strip())
    return out


def topic_words(text: str) -> set[str]:
    """Content words of a growth topic or a claim slug, -ing and a final -e folded.

    costing -> cost; "estimating" and "estimates" both -> estimat (2026-11-27: the topic
    'estimating' read as untouched beside payapps' merged estimates-part-1 claim);
    policies -> policy (2026-11-28: cmmc's 'policy templates' missed "Security policies").
    """
    raw = [w[:-3] + "y" if len(w) > 4 and w.endswith("ies") else w
           for w in re.findall(r"[a-z0-9]+", text.lower())]
    words = slug_words("-".join(raw))
    words = {w[:-3] if len(w) > 5 and w.endswith("ing") else w for w in words}
    return {w[:-1] if len(w) > 4 and w.endswith("e") else w for w in words}


_SLUG_IN_TEXT = re.compile(r"\b[a-z0-9]+(?:-[a-z0-9]+)+\b")


def roadmap_done(roadmap: str) -> list[str]:
    """Top-level bullets of a ROADMAP outside `## Next` and the open questions, as their lead.

    The lead is the bullet's text up to its first "(" or ":" plus any slug named in it
    ("RFI log (2026-11-26, every plan, rfi-log)" -> "RFI log rfi-log"). Apps moved from
    private-monorepo on 2026-11-27 left their claim branches behind, so the claims alone read
    'RFIs' and 'estimating' as untouched in payapps while its Done list held five RFI parts
    and two estimate parts (explore run, 2026-11-27). The Done list is the record that moved.
    """
    out, skip = [], False
    for line in roadmap.splitlines():
        if line.startswith("## "):
            head = line[3:].strip().lower()
            skip = head.startswith(("next", "open question"))
            continue
        if skip or not line.startswith(("- ", "* ")):
            continue
        text = line[2:].strip()
        lead = re.split(r"\s\(|:", text, maxsplit=1)[0]
        slugs = " ".join(_SLUG_IN_TEXT.findall(text.split(":", 1)[0]))
        out.append(f"{lead} {slugs}".strip())
    return out


_NOT_DONE = re.compile(r"\b(?:Still not|Not) done(?: yet)?:\s*(.+?)(?:\.(?=\s+[A-Z`(])|\.\s*$|$)")
_ISO_DAY = re.compile(r"\b(20\d\d-\d\d-\d\d)\b")
# A later entry citing the note it closed: 'closes the "Not done: picking from the ... list"' or
# 'the work order entry's first "Not done: a shop setting for the first number or a prefix"'. The
# opening quote marks a citation, not a gap: jobshop's ROADMAP held 15 such quotes on 2026-12-01,
# and --bets offered each closed note again under the entry that had closed it (work-order-prefix,
# work-order-preview, qbo-customer-picker: four sessions that day read the entry to find out).
_QUOTED = frozenset('"\u201c\'`')
# 'closes the first "Not done" note of new-job-state-picker-address below': the cited entry's
# items by position ("first", "second"), or every item ("both", "all", or no ordinal). "Closes
# part of" is left alone: the citation does not say which part.
_CITED = re.compile(r"(?<!part of )\b(?:the )?(?:(first|second|third|fourth|both|all) )?[\"\u201c]Not done[\"\u201d]"
                    r"(?: notes?)? of ([a-z0-9]+(?:-[a-z0-9]+)+)\b")
_ORDINAL = {"first": 0, "second": 1, "third": 2, "fourth": 3}


# "(done below)", "(since done, ...)", "(landed next entry)": a later run closed it and said so in place.
_CLOSED_IN_PLACE = re.compile(r"\((?:since |now )?(?:done|landed)\b|\bdone below\b|\blanded (?:in|next|below)\b", re.I)
_NOTE_STOP = frozenset(
    "a an the and or of in on to for with from by as at is are be not no its it this that than "
    "which who what when each per one any all yet still also only more part crew plan plans every "
    "done added new".split())  # "new": New Jersey, New Mexico are one word each


# Shared content words at which a later title or a live claim names a "Not done" item without a
# word of the item's entry title: "files attached to a notice" vs "RFI files" shares two.
STRONG_MATCH = 4


def _note_keys(text: str) -> set[str]:
    """Content words of a note item or entry title, cut to five letters ("returned" ~ "return")."""
    return {w[:5] for w in re.findall(r"[a-z0-9]+", text.lower().replace("-", " "))
            if len(w) > 2 and w not in _NOTE_STOP and not w.isdigit()}


def _note_items(note: str) -> list[str]:
    """A note split at its top-level commas and semicolons ("holidays, public jobs (x, y)")."""
    items, depth, cur = [], 0, ""
    for ch in note:
        depth += (ch == "(") - (ch == ")")
        if ch in ",;" and depth <= 0:
            items.append(cur.strip())
            cur = ""
        else:
            cur += ch
    items.append(cur.strip())
    return [i for i in items if i]


def _covered(item: str, heads: list[set[str]], topic: set[str] = frozenset()) -> bool:
    """True when one title or claim slug holds at least two thirds (and two) of the item's words.

    Parentheses are left out of the item: they explain it ("(it belongs to the lot's year)") and
    would dilute the match. Unless it names every word of the item (three or more), the title
    also needs a word of the item's own entry title (`topic`): words such as "files" and
    "notice" recur across features, and on payapps' ROADMAP "files attached to a notice" (public
    jobs) would otherwise be closed by "RFI files (..., rfis-part-2-attachments)". Claim slugs
    carry no topic, so they must name the whole item. A title holding `STRONG_MATCH` of the
    item's own words needs no topic word: when the topic word is in the item itself, `rest` asks
    for a second one, and cmmc's "NCR log template cost column" (2026-12-01) shipped "a Cost column
    in the site's free NCR log template" from "Cost of nonconforming parts" while --bets still
    offered it (five shared words, none of "nonconforming" or "parts").
    """
    keys = _note_keys(re.sub(r"\([^()]*\)?", " ", item))
    if len(keys) < 2:
        return False
    need = max(2, -(-2 * len(keys) // 3))
    rest = topic - keys
    return any(len(keys & h) >= need and (not rest or rest & h or (len(keys) > 2 and keys <= h)
                                          or len(keys & h) >= STRONG_MATCH)
               for h in heads)


def _claimed_by_slug(item: str, slug: str, topic: set[str]) -> bool:
    """True when a live claim's slug (three or more content words) names the item from its side.

    `_covered` asks the claim to hold two thirds of the item's words, which a short slug for a
    long note cannot: payapps' "the waiver and notice panels' own "Job's state" boxes
    (`waivers.tsx`, `lien-notices.tsx`) are still two-letter inputs" has ten content words, and
    the live claim waiver-notice-state-picker (an open PR, 2026-12-01) holds four, so --bets
    offered it as free. Here at least three quarters of the slug's words are in the item or its
    entry's title ("A state picker and the job's street address" gives "picker"), at least two
    of them in the item itself, so the entry's own merged slug cannot close every note under it.

    A two-word slug names the item when both its words are the item's own and make at least half
    of them: cmmc's live evidence-per-objective (2026-12-01) held "evidence per assessment
    objective (a file tagged to 3.1.1[a] ...)", and --bets kept offering it, since the slug was
    under three words. The item's own words are required (the entry's title does not count), so
    "state-picker" still leaves "state boxes" free.
    """
    mine = _note_keys(slug)
    keys = _note_keys(re.sub(r"\([^()]*\)?", " ", item))
    if len(mine) == 2:
        return mine <= keys and 2 * len(mine) >= len(keys)
    if len(mine) < 3:
        return False
    return len(mine & keys) >= 2 and 4 * len(mine & (keys | topic)) >= 3 * len(mine)


def _claimed_by_note(item: str, claim: set[str], topic: set[str]) -> bool:
    """True when a live claim's slug and note hold three of the item's words and one of its topic's.

    A note names the part it takes in a few words ("next-number preview" for "a preview of the
    next number beside the fields"), fewer than `_covered`'s two thirds of a long item. A topic
    word is required as well (the claim's own "work order"), since "files" or "notice" alone
    recur across features. `STRONG_MATCH` shared words stand in for the topic word, as in
    `_covered` (the live objective-from-ncr-log held "a cost objective that fills its months from
    the log" on 2026-12-01 in four shared words, its topic word "cost" being the item's own).
    """
    keys = _note_keys(re.sub(r"\([^()]*\)?", " ", item))
    shared = len(keys & claim)
    return shared >= min(3, len(keys)) >= 2 and bool((topic - keys) & claim or topic <= keys
                                                     or shared >= STRONG_MATCH)


def not_done_notes(roadmap: str, claimed: tuple[str, ...] | list[str] = (),
                   live: tuple[tuple[str, str], ...] | list[tuple[str, str]] = ()) -> list[tuple[int, str, str]]:
    """(line, entry lead, note) for each "Not done: ..." a Done entry records, newest entry first.

    Runs that ship a slice of a feature write what they left out into its Done entry ("Not done:
    holidays, public jobs, states beyond ..."), not into `## Next`, so --bets never saw it. With
    every Next item waiting on demand and 46 to 76 front-door PRs per bet in six days, runs found
    their real work in those notes after 10 to 25 minutes of reading (2026-11-29 to 30 records:
    "this gap sat in fai-ocr-zones' entry, not in Next"; seller-books Part IV, payapps bond states).
    A later entry may have closed a note, so the caller says to check it first. Items a later
    run closed are dropped: one marked in place ("(landed next entry)"), one a Done entry dated
    the same day or later names in its title or slug, and one a claim in `claimed` (live or merged
    slugs) names. 2026-11-30: five runs took notes a newer entry had already shipped ("a return in
    a later year" under '"Returned to the store" in a later year (..., return-later-year)') or an
    open PR held (jobshop's getting-started checklist), and claimed and released them.
    `live` is (slug, note) for each fresh unmerged claim: its note's words count with its slug's,
    and its slug may name the item from its own side (`_claimed_by_slug`). 2026-12-01: one run
    was sent to three notes in a row that fresh claims held (waiver-notice-state-picker,
    waiver-clock-holidays, work-order-series-csv), each named in words the slug alone lacked.
    """
    entries: list[tuple[int, list[str]]] = []
    skip = False
    for n, line in enumerate(roadmap.splitlines(), 1):
        if line.startswith("## "):
            head = line[3:].strip().lower()
            skip = head.startswith(("next", "open question", LAUNCH_HEAD))
            entries.append((n, []))  # a heading ends the entry above it
            continue
        if skip:
            continue
        if line.startswith(("- ", "* ")):
            entries.append((n, [line[2:].strip()]))
        elif entries and entries[-1][1] and line.startswith("  ") and line.strip():
            entries[-1][1].append(line.strip())
    heads = []  # (day, line, words of the title and its parenthesis, which carries the slug)
    for n, parts in entries:
        if parts:
            text = " ".join(parts)
            dated = _ISO_DAY.search(text)
            heads.append((dated.group(1) if dated else "", n, _note_keys(text.split(")", 1)[0])))
    cited: dict[str, set[int] | None] = {}  # slug -> item positions a later entry closed (None: all)
    for _, parts in entries:
        for m in _CITED.finditer(" ".join(parts)):
            pos = _ORDINAL.get(m.group(1) or "")
            have = cited.get(m.group(2), set())
            cited[m.group(2)] = None if pos is None or have is None else have | {pos}
    quotes = []  # (line, words) of each quoted note: the item holding all its words is closed
    for n, parts in entries:
        text = " ".join(parts)
        for m in re.finditer(r"[\"\u201c](?:Still not|Not) done(?: yet)?:\s*([^\"\u201d]+)", text):
            words = _note_keys(m.group(1))
            if len(words) >= 2:
                quotes.append((n, words))
    live_keys = [_note_keys(f"{s} {note}") for s, note in live]
    claims = [_note_keys(c) for c in claimed] + live_keys
    out = []
    for n, parts in entries:
        if not parts:
            continue
        text = " ".join(parts)
        lead = re.split(r"\s\(|:", text, maxsplit=1)[0][:60]
        dated = _ISO_DAY.search(text)
        day = dated.group(1) if dated else ""
        later = [k for d, ln, k in heads if ln != n and day and d >= day] + claims
        topic = _note_keys(re.split(r"\s\(|:", text, maxsplit=1)[0])
        own = set(re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)+", text.split(")", 1)[0]))
        closed: set[int] | None = set()
        for slug in own & cited.keys():
            closed = None if closed is None or cited[slug] is None else closed | cited[slug]
        if closed is None:
            continue
        position = -1
        for m in _NOT_DONE.finditer(text):
            if m.start() and text[m.start() - 1] in _QUOTED:
                continue
            listed = []
            for i in _note_items(m.group(1).strip()):
                position += 1
                if position not in closed and not any(ln != n and q <= _note_keys(i) for ln, q in quotes):
                    listed.append(i)
            items = [i for i in listed
                     if not _CLOSED_IN_PLACE.search(i) and not _covered(i, later, topic)
                     and not any(_claimed_by_slug(i, s, topic) or _claimed_by_note(i, k, topic)
                                 for (s, _), k in zip(live, live_keys))]
            note = ", ".join(items)
            if len(note) > 3:
                out.append((day, n, lead, note))
    out.sort(key=lambda r: (r[0], r[1]), reverse=True)
    return [(n, lead, note) for _, n, lead, note in out]


CROWDED = 30  # front-door PRs in the window at which the least-worked bet's front door is crowded


def print_not_done(notes: dict[str, tuple[int, Path, list]], tag: str | None, lead: bool = False) -> None:
    """The "Not done:" notes past runs left in Done entries, per bet, a few spread per session.

    `lead` when front doors are crowded and these gaps are the "Start here" pick, not the "or"."""
    have = {app: v for app, v in notes.items() if v[2]}
    if not have:
        return
    counts = "; ".join(f"#{rank} {app} {len(v)}" for app, (rank, _, v) in sorted(have.items(), key=lambda kv: kv[1][0]))
    head = "Gaps past runs left (start with one)" if lead else "Or a gap a past run left"
    print(f"  {head}: \"Not done:\" notes in ROADMAP Done entries, by bet: {counts}.")
    newest = [(app, path, n, lead, note) for app, (_, path, v) in sorted(have.items(), key=lambda kv: kv[1][0])
              for n, lead, note in v[:3]]
    for app, path, n, lead, note in spread(newest, tag, width=len(newest))[:SPREAD]:
        try:
            where = path.resolve().relative_to(PUBLIC_ROOT)
        except ValueError:
            where = path
        print(f"    {where}:{n} ({lead}): not done: {note[:110]}{'...' if len(note) > 110 else ''}")
    print("    Read the entry first (a later one may have closed it), then claim it with `--slug`.")


LAUNCH_HEAD = "must do before a public launch"
# A launch-list bullet that records a shipped feature: "Dutch explanations, part 1 (2026-11-27,
# slug): ..." or "ISO 9001 dates in the calendar (2026-11-27)." Runs park changelog entries there.
# Also "~~Re-check each source~~ done 2026-11-27 (slug)" and "Launch review done 2026-11-27 (...)":
# both were offered as free "Start here" work on 2026-11-27 after they had shipped. The lead may
# hold a colon ("Document control, part 3b: master list import (2026-11-28, slug)"): --bets sent
# runs to cmmc's parts 3b and 3c as free on 2026-11-28 after both had merged (PR #20066).
_SHIPPED = re.compile(
    r"^\W*(?:~~|done\b|[^()]{3,100}(?:\(|\bdone\s+)\d{4}-\d\d-\d\d\b)", re.I)


def launch_items(roadmap: str) -> list[str]:
    """Open bullets under `## Must do before a public launch`, continuation lines joined.

    Thirty-odd run records on 2026-11-27 found every bet's Next list gated on demand ("if
    people ask", with no customers yet to ask) while the launch list, the work that stands
    between a bet and its first paying customer, was never shown: cmmc's "Run cmmc-deploy
    once (an agent may dispatch it)" and einvoice's "re-check each official deadline source"
    sat there unpicked. Done and Owner bullets and shipped-feature entries are left out; a
    bullet with "Left:" keeps only what follows its last "Left:".
    """
    items: list[str] = []
    inside = False
    for line in roadmap.splitlines():
        if line.startswith("## "):
            inside = line[3:].strip().lower().startswith(LAUNCH_HEAD)
            continue
        if not inside:
            continue
        m = re.match(r"^[-*]\s+(.*)", line)
        if m:
            items.append(m.group(1).strip())
        elif items and line.startswith((" ", "\t")) and line.strip():
            items[-1] += " " + line.strip()
    out = []
    for text in items:
        if _SHIPPED.match(text) and "Left:" not in text or re.match(r"\W*owner\b", text, re.I):
            continue
        out.append(text.rsplit("Left:", 1)[1].strip() if "Left:" in text else text)
    return out


_BRACKET_SLUG = re.compile(r"\[([a-z0-9]+(?:-[a-z0-9]+)+)\]")


def landed_slugs(repo: str, days: int = 14) -> set[str]:
    """Slugs that merge subjects on origin/main name in brackets ("... [cui-markings] (#20041)").

    A backstop for launch bullets that record shipped work in a shape `_SHIPPED` does not
    read: the bullet names its slug, and the PR that merged it carries the same slug. On
    2026-11-28 --bets offered cmmc's "Document control, part 3b: master list import
    (2026-11-28, document-master-list-import)" and part 3c as free "Start here" work after
    PRs #20049 and #20066 had merged them; PR #20080 widens `_SHIPPED` for that shape, and
    this catches the next shape nobody has written a pattern for (explore run, 2026-11-28).
    Best effort: with no readable main, nothing counts as landed.
    """
    for ref in ("origin/main", "main"):
        log = git(repo, "log", ref, f"--since={days} days ago", "--format=%s")
        if log.returncode == 0:
            return set(_BRACKET_SLUG.findall(log.stdout))
    return set()


def drop_landed(items: list[str], landed: set[str]) -> list[str]:
    """Launch items minus those whose own text names a slug a merged PR carries."""
    return [t for t in items if not landed.intersection(_SLUG_IN_TEXT.findall(t.lower()))]


def launch_marks(items: list[str], info: dict[str, tuple[int, str]], merged: dict[str, str],
                 now: float, stale_s: float, reach: dict[str, str] | None = None
                 ) -> list[tuple[str, str, str]]:
    """(slug, text, mark) per launch item: "free", the gate, or the live claims on its words."""
    rows = []
    for text in items:
        slug = slugify(text, 5)
        live, _ = topic_claims(slug, info, merged, now, stale_s)
        hit = gate_match(text, reach)
        mark = (f"claimed: {', '.join(live[:2])}" if live else
                f'{hit[0]}: "{hit[1]}"' if hit else "free")
        rows.append((slug, text, mark))
    return rows


# Words too general to say, on their own, that a Done bullet built a growth topic.
GENERIC_TOPIC_WORDS = {"list", "log", "control", "addition", "more", "per", "document",
                       "template", "page", "tool", "report", "data", "file", "app", "up", "off"}


def topic_done(topic: str, done: list[str]) -> int:
    """How many Done bullets (from roadmap_done) name the topic.

    topic_claims' rule (every word, at most two needed) is right for slugs, which name the
    topic's words, but Done leads name the feature in the product's words: "Win/loss
    analytics" (five bullets) for 'win rates', "QuickBooks Online" for 'QuickBooks invoicing',
    "Suppliers, part 3" for 'supplier flow-down', "Security policies" for 'policy templates'.
    Each was named untouched on 2026-11-28, which sends a run to rebuild shipped work. So a
    bullet also counts when it holds the topic's key word: of its non-generic words
    (GENERIC_TOPIC_WORDS), the one fewest bullets hold, ignoring words none hold. The rarest
    word is the specific one ("win", not "rate"; "cost", not "job"). A false hit only turns
    "untouched" into "least-worked, read them first"; a miss costs a duplicate.
    """
    return len(topic_hits(topic, done))


def topic_hits(topic: str, done: list[str]) -> list[str]:
    """The entries of `done` that name the topic, by topic_done's rule."""
    want = topic_words(topic)
    if not want:
        return []
    have = [want & topic_words(d) for d in done]
    df = {w: sum(w in h for h in have) for w in want - GENERIC_TOPIC_WORDS}
    seen = [w for w, n in df.items() if n]
    key = min(seen, key=lambda w: (df[w], w)) if seen else None
    return [d for d, h in zip(done, have) if len(h) >= min(len(want), 2) or key in h]


def source_stems(app_dir: Path) -> list[str]:
    """The basenames (no extension) of an app's tracked source files, tests left out.

    A ROADMAP's Done list is often only "Done (recent)", so topic_done misses features that
    shipped weeks ago: --bets named seller-books' 'mileage log' and 'quarterly estimated tax'
    untouched on 2026-11-29 beside src/worker/services/importers/mileage.ts and
    src/client/routes/estimated-tax.tsx (two run records). The code is the record that does
    not age out. Basenames only, since directory words ("client", "worker") are everywhere.
    """
    ls = git(str(app_dir), "ls-files", ".")
    files = ls.stdout.splitlines() if ls.returncode == 0 else []
    out = []
    for f in files:
        name = Path(f).name
        if re.search(r"(?:^|[._/-])(?:test|spec|__test)s?(?:[._/-]|$)", f):
            continue
        out.append(name.split(".", 1)[0])
    return sorted(set(out))


def topic_claims(topic: str, info: dict[str, tuple[int, str]], merged: dict[str, str], now: float,
                 stale_s: float) -> tuple[list[str], list[str]]:
    """(live, merged) claim slugs sharing the topic's words (all of them, at most two needed)."""
    want = topic_words(topic)
    live, done = [], []
    for s, (ts, _) in info.items():
        if not want or len(want & topic_words(GEN.sub(r"\g<base>", s))) < min(len(want), 2):
            continue
        if s in merged:
            done.append(s)
        elif ts and now - ts < stale_s:
            live.append(s)
    return sorted(live), sorted(done)


def growth_topics(rank: int, app: str, topics: list[str], claims: tuple[dict, dict] | None,
                  now: float, stale_s: float, tag: str | None = None,
                  done: list[str] | None = None, stems: list[str] | None = None) -> None:
    """Print a bet's growth topics with the claims already on each, and the first untouched one.

    Picking the bet was not enough: inside it runs still invented the same item (three payapps
    runs within 15 minutes, 2026-11-26), so say which topic nobody holds yet.

    "Untouched" once meant only "no live claim", so a topic with 8 or 10 merged claims was
    named untouched in the same line that counted them (eight run records, 2026-11-27:
    'PDF to ZUGFeRD conversion', 'job costing', 'evidence per control'). Now a topic is
    untouched only with no claim at all; failing that, the free topic with the fewest merged
    claims is named as the least-worked one, with its count, so the run reads what landed.
    Bullets in the app's ROADMAP outside Next (`done`, from roadmap_done) count as merged
    work too, since claims made before a move between repositories are not visible here.
    """
    if not topics:
        print(f"  (bets.md has no open **Growth path:** topic for bet #{rank} (none, or all marked "
              "built): add the next ones in your PR)")
        return
    info, merged = claims or ({}, {})
    untouched, free, cells = [], [], []
    for t in topics:
        live, merged_t = topic_claims(t, info, merged, now, stale_s)
        listed = topic_done(t, done or [])
        note = (f"{len(live)} live: {', '.join(live[:2])}" if live else "no live claim")
        note += f"; {len(merged_t)} merged" if merged_t else ""
        note += f"; {listed} in ROADMAP Done" if listed else ""
        named = topic_hits(t, stems or [])
        note += f"; source files: {', '.join(named[:3])}" if named else ""
        cells.append(f"{t} ({note})")
        if not live:
            # Source files count too: E130 stopped calling such a topic untouched, but it still won
            # "least-worked, 0 merged" (seller-books 'quarterly estimated tax', PR #20449's record).
            free.append((max(len(merged_t), listed, len(named)), t))
            if not merged_t and not listed and not named:
                untouched.append(t)
    print("  Growth path (bets.md), claims whose slug names each topic: " + "; ".join(cells))
    if untouched:
        pick, label = spread(untouched, tag)[0], "Untouched topic"
    elif free:
        fewest = min(n for n, _ in free)
        pick = spread([t for n, t in free if n == fewest], tag)[0]
        label = (f"Least-worked topic ({fewest} merged claim(s), ROADMAP Done item(s) or source file(s): "
                 "read them first, and build a part they do not cover)")
    else:
        pick = None
    if pick:
        raw = [w for w in re.findall(r"[a-z0-9]+", pick.lower()) if w not in FILLER and not w.isdigit()]
        slug = "-".join(dict.fromkeys(raw))[:40].rstrip("-") or "item"
        print(f"  {label}: '{pick}': `roadmap_claim.py {app} --slug {slug}-<part> --note ...`")
        print("  If you find it already built, write `(built: <where>)` after it in the bet's "
              "**Growth path:** in bets.md, in your PR, so --bets stops naming it.")
    else:
        print(f"  Every topic has a live claim: take a part none names (`roadmap_claim.py {app} --all`).")


def unblock_tasks(tasks_yaml: str, direction: str = UNBLOCK_DIRECTION) -> list[tuple[str, str]]:
    """(id, title) of the open, unblocked tasks.yaml tasks under `direction`, in file order.

    These unblock every bet at once (CI runners, the move to the public repository, checkout),
    yet runs that start from --bets saw only each app's ROADMAP and kept adding features to an
    app no stranger could reach (2026-11-27 run record, "ten-plus runs"). Owner, 2026-11-27:
    "redirect don't block", so they are listed first, not enforced. Empty without PyYAML.
    """
    try:
        import yaml  # workctl.py's dependency; a bare python3 may lack it
    except ImportError:
        return []
    try:
        data = yaml.safe_load(tasks_yaml) or {}
    except yaml.YAMLError:
        return []
    return [(str(t["id"]), str(t.get("title", "")).strip()) for t in data.get("tasks") or []
            if isinstance(t, dict) and t.get("id") and t.get("direction") == direction
            and t.get("status") == "open" and not t.get("blocked_on")]


def print_unblockers(tasks_yaml: Path, tag: str | None) -> None:
    text = tasks_yaml.read_text(encoding="utf-8") if tasks_yaml.is_file() else ""
    tasks = unblock_tasks(text)
    if not tasks:
        return
    print(f"First look: work that unblocks every bet (portfolio/work/{tasks_yaml.name}, "
          f"direction {UNBLOCK_DIRECTION}; `python3 portfolio/work/workctl.py next` ranks it, `[work:<id>]` in the PR title):")
    for tid, title in spread(tasks, tag):
        print(f"  - {tid}: {title}")
    print("  Product items below are fine too; take one of these when it fits your session.")


FRONT_DOOR = re.compile(r"front.doors?", re.I)
BET_NUM = re.compile(r"\bbets?\s*#(\d+)", re.I)
# A scope naming a marketing site or a guides front door: "jobshop-site (bet #2): ...".
SITE_SCOPE = re.compile(r"[\w.]-(?:site|guides)\b", re.I)
# The work named is a page: "sales tax for resellers page [slug]", "... guide, priced by ...".
# The noun must end its phrase, so "a new job page leads with ..." (an app screen) does not count.
PAGE_NOUN = re.compile(r"\b(?:guide|page|template|checklist)s?\s*(?:\[|\+|,|\(|$)", re.I)
# A new public page: an .html file, or any file added under a marketing site or a guides venture.
SITE_PATH = re.compile(r"^ventures/(?:[^/]+/apps/[^/]+-site|[^/]+-guides)/")
MOVE_FILES = 40  # a commit adding more than this many site files is a move, not a page


def is_front_door(subject: str, added: list[str] | None = None) -> bool:
    """Does a merged PR titled `subject` (adding files `added`) work a bet's demand side?

    The first counter (2026-11-28) read only titles saying "front door", so bet #2's marketing
    site PRs ("jobshop-site (bet #2): RFQ review checklist ...", "jobshop-quote (bet #2): how to
    quote CNC turning guide ...") were invisible: about 20 in a week read as 1, and every run
    asking --bets was told bet #2's front door was the least worked. Now a title also counts when
    its scope names a site or guides venture, when what it names is a page or guide, or when the
    commit adds a public page.
    """
    head, _, rest = subject.partition(":")
    if not BET_NUM.search(head):
        return False
    if FRONT_DOOR.search(head) or SITE_SCOPE.search(head) or PAGE_NOUN.search(rest):
        return True
    pages = [f for f in (added or []) if SITE_PATH.match(f) or
             (f.startswith("ventures/") and f.endswith(".html"))]
    return 0 < len(pages) <= MOVE_FILES


def front_door_subjects(subjects: list[str],
                        added: list[list[str]] | None = None) -> dict[int, list[str]]:
    """{bet rank: [slug, ...]} from merged PR titles (and the files each added) on a bet's demand side.

    Front-door PRs title themselves "pay-app-guides (bet #1 front door): ... [slug]",
    "seller-books (bet #5) front door: ..." or "jobshop-site (bet #2): ... page [slug]"
    (`is_front_door`). When every Next item waits on demand, runs took about 15 slug_dupe and
    ls probes to see which bets' demand side was already crowded (2026-11-28 records); this
    counts it from main's log in one pass.
    """
    out: dict[int, list[str]] = {}
    for i, subj in enumerate(subjects):
        if not is_front_door(subj, added[i] if added else None):
            continue
        m = BET_NUM.search(subj.split(":", 1)[0])
        slug = re.findall(r"\[([^\]]+)\]", subj)
        out.setdefault(int(m.group(1)), []).append(
            slug[-1] if slug else slugify(subj.split(":", 1)[-1], 5))
    return out


def front_door_log(repo: Path, days: int = 7) -> tuple[dict[int, list[str]], str | None]:
    """front_door_subjects over main's last `days` days, and the oldest date the clone holds."""
    for ref in ("origin/main", "main"):
        log = git(str(repo), "log", ref, f"--since={days} days ago", "--name-status",
                  "--no-renames", "--format=%x00%cs%x09%s")
        if log.returncode == 0:
            break
    else:
        return {}, None
    subjects, added, dates = [], [], []
    for block in log.stdout.split("\0")[1:]:
        first, _, files = block.partition("\n")
        if "\t" not in first:
            continue
        date, subj = first.split("\t", 1)
        dates.append(date)
        subjects.append(subj)
        added.append([f[2:] for f in files.splitlines() if f.startswith("A\t")])
    return front_door_subjects(subjects, added), (dates[-1] if dates else None)


_OPEN_BET_PRS: dict[str, list[dict] | None] = {}


def open_bet_prs(repo: Path) -> list[dict] | None:
    """Open PRs on `repo`'s GitHub origin whose title says "bet", else None (one search, cached).

    Each row: {"number", "updated" (epoch s), "draft", "title"}. Uses the same
    unauthenticated-friendly search slug_dupe.py does.
    """
    key = str(repo)
    if key in _OPEN_BET_PRS:
        return _OPEN_BET_PRS[key]
    url = git(str(repo), "remote", "get-url", "origin").stdout.strip()
    m = re.search(r"(?:github\.com[:/]|/git/)([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", url)
    rows = None
    if m:
        q = f"repo:{m.group(1)}/{m.group(2)} is:pr is:open in:title bet"
        try:
            r = subprocess.run(["gh", "api", "-X", "GET", "search/issues", "-f", f"q={q}",
                                "-f", "per_page=100", "--jq",
                                '.items[] | [.number, .updated_at, (.draft // false), .title] | @tsv'],
                               capture_output=True, text=True, timeout=20)
            rows = parse_pr_rows(r.stdout) if r.returncode == 0 else None
        except (OSError, subprocess.TimeoutExpired):
            rows = None
    _OPEN_BET_PRS[key] = rows
    return rows


def parse_pr_rows(tsv: str) -> list[dict]:
    rows = []
    for line in tsv.splitlines():
        parts = line.split("\t", 3)
        if len(parts) != 4 or not parts[0].isdigit():
            continue
        try:
            updated = calendar.timegm(time.strptime(parts[1], "%Y-%m-%dT%H:%M:%SZ"))
        except ValueError:
            continue
        rows.append({"number": int(parts[0]), "updated": updated,
                     "draft": parts[2] == "true", "title": parts[3]})
    return rows


def open_pr_titles(repo: Path) -> list[str] | None:
    """Titles of the open PRs on `repo`'s GitHub origin that name a bet, else None.

    The merged-only tally sent parallel runs to the bet whose front door looked least worked,
    and they all took it: at 2026-11-28 ~13:00 UTC eight bet #5 front-door PRs (#20122 to
    #20154) were open while --bets still said "Fewest front-door PRs: bet #5", and three
    records that day named the pile-up (seller-books Etsy/Whatnot/Mercari/Depop/StockX pages).
    """
    rows = open_bet_prs(repo)
    return None if rows is None else [r["title"] for r in rows]


STALL_S = 2 * 3600  # land-your-work.md: a ready PR whose branch is quiet 2+ h is anyone's to land
# Past this, a bet PR is not "finished work that needs a main merge" but a triage case: on
# 2026-11-29 "Finish first" had led every --bets run with #18927 for 104 h, a docs-only PR
# whose agent doc main already held, and two records said landing it was not worth a run.
# Older PRs move to one line pointing at stalled_prs.py, which classifies them.
STALE_S = 48 * 3600
BET_TITLE = re.compile(r"\bbet #\d")
HELD = re.compile(r"parked|do not merge|not for merge|in progress|wip\b|needs owner|owner approval", re.I)


TITLE_SLUG = re.compile(r"\[([a-z0-9][a-z0-9-]*)\][^\[]*$")


def relanded_prs(repo: Path) -> list[dict]:
    """Merged PRs whose title says "re-land" (one search), else [] when GitHub is out of reach."""
    url = git(str(repo), "remote", "get-url", "origin").stdout.strip()
    m = re.search(r"(?:github\.com[:/]|/git/)([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", url)
    if not m:
        return []
    q = f"repo:{m.group(1)}/{m.group(2)} is:pr is:merged in:title re-landed"
    try:
        r = subprocess.run(["gh", "api", "-X", "GET", "search/issues", "-f", f"q={q}",
                            "-f", "per_page=100", "-f", "sort=updated", "--jq",
                            '.items[] | [.number, .updated_at, (.draft // false), .title] | @tsv'],
                           capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return []
    return parse_pr_rows(r.stdout) if r.returncode == 0 else []


def superseded(row: dict, others: list[dict]) -> int | None:
    """The number of a newer PR that re-lands `row` (names its number or shares its [slug]), else None.

    2026-11-29: "Finish first" listed #20159 and #20161 after other runs had re-landed both
    (#20358, #20356, each "re-landed from PR #N ... [same-slug]"); two records that day spent
    a slug_dupe round-trip finding out.
    """
    slug = title_slug(row["title"])
    ref = re.compile(rf"#{row['number']}\b")
    for o in others:
        if o["number"] <= row["number"]:
            continue
        if ref.search(o["title"]) or (slug and slug == title_slug(o["title"])):
            return o["number"]
    return None


def title_slug(title: str) -> str | None:
    """The title's trailing [slug], a `-reland`/`reland-` affix dropped.

    2026-12-01: #21087 re-landed #21000 as [qbo-customer-picker-reland] without naming
    #21000 in its title, so "Finish first" kept listing #21000 to later runs.
    """
    m = TITLE_SLUG.search(title)
    return re.sub(r"^re-?land-|-re-?land$", "", m.group(1)) if m else None


RELAND_SLUG = re.compile(r"^reland-(\d+)(?:--\d+)?$")


def reland_claims(repo: Path, now: float, stale_s: float = 6 * 3600) -> set[int]:
    """PR numbers some run has claimed to re-land (`claim/<app>/reland-<N>`) in the last `stale_s`.

    2026-12-01: two runs re-landed #21000 at once (one merged main into its branch, the other
    re-landed it on its own branch as #21087, which then sat three hours in a starved CI queue
    and landed nothing). A re-land is a claim like any other item: `--slug reland-<N>`.

    One fetch and one log for all of them: a fetch per claim branch (129 of them on
    2026-12-06, about 1 s each) made `--bets` run past the 120 s foreground timeout, the top
    live friction report in the 2026-12-06 review.
    """
    ls = git(str(repo), "ls-remote", "origin", f"refs/heads/{PREFIX}*")
    if ls.returncode != 0:
        return set()
    wanted: dict[str, tuple[str, int]] = {}  # sha -> (ref, PR number)
    for line in ls.stdout.splitlines():
        sha, _, ref = line.partition("\t")
        m = RELAND_SLUG.match(ref.rsplit("/", 1)[-1])
        if m:
            wanted[sha] = (ref, int(m.group(1)))
    if not wanted:
        return set()
    have = subprocess.run(["git", "-C", str(repo), "cat-file", "--batch-check"], capture_output=True,
                          text=True, input="".join(f"{s}^{{commit}}\n" for s in wanted))
    missing = [s for s, row in zip(wanted, have.stdout.splitlines()) if row.endswith(" missing")]
    if have.returncode != 0:
        missing = list(wanted)
    specs = [f"+{wanted[s][0]}:{CACHE}reland/{wanted[s][0].split('/', 3)[-1]}" for s in missing]
    if specs and git(str(repo), "fetch", "-q", "--no-tags", "--depth=1", "origin", *specs).returncode:
        for spec in specs:  # one branch deleted since ls-remote fails the whole batch
            git(str(repo), "fetch", "-q", "--no-tags", "--depth=1", "origin", spec)
    # --no-walk prints each named commit once; a sha that is still missing (its branch deleted
    # since ls-remote) makes git stop, so it is retried one by one only then.
    r = git(str(repo), "log", "--no-walk=unsorted", "--format=%H%x09%ct%x09%s", *wanted)
    rows = r.stdout.splitlines() if r.returncode == 0 else [
        git(str(repo), "log", "-1", "--format=%H%x09%ct%x09%s", s).stdout.strip() for s in wanted]
    out: set[int] = set()
    for row in rows:
        sha, _, rest = row.partition("\t")
        ts, _, msg = rest.partition("\t")
        if sha in wanted and ts.isdigit() and now - int(ts) < stale_s and not msg.startswith(RELEASED):
            out.add(wanted[sha][1])
    return out


MERGE_NUM = re.compile(r"\(#(\d+)\)\s*$")
NAMED_PR = re.compile(r"#(\d+)\b")
RELAND_WORD = re.compile(r"re-?land", re.I)
RELANDED_PR = re.compile(r"(?<!bet )#(\d+)\b")  # "bet #2" is a ranking, not a PR


def landed_on_main(repo: Path, days: int = 3) -> tuple[set[int], set[str], dict[int, int]]:
    """(PR numbers, [slug]s, {re-landed PR: its re-land's number}) that squash-merge subjects
    on origin/main carry from the last `days`.

    2026-12-01/02: "Finish first" listed #21090, a re-land of #21000, 30 minutes after the
    original session merged #21000 itself; the run that took it found only a duplicate ROADMAP
    entry left (three records). The search for merged "re-landed" PRs cannot see an original
    merging under its own title, but main's log can, without a GitHub call.

    2026-12-06: "Finish first" listed #21605, #21674 and #21678 after re-lands of all three had
    merged ("... re-land of PR #21678 [reland-21678] (#21794)"): the open PR's own title names no
    re-land, and the GitHub search only matches "re-landed". A re-land subject on main naming #N
    now marks #N as landed; one run spent three claim round-trips learning it.
    """
    for ref in ("origin/main", "main"):
        log = git(str(repo), "log", ref, f"--since={days} days ago", "--format=%s")
        if log.returncode == 0:
            subjects = log.stdout.splitlines()
            nums = {int(m.group(1)) for s in subjects if (m := MERGE_NUM.search(s))}
            slugs = {t for s in subjects if (t := title_slug(MERGE_NUM.sub("", s)))}
            relanded: dict[int, int] = {}
            for s in subjects:
                if (m := MERGE_NUM.search(s)) and RELAND_WORD.search(s):
                    body = MERGE_NUM.sub("", s)
                    named = [int(n.group(1)) for n in RELANDED_PR.finditer(body)]
                    if (t := TITLE_SLUG.search(body)) and (r := RELAND_SLUG.match(t.group(1))):
                        named.append(int(r.group(1)))
                    for n in named:
                        relanded.setdefault(n, int(m.group(1)))
            return nums, slugs, relanded
    return set(), set(), {}


def on_main(row: dict, landed: tuple) -> int | str | None:
    """What on main already holds `row`'s work: a merged re-land of it, a PR number its title
    names, or its [slug]. `landed` is `landed_on_main`'s tuple (a 2-tuple still works)."""
    nums, slugs = landed[0], landed[1]
    if (by := (landed[2] if len(landed) > 2 else {}).get(row["number"])) and by != row["number"]:
        return by  # a merged re-land names this PR
    # Only a re-land's named number counts: "follow-up to #N" is new work on top of N.
    for m in (NAMED_PR.finditer(row["title"]) if RELAND_WORD.search(row["title"]) else ()):
        n = int(m.group(1))
        if n != row["number"] and n in nums:
            return n
    slug = title_slug(row["title"])
    return slug if slug and slug in slugs else None


# Files a re-land's main merge does not make a duplicate: run records, docs, registries.
SHARED_FILE = re.compile(r"(^|/)(docs|prompts|history)/|\.(md|json|ya?ml|txt)$|(^|/)llms")


def pr_files(repo: Path, number: int) -> list[str] | None:
    """Paths an open PR changes (one REST call), else None when GitHub is out of reach."""
    url = git(str(repo), "remote", "get-url", "origin").stdout.strip()
    m = re.search(r"(?:github\.com[:/]|/git/)([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", url)
    if not m:
        return None
    try:
        r = subprocess.run(["gh", "api", f"repos/{m.group(1)}/{m.group(2)}/pulls/{number}/files?per_page=100",
                            "--jq", ".[].filename"], capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return r.stdout.split() if r.returncode == 0 else None


def main_changes(repo: Path, since: int) -> list[tuple[int, str, set[str]]]:
    """(commit time, subject, source paths) of each commit on origin/main after `since`
    (squash merges, so each is one PR)."""
    r = git(str(repo), "log", "origin/main", f"--since=@{since}", "--format=%x00%ct%x09%P%x09%s", "--name-only")
    out = []
    for block in r.stdout.split("\0")[1:] if r.returncode == 0 else []:
        head, _, names = block.partition("\n")
        ts, _, rest = head.partition("\t")
        parents, _, subject = rest.partition("\t")
        # A shallow clone's oldest commit has no parent and lists every file in the tree.
        if ts.isdigit() and parents:
            out.append((int(ts), subject, {n for n in names.split() if not SHARED_FILE.search(n)}))
    return out


def main_overlap(row: dict, files: list[str] | None,
                 changes: list[tuple[int, str, set[str]]]) -> tuple[str, str] | None:
    """(main commit subject, shared path) for the oldest merge since `row` last moved that
    changed one of its source files, else None.

    2026-12-06: "Finish first" listed #21552 (seller-books org prefetch, slug
    [seller-books-org-prefetch]) after #21544 had put the same feature on main as
    [seller-books-signed-in-prefetch]; neither number nor slug matched, and the run that took
    it found out only when public.tsx conflicted (two records that day). The shared file is
    the cheap tell; whether it is the same work is the reader's call, so it is shown, not hidden.
    """
    mine = {f for f in files or () if not SHARED_FILE.search(f)}
    df = Counter(w for _, subject, _ in changes for w in title_words(subject))
    for ts, subject, paths in sorted(changes):
        hit = sorted(mine & paths)
        if ts > row["updated"] and hit and f"(#{row['number']})" not in subject:
            # A shared file alone is mostly a busy file (checks.mjs, a guide index): on
            # 2026-12-06 all three listed PRs shared one with main and none was a duplicate.
            # A title word rare on main as well ("prefetch" in 1 of 241 subjects, "shop" in
            # 2) picked out only #21552; the others shared "rule" (7), "engine" (7), app names.
            if any(df[w] <= RARE_DF for w in title_words(row["title"]) & title_words(subject)):
                return subject, hit[0]
    return None


RARE_DF = 3  # main subjects in the window (3+ days, ~240 on 2026-12-06) a word may appear in
GENERIC_WORDS = {"bet", "front", "door", "land", "landed", "reland", "from", "with", "that", "this",
                 "into", "both", "when", "the"}


def title_words(title: str) -> set[str]:
    """A PR title's words of 4+ letters, plurals folded, PR numbers and generic words dropped."""
    words = {w[:-1] if len(w) > 4 and w.endswith("s") and not w.endswith("ss") else w
             for w in re.findall(r"[a-z]{4,}", title.lower())}
    return words - GENERIC_WORDS


def stalled_bet_prs(rows: list[dict] | None, now: float, relands: list[dict] = (),
                    max_age: float | None = None) -> list[dict]:
    """Non-draft open PRs naming a bet that have not moved in STALL_S (nor, with `max_age`,
    longer than that) and no newer PR re-lands, oldest first."""
    others = list(rows or []) + list(relands)
    return sorted((r for r in rows or [] if not r["draft"] and BET_TITLE.search(r["title"])
                   and not HELD.search(r["title"]) and now - r["updated"] >= STALL_S
                   and (max_age is None or now - r["updated"] < max_age)
                   and superseded(r, others) is None),
                  key=lambda r: r["updated"])


def print_stalled_bet_prs(repo: Path, now: float, rows=None, show: int = 8, relands=(),
                          claimed: set[int] | None = None, landed=None, tag: str | None = None,
                          overlaps: dict | None = None) -> int:
    """Lead with finished bet work that sits unmerged; returns how many were listed.

    On 2026-11-29 ten bet PRs (front-door pages and payapps features, #20101 to #20293) sat
    open 4 to 19 hours, most green but conflicted, while this listing sent every venture run
    to new front-door pages; the open ones even counted as work done on their bet. One run
    record named it ("9+ finished bet front-door PRs sit green but conflicted for 13+ hours.
    Nothing in the routing surfaces those stalled PRs before new work"). A PR that is written
    and verified is the cheapest revenue work there is: it needs a main merge, not a session.

    The oldest few are rotated by this session's tag (`spread`): on 2026-12-02 two records
    reported "Finish first" naming #21200 to every run, and the reland-21200 claim went to
    another run 0 min after one of them read it. The rest stay oldest first.
    """
    live = rows is None
    if live:
        rows = open_bet_prs(repo)
        relands = relanded_prs(repo) if stalled_bet_prs(rows, now) else []
    stalled = stalled_bet_prs(rows, now, relands, max_age=STALE_S)
    old = len(stalled_bet_prs(rows, now, relands)) - len(stalled)
    if claimed is None:
        claimed = reland_claims(repo, now) if stalled and live else set()
    taken = [r for r in stalled if r["number"] in claimed]
    stalled = [r for r in stalled if r["number"] not in claimed]
    if taken:
        print(f"(Being re-landed by another run, not listed: "
              f"{', '.join('#%d' % r['number'] for r in taken)}.)")
    if landed is None:
        landed = landed_on_main(repo) if stalled and live else (set(), set(), {})
    held = [(r, on_main(r, landed)) for r in stalled]
    done = [(r, h) for r, h in held if h is not None]
    stalled = [r for r, h in held if h is None]
    if done:
        print("(Already on main, not listed: " + ", ".join(
            f"#{r['number']} ({'#%d merged' % h if isinstance(h, int) else '[%s] merged' % h})"
            for r, h in done) + "; close them as superseded after `supersede_check.py <pr>`.)")
    # Spread after the filters, so a run's rotation never lands on a row it hides.
    stalled = spread(stalled, tag)
    if not stalled:
        if old:
            print(f"({old} bet PR(s) quiet {STALE_S // 3600}+ h: a triage case, not finished work; "
                  f"`stalled_prs.py` classifies them.)")
        return 0
    print(f"Finish first: {len(stalled)} open bet PR(s) quiet {STALL_S // 3600}+ h. Landing one "
          f"(merge main in, re-verify, merge) ships finished work before new work starts. "
          f"`stalled_prs.py` says which are green, conflicted or red; one on another session's "
          f"branch is re-landed from yours (land-your-work.md, \"Other agents' unlanded work\"). "
          f"Claim it first, `roadmap_claim.py <app> --slug reland-<N>` (exit 4: another run has it):")
    shown = stalled[:show]
    if overlaps is None:
        overlaps = {}
        # At least three days, so a word's count on main means something (RARE_DF).
        since = min([r["updated"] for r in shown] + [int(now) - 3 * 86400])
        changes = main_changes(repo, since) if live else []
        for r in shown if changes else ():
            overlaps[r["number"]] = main_overlap(r, pr_files(repo, r["number"]), changes)
    for r in shown:
        print(f"  - #{r['number']} (last moved {age(r['updated'], now)}) {r['title'][:110]}")
        if hit := overlaps.get(r["number"]):
            print(f"      same work? main has since changed {Path(hit[1]).name} in: {hit[0][:100]}")
    if len(stalled) > show:
        print(f"  - ... and {len(stalled) - show} more")
    if old:
        print(f"  ({old} more quiet {STALE_S // 3600}+ h: triage with `stalled_prs.py`, not listed here.)")
    return len(stalled)


def near_least(options: list, count, tag: str | None) -> list:
    """`options` least `count` first, the near-tied head rotated by this session's tag.

    The no-free-item path named one bet to every run ("Fewest live claims: bet #3",
    "Fewest front-door PRs: bet #2"), and parallel runs all took it: 2026-11-28 records
    report four seller-books tax pages open with depop claimed within the minute, three
    bet #6 guides open at once, and einvoice's German pages taken by four open PRs. Bets
    within a quarter of the least count (at least 1) are near enough to tie, so each session
    takes one of up to SPREAD of them, the same one on a re-run; a clear leader still wins.
    """
    ranked = sorted(options, key=count)
    if not ranked:
        return ranked
    least = count(ranked[0])
    tied = [o for o in ranked if count(o) <= least + max(1, least // 4)][:SPREAD]
    return spread(tied, tag, len(tied)) + ranked[len(tied):]


def front_door_pick(ranks: list[int], repo: Path, tag: str | None,
                    days: int = 7) -> tuple[str, list[int], bool, int] | None:
    """(tally line, bets least front-door work first for this session, open PRs counted, the
    least-worked bet's count), or None."""
    doors, oldest = front_door_log(repo, days)
    if oldest is None:
        return None
    titles = open_pr_titles(repo)
    opened = front_door_subjects(titles) if titles is not None else {}
    parts = []
    for rank in ranks:
        slugs = doors.get(rank, [])
        shown = ", ".join(slugs[:4]) + (", ..." if len(slugs) > 4 else "")
        now_open = opened.get(rank, [])
        parts.append(f"#{rank} {len(slugs)}" + (f" ({shown})" if slugs else "")
                     + (f" + {len(now_open)} open ({', '.join(now_open[:4])}"
                        f"{', ...' if len(now_open) > 4 else ''})" if now_open else ""))
    order = near_least(sorted(ranks), lambda r: len(doors.get(r, [])) + len(opened.get(r, [])), tag)
    since = time.strftime("%Y-%m-%d", time.gmtime(time.time() - days * 86400))
    short = (f" (the clone's history starts {oldest}: `git fetch --shallow-since={since} origin main` "
             f"for the full {days} days)") if oldest > since and git(
        str(repo), "rev-parse", "--is-shallow-repository").stdout.strip() == "true" else ""
    tally = (f"  Front-door PRs merged on main since {max(oldest, since)}{short}, by bet: "
             + "; ".join(parts) + "."
             + ("" if titles is not None else " Open PRs unchecked (GitHub search unavailable)."))
    least = len(doors.get(order[0], [])) + len(opened.get(order[0], [])) if order else 0
    return tally, order, titles is not None, least


def bet_venture(app: str, repo: str) -> str | None:
    """The `ventures/<name>` a bet's app lives under in this repository, else None."""
    _, app_dir = app_home(app, repo)
    try:
        parts = app_dir.resolve().relative_to(PUBLIC_ROOT).parts
    except ValueError:
        return None
    return parts[1] if len(parts) > 1 and parts[0] == "ventures" else None


def deploy_fix_prs(rank: int, app: str, venture: str | None, rows: list[dict] | None) -> list[int]:
    """Open PRs whose title names this bet (or its app) and a deploy: the fix already in hand.

    Eight run records on 2026-11-30 (21:16 to 21:27) re-diagnosed cmmc's red deploy that
    DEPLOY RED led with, while PR #20797 was already open fixing it.
    """
    names = {n for n in (app, venture) if n}
    hits = []
    for row in rows or []:
        t = row["title"]
        if not re.search(r"deploy", t, re.I):
            continue
        if re.search(rf"\bbets? #{rank}\b", t) or any(
                re.search(rf"(?<![\w-]){re.escape(n)}(?![\w])", t) for n in names):
            hits.append(row["number"])
    return hits


def deploy_fix_claims(since: str, info: dict[str, tuple[int, str]], merged: dict[str, str] = (),
                      tag: str | None = None) -> list[tuple[str, int]]:
    """[(slug, claimed at)] for other runs' unmerged claims naming a deploy, made since it went red.

    The open-PR check (#20819) cannot see the minutes between a claim and its PR: two records
    on 2026-12-01 (09:35, 09:38 UTC) diagnosed payapps' red deploy while
    claim/payapps/payapps-deploy-red-dup-key already existed; its PR #20995 opened at 09:39.
    Claims older than the red streak are fixes of an earlier failure (payapps-deploy-red-url-stub).
    """
    try:
        start = calendar.timegm(time.strptime(since[:19], "%Y-%m-%dT%H:%M:%S"))
    except ValueError:
        return []
    return sorted(((s, ts) for s, (ts, msg) in info.items()
                   if "deploy" in s.split("-") and ts >= start - 600 and s not in merged
                   and not is_mine(msg, tag)), key=lambda x: x[1])


def red_claim_slug(app: str, since: str) -> str:
    """One shared slug per red streak, so the second run to claim the fix gets exit 4, not a duplicate."""
    stamp = re.sub(r"\D", "", since[:13])  # 2026-12-01T09 -> 2026120109: a later streak gets its own
    return f"{app}-deploy-red-{stamp}" if stamp else f"{app}-deploy-red"


def read_claims(home: str, app: str) -> tuple[dict[str, tuple[int, str]], dict[str, str]]:
    """(claim_info, merged_claims) for one app's claims, ({}, {}) when unreadable."""
    ls = git(home, "ls-remote", "origin", f"refs/heads/{PREFIX}{app}/*")
    if ls.returncode != 0:
        return {}, {}
    try:
        info = claim_info(home, app, parse_claims(ls.stdout, app))
    except ClaimsUnreadable:
        return {}, {}
    return info, (merged_claims(home, info, app=app) if info else {})


def print_red_deploys(bets: list[tuple[int, str, str]], repo: str, red=None,
                      open_rows: list[dict] | None | bool = True, claims=read_claims,
                      tag: str | None = None, now: float | None = None,
                      owner_cause=None) -> list[int]:
    """Lead with any bet whose production deploy on main is red; returns their ranks.

    A red whose newest failure is an owner-only cause (`deploy_health.owner_cause`, e.g. the
    Cloudflare token rejected) is printed as an owner step with no claim slug: on 2026-12-05
    three runs in 25 minutes claimed one such red, read the log and released it.

    payapps-deploy failed on every push for 58 merges (~21 h, 2026-11-27/28) while about 50
    runs built features into it, each sent there by this listing (run record
    2026-11-28-session_01EhTJVPSrg4DgtmftYeTHLg). Best effort (deploy_health.py, ~1 s).
    An open PR that names the bet and a deploy is printed as the fix in hand, so runs land
    or skip it instead of each re-diagnosing (`open_rows`: True searches, None skips); so is
    another run's deploy claim made since the streak began (`claims(home, app)` -> (info,
    merged), None skips). With neither, the line names one claim slug per streak, to claim
    before reading the log: 12 records (2026-11-30..12-01) diagnosed a red deploy that another
    run was already fixing, and a shared slug settles that race at the claim push.
    """
    now = time.time() if now is None else now
    note = ""
    if red is None:
        try:
            import deploy_health
            rows, _ = deploy_health.health()
            red = {v: (wf, n, since) for wf, v, _, n, since in rows if v and n}
            note = deploy_health.shared_cause(rows)
            owner_cause = owner_cause or deploy_health.owner_cause
        except Exception:
            return []
    ranks = []
    for rank, _, app in bets:
        venture = bet_venture(app, repo)
        hit = red.get(venture or "")
        if hit:
            wf, n, since = hit
            ranks.append(rank)
            if open_rows is True:
                open_rows = open_bet_prs(PUBLIC_ROOT)
            fixes = deploy_fix_prs(rank, app, venture, open_rows)
            line = (f"DEPLOY RED: bet #{rank} {app}: {wf} failed {n} run(s) in a row on main since {since}. "
                    f"Nothing merged since then is live, so fixing it comes before any item below")
            held = []
            cause = owner_cause(wf) if owner_cause else None
            if cause:
                print(line + f". Its newest failure says \"{cause}\": only the owner can fix that "
                      "(a new repository Cloudflare token, `portfolio/ledger/asks.yaml` "
                      "paid-app-deploy-settings), so do not claim or re-read it; go on below "
                      "(`deploy_health.py`).")
                continue
            if not fixes and claims is not None:
                info, merged = claims(app_home(app, repo)[0], app)
                held = deploy_fix_claims(since, info, merged, tag)
            if fixes:
                prs = ", ".join(f"#{x}" for x in fixes)
                line += (f". Open PR {prs} names this deploy: read it first; land it if it is ready "
                         f"or stalled, else leave the deploy to it and go on below")
            elif held:
                names = ", ".join(f"{s} ({age(ts, now)})" for s, ts in held[:3])
                line += (f". Another run claimed the fix ({names}) and has no PR yet: leave the deploy "
                         f"to it and go on below, unless the claim is over an hour old")
            else:
                line += (f". Claim it before reading the log, so a parallel run sees it: "
                         f"`roadmap_claim.py {app} --slug {red_claim_slug(app, since)}` "
                         f"(exit 4: another run has it; go on below)")
            print(line + " (`deploy_health.py`; `ci_starvation.py --run <id>` first, "
                  "since a starved run is no failure).")
    if note:  # the site and several bets red at once (2026-12-02): one cause, not N app fixes
        print(note)
    return ranks


def print_gates_down(down=None) -> bool:
    """Lead with the required PR gates failing to start; True when they are (best effort).

    2026-12-02 22:35 to 2026-12-03 04:00+ UTC: every `pull_request_target` run of Risk review
    and Security gate ended `startup_failure`, so no PR could merge, while "Finish first"
    sent each run to re-land a stalled PR (one deploy fix was re-landed four times, PR #21341
    to #21397, none mergeable). With the gates down a re-land cannot merge any more than the
    original, so the caller drops "Finish first" and this line says what still helps.
    """
    if down is None:
        try:
            import deploy_health
            down = deploy_health.gates_down()
        except Exception:
            return False
    if not down:
        return False
    n, since = down
    print(f"GATES DOWN: Risk review and Security gate ended startup_failure on their last {n}+ PR "
          f"run(s), since {since}. Their required checks never report, so no PR can merge until "
          f"the owner fixes it (an Actions setting: main's workflow files did not change). Do not "
          f"re-land, rerun or push again to retry: \"Finish first\" is left out while this lasts. "
          f"Build one item below, open its PR ready, record the run, and leave it to merge after "
          f"the fix (docs/reports/2026-12-03-merge-gates-down.md).")
    return True


def print_edition_drift(bets: list[tuple[int, str, str]], growth: dict | None = None,
                        now: float = 0.0, stale_s: float = 0.0, tag: str | None = None) -> None:
    """Name the bets whose paid edition lacks changes its frozen free edition got.

    Every Next item was gated while the paid einvoice checker lacked three rules and the paid
    takeoff two red-team fixes that the free copies had (2026-11-30, edition_drift.py): porting
    them is free, ungated work on the product a customer pays for. A port another run holds
    a fresh claim on is printed as claimed, not as "Port first": seven friction reports
    (2026-11-27..30) followed the suggestion into a live rival claim.
    """
    growth = growth or {}
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import edition_drift  # noqa: PLC0415
        root = PUBLIC_ROOT  # the free/paid pairs are in this repository, whatever --repo says
        by_slug = {slug: (free, paid) for slug, free, paid in edition_drift.pairs(root)}
        for rank, _, app in bets:
            if app not in by_slug:
                continue
            rep = edition_drift.report(root, app, *by_slug[app])
            ids, files = rep["rule_ids_free_only"], rep["files"]
            info, merged = growth.get(app, ({}, {}))
            rivals = [(sl, ts) for sl, (ts, m) in info.items()
                      if is_port(sl) and sl not in merged and ts and now - ts < stale_s
                      and not is_mine(m, tag)]
            if (ids or files) and rivals:
                sl, ts = rivals[0]
                print(f"Port claimed: bet #{rank} {app}: its paid edition still lacks {len(ids)} rule "
                      f"id(s) and changes to {len(files)} file(s), but {sl} was claimed {age(ts, now)} "
                      f"by another run; pick other work.")
            elif ids or files:
                print(f"Port first: bet #{rank} {app}: its paid edition ({rep['paid']}) lacks {len(ids)} rule "
                      f"id(s) and changes to {len(files)} file(s) from the free edition "
                      f"(`edition_drift.py --slug {app}`); a port is free, ungated work "
                      f"(`roadmap_claim.py {app} --slug {port_slug(rep)}`; one port claim per app "
                      f"at a time, so exit 4 means a rival run is porting it).")
    except Exception as exc:  # a report, never a reason for --bets to fail
        print(f"(edition_drift skipped: {exc})")


def main_drought_line() -> str | None:
    """MAIN FROZEN when nothing has merged for hours (main_drought.py), else None.

    In the 91 h freeze of 2026-12-02..05 this overview still said "re-land this quiet PR",
    and runs re-landed PRs that no gate would let merge (run records, doc_friction).
    """
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    try:
        import main_drought
        return main_drought.check()
    except Exception:  # noqa: BLE001 - advisory only
        return None


def bets_overview(repo: str, bets_md: Path, stale_s: float, tag: str | None, probe: bool = True,
                  tasks_yaml: Path | None = None) -> int:
    """One line per bet: free ungated items and live claims, then the first bet with work free.

    Six run records (2026-11-25..26) took "the top bet" into payapps while it held 20 to 30
    live claims and no free, ungated item, then read bet #2's and #3's ROADMAPs by hand to
    find work. This reads them all in one call, in bets.md's order.
    """
    text = bets_md.read_text(encoding="utf-8") if bets_md.is_file() else ""
    bets = bet_apps(text)
    paths = growth_paths(text)
    growth: dict[str, tuple[dict, dict]] = {}
    done_lists: dict[str, list[str]] = {}
    gaps: dict[str, tuple[int, Path, list]] = {}  # app -> (rank, ROADMAP, its "Not done:" notes)
    if not bets:
        print(f"no ranking rows with an app path in {bets_md}")
        return 2
    remote: dict[str, subprocess.CompletedProcess | None] = {}

    def claims_in(r: str) -> subprocess.CompletedProcess | None:
        if r not in remote:
            remote[r] = (git(r, "ls-remote", "origin", f"refs/heads/{PREFIX}*")
                         if (Path(r) / ".git").exists() else None)
        return remote[r]

    print_unblockers(tasks_yaml or TASKS_YAML, tag)
    now = time.time()
    if probe:
        closed = egress_line()
        if closed:
            print(closed)
        frozen = main_drought_line()
        if frozen:
            print(frozen)
        print_red_deploys(bets, repo, tag=tag)
        if not print_gates_down():
            print_stalled_bet_prs(PUBLIC_ROOT, now, tag=tag)
    start = None
    launch_start = None
    landed: set[str] | None = None
    present: list[tuple[int, int, str]] = []  # (live claims, rank, app) for apps in this clone
    gates: Counter = Counter()  # why the Next items of bets with nothing free wait
    print(f"Bets in bets.md order (claims older than {stale_s / 3600:g} h are stale):")
    for rank, name, app in bets:
        home, app_dir = app_home(app, repo)
        roadmap = app_dir / "ROADMAP.md"
        if not app_dir.is_dir():
            print(f"{rank:>3}. {app}: not in this clone ({name})")
            continue
        ls = claims_in(home)
        if ls is None or ls.returncode != 0:
            err = ls.stderr.strip() if ls is not None else "no clone"
            print(f"{rank:>3}. {app}: claims unreadable in {home} ({err[:120]}) ({name})")
            continue
        where = "" if home == repo else f", claims in {home}"
        claims = parse_claims(ls.stdout, app)
        try:
            info = claim_info(home, app, claims)
        except ClaimsUnreadable as e:
            print(f"{rank:>3}. {app}: claims unreadable, so nothing here says what is free: {e} ({name})")
            continue
        claims = unreleased(claims, info)
        merged = merged_claims(home, info, app=app)
        live = sum(1 for s, (ts, _) in info.items() if s not in merged and ts and now - ts < stale_s)
        present.append((live, rank, app))
        if not roadmap.is_file():
            print(f"{rank:>3}. {app}: no ROADMAP.md, {live} live claim(s); claim with --slug ({name}{where})")
            growth[app] = (info, merged)
            continue
        roadmap_text = roadmap.read_text(encoding="utf-8")
        done_lists[app] = roadmap_done(roadmap_text)
        held = [s for s, (ts, _) in info.items() if s in merged or (ts and now - ts < stale_s)]
        fresh = [(GEN.sub(r"\g<base>", s), (CLAIM_NOTE.match(m) or [None, ""])[1]) for s, (ts, m) in info.items()
                 if s not in merged and ts and now - ts < stale_s and not is_mine(m, tag)]
        gaps[app] = (rank, roadmap, not_done_notes(roadmap_text, held, fresh))
        items = next_items(roadmap_text)
        reach = probe_hosts(h for _, t in items for h in hosts_in(t)) if probe else None
        rows, open_now = item_marks(app, items, claims, info, merged, now, stale_s, tag, reach)
        why, tally = ("", Counter()) if open_now else why_none(rows)
        gates += tally
        free = ", ".join(f"#{n}" for n in open_now) or "none" + why
        print(f"{rank:>3}. {app}: {len(items)} Next, free and not gated: {free}; "
              f"{live} live claim(s) ({name}{where})")
        if landed is None:
            landed = landed_slugs(home)
        launch = launch_marks(drop_landed(launch_items(roadmap_text), landed),
                              info, merged, now, stale_s, reach)
        for slug, ltext, mark in launch:
            # Each item's own claim slug, printed for every item, not only the "Start here" one:
            # two runs that claim one item under slugs of their own never collide on a branch
            # (claim/payapps/retainage-moved-in and .../launch-open-quality-audit-2026-11, nine
            # seconds apart on 2026-11-30, built PRs #20573 and #20572 twice over).
            claim = "" if mark.startswith("claimed") else f" (claim: --slug launch-{slug})"
            print(f"       launch list [{mark}] {ltext[:110]}{'...' if len(ltext) > 110 else ''}"
                  f"{claim}")
        free_launch = [(slug, t) for slug, t, mark in launch if mark == "free"]
        if free_launch and launch_start is None:
            launch_start = (rank, app, free_launch)
        if open_now and start is None:
            start = (rank, app, open_now)
        growth[app] = (info, merged)
    print_edition_drift(bets, growth, now, stale_s, tag)
    if launch_start and (start is None or launch_start[0] <= start[0]):
        # The launch list comes before Next: it is what stands between the bet and revenue.
        rank, app, free_launch = launch_start
        slug, ltext = spread(free_launch, tag)[0]
        print(f"Start here: bet #{rank} {app}, its launch list (\"Must do before a public launch\" in "
              f"its ROADMAP): {ltext[:140]}{'...' if len(ltext) > 140 else ''} "
              f"(`roadmap_claim.py {app} --slug launch-{slug} --note ...`; check `slug_dupe.py` first, "
              f"since launch work is often in an open PR).")
        if start:
            print(f"  Or a free Next item: bet #{start[0]} {start[1]}, item #{start[2][0]}.")
    elif start:
        rank, app, nums = start
        order = spread(nums, tag)
        alt = f"; if it is taken, #{', #'.join(map(str, order[1:SPREAD]))}" if len(order) > 1 else ""
        print(f"Start here: bet #{rank} {app}, item #{order[0]} "
              f"(`roadmap_claim.py {app}` for the list, then `--claim {order[0]}`{alt}). "
              f"The pick rotates per session among the first {SPREAD} free items, so parallel runs spread out.")
    elif present:
        # Three runs opened new payapps items within 15 minutes (2026-11-26) while other bets
        # sat with no live claims: send the next run to a least-crowded bet, with its wedge.
        live, rank, app = near_least(present, lambda p: p[0], tag)[0]
        wedge = bet_wedges(text).get(rank)
        total = sum(gates.values())
        demand = bool(total) and gates["waits on demand"] * 2 > total
        demand_note = (f"{gates['waits on demand']} of {total} Next items wait on demand, so a bet's "
                       f"work now is demand itself: its front-door and search pages, marketing site, "
                       f"sign-up and onboarding, not features nobody has asked for")
        # The runs that read "nothing free" as "invent a feature" built for customers who do not
        # exist yet; the ones that took the bet's demand side shipped and merged (2026-11-27
        # records). Two "start here" signals (fewest claims, fewest front doors) then pointed at
        # different bets (2026-11-28 friction), so the front door leads and the product item is
        # the "or".
        # A bet still built in private-monorepo lands its front-door PRs there, which this
        # repository's log cannot see: counted here it read "0 front-door PRs" and looked least
        # worked (friction 2026-12-01 00:43, bet #7 grants after private-monorepo PR #492).
        public = sorted(r for _, r, a in present if bet_venture(a, repo))
        elsewhere = sorted((r, a) for _, r, a in present if not bet_venture(a, repo))
        pick = front_door_pick(public, PUBLIC_ROOT, tag) if demand and public else None
        new_item = (f"`roadmap_claim.py {app} --slug <short-name> --note ...` "
                    f"(check its ROADMAP's Done list first)")
        crowded = bool(pick) and pick[3] >= CROWDED
        if crowded:
            # Every bet's front door crowded (31 to 38 PRs each in four days, 2026-12-04) while this
            # line still led with "Fewest front-door PRs: bet #N, a page ... is a good pick": 15
            # sessions on 2026-12-01..02 each spent 10 to 15 minutes probing slug_dupe and claim
            # branches for an unclaimed page before taking a "Not done" gap or a growth topic
            # instead (friction_rank.py, platform/ci/roadmap_claim.py cluster). The crowded note
            # sat three lines down, after the tally; now the product gap leads and the page is the "or".
            tally, order, with_open, least = pick
            print(f"Start here: no bet has a free, ungated item, and {demand_note}; but every bet's front "
                  f"door is crowded (the least worked, bet #{order[0]}, has {least} front-door PRs "
                  f"{'merged and open ' if with_open else ''}in the window, and parallel runs take the "
                  f"obvious pages within minutes). So start with a product gap: a \"Not done\" note "
                  f"below, or the least-worked growth topic at the end.")
            print_not_done(gaps, tag, lead=True)
            print(f"  Or a new product item: fewest live claims: bet #{rank} {app} ({live}). "
                  f"Open one from its wedge with {new_item}.")
            print(f"  Or a front-door page, only for a search no page covers yet (bets.md **Distribution:**; "
                  f"`slug_dupe.py <slug>` first): fewest on bet #{order[0]}. Which doors draw anyone: "
                  f"`node platform/counter/bet-traffic.mjs`.")
            print(tally)
            if elsewhere:
                print("  Not counted (built outside this repository; search that repository's PRs): "
                      + "; ".join(f"#{r} {a}" for r, a in elsewhere) + ".")
        elif pick:
            tally, order, with_open, least = pick
            rest = ", ".join(f"#{r}" for r in order[1:SPREAD])
            print(f"Start here: no bet has a free, ungated item, and {demand_note}. Fewest front-door "
                  f"PRs{' (merged and open)' if with_open else ''}: bet #{order[0]}. A page for a "
                  f"search its buyers make (bets.md **Distribution:**) is a good pick there"
                  + (f" (next least worked: {rest})" if rest else "")
                  + ". Check `slug_dupe.py <slug>` first; parallel runs take the same pages.")
            print(tally)
            # 80 Seller Books guides and the PayApps site showed no Web Analytics views in 15 days
            # while runs kept adding pages (explore run, 2026-12-01, bet-traffic): which doors draw
            # anyone is measured, so point at it before the next page is picked by guess.
            print("  Which doors draw anyone: `node platform/counter/bet-traffic.mjs` (page views per "
                  "bet's free tools, marketing pages and app, and the site's search referrals).")
            if elsewhere:
                print("  Not counted (built outside this repository; search that repository's PRs): "
                      + "; ".join(f"#{r} {a}" for r, a in elsewhere) + ".")
            print(f"  Or a new product item: fewest live claims: bet #{rank} {app} ({live}). "
                  f"Open one from its wedge with {new_item}.")
            print_not_done(gaps, tag)
        else:
            print(f"Start here: no bet has a free, ungated item. Fewest live claims: bet #{rank} {app} "
                  f"({live}). Open a new item from its wedge with {new_item}."
                  + (f" {demand_note}; check `slug_dupe.py <slug>` first." if demand else ""))
            if demand:
                print_not_done(gaps, tag)
        print(f"  Wedge (bets.md): {wedge}" if wedge else
              f"  (bets.md has no **Wedge:** line for bet #{rank}: read its evidence section)")
        growth_topics(rank, app, paths.get(rank, []), growth.get(app), now, stale_s, tag,
                      done_lists.get(app), source_stems(app_home(app, repo)[1]))
    else:
        print("Start here: no ranked bet's app is in this clone.")
    return 0


BARE_CLAIM = object()  # `--claim` given with no value


def _claim_arg(value: str) -> int | str:
    """An item number, or a slug (kept as text, turned into a --slug claim by main)."""
    v = value.strip().lstrip("#")
    return int(v) if v.isdigit() else v


def main(argv: list[str] | None = None) -> int:
    try:
        return _main(argv)
    except ClaimsUnreadable as e:
        print(f"CLAIMS UNREADABLE: {e}. Nothing was claimed.")
        return 2


def _main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("app", nargs="?", help="app directory under apps/, e.g. payapps")
    ap.add_argument("--repo", default=DEFAULT_REPO)
    ap.add_argument("--claim", type=_claim_arg, metavar="N", nargs="?", const=BARE_CLAIM,
                    help="claim Next item N (as listed); a slug (--claim my-new-part) is a slug-only claim, "
                         "the same as --slug alone; bare --claim with --slug X claims X")
    ap.add_argument("--slug", help="claim under this slug instead (one part of an item, or an "
                                   "app whose ROADMAP has no Next list); works without --claim")
    ap.add_argument("--note", default="", help="what exactly this run builds")
    ap.add_argument("--distinct", action="store_true",
                    help="claim although a fresh claim's slug reads as the same work (NEAR)")
    ap.add_argument("--release", metavar="SLUG", help="release your own claim on SLUG (a tombstone commit; the proxy drops branch deletes)")
    ap.add_argument("--stale-hours", type=float, default=6.0)
    ap.add_argument("--all", action="store_true",
                    help="list merged and stale claims one per line, with their notes")
    ap.add_argument("--bets", action="store_true",
                    help="list every ranked bet's app with its free, ungated items and live claims")
    ap.add_argument("--no-probe", action="store_true",
                    help="do not probe the hosts items name (offline, or to save the few seconds)")
    ap.add_argument("--bets-md", type=Path, default=BETS_MD, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    if a.claim is BARE_CLAIM:
        # `--slug X --claim` (no N) died on argparse's "expected one argument" (2026-12-04..06,
        # two sessions in friction_rank): it reads as "claim slug X", so that is what it does.
        if not a.slug:
            ap.error("--claim needs an item number N from the Next list, or claim new work "
                     "with --slug <short-name> (no --claim)")
        a.claim = None
    if isinstance(a.claim, str):
        # --claim <slug> was the most reported friction of 2026-11-26..27 (8 sessions in
        # friction_rank): argparse's "invalid int value" did not say a slug-only claim is
        # --slug alone. A slug given to --claim now means exactly that.
        if a.slug and slugify(a.slug) != slugify(a.claim):
            ap.error(f"--claim {a.claim!r} is a slug and --slug {a.slug!r} is another: pass one "
                     f"(--claim N --slug X claims part X of Next item N)")
        print(f"--claim {a.claim!r} is not an item number: claiming it as a new slug "
              f"(the same as --slug {a.claim}).")
        a.slug, a.claim = a.claim, None
    if not a.bets and not a.app:
        # CLAUDE.md's "--slug <slug> (anything else)" read as needing no app (2026-11-29, two runs).
        ap.error("name an app, or pass --bets" + (
            f"; for work outside any app, name your track: `roadmap_claim.py process --slug {a.slug}`"
            if a.slug else ""))

    if a.bets:
        if not (Path(a.repo) / ".git").exists():
            print(f"no git clone at {a.repo}: listing only the bets whose app is in this repository "
                  f"(clone private-monorepo for the rest, .github/prompts/cloud-session.md)")
        return bets_overview(a.repo, a.bets_md, a.stale_hours * 3600, run_tag(), not a.no_probe)
    home, app_dir = app_home(a.app, a.repo)
    if home != a.repo:
        print(f"{a.app} lives in this repository ({app_dir.relative_to(home)}): reading and claiming here.")
        a.repo = home
    if not (Path(a.repo) / ".git").exists():
        print(f"no git clone at {a.repo}: clone private-monorepo first (.github/prompts/cloud-session.md)")
        return 2
    roadmap = app_dir / "ROADMAP.md"
    # An app with no ROADMAP.md (seller-books, grants, cmmc on 2026-11-25..26) still takes
    # --slug claims; three runs pushed claim branches by hand because this used to exit 2.
    items = next_items(roadmap.read_text(encoding="utf-8")) if roadmap.is_file() else []
    if not roadmap.is_file() and a.claim is not None:
        print(f"no {roadmap}, so no numbered items: claim with --slug <short-name> --note ...")
        return 2
    tag = run_tag()
    ls = git(a.repo, "ls-remote", "origin", f"refs/heads/{PREFIX}{a.app}/*")
    if ls.returncode != 0:
        print(f"git ls-remote failed: {ls.stderr.strip()}")
        return 2
    claims = parse_claims(ls.stdout, a.app)
    now = time.time()
    stale_s = a.stale_hours * 3600

    if a.release:
        if a.release not in unreleased(claims, claim_info(a.repo, a.app, claims)):
            print(f"no claim on {a.release}")
            return 2
        gen, sha = claims[a.release]
        r = release_ref(a.repo, ref_name(a.app, a.release, gen), sha)
        print("released" if r.returncode == 0 else f"release failed: {r.stderr.strip()}")
        return 0 if r.returncode == 0 else 2

    info = claim_info(a.repo, a.app, claims)
    gens, claims = claims, unreleased(claims, info)  # gens keeps released slugs' generations
    merged = merged_claims(a.repo, info, app=a.app)

    if a.claim == 0 and a.slug:
        # Three runs on 2026-11-26 wrote `--claim 0 --slug X` for a new item; it means --slug alone.
        a.claim = None
    if a.claim is not None or a.slug:
        by_num = dict(items)
        if a.claim is not None and a.claim not in by_num:
            print(f"item {a.claim} is not in this Next list ({sorted(by_num)}); "
                  f"for work not on the list, pass --slug <name> without --claim")
            return 2
        twins = [t for n, t in items if n == a.claim]
        if len(twins) > 1 and not a.slug:
            # jobshop-quote's Next numbered two items 15 (2026-11-27); dict(items) kept the
            # second, so `--claim 15` silently claimed whichever came last.
            print(f"item {a.claim} is numbered twice in this Next list; pass the one you mean "
                  f"with --slug:")
            for t in twins:
                print(f"  --claim {a.claim} --slug {slugify(t)}")
            return 2
        title = (next((t for t in twins if slugify(t) == slugify(a.slug)), None) if a.slug and twins
                 else None) or by_num.get(a.claim, a.slug or "")[:120]
        title = title[:120]
        slug = slugify(a.slug) if a.slug else slugify(title)
        gen = gens[slug][0] + 1 if slug in gens else 1
        if slug in claims:
            ts, msg = info.get(slug, (0, ""))
            if slug in merged:
                print(f"DONE: {slug} already merged ({merged[slug][:100]}). Pick another item, "
                      f"or claim a new part with --slug.")
                return 4
            if is_mine(msg, tag):
                print(f"YOURS: {slug} was claimed by this session {age(ts, now)}; nothing to do.")
                return 0
            if ts and now - ts < stale_s:
                print(f"TAKEN: {slug} claimed {age(ts, now)}: {RUN.sub('', msg).rstrip()}\nPick another item.")
                return 4
        near = [] if a.distinct else near_claims(slug, info, now, stale_s, merged, tag, a.note or "")
        if near:
            print(f"NEAR: {slug} reads as the same work as a fresh claim; not claimed:")
            for s, (ts, m) in near:
                print(f"  - {s} ({age(ts, now)}): {RUN.sub('', m)[:140].rstrip()}")
            print("Pick another item, or re-run with --distinct if the note shows different work.")
            return 4
        msg = f"claim {a.app} #{a.claim or '-'} {slug}" + (f" [{a.note}]" if a.note else "") + f": {title}"
        if tag:
            msg += f" {{run {tag}}}"
        ref = ref_name(a.app, slug, gen)
        if not push_claim(a.repo, ref, msg):
            return lost_or_failed(a.repo, a.app, slug, ref, tag, now)
        print(f"CLAIMED {ref.removeprefix('refs/heads/')}. Name the slug in your PR title; "
              f"`--release {slug}` if you drop it.")
        hit = gate_match(by_num.get(a.claim, "")) if a.claim is not None else None
        if hit:
            print(f"NOTE: item {a.claim}'s text reads as gated ({hit[0]}: \"{hit[1]}\"); build it "
                  f"only if your part is not the gated one or the condition now holds, else `--release {slug}` and pick another.")
        # Re-read the claims now that ours is on origin: the lists above were read before the
        # push, so a rival pushed in the same seconds was invisible to both runs (2026-11-26:
        # payapps #12 submittals-part-3-spec-register and -register-import, 1 s apart; both
        # built the same import and one PR was reworked).
        fresh = refresh(a.repo, a.app)
        if fresh is not None:
            claims, info = fresh
            claims = unreleased(claims, info)
            merged = merged_claims(a.repo, info, app=a.app)
            mine_ts = info.get(slug, (int(now), ""))[0]
            mine_sha = claims.get(slug, (0, ""))[1]
            first = [] if a.distinct else [
                (s, v) for s, v in near_claims(slug, info, now, stale_s, merged, tag, a.note or "")
                if (v[0], claims[s][1]) < (mine_ts, mine_sha)]
            if first:
                print(f"NEAR (after the push): a rival claimed the same work first; not keeping {slug}:")
                for s, (ts, m) in first:
                    print(f"  - {s} ({age(ts, now)}): {RUN.sub('', m)[:140].rstrip()}")
                r = release_ref(a.repo, ref, mine_sha)
                print("Released your claim. Pick another item, or re-run with --distinct if the note "
                      "shows different work." if r.returncode == 0 else
                      f"Release failed ({r.stderr.strip()[:160]}): run `--release {slug}`, then pick another item.")
                return 4
        # Different part slugs of one item never collide on the branch name, so two runs can
        # claim the same work under two names (2026-11-25: inbound-rfq-email-notify and
        # inbound-rfq-email-part-2-notify, minutes apart; the second was built and discarded).
        siblings = sibling_claims(a.app, a.claim, slug, info, now, stale_s, merged)
        if siblings:
            print(f"ALSO CLAIMED on item {a.claim} (fresh, other slugs). If one covers what you "
                  f"are building, `--release {slug}` and pick another:")
            for s, (ts, m) in siblings:
                print(f"  - {s} ({age(ts, now)}): {RUN.sub('', m)[:140].rstrip()}")
        rivals = track_rivals(slug, info, now, stale_s, merged, tag) if a.app in track_names() else []
        if rivals:
            print(f"ALSO LIVE on {a.app} (other runs, fresh). A slug can hide the same fix: read "
                  f"any whose PR or note might touch your files; if one covers it, `--release {slug}`:")
            for s, (ts, m) in rivals[:8]:
                print(f"  - {s} ({age(ts, now)}): {RUN.sub('', m)[:140].rstrip()}")
        return 0

    head = "ROADMAP Next" if roadmap.is_file() else "has no ROADMAP.md"
    print(f"{a.app} {head} ({len(items)} items; claims older than {a.stale_hours:g} h are stale):")
    seen = set()
    if not items:
        print("  (no `## Next` list: claim what you build with --slug <short-name> --note ...)")
    reach = None if a.no_probe else probe_hosts(h for _, t in items for h in hosts_in(t))
    closed = None if a.no_probe else egress_line()
    if closed:
        print(closed)
    rows, open_now = item_marks(a.app, items, claims, info, merged, now, stale_s, tag, reach)
    for i, slug, text, mark, parts in rows:
        if slug in claims:
            seen.add(slug)
        print(f"{i:>3}. [{mark}] {slug}: {text[:90]}")
        line = host_line(text, reach)
        if line:
            print(f"       {line}")
        gates = ask_gates(text, reach)
        free_asks = [ask for ask, hit in gates if hit is None]
        if mark.startswith("free") and len(gates) > 1:
            # The item's heading is history; say which ask is the open one (or that none is).
            print(f"       open ask: {free_asks[0][:140]}" if free_asks else
                  f"       all {len(gates)} open asks wait ({', '.join(sorted({h[0] for _, h in gates}))})")
        for s, (ts, m) in parts:
            seen.add(s)
            mine = " (yours)" if is_mine(m, tag) else ""
            print(f"       part {s}{mine} ({age(ts, now)}): {RUN.sub('', m)[:140].rstrip()}")
    if items:
        # The one line twenty runs asked for: is there anything here to build right now?
        print(f"Free and not gated: {', '.join(f'#{n}' for n in open_now)}" if open_now else
              "Free and not gated: none. Take the next bet (`--bets` names the least-crowded one "
              "and its untouched growth topics), or open a new item from the bet's **Growth path:** "
              "line in portfolio/monetization/bets.md with --slug <short-name> --note ...")
    others = sorted(set(claims) - seen)
    # Merged and stale claims are history, one line each kind: payapps listed ~40 of them before
    # anything live, and two runs (2026-11-26) grep -v'd them away. --all lists them in full.
    done = [s for s in others if s in merged]
    stale = [s for s in others if s not in merged and info.get(s, (0, ""))[0]
             and now - info[s][0] >= stale_s]
    live = [s for s in others if s not in done and s not in stale]
    if live or (a.all and others):
        print("Other claims on this app (parts of items, or items already done):")
        for slug in (others if a.all else live):
            ts, msg = info.get(slug, (0, ""))
            kind = "MERGED " if slug in done else ("STALE " if slug in stale else "")
            mine = " (yours)" if is_mine(msg, tag) else ""
            print(f"  - {kind}{slug}{mine} ({age(ts, now)}): {RUN.sub('', msg)[:110].rstrip()}")
    if not a.all:
        for label, group in (("Merged", done), ("Stale", stale)):
            if group:
                print(f"{label} claims ({len(group)}; --all for notes): {', '.join(group)}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except BrokenPipeError:  # `| head`
        sys.exit(0)
