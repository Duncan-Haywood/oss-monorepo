"""Write ../catalog.json: one entry per design for the Petal & Wing storefront.

    python3 make_store_catalog.py        # after build.py (reads out/<slug>/spec.json and ../../jewelry ranking)

cost_estimate_usd is the estimated cost to have ONE piece made (casting + stone setting + CZ/lab stones), from the
Dec 2026 vendor research in README: consumer casting about $35-120 per ring, setting about $3-10 per stone.
It is a making-cost estimate for quoting, not a retail price.
"""
import json, os, glob
HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(HERE, 'out')
RANK = os.path.join(HERE, 'ranked.json')


def cost(grams, stones, kind):
    base_lo, base_hi = (35, 90) if kind == 'ring' else (60, 180)
    cast = (base_lo + 1.5 * grams, base_hi + 4.0 * grams)        # service fee + sterling by weight
    setting = (3.0 * stones, 10.0 * stones)                       # per-stone setting labour
    gems = (0.3 * stones, 2.0 * stones)                           # CZ / lab stones, calibrated sizes
    lo, hi = cast[0] + setting[0] + gems[0], cast[1] + setting[1] + gems[1]
    return [int(round(lo / 5) * 5), int(round(hi / 5) * 5)]


def main():
    ranked = {r['slug']: r for r in json.load(open(RANK))} if os.path.exists(RANK) else {}
    items = []
    for f in sorted(glob.glob(os.path.join(SPECS, '*', 'spec.json'))):
        s = json.load(open(f))
        slug = s['id']
        r = ranked.get(slug, {})
        kind = s['kind']
        stones = sum(x['qty'] for x in s.get('stones', []))
        variants = [dict(id='with-stones', name='With stones', grams_925=s['gems']['grams_925'],
                         cost_estimate_usd=cost(s['gems']['grams_925'], stones, kind)),
                    dict(id='silver-only', name='All silver (domed silver in place of each stone)',
                         grams_925=s['nogems']['grams_925'], cost_estimate_usd=cost(s['nogems']['grams_925'], 0, kind))]
        opts = [dict(id='metal', name='Metal', values=['Sterling silver 925'])]
        if kind == 'ring':
            opts.append(dict(id='ring_size', name='Ring size (US)', values=[f'{x/2:g}' for x in range(6, 23)], default='6'))
        colours = sorted({x['color'] for x in s.get('stones', [])})
        if colours:
            opts.append(dict(id='stone_colours', name='Stone colours', values=colours,
                             note='Any stone of the same shape and size fits; colours can be swapped.'))
        items.append(dict(id=slug, name=s['title'], type=kind, rank=r.get('rank'), tier=r.get('tier'),
                          description=r.get('desc') or s.get('description'), stone_count=stones,
                          stones=s.get('stones', []), variants=variants, options=opts,
                          scores=dict(beauty=r.get('beauty'), castability=r.get('cast')),
                          made_to_order=True, lead_time_note='Cast and set to order by an outside casting house.'))
    items.sort(key=lambda i: (i['rank'] or 999, i['id']))
    out = dict(line='Petal & Wing jewelry', currency='USD', units='mm, grams',
               cost_basis='cost_estimate_usd = estimated cost to have one piece made (casting + setting + stones), '
                          'not a retail price; see jewelry/README.md "Getting a one-off made".',
               items=items)
    json.dump(out, open(os.path.join(HERE, '..', 'catalog.json'), 'w'), indent=1)
    print(len(items), 'items')


if __name__ == '__main__':
    main()
