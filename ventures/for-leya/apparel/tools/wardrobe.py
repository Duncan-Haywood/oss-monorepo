#!/usr/bin/env python3
"""Wardrobe tech-pack toolkit.

  wardrobe.py validate [ids...]      check piece specs against schema.json + sanity rules
  wardrobe.py render [ids...]        write out/html/<id>.html tech packs (then tools/pdf.mjs)
  wardrobe.py catalog                write out/catalog.xlsx, out/catalog.json (for the selector)
  wardrobe.py order <order.json>     write a client order pack: per-line tech packs + order sheet
  wardrobe.py embellish-options      add/refresh the embellishment-method option on embellished pieces

Costs are planning estimates from environments.json and each piece's ranges.
"""
import html, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PIECES = ROOT / "pieces"
OUT = ROOT / "out"
ENV = json.loads((ROOT / "environments.json").read_text())
SCHEMA = json.loads((ROOT / "schema.json").read_text())
ENV_ORDER = ["mtm_factory", "atelier_one_off", "bulk_factory"]
SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"]


def load(ids=None):
    files = sorted(PIECES.glob("*.json"))
    out = [json.loads(f.read_text()) for f in files]
    return [p for p in out if not ids or p["id"] in ids]


# ---------- costing ----------
def apply_options(p, selected):
    """selected: {option_id: choice_id}. Returns (choices, pom dict, deltas)."""
    pom = {m["code"]: m["base"] for m in p["pom"]}
    d_mat = d_lab = 0.0
    d_cost = [0.0, 0.0]
    chosen = []
    for opt in p["tailoring_options"]:
        cid = (selected or {}).get(opt["id"], opt["default"])
        ch = next((c for c in opt["choices"] if c["id"] == cid), None)
        if ch is None:
            raise SystemExit(f"{p['id']}: unknown choice {cid!r} for option {opt['id']!r}")
        chosen.append((opt, ch))
        for code, dv in (ch.get("pom_delta") or {}).items():
            if code in pom:
                pom[code] = round(pom[code] + dv, 1)
        d_mat += ch.get("material_delta", 0)
        d_lab += ch.get("labour_delta_minutes", 0)
        cd = ch.get("cost_delta") or [0, 0]
        d_cost = [d_cost[0] + cd[0], d_cost[1] + cd[1]]
    return chosen, pom, (d_mat, d_lab, d_cost)


def cost(p, env_key, qty=1, selected=None):
    e = ENV["environments"][env_key]
    _, _, (d_mat, d_lab, d_cost) = apply_options(p, selected)
    res = {}
    for i, side in enumerate(("low", "high")):
        mat = 0.0
        for k, m in enumerate(p["materials"]):
            cons = m["consumption"] + (d_mat if k == 0 else 0)
            mat += max(cons, 0) * m["est_cost_per_unit"][i]
        trims = sum(t["qty"] * t["est_cost_each"][i] for t in p["trims"]) + d_cost[i]
        # Options can cut labour (a simpler finish, machine embellishment), but
        # never below a floor share of the spec's own minutes.
        base_min = p["labour_minutes"][i]
        mins = max(base_min + d_lab, base_min * ENV.get("labour_floor_pct", 0)) * e["efficiency"]
        lab = mins * e["labour_rate_per_min"][i]
        sub = mat + trims + lab
        unit = sub * (1 + e["overhead_pct"])
        run = qty if env_key != "bulk_factory" else max(qty, e.get("default_run_qty", 1))
        setup = e["setup_per_style"][i] / run
        freight = (e.get("freight_per_unit") or [0, 0])[i]
        res[side] = {"materials": mat, "trims": trims, "labour": lab, "labour_min": mins,
                     "overhead": sub * e["overhead_pct"], "setup_share": setup, "freight": freight,
                     "unit_cost": unit + setup + freight}
    return res


DEFAULT_ROUTE = ENV.get("default_route", "mtm_factory")


