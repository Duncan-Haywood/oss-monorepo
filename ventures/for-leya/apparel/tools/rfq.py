#!/usr/bin/env python3
"""Request-for-quote (RFQ) toolkit: from a client order to maker quotes and back.

  rfq.py packet <order.json> [--out DIR]
      Build out/rfq/<client>/ for one custom order:
        maker/order-sheet.html        what to make, line by line (no prices)
        maker/techpacks/NNN-<id>.html  one tech pack per line, client options and
                                       measurements applied, our costing page removed
        maker/rfq-email.md             the RFQ email draft, listing the quote we
                                       need per line
        internal/estimate.json         our planning estimate per line (keep in-house)
        quotes-template.json           fill in from the maker's reply, then run `quotes`

  rfq.py quotes <quotes.json> [--dry-run] [--quotes-dir DIR]
      Merge a maker's quotes into apparel/quotes/<piece>.json and print the
      quoted (actual) unit cost against our estimate for every line.

Input orders: the wardrobe.py shape (apparel/examples/sample-order.json) or a
store order file (schemaVersion 1, from store/lib/order.mjs); for a store
order only the apparel lines are used. The maker sees the order reference, not
the client's name. Estimates come from wardrobe.py's cost(); they stay planning
estimates until a maker quotes in writing.

A quotes file marked "_example": true (apparel/examples/sample-quotes.example.json)
is never written into apparel/quotes/: it only prints the comparison.
"""
import argparse, hashlib, json, os, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wardrobe as W  # noqa: E402  (cost, price, apply_options, render_piece, load, ENV)

ROOT = W.ROOT
OUT_RFQ = W.OUT / "rfq"
QUOTES = Path(os.environ.get("PW_QUOTES_DIR") or (ROOT / "quotes"))
CURRENCY = "USD"  # environments.json and every piece spec are in USD
FABRIC_SOURCING = ("maker", "us", "client")
E = W.E


class RFQError(Exception):
    pass


# ---------- order input ----------
def slugify(s):
    return "".join(ch if ch.isalnum() else "-" for ch in str(s or "client").lower()).strip("-") or "client"


def _measure_labels():
    try:
        items = json.loads((ROOT / "measurements.json").read_text()).get("items", [])
    except (OSError, ValueError):
        return {}
    return {it["id"]: it["label"] for it in items if it.get("id") and it.get("label")}


def normalize_order(o):
    """Return the wardrobe.py order shape plus 'ref' (the reference the maker sees)."""
    if not isinstance(o, dict):
        raise RFQError("order file must be a JSON object")
    if o.get("schemaVersion") == 1 and "number" in o:  # store order (store/lib/order.mjs)
        labels = _measure_labels()
        c = o.get("client") or {}
        conv = 2.54 if c.get("unit") == "in" else 1
        ms = {}
        for k, v in (c.get("measurements") or {}).items():
            v = v.get("value") if isinstance(v, dict) else v
            try:
                v = float(v)
            except (TypeError, ValueError):
                continue
            if v > 0:
                ms[labels.get(k, k)] = round(v * conv, 1)
        route = o.get("route") or W.DEFAULT_ROUTE
        lines = []
        for ln in o.get("lines") or []:
            if not isinstance(ln, dict) or ln.get("kind") != "apparel":
                continue
            out = {"piece": ln.get("id"), "qty": ln.get("qty") or 1}
            if ln.get("colour"):
                out["colour"] = ln["colour"]
            if ln.get("options"):
                out["options"] = dict(ln["options"])
            if ln.get("route") and ln["route"] != route:
                out["route"] = ln["route"]
            lines.append(out)
        client = {"name": c.get("name") or "Client"}
        if c.get("size"):
            client["size"] = c["size"]
        if ms:
            client["measurements"] = ms
        norm = {"client": client, "route": route, "markup": o.get("markup"), "lines": lines, "ref": o["number"]}
    else:
        norm = dict(o)
        norm.setdefault("client", {"name": "Client"})
    if not norm.get("lines"):
        raise RFQError("order has no apparel lines")
    if norm.get("markup") is None:
        norm["markup"] = W.ENV["markup"]["default"]
    if not norm.get("ref"):
        digest = hashlib.sha256(json.dumps(norm, sort_keys=True).encode()).hexdigest()[:8]
        norm["ref"] = f"RFQ-{digest.upper()}"
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", str(norm["ref"])):
        raise RFQError(f"order reference {norm['ref']!r} must be letters, digits, '-', '_' or '.'")
    return norm


