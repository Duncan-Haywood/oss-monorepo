"""Write ../catalog.json (schema v2) for the storefront.

    python3 make_store_catalog.py        # after build.py (reads out/<slug>/spec.json, ranked.json if present)

Schema v2 (all money USD, estimates from ../costs.json via costs.py):
{ "schema": 2, "brand", "currency", "cost_basis", "metals": {key: {name, group, color}},
  "sizes": {...}, "sets": [{id, theme, description, pieces: [slug...], set_price: {metal: {at_cost, price}}}],
  "items": [{id, name, type, set, description, cast_qty, stone_count, stones[], bom[],
             sizes: {ring_us: [5.5, 6, 6.5], custom: "3-13"} | null,
             images: {with_stones, top, no_stones, metal: {silver, yellow, rose, white}},
             variants: [{stones: true|false, metal, metal_name, grams, breakdown{...}, at_cost, price}],
             scores: {beauty, castability}, legacy: true|false}] }
`breakdown` lists metal_cost, casting, finishing, setting, stones_cost, plating, findings, packaging,
shipping (single-piece order) and subtotal; `price` adds markup_pct (costs.json) and card fees,
`at_cost` is markup 0 (card fees still covered). Set prices share one packaging + shipping.
"""
import glob, json, os, re
import costs

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')


def themes():
    t = {}
    for f in glob.glob(os.path.join(HERE, 'sets', 's*.py')):
        src = open(f).read()
        sid = re.search(r"^SET\s*=\s*'([^']+)'", src, re.M)
        th = re.search(r"""^THEME\s*=\s*(?:'([^']+)'|"([^"]+)")""", src, re.M)
        doc = re.search(r'^"""(.*?)"""', src, re.S)
        if sid:
            t[sid.group(1)] = dict(theme=(th.group(1) or th.group(2)) if th else sid.group(1),
                                   description=(doc.group(1).strip().split('\n\n')[0].replace('\n', ' ') if doc else ''))
    return t


def main():
    rank_path = os.path.join(HERE, 'ranked.json')
    ranked = {r['slug']: r for r in json.load(open(rank_path))} if os.path.exists(rank_path) else {}
    metals = {k: dict(name=v['name'], group=v['group'], color=v['color'])
              for k, v in costs.C['metals'].items() if not k.startswith('_')}
    items, by_set = [], {}
    for f in sorted(glob.glob(os.path.join(OUT, '*', 'spec.json'))):
        s = json.load(open(f))
        slug = s['id']
        r = ranked.get(slug, {})
        variants = []
        for stones in ((True, False) if s.get('stones') else (True,)):
            for mk in metals:
                b = costs.breakdown(s, stones, mk)
                variants.append(dict(stones=stones, metal=mk, metal_name=metals[mk]['name'], grams=b['metal_g'],
                                     breakdown={k: b[k] for k in ('metal_cost', 'casting', 'finishing', 'setting', 'stones_cost',
                                                                  'plating', 'findings', 'packaging', 'shipping', 'subtotal')},
                                     at_cost=costs.price(b, 0)['price'], price=costs.price(b)['price']))
        item = dict(id=slug, name=s['title'], type=s['kind'], set=s.get('set'), description=r.get('desc') or s.get('description'),
                    cast_qty=s.get('cast_qty', 1), stone_count=sum(x['qty'] for x in s.get('stones', [])),
                    stones=s.get('stones', []), bom=s.get('bom', []),
                    sizes=dict(ring_us=[5.5, 6.0, 6.5], custom='US 3-13 on request') if s['kind'] == 'ring' else None,
                    images=dict(with_stones=f'img/{slug}_g_34.jpg', top=f'img/{slug}_g_top.jpg', no_stones=f'img/{slug}_n_34.jpg',
                                metal={m: f'img/metal/{slug}_{m}.jpg' for m in ('silver', 'yellow', 'rose', 'white')}),
                    variants=variants, scores=dict(beauty=r.get('beauty'), castability=r.get('cast')),
                    legacy=not bool(s.get('set')))
        items.append(item)
        if s.get('set'):
            by_set.setdefault(s['set'], []).append((s, item))
    th = themes()
    sets = []
    for sid in sorted(by_set):
        members = by_set[sid]
        n = len(members)
        set_price = {}
        for mk in metals:
            tot = 0.0
            n_cast = sum(s.get('cast_qty', 1) for s, _ in members)
            single = 0.0
            for s, _ in members:
                tot += costs.breakdown(s, True, mk, pieces_in_order=n, castings_in_order=n_cast)['subtotal']
                single += costs.price(costs.breakdown(s, True, mk))['price']
            b = dict(subtotal=round(tot, 2))
            p = costs.price(b)['price']
            set_price[mk] = dict(subtotal=b['subtotal'], at_cost=costs.price(b, 0)['price'], price=p,
                                 bought_separately=int(single), saving=int(single - p))
        sets.append(dict(id=sid, theme=th.get(sid, {}).get('theme', sid), description=th.get(sid, {}).get('description', ''),
                         pieces=[i['id'] for _, i in members], piece_count=n, set_price=set_price))
    out = dict(schema=2, brand='Petal & Wing', collection='Petal & Wing', currency='USD',
               cost_basis='Estimated making cost (metal, casting, setting, stones, plating, findings, packaging, shipping, card fees) '
                          'from jewelry/costs.json; price adds the markup shown. Estimates, not quotes.',
               markup_pct=costs.C['markup_pct'], metals=metals,
               sizes=dict(ring_us_default=[5.5, 6.0, 6.5], wrist_in=6.5, ankle_in=7.5, necklace_in=[16, 18]),
               sets=sets, items=items)
    json.dump(out, open(os.path.join(HERE, '..', 'catalog.json'), 'w'), separators=(',', ':'))
    print(len(items), 'items;', len(sets), 'sets;', round(os.path.getsize(os.path.join(HERE, '..', 'catalog.json')) / 1e6, 2), 'MB')


if __name__ == '__main__':
    main()