def order_level(lines, pieces, first_garment_order=True):
    """One-time charges for an order: the client's fit block (her first garment
    order only) and one batch setup per factory route used. Returns a list of
    {id, label, covers, cost:[low, high]}."""
    ol = ENV.get("order_level", {})
    out = []
    fb = ol.get("fit_block")
    if fb and first_garment_order and any(pieces[l["piece"]]["category"] in fb["applies_to_categories"] for l in lines):
        out.append({"id": "fit_block", "label": fb["label"], "covers": fb["covers"], "cost": list(fb["cost"])})
    bs = ol.get("batch_setup")
    if bs:
        routes = sorted({l.get("route", DEFAULT_ROUTE) for l in lines} & set(bs["applies_to_routes"]))
        for r in routes:
            out.append({"id": f"batch_setup:{r}", "label": f'{bs["label"]}: {ENV["environments"][r]["label"]}',
                        "covers": bs["covers"], "cost": list(bs["cost"])})
    return out


def price(c, markup=None):
    m = ENV["markup"]["default"] if markup is None else markup
    return [c["low"]["unit_cost"] * (1 + m), c["high"]["unit_cost"] * (1 + m)]


EMBELLISH_WORDS = ("bead", "sequin", "crystal", "pearl", "embroider", "appliqu", "paillette", "rhinestone", "diamante", "bugle")


def embellishment_minutes(p):
    """Estimated hand-embellishment minutes in a spec: its mid labour minus a
    plain-construction baseline for its category, when the spec names beads,
    sequins, crystals, pearls or embroidery. 0 when it has none to speak of."""
    em = ENV.get("embellishment_methods", {})
    text = " ".join([p["name"], p["description"], *p["design_details"],
                     *(t["name"] + " " + t["spec"] for t in p["trims"])]).lower()
    if not any(w in text for w in EMBELLISH_WORDS):
        return 0
    base = em.get("baseline_minutes", {}).get(p["category"], 300)
    e = (p["labour_minutes"][0] + p["labour_minutes"][1]) / 2 - base
    return e if e >= em.get("min_embellishment_minutes", 300) else 0


def embellish_options(write=True):
    """Add (or refresh) an 'embellishment_method' tailoring option on every
    spec with substantial hand embellishment: hand (as specified), machine
    embroidery with hot-fix crystals, or ready-embellished fabric/appliques.
    Idempotent. Returns the ids changed."""
    methods = ENV.get("embellishment_methods", {}).get("methods", [])
    changed = []
    for f in sorted(PIECES.glob("*.json")):
        p = json.loads(f.read_text())
        e = embellishment_minutes(p)
        opts = [o for o in p["tailoring_options"] if o["id"] != "embellishment_method"]
        if e and methods:
            choices = []
            for m in methods:
                c = {"id": m["id"], "label": m["label"], "instructions": m["instructions"]}
                if m["labour_share"] != 1.0:
                    c["labour_delta_minutes"] = -round(e * (1 - m["labour_share"]))
                if m["cost_delta"] != [0, 0]:
                    c["cost_delta"] = list(m["cost_delta"])
                choices.append(c)
            opts.append({"id": "embellishment_method", "label": "Embellishment method", "default": "hand", "choices": choices})
        if opts != p["tailoring_options"]:
            p["tailoring_options"] = opts
            changed.append(p["id"])
            if write:
                f.write_text(json.dumps(p, indent=2, ensure_ascii=False) + "\n")
    return changed


# ---------- validation ----------
def validate(ids=None):
    try:
        import jsonschema
    except ImportError:
        jsonschema = None
        print("note: jsonschema not installed; running the built-in checks only")
    bad = 0
    seen = set()
    for f in sorted(PIECES.glob("*.json")):
        try:
            p = json.loads(f.read_text())
        except Exception as ex:
            print(f"FAIL {f.name}: not JSON: {ex}"); bad += 1; continue
        if ids and p.get("id") not in ids:
            continue
        errs = [f"{'/'.join(map(str, e.path))}: {e.message[:160]}" for e in
                jsonschema.Draft202012Validator(SCHEMA).iter_errors(p)] if jsonschema else \
               [f"missing {k}" for k in SCHEMA["required"] if k not in p]
        if not errs:
            if f.stem != p["id"]: errs.append(f"file name {f.stem} != id {p['id']}")
            if p["id"] in seen: errs.append("duplicate id")
            seen.add(p["id"])
            codes = {m["code"] for m in p["pom"]}
            for o in p["tailoring_options"]:
                if o["default"] not in {c["id"] for c in o["choices"]}:
                    errs.append(f"option {o['id']}: default not among choices")
                for c in o["choices"]:
                    for code in (c.get("pom_delta") or {}):
                        if code not in codes: errs.append(f"option {o['id']}/{c['id']}: unknown POM {code}")
            for k, m in enumerate(p["materials"]):
                lo, hi = m["est_cost_per_unit"]
                if lo > hi: errs.append(f"material {k}: low > high")
            if p["labour_minutes"][0] > p["labour_minutes"][1]: errs.append("labour low > high")
            for side in ("front", "back"):
                s = p["flats"][side]
                if "viewBox" not in s: errs.append(f"flat {side}: no viewBox")
                if "<script" in s.lower() or "href=" in s.lower(): errs.append(f"flat {side}: scripts/links not allowed")
            try:
                c = cost(p, DEFAULT_ROUTE)
                if c["low"]["unit_cost"] <= 0: errs.append("cost <= 0")
            except SystemExit as ex:
                errs.append(str(ex))
        if errs:
            bad += 1
            print(f"FAIL {f.name}"); [print("   ", e) for e in errs[:12]]
        else:
            print(f"ok   {f.name}")
    print(f"{bad} failing")
    return bad