def resolve_lines(order, pieces):
    """Check each line and attach the piece, route, qty and chosen options."""
    out = []
    for n, ln in enumerate(order["lines"], 1):
        pid = ln.get("piece")
        if pid not in pieces:
            raise RFQError(f"line {n}: unknown piece {pid!r}")
        p = pieces[pid]
        route = ln.get("route", order.get("route", W.DEFAULT_ROUTE))
        if route not in W.ENV["environments"]:
            raise RFQError(f"line {n}: unknown route {route!r}")
        qty = ln.get("qty", 1)
        if not isinstance(qty, int) or qty < 1:
            raise RFQError(f"line {n}: qty must be a whole number >= 1")
        try:
            chosen, _, (d_mat, _, _) = W.apply_options(p, ln.get("options"))
        except SystemExit as ex:  # wardrobe.py raises SystemExit on an unknown choice
            raise RFQError(f"line {n}: {ex}") from None
        out.append({"line": n, "piece": p, "route": route, "qty": qty, "colour": ln.get("colour", ""),
                    "options": ln.get("options") or {}, "chosen": chosen, "shell_delta": d_mat})
    return out


# ---------- packet ----------
def strip_costing(page_html):
    """Drop the costing page (our estimates, markup and prices) from a tech pack.

    Makers quote blind: our numbers would anchor their price, and the markup is ours.
    Route notes, MOQ notes and open questions are kept in a replacement page.
    """
    head, sep, rest = page_html.partition("<body>")
    body = rest.rsplit("</body>", 1)[0]
    parts = body.split("<section class='page'>")
    kept = [s for s in parts[1:] if "Production routes &amp; costing" not in s]
    if not sep or len(kept) == len(parts) - 1:
        raise RFQError("tech pack layout changed: costing page not found (update rfq.strip_costing)")
    return head + sep + "".join("<section class='page'>" + s for s in kept), kept


def route_page(p, ln):
    pn = p["environments"].get(ln["route"], {})
    e = W.ENV["environments"][ln["route"]]
    moq = f"<p>Expected MOQ for this route: {pn['moq'][0]}–{pn['moq'][1]} units. Please confirm yours.</p>" if pn.get("moq") else ""
    qs = "".join(f"<li>{E(q)}</li>" for q in p.get("open_questions", []))
    return (f"<section class='page'>{W.header(p, 'Production route')}"
            f"<h2>{E(e['label'])}</h2><p>{E(e['who'])}</p><p>{E(pn.get('notes', ''))}</p>{moq}"
            f"<h2>Setup we expect this to cover</h2><p>{E(e['setup_covers'])}</p>"
            f"<h2>Provenance</h2><p>Source: {E(p['inspiration']['source'])}. {E(p['inspiration']['ip_notes'])}</p>"
            + (f"<h2>Open questions</h2><ul>{qs}</ul>" if qs else "")
            + "<footer class='f'>Please quote against this tech pack. Measurements in cm.</footer></section>")


def techpack_for_maker(ln, client):
    p = ln["piece"]
    full = W.render_piece(p, ln["options"] or None, client, ln["qty"], ln["route"], ln["colour"] or None)
    stripped, _ = strip_costing(full)
    return stripped + route_page(p, ln) + "</body></html>"


def opt_text(ln):
    return "; ".join(f"{o['label']}: {c['label']}" for o, c in ln["chosen"]
                     if c["id"] != o["default"] or o["id"] in ln["options"])


def materials_text(ln):
    p = ln["piece"]
    out = []
    for k, m in enumerate(p["materials"]):
        cons = max(m["consumption"] + (ln["shell_delta"] if k == 0 else 0), 0)
        out.append(f"{m['role']}: {m['name']} ({m['composition']}), about {cons:g} {m['unit']} per unit")
    return out


