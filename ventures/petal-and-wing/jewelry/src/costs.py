"""Transparent making-cost breakdown and price for a built piece (spec.json) from ../costs.json.

    from costs import breakdown, price
    b = breakdown(spec, stones=True, metal='gold_vermeil', pieces_in_order=1)
    p = price(b, markup_pct=0.5)          # markup 0 = at cost (still covers card fees)

price = (subtotal * (1 + markup) + payment.fixed) / (1 - payment.pct); orders of several
pieces share packaging, shipping and the casting setup (pieces_in_order, castings_in_order), which is the
only source of the bulk/set discount: it passes on a real saving, never a price below cost.
#, rounded up to the dollar,
so a sale at any markup >= 0 never loses money on the assumptions in costs.json.
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
C = json.load(open(os.path.join(HERE, '..', 'costs.json')))
GRAMS_PER_OZ = 31.1035


def _nearest(table, x):
    keys = sorted(float(k) for k in table)
    k = min(keys, key=lambda v: abs(v - x))
    for kk in table:
        if float(kk) == k:
            return table[kk]


def stone_cost(st):
    if st['shape'] == 'round':
        return _nearest(C['stones_usd']['round_by_mm'], float(st['size_mm']))
    long = max(float(v) for v in str(st['size_mm']).split('x'))
    return _nearest(C['stones_usd']['fancy_by_long_mm'], long)


def setting_cost(st):
    s = C['setting_usd']
    if st['shape'] != 'round':
        return s['fancy']
    d = float(st['size_mm'])
    kind = st.get('setting', 'prong')
    if d < 2.3 or kind in ('bead', 'flush'):
        return s['bead'] if kind != 'flush' else s['flush']
    if kind in ('bezel', 'cup'):
        return s['bezel']
    return s['prong_center'] if d >= 5 else s['prong_small']


def metal_info(metal):
    return C['metals'][metal]


def breakdown(spec, stones=True, metal='silver', pieces_in_order=1, lab_gems=False, castings_in_order=None):
    """Itemised making cost for one piece (all castings it needs) in one metal."""
    v = spec['gems' if stones else 'nogems']
    qty = spec.get('cast_qty', 1)
    mi = metal_info(metal)
    m = C['metal']
    grams_alloy = v['grams_925'] / 10.36 * mi['density']           # same volume, this alloy's density
    billed = grams_alloy * (1 + m['sprue_loss_fraction'])
    if mi['group'] == 'solid':
        g = C['gold']
        per_g = g['spot_usd_per_oz'] / GRAMS_PER_OZ * mi['purity'] * g['caster_gold_premium']
        casting = g['casting_per_casting_usd']
        setup = g.get('order_setup_usd', 0.0)
    else:
        per_g = m['silver_spot_usd_per_oz'] / GRAMS_PER_OZ * m['sterling_fraction'] * m['caster_metal_premium']
        casting = C['casting']['per_casting_usd']
        setup = C['casting'].get('order_setup_usd', 0.0)
    # the tree/flask setup is shared by every casting in the same order and metal (gang casting)
    n_cast = castings_in_order or qty
    out = dict(metal=metal, metal_name=mi['name'], stones=stones, cast_qty=qty)
    out['metal_g'] = round(grams_alloy * qty, 2)
    out['metal_cost'] = billed * per_g * qty
    out['casting'] = casting * qty + setup * qty / n_cast
    out['finishing'] = (C['casting']['finishing_per_casting_usd'] + mi.get('finish_usd', 0.0)) * qty
    st_list = spec.get('stones', []) if stones else []
    mult = C['stones_usd']['lab_gem_multiplier'] if lab_gems else 1
    out['setting'] = sum(setting_cost(s) * s['qty'] for s in st_list) * qty
    out['stones_cost'] = sum(stone_cost(s) * s['qty'] for s in st_list) * qty * mult
    pl = mi.get('plate')
    area_cm2 = v.get('area_mm2', 0) / 100.0
    out['plating'] = (pl['base_usd'] + pl['per_cm2_usd'] * area_cm2) * qty if pl else 0.0
    out['findings'] = sum(C['findings_usd'][b['item']] * b.get('qty', 1) for b in spec.get('bom', [])) * mi.get('findings_multiplier', 1.0)
    out['packaging'] = C['packaging_usd'] / pieces_in_order
    out['shipping'] = (C['shipping_usd']['inbound_per_order'] + C['shipping_usd']['outbound_per_order']) / pieces_in_order
    keys = ['metal_cost', 'casting', 'finishing', 'setting', 'stones_cost', 'plating', 'findings', 'packaging', 'shipping']
    for k in keys:
        out[k] = round(out[k], 2)
    out['subtotal'] = round(sum(out[k] for k in keys), 2)
    return out


def price(b, markup_pct=None):
    mk = C['markup_pct'] if markup_pct is None else markup_pct
    p = C['payment']
    gross = (b['subtotal'] * (1 + mk) + p['fixed_usd']) / (1 - p['pct'])
    return dict(markup_pct=mk, markup=round(b['subtotal'] * mk, 2),
                payment_fee=round(gross - b['subtotal'] * (1 + mk), 2), price=math.ceil(gross))