# ---------- rendering ----------
E = html.escape
CSS = """
@page{size:A4 landscape;margin:12mm}
*{box-sizing:border-box}body{font:10.5px/1.45 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111;margin:0;background:#fff}
.page{page-break-after:always;break-inside:avoid-page;padding:0 2px}
.page:last-child{page-break-after:auto}
header.tp{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:10px}
header.tp h1{font-size:18px;margin:0;letter-spacing:.2px}header.tp .meta{text-align:right;color:#444}
h2{font-size:12px;text-transform:uppercase;letter-spacing:1px;margin:12px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}
table{border-collapse:collapse;width:100%;margin-bottom:8px}th,td{border:1px solid #bbb;padding:3px 5px;text-align:left;vertical-align:top}
th{background:#f1f1f1;font-weight:600}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.flats{display:flex;gap:16px;justify-content:center}.flats figure{margin:0;text-align:center;flex:1;max-width:330px}
.flats svg{width:100%;height:auto;max-height:128mm;border:1px solid #ddd}
.ov{display:grid;grid-template-columns:58% 1fr;gap:16px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.note{color:#555;font-size:9.5px}.tag{display:inline-block;border:1px solid #999;border-radius:3px;padding:0 4px;margin-right:3px;font-size:9px}
.client{background:#fff7e0;border:1px solid #e0c060;padding:6px 8px;margin-bottom:8px}
footer.f{margin-top:10px;font-size:8.5px;color:#777;border-top:1px solid #ddd;padding-top:3px}
ul{margin:4px 0 6px 16px;padding:0}
"""


def money(r):
    return f"${r[0]:,.0f}–{r[1]:,.0f}"


def header(p, title, extra=""):
    return (f"<header class='tp'><div><h1>{E(p['name'])}</h1><div>{E(p['id'])} · {E(p['category'])} · {E(title)}</div></div>"
            f"<div class='meta'>Base size {E(p['base_size'])}<br>Sizes {E(', '.join(p['size_range']))}{extra}</div></header>")