def email_md(order, lines):
    ref = order["ref"]
    units = sum(l["qty"] for l in lines)
    routes = sorted({W.ENV["environments"][l["route"]]["label"] for l in lines})
    md = [f"<!-- DRAFT RFQ email for order {ref}. Fill the [placeholders] and check every line before sending. -->",
          "", f"**To:** [maker contact: placeholder]",
          f"**Subject:** Request for quote: {ref}, {len(lines)} made-to-measure line{'s' if len(lines) != 1 else ''} ({units} unit{'s' if units != 1 else ''})",
          "", "Hello [maker name],", "",
          f"We would like a written quote for the custom order below (reference **{ref}**). "
          f"Each piece is made to one client's measurements. Route{'s' if len(routes) > 1 else ''}: {', '.join(routes)}. "
          "The attached tech packs hold the flats, bill of materials, construction, quality checks, "
          "finished measurements with the client's options applied, and the client's body measurements.", "",
          "The client's measurements are personal data: please use them only for this order and do not share them.", "",
          "## What we need quoted, per line", "",
          "For every line, please give:", "",
          "1. **Unit price** (USD, per finished unit at the quantity shown, cut, make and trim; say what it includes).",
          "2. **Setup**: pattern drafting or adjustment, toile, fittings; one-off fee per style, and how many fittings it covers.",
          "3. **Lead time** in weeks, from approved toile (or fabric received) to finished goods.",
          "4. **MOQ** for this style and route, if any.",
          "5. **Fabric sourcing**: will you source the fabric (price per metre, minimum cut, fabric lead time, swatches), "
          "or should we supply it? Is fabric included in the unit price?", "",
          "## Lines", ""]
    for l in lines:
        p = l["piece"]
        md += [f"### Line {l['line']}: {p['id']} {p['name']}", "",
               f"- Quantity: {l['qty']}" + (f"; colour: {l['colour']}" if l["colour"] else ""),
               f"- Route: {W.ENV['environments'][l['route']]['label']}",
               f"- Options: {opt_text(l) or 'base style'}",
               *[f"- {t}" for t in materials_text(l)],
               f"- Tech pack: `techpacks/{l['line']:03d}-{p['id']}.html`"]
        moq = p["environments"].get(l["route"], {}).get("moq")
        if moq and moq[0] > l["qty"]:
            md.append(f"- Note: we expect an MOQ for this route; please say whether {l['qty']} unit(s) is possible and at what price.")
        md += ["", "| Unit price (USD) | Setup (USD) | Lead time (weeks) | MOQ | Fabric: who sources / USD per m / included? |",
               "|---|---|---|---|---|", "|  |  |  |  |  |", ""]
    md += ["## Also helpful", "",
           "- Payment terms and deposit; how alterations after the fitting are charged.",
           "- Shipping from you to us (not in the unit price unless you say so).",
           "- Photos of comparable work, especially for bias-cut or tailored pieces.", "",
           "Thank you,", "[your name]", "Petal & Wing", "",
           "<!-- Internal: the estimate for this order is in internal/estimate.json. Do not send it. -->", ""]
    return "\n".join(md)


def order_sheet_html(order, lines):
    rows = "".join(
        f"<tr><td>{l['line']}</td><td>{E(l['piece']['id'])}</td><td>{E(l['piece']['name'])}</td><td>{E(l['colour'])}</td>"
        f"<td class=n>{l['qty']}</td><td>{E(W.ENV['environments'][l['route']]['label'])}</td><td>{E(opt_text(l) or 'base style')}</td>"
        f"<td><a href='techpacks/{l['line']:03d}-{E(l['piece']['id'])}.html'>tech pack</a></td></tr>" for l in lines)
    units = sum(l["qty"] for l in lines)
    return (f"<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            f"<title>RFQ {E(order['ref'])}</title><style>{W.CSS}</style></head><body><section class='page'>"
            f"<header class='tp'><div><h1>Request for quote: {E(order['ref'])}</h1><div>{len(lines)} lines · {units} units · made to measure</div></div>"
            f"<div class='meta'>Prices: to be quoted by the maker</div></header>"
            f"<table><tr><th>#</th><th>ID</th><th>Piece</th><th>Colour</th><th class=n>Qty</th><th>Route</th><th>Options</th><th></th></tr>{rows}</table>"
            f"<p class=note>Measurements in cm. The client's body measurements are in each tech pack; use them only for this order.</p>"
            f"</section></body></html>")


def estimate(order, lines):
    markup = order["markup"]
    out, tot = [], [0.0, 0.0]
    for l in lines:
        c = W.cost(l["piece"], l["route"], qty=l["qty"], selected=l["options"] or None)
        pr = W.price(c, markup)
        e = W.ENV["environments"][l["route"]]
        out.append({"line": l["line"], "piece": l["piece"]["id"], "route": l["route"], "qty": l["qty"],
                    "options": l["options"], "colour": l["colour"],
                    "est_unit_cost": [round(c["low"]["unit_cost"], 2), round(c["high"]["unit_cost"], 2)],
                    "est_setup_share": [round(c["low"]["setup_share"], 2), round(c["high"]["setup_share"], 2)],
                    "est_unit_price": [round(pr[0], 2), round(pr[1], 2)],
                    "est_lead_time_weeks": e["lead_time_weeks"]})
        tot[0] += c["low"]["unit_cost"] * l["qty"]
        tot[1] += c["high"]["unit_cost"] * l["qty"]
    return {"ref": order["ref"], "estimate": True, "currency": CURRENCY, "markup": markup,
            "note": "Planning estimates from environments.json; not a quote.",
            "lines": out, "total_cost": [round(tot[0], 2), round(tot[1], 2)]}


def quotes_template(order, lines):
    return {"rfq": order["ref"], "currency": CURRENCY,
            "maker": {"ref": "[maker ref, e.g. maker-a]", "name": "[maker name as on their quote]"},
            "received": "[YYYY-MM-DD]", "valid_until": None,
            "lines": [{"line": l["line"], "piece": l["piece"]["id"], "route": l["route"], "qty": l["qty"], "options": l["options"],
                       "unit_price": None, "setup": None, "lead_time_weeks": None, "moq": None,
                       "fabric": {"sourced_by": "maker", "included_in_unit_price": True, "cost_per_unit": None, "unit": "m"},
                       "notes": ""} for l in lines]}


def packet(order_path, out_root=None):
    order = normalize_order(json.loads(Path(order_path).read_text()))
    lines = resolve_lines(order, {p["id"]: p for p in W.load()})
    slug = slugify(f"{order['client'].get('name', 'client')} {order['ref']}")  # one folder per order
    d = Path(out_root or OUT_RFQ) / slug
    (d / "maker" / "techpacks").mkdir(parents=True, exist_ok=True)
    (d / "internal").mkdir(parents=True, exist_ok=True)
    # The maker sees the order reference instead of the client's name.
    maker_client = {k: v for k, v in order["client"].items() if k in ("size", "measurements")}
    maker_client["name"] = order["ref"]
    for l in lines:
        fn = f"{l['line']:03d}-{l['piece']['id']}.html"
        (d / "maker" / "techpacks" / fn).write_text(techpack_for_maker(l, maker_client))
    (d / "maker" / "order-sheet.html").write_text(order_sheet_html(order, lines))
    (d / "maker" / "rfq-email.md").write_text(email_md(order, lines))
    est = estimate(order, lines)
    (d / "internal" / "estimate.json").write_text(json.dumps(est, indent=2) + "\n")
    (d / "quotes-template.json").write_text(json.dumps(quotes_template(order, lines), indent=2) + "\n")
    print(f"wrote {d}/: maker/ (order sheet, {len(lines)} tech packs, rfq-email.md), "
          f"internal/estimate.json, quotes-template.json")
    print(f"est. cost {W.money(est['total_cost'])} (planning estimate, not a quote)")
    return d


# ---------- quotes ----------
def _num(v, what, allow_none=False):
    if v is None and allow_none:
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or v < 0:
        raise RFQError(f"{what} must be a number >= 0")
    return float(v)


def _weeks(v, what):
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        v = [v, v]
    if not (isinstance(v, list) and len(v) == 2):
        raise RFQError(f"{what} must be a number or [min, max] weeks")
    lo, hi = (_num(x, what) for x in v)
    if lo > hi:
        raise RFQError(f"{what}: min > max")
    return [lo, hi]


def shell_consumption(p, options):
    _, _, (d_mat, _, _) = W.apply_options(p, options or None)
    return max(p["materials"][0]["consumption"] + d_mat, 0)