def graded(p, pom):
    if len(p["size_range"]) <= 1:
        return p["size_range"], {c: [v] for c, v in pom.items()}
    sizes = p["size_range"]
    base = next((s for s in sizes if p["base_size"].split()[0] == s), sizes[len(sizes) // 2])
    bi = sizes.index(base)
    g = {m["code"]: m["grade"] for m in p["pom"]}
    return sizes, {c: [round(v + (i - bi) * g[c], 1) for i in range(len(sizes))] for c, v in pom.items()}


def render_piece(p, selected=None, client=None, qty=1, env_focus=None, colour=None):
    chosen, pom, _ = apply_options(p, selected)
    foot = ("<footer class='f'>Planning estimates: costs are ranges to be replaced by supplier quotes. "
            "Measurements in cm. Generated from the piece spec; the spec file is the source of truth.</footer>")
    pages = []
    # 1 overview + flats
    cl = ""
    if client:
        cl = (f"<div class='client'><b>Client order</b> · {E(client.get('name','Client'))} · qty {qty}"
              f"{' · colour ' + E(colour) if colour else ''} · route: {E(ENV['environments'][env_focus]['label'])}<br>"
              + "; ".join(f"{E(o['label'])}: <b>{E(c['label'])}</b>" for o, c in chosen) + "</div>")
    flats = "".join(f"<figure>{p['flats'][k]}<figcaption>{k.title()}</figcaption></figure>" for k in ("front", "back", "detail") if k in p["flats"])
    pages.append(f"<section class='page'>{header(p, 'Tech pack: overview')}{cl}<div class='ov'><div class='flats'>{flats}</div><div>"
                 f"<h2>Description</h2><p>{E(p['description'])}</p>"
                 f"<h2>Design details</h2><ul>{''.join(f'<li>{E(d)}</li>' for d in p['design_details'])}</ul>"
                 f"<h2>Colourways</h2><p>{E(', '.join(p.get('colourways', [])) or 'TBC')}</p>"
                 f"<h2>Occasion</h2><p>{''.join(f'<span class=tag>{E(o)}</span>' for o in p.get('occasion', []))}</p></div></div>{foot}</section>")
    # 2 BOM
    mrows = "".join(f"<tr><td>{E(m['role'])}</td><td>{E(m['name'])}</td><td>{E(m['composition'])}</td><td>{E(m.get('weight',''))}</td>"
                    f"<td class=n>{m.get('width_cm','')}</td><td class=n>{m['consumption']} {E(m['unit'])}</td><td class=n>{money(m['est_cost_per_unit'])}/{E(m['unit'])}</td>"
                    f"<td>{E('; '.join(m.get('alternatives', [])))}{'<br><span class=note>' + E(m['notes']) + '</span>' if m.get('notes') else ''}</td></tr>" for m in p["materials"])
    trows = "".join(f"<tr><td>{E(t['name'])}</td><td>{E(t['spec'])}</td><td>{E(t.get('placement',''))}</td><td class=n>{t['qty']}</td><td class=n>{money(t['est_cost_each'])}</td></tr>" for t in p["trims"])
    pages.append(f"<section class='page'>{header(p, 'Bill of materials')}<h2>Materials</h2><table><tr><th>Role</th><th>Material</th><th>Composition</th><th>Weight</th><th class=n>Width cm</th><th class=n>Consumption</th><th class=n>Est. cost</th><th>Alternatives / notes</th></tr>{mrows}</table>"
                 f"<h2>Trims &amp; hardware</h2><table><tr><th>Item</th><th>Spec</th><th>Placement</th><th class=n>Qty</th><th class=n>Est. each</th></tr>{trows}</table>"
                 f"<div class='grid2'><div><h2>Labels</h2><p>{E(p.get('labels',''))}</p></div><div><h2>Packaging</h2><p>{E(p.get('packaging',''))}</p></div></div>{foot}</section>")
    # 3 construction + QC
    crows = "".join(f"<tr><th style='width:22%'>{E(c['area'])}</th><td>{E(c['spec'])}</td></tr>" for c in p["construction"])
    pages.append(f"<section class='page'>{header(p, 'Construction & quality')}<h2>Construction</h2><table>{crows}</table>"
                 f"<div class='grid2'><div><h2>Quality control</h2><ul>{''.join(f'<li>{E(q)}</li>' for q in p['qc'])}</ul></div>"
                 f"<div><h2>Care</h2><p>{E(p['care'])}</p></div></div>{foot}</section>")
    # 4 POM graded
    sizes, gr = graded(p, pom)
    names = {m["code"]: m for m in p["pom"]}
    if client and client.get("size"):
        sizes_show = [client["size"]] if client["size"] in sizes else sizes
    else:
        sizes_show = sizes
    idx = [sizes.index(s) for s in sizes_show]
    prow = "".join(f"<tr><td>{E(c)}</td><td>{E(names[c]['name'])}</td><td class=note>{E(names[c]['how'])}</td><td class=n>±{names[c]['tol']}</td>"
                   + "".join(f"<td class=n>{gr[c][i]}</td>" for i in idx) + "</tr>" for c in gr)
    mtm = ""
    if client and client.get("measurements"):
        mtm = "<h2>Client body measurements (cut to these)</h2><table><tr>" + "".join(f"<th>{E(k)}</th>" for k in client["measurements"]) + "</tr><tr>" + "".join(f"<td class=n>{E(str(v))}</td>" for v in client["measurements"].values()) + "</tr></table>"
    pages.append(f"<section class='page'>{header(p, 'Points of measure')}<h2>Finished garment measurements{' (options applied)' if selected else ''}</h2>"
                 f"<table><tr><th>Code</th><th>Point of measure</th><th>How to measure</th><th class=n>Tol</th>{''.join(f'<th class=n>{E(s)}</th>' for s in sizes_show)}</tr>{prow}</table>"
                 f"{mtm}<h2>Made-to-measure: client measurements required</h2><p>{E(', '.join(p['mtm_measurements']))}</p>{foot}</section>")
    # 5 tailoring options
    orows = ""
    for o in p["tailoring_options"]:
        sel = (selected or {}).get(o["id"], o["default"])
        for c in o["choices"]:
            mark = "●" if c["id"] == sel else ""
            deltas = ", ".join(f"{k} {v:+g}" for k, v in (c.get("pom_delta") or {}).items())
            orows += (f"<tr><td>{E(o['label'])}</td><td>{mark} {E(c['label'])}</td><td>{E(c.get('instructions',''))}</td><td>{E(deltas)}</td>"
                      f"<td class=n>{c.get('material_delta',0):+g}</td><td class=n>{c.get('labour_delta_minutes',0):+g}</td><td class=n>{money(c['cost_delta']) if c.get('cost_delta') else ''}</td></tr>")
    pages.append(f"<section class='page'>{header(p, 'Tailoring options')}<p class=note>● = {'selected for this order' if selected else 'default'}.</p>"
                 f"<table><tr><th>Option</th><th>Choice</th><th>Maker instructions</th><th>POM change (cm)</th><th class=n>Shell Δ</th><th class=n>Labour Δ min</th><th class=n>Extra cost</th></tr>{orows}</table>{foot}</section>")
    # 6 production routes + costing
    erows = ""
    envs = [env_focus] if env_focus else ENV_ORDER
    for k in envs:
        e = ENV["environments"][k]
        c = cost(p, k, qty=qty, selected=selected)
        pn = p["environments"][k]
        run = qty if k != "bulk_factory" else max(qty, e.get("default_run_qty", 1))
        extra = f"<br>MOQ {pn['moq'][0]}–{pn['moq'][1]}" if pn.get("moq") else ""
        erows += (f"<tr><td><b>{E(e['label'])}</b><br><span class=note>{E(e['who'])}</span></td><td>{E(pn.get('notes',''))}{extra}</td>"
                  f"<td class=n>{money([c['low']['materials']+c['low']['trims'], c['high']['materials']+c['high']['trims']])}</td>"
                  f"<td class=n>{money([c['low']['labour'], c['high']['labour']])}</td>"
                  f"<td class=n>{money([c['low']['setup_share'], c['high']['setup_share']])}<br><span class=note>÷{run}</span></td>"
                  f"<td class=n><b>{money([c['low']['unit_cost'], c['high']['unit_cost']])}</b></td>"
                  f"<td class=n>{money(price(c, ENV['markup']['low']))}<br>{money(price(c, ENV['markup']['high']))}</td>"
                  f"<td class=n>{e['lead_time_weeks'][0]}–{e['lead_time_weeks'][1]} wk</td></tr>")
    pages.append(f"<section class='page'>{header(p, 'Production routes & costing')}<table><tr><th>Route</th><th>Notes for this piece</th><th class=n>Materials+trims</th><th class=n>Labour</th><th class=n>Setup share</th><th class=n>Unit cost</th><th class=n>Price at +40% / +60%</th><th class=n>Lead time</th></tr>{erows}</table>"
                 f"<p class=note>Setup covers pattern work, toile/sample and fitting ({E('; '.join(ENV['environments'][k]['setup_covers'] for k in envs))}). "
                 f"Assumptions in environments.json. Excludes freight, duties and fabric minimums.</p>"
                 f"<h2>Provenance</h2><p>Source: {E(p['inspiration']['source'])}. {E(p['inspiration']['ip_notes'])}</p>"
                 + (f"<h2>Open questions</h2><ul>{''.join(f'<li>{E(q)}</li>' for q in p['open_questions'])}</ul>" if p.get("open_questions") else "")
                 + f"{foot}</section>")
    return f"<!doctype html><html><head><meta charset='utf-8'><title>{E(p['id'])} {E(p['name'])}</title><style>{CSS}</style></head><body>{''.join(pages)}</body></html>"


def render(ids=None):
    d = OUT / "html"; d.mkdir(parents=True, exist_ok=True)
    for p in load(ids):
        (d / f"{p['id']}.html").write_text(render_piece(p))
        print("wrote", d / f"{p['id']}.html")


# ---------- catalog ----------
def catalog():
    ps = load()
    OUT.mkdir(exist_ok=True)
    hdr = ["ID", "Name", "Category", "Occasion", "Main material", "Labour min"]
    for k in ENV_ORDER:
        lab = ENV["environments"][k]["label"]
        hdr += [f"{lab}: cost low", f"{lab}: cost high", f"{lab}: price @+50% mid"]
    rows, cat = [], []
    for p in ps:
        row = [p["id"], p["name"], p["category"], ", ".join(p.get("occasion", [])), p["materials"][0]["name"], f"{p['labour_minutes'][0]}–{p['labour_minutes'][1]}"]
        for k in ENV_ORDER:
            c = cost(p, k)
            lo, hi = c["low"]["unit_cost"], c["high"]["unit_cost"]
            row += [round(lo, 2), round(hi, 2), round((lo + hi) / 2 * 1.5, 2)]
        rows.append(row)
        cat.append({"id": p["id"], "name": p["name"], "category": p["category"], "occasion": p.get("occasion", []),
                    "description": p["description"], "flat": p["flats"]["front"], "colourways": p.get("colourways", []),
                    "size_range": p["size_range"], "mtm_measurements": p["mtm_measurements"],
                    "materials": p["materials"], "trims": p["trims"], "labour_minutes": p["labour_minutes"],
                    "tailoring_options": p["tailoring_options"]})
    (OUT / "catalog.json").write_text(json.dumps({"env": ENV, "pieces": cat}))
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment
    except ImportError:
        print(f"wrote catalog.json ({len(cat)} pieces); openpyxl not installed, so no catalog.xlsx")
        return
    wb = Workbook(); ws = wb.active; ws.title = "Catalogue"
    ws.append(hdr)
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="222222"); c.alignment = Alignment(wrap_text=True, vertical="top")
    for r in rows:
        ws.append(r)
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = 16
    ws.column_dimensions["B"].width = 34; ws.freeze_panes = "C2"
    a = wb.create_sheet("Assumptions")
    a.append(["Route", "Labour $/min low", "high", "Efficiency x", "Setup per style low", "high", "Overhead %", "Lead time wk"])
    for k in ENV_ORDER:
        e = ENV["environments"][k]
        a.append([e["label"], *e["labour_rate_per_min"], e["efficiency"], *e["setup_per_style"], e["overhead_pct"], f"{e['lead_time_weeks'][0]}–{e['lead_time_weeks'][1]}"])
    a.append([]); a.append(["Costs are planning estimates, not quotes. Markup is on cost: +50% markup = 33% gross margin."])
    wb.save(OUT / "catalog.xlsx")
    print(f"wrote {OUT/'catalog.xlsx'} and catalog.json ({len(cat)} pieces)")


def selector():
    catalog()
    d = json.loads((OUT / "catalog.json").read_text())
    d["measure"] = json.loads((ROOT / "measurements.json").read_text())
    data = json.dumps(d).replace("</", "<\\/")
    t = (ROOT / "tools" / "selector.template.html").read_text().replace("__CATALOG__", data)
    (OUT / "wardrobe-builder.html").write_text(t)
    print("wrote", OUT / "wardrobe-builder.html")


# ---------- client order ----------
def order(path):
    o = json.loads(Path(path).read_text())
    ps = {p["id"]: p for p in load()}
    client = o["client"]
    slug = "".join(ch if ch.isalnum() else "-" for ch in client.get("name", "client").lower()).strip("-")
    d = OUT / "orders" / slug; (d / "html").mkdir(parents=True, exist_ok=True)
    markup = o.get("markup", ENV["markup"]["default"])
    lines, tot = [], [0, 0, 0, 0]
    for n, ln in enumerate(o["lines"], 1):
        p = ps[ln["piece"]]
        env_key = ln.get("route", o.get("route", DEFAULT_ROUTE))
        qty = ln.get("qty", 1)
        c = cost(p, env_key, qty=qty, selected=ln.get("options"))
        pr = price(c, markup)
        fn = f"{n:03d}-{p['id']}.html"
        (d / "html" / fn).write_text(render_piece(p, ln.get("options"), client, qty, env_key, ln.get("colour")))
        lines.append({"line": n, "piece": p["id"], "name": p["name"], "colour": ln.get("colour", ""), "qty": qty, "route": env_key,
                      "options": ln.get("options", {}), "unit_cost": [round(c["low"]["unit_cost"], 2), round(c["high"]["unit_cost"], 2)],
                      "unit_price": [round(pr[0], 2), round(pr[1], 2)], "techpack": f"html/{fn}"})
        for i, v in enumerate([c["low"]["unit_cost"] * qty, c["high"]["unit_cost"] * qty, pr[0] * qty, pr[1] * qty]):
            tot[i] += v
    extra = order_level([{"piece": l["piece"], "route": l["route"]} for l in lines], ps,
                        first_garment_order=o.get("first_garment_order", True))
    for x in extra:
        for i, v in enumerate([x["cost"][0], x["cost"][1], x["cost"][0] * (1 + markup), x["cost"][1] * (1 + markup)]):
            tot[i] += v
    summary = {"client": client.get("name"), "markup": markup, "lines": lines, "order_level": extra,
               "total_cost": [round(tot[0]), round(tot[1])], "total_price": [round(tot[2]), round(tot[3])]}
    (d / "order-summary.json").write_text(json.dumps(summary, indent=2))
    rows = "".join(f"<tr><td>{l['line']}</td><td>{E(l['piece'])}</td><td>{E(l['name'])}</td><td>{E(l['colour'])}</td><td>{l['qty']}</td><td>{E(ENV['environments'][l['route']]['label'])}</td>"
                   f"<td>{E('; '.join(f'{k}={v}' for k, v in l['options'].items()))}</td><td class=n>{money(l['unit_cost'])}</td><td class=n>{money(l['unit_price'])}</td><td><a href='{l['techpack']}'>tech pack</a></td></tr>" for l in lines)
    (d / "order-sheet.html").write_text(
        f"<!doctype html><html><head><meta charset='utf-8'><title>Order: {E(client.get('name',''))}</title><style>{CSS}</style></head><body><section class='page'>"
        f"<header class='tp'><div><h1>Wardrobe order: {E(client.get('name',''))}</h1><div>{len(lines)} lines · {sum(l['qty'] for l in lines)} units · markup +{markup*100:.0f}% on cost</div></div>"
        f"<div class='meta'>Est. cost {money(summary['total_cost'])}<br><b>Est. price {money(summary['total_price'])}</b></div></header>"
        f"<table><tr><th>#</th><th>ID</th><th>Piece</th><th>Colour</th><th>Qty</th><th>Route</th><th>Options</th><th class=n>Unit cost</th><th class=n>Unit price</th><th></th></tr>{rows}"
        + "".join(f"<tr><td></td><td></td><td><b>{E(x['label'])}</b><br><span class=note>{E(x['covers'])}</span></td><td></td><td>1</td><td></td><td></td><td class=n>{money(x['cost'])}</td><td class=n>{money([x['cost'][0]*(1+markup), x['cost'][1]*(1+markup)])}</td><td></td></tr>" for x in extra)
        + "</table>"
        f"<p class=note>Planning estimates; confirm with maker quotes before quoting the client.</p></section></body></html>")
    print(f"wrote {d}/order-sheet.html, order-summary.json and {len(lines)} tech packs; est. price {money(summary['total_price'])}")


if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["validate"]
    if cmd == "validate": sys.exit(1 if validate(args) else 0)
    elif cmd == "render": render(args)
    elif cmd == "catalog": catalog()
    elif cmd == "order": order(args[0])
    elif cmd == "selector": selector()
    elif cmd == "embellish-options":
        ids = embellish_options()
        print(f"embellishment option added or refreshed on {len(ids)} piece(s)" + (f": {' '.join(ids)}" if ids else " (all already up to date)"))
    else: print(__doc__)