def assess_line(q, p, n):
    """Validate one quoted line; return the record stored in apparel/quotes/ (without maker/rfq)."""
    where = f"line {n} ({q.get('piece')})"
    route = q.get("route", W.DEFAULT_ROUTE)
    if route not in W.ENV["environments"]:
        raise RFQError(f"{where}: unknown route {route!r}")
    qty = q.get("qty", 1)
    if not isinstance(qty, int) or qty < 1:
        raise RFQError(f"{where}: qty must be a whole number >= 1")
    options = q.get("options") or {}
    try:
        c = W.cost(p, route, qty=qty, selected=options or None)
    except SystemExit as ex:
        raise RFQError(f"{where}: {ex}") from None
    unit = _num(q.get("unit_price"), f"{where}: unit_price")
    setup = _num(q.get("setup", 0) or 0, f"{where}: setup")
    lead = _weeks(q.get("lead_time_weeks"), f"{where}: lead_time_weeks")
    moq = q.get("moq")
    if moq is not None and (not isinstance(moq, int) or moq < 1):
        raise RFQError(f"{where}: moq must be a whole number >= 1 or null")
    fab = dict(q.get("fabric") or {"sourced_by": "maker", "included_in_unit_price": True})
    if fab.get("sourced_by") not in FABRIC_SOURCING:
        raise RFQError(f"{where}: fabric.sourced_by must be one of {', '.join(FABRIC_SOURCING)}")
    included = bool(fab.get("included_in_unit_price", fab["sourced_by"] == "maker"))
    flags = []
    fabric_cost, fabric_basis = 0.0, "included in unit price"
    if fab["sourced_by"] == "client":
        fabric_basis = "client supplies fabric"
        flags.append("client-supplied fabric: estimate includes fabric, quote does not")
    elif not included:
        cons = _num(fab.get("consumption"), f"{where}: fabric.consumption", allow_none=True)
        if cons is None:
            cons = shell_consumption(p, options)
        per = _num(fab.get("cost_per_unit"), f"{where}: fabric.cost_per_unit", allow_none=True)
        if per is None:
            lo, hi = p["materials"][0]["est_cost_per_unit"]
            per = (lo + hi) / 2
            flags.append("fabric price not quoted: used our mid estimate")
            fabric_basis = f"{cons:g} m x ${per:,.2f} (our estimate)"
        else:
            fabric_basis = f"{cons:g} m x ${per:,.2f} (quoted)"
        fabric_cost = cons * per
    actual = unit + setup / qty + fabric_cost
    # Maker quotes exclude freight, so compare against the estimate without it.
    est = [c["low"]["unit_cost"] - c["low"].get("freight", 0), c["high"]["unit_cost"] - c["high"].get("freight", 0)]
    mid = sum(est) / 2
    status = "below estimate" if actual < est[0] else "above estimate" if actual > est[1] else "within estimate"
    if moq and moq > qty:
        flags.append(f"MOQ {moq} > qty {qty}")
    elt = W.ENV["environments"][route]["lead_time_weeks"]
    if lead[1] > elt[1]:
        flags.append(f"lead time over our {elt[0]}-{elt[1]} wk planning range")
    return {"line": q.get("line", n), "piece": p["id"], "route": route, "qty": qty, "options": options,
            "unit_price": unit, "setup": setup, "lead_time_weeks": lead, "moq": moq,
            "fabric": {**fab, "included_in_unit_price": included}, "fabric_basis": fabric_basis,
            "actual_unit_cost": round(actual, 2),
            "est_unit_cost": [round(est[0], 2), round(est[1], 2)],
            "variance_vs_mid": round(actual - mid, 2),
            "variance_pct_vs_mid": round((actual - mid) / mid * 100, 1) if mid else None,
            "status": status, "flags": flags, "notes": str(q.get("notes", ""))[:500]}


def load_quotes(path):
    data = json.loads(Path(path).read_text())
    if not isinstance(data, dict) or not isinstance(data.get("lines"), list) or not data["lines"]:
        raise RFQError("quotes file needs a non-empty 'lines' list")
    if data.get("currency", CURRENCY) != CURRENCY:
        raise RFQError(f"quotes must be in {CURRENCY} (our estimates are); convert first and note the rate")
    maker = data.get("maker") or {}
    mref = str(maker.get("ref") or "")
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,47}", mref):
        raise RFQError("maker.ref must be a short lowercase id like 'maker-a'")
    rfq = str(data.get("rfq") or "")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", rfq):
        raise RFQError("rfq must be the order reference from the packet (e.g. RFQ-1A2B3C4D or PW-20261201-0001)")
    if "[" in str(data.get("received", "")) or not data.get("received"):
        raise RFQError("received must be the date of the maker's quote (YYYY-MM-DD)")
    return data


def merge_quotes(path, quotes_dir=None, dry_run=False):
    data = load_quotes(path)
    example = bool(data.get("_example"))
    pieces = {p["id"]: p for p in W.load()}
    recs = []
    for n, q in enumerate(data["lines"], 1):
        if q.get("piece") not in pieces:
            raise RFQError(f"line {n}: unknown piece {q.get('piece')!r}")
        recs.append(assess_line(q, pieces[q["piece"]], n))
    write = not dry_run and not example
    qdir = Path(quotes_dir or QUOTES)
    meta = {"rfq": data["rfq"], "maker": {"ref": data["maker"]["ref"], "name": str(data["maker"].get("name", ""))[:120]},
            "received": data["received"], "valid_until": data.get("valid_until"), "currency": CURRENCY}
    if write:
        qdir.mkdir(parents=True, exist_ok=True)
        by_piece = {}
        for r in recs:
            by_piece.setdefault(r["piece"], []).append({**meta, **r})
        for pid, new in by_piece.items():
            f = qdir / f"{pid}.json"
            cur = json.loads(f.read_text()) if f.exists() else {"piece": pid, "quotes": []}
            keys = {(x["rfq"], x["maker"]["ref"], x["line"]) for x in new}
            cur["quotes"] = [x for x in cur["quotes"] if (x["rfq"], x["maker"]["ref"], x["line"]) not in keys] + new
            cur["quotes"].sort(key=lambda x: (x["received"], x["rfq"], x["line"]))
            f.write_text(json.dumps(cur, indent=2) + "\n")
    print_report(meta, recs, example, write, qdir)
    return recs


def print_report(meta, recs, example, wrote, qdir):
    hdr = f"{'#':>2}  {'piece':<7} {'route':<16} {'qty':>3}  {'estimate (unit)':>17}  {'quoted (unit)':>13}  {'vs mid':>8}  status"
    print(f"Quotes {meta['rfq']} from {meta['maker']['ref']} ({meta['received']}), {CURRENCY}")
    print(hdr)
    print("-" * len(hdr))
    for r in recs:
        pct = f"{r['variance_pct_vs_mid']:+.0f}%" if r["variance_pct_vs_mid"] is not None else "n/a"
        print(f"{r['line']:>2}  {r['piece']:<7} {r['route']:<16} {r['qty']:>3}  {W.money(r['est_unit_cost']):>17}  "
              f"{'$' + format(r['actual_unit_cost'], ',.2f'):>13}  {pct:>8}  {r['status']}")
        for fl in r["flags"]:
            print(f"    ! {fl}")
    print("Quoted unit cost = unit price + setup / qty + fabric not included in the unit price. Freight and duties excluded on both sides.")
    if example:
        print("EXAMPLE file (\"_example\": true): illustrative numbers from no real maker; nothing was written.")
    elif wrote:
        print(f"merged {len(recs)} line(s) into {qdir}/")
    else:
        print("dry run: nothing was written.")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("packet", help="build the RFQ packet for an order")
    a.add_argument("order"); a.add_argument("--out", help=f"output root (default {OUT_RFQ})")
    b = sub.add_parser("quotes", help="merge maker quotes and compare to estimates")
    b.add_argument("quotes"); b.add_argument("--dry-run", action="store_true")
    b.add_argument("--quotes-dir", help=f"where quotes are kept (default {QUOTES}; env PW_QUOTES_DIR)")
    args = ap.parse_args(argv)
    try:
        if args.cmd == "packet":
            packet(args.order, args.out)
        else:
            merge_quotes(args.quotes, args.quotes_dir, args.dry_run)
    except (RFQError, OSError, ValueError) as ex:
        print(f"rfq: {ex}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
