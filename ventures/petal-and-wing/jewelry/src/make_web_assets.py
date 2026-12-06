"""Web images and set data for the store's bundle pages.

    python3 make_web_assets.py     # after build.py, render_all.py and make_store_catalog.py

Writes, under ../../store/ (the folder the site serves):
  img/jewelry/sets/<set>-flatlay.webp   every piece of a set laid out on one blush card
  img/jewelry/pieces/<slug>.webp        one 600 px image per piece (with stones, 3/4 view)
  data/jewelry-sets.json                collections -> sets -> pieces, with per-metal prices
Inputs: render/png/<slug>_g_34.png and _g_top.png (render_all.py) and ../catalog.json.
"""
import json
import glob, os
from PIL import Image, ImageFilter, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'render', 'png')
STORE = os.path.join(HERE, '..', '..', 'store')
BG = (250, 240, 238)

def cut(path):
    im = Image.open(path).convert('RGBA')
    px = im.load(); w, h = im.size
    # white -> transparent with soft edge
    a = Image.new('L', im.size)
    ap = a.load()
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            d = 765 - (r + g + b)
            ap[x, y] = max(0, min(255, d * 6))
    im.putalpha(a)
    bb = a.getbbox()
    return im.crop(bb) if bb else im

def fit(im, bw, bh):
    s = min(bw / im.width, bh / im.height)
    return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)

def place(canvas, im, cx, cy, bw, bh):
    im = fit(im, bw, bh)
    x, y = int(cx - im.width / 2), int(cy - im.height / 2)
    sh = Image.new('RGBA', im.size, (120, 80, 90, 0))
    sh.putalpha(im.getchannel('A').point(lambda v: v * 0.22))
    sh = sh.filter(ImageFilter.GaussianBlur(10))
    canvas.alpha_composite(sh, (x + 8, y + 12))
    canvas.alpha_composite(im, (x, y))

def flatlay(sid, out):
    fs = {os.path.basename(f)[len(sid) + 1:-len('_g_34.png')]: f for f in glob.glob(f'{SRC}/{sid}-*_g_34.png')}
    top = lambda k: f'{SRC}/{sid}-{k}_g_top.png'
    W, H = 1600, 1200
    c = Image.new('RGBA', (W, H), BG + (255,))
    def get(k, view='34'):
        p = top(k) if view == 'top' else fs.get(k)
        return cut(p) if p and os.path.exists(p) else None
    def put(k, cx, cy, bw, bh, view='34'):
        im = get(k, view)
        if im: place(c, im, cx, cy, bw, bh)
    def row(items, cy, bh, maxw):
        items = [(k, v) for k, v in items if (fs.get(k) if v == '34' else os.path.exists(top(k)))]
        n = len(items)
        if not n: return
        step = min(maxw, (W - 120) / n)
        x0 = W / 2 - step * (n - 1) / 2
        for i, (k, v) in enumerate(items):
            put(k, x0 + i * step, cy, step - 30, bh, v)
    row([('tiara', '34')], 165, 270, 900)
    row([('station-necklace', 'top'), ('pendant', 'top')], 400, 240, 620)
    row([(k, '34') for k in sorted(fs) if k.startswith('ring')], 690, 240, 260)
    rest = ['bangle', 'cuff', 'chain-bracelet', 'studs', 'drops', 'anklet']
    rest += [k for k in sorted(fs) if not k.startswith('ring') and k not in rest + ['tiara', 'station-necklace', 'pendant']]
    row([(k, '34' if ('bangle' in k or 'cuff' in k) and fs.get(k) else 'top') for k in rest], 1000, 270, 300)
    c.convert('RGB').save(out, quality=86)

COLLECTIONS = {
    'Petal & Wing': ['s01', 's02', 's04', 's05', 's06', 's07', 's08', 's11', 's15', 's16', 's17', 's18', 's19'],
    'Sweetheart': ['s00', 's03', 's10', 's37', 's38', 's40', 's41', 's43'],
    'Princess': ['s09', 's12', 's34', 's35'],
    'Stardust': ['s13', 's14', 's29', 's33', 's39', 's45'],
    # 2026-12-02: the sets recovered from unmerged branches (docs/reports/2026-12-02-petal-and-wing-jewelry-recovery.md).
    'Garden': ['s20', 's21', 's22', 's23', 's24', 's25', 's26', 's27', 's28', 's30', 's31', 's32', 's36', 's42', 's44'],
}


def main():
    cat = json.load(open(os.path.join(HERE, '..', 'catalog.json')))
    sets_dir = os.path.join(STORE, 'img', 'jewelry', 'sets')
    pieces_dir = os.path.join(STORE, 'img', 'jewelry', 'pieces')
    os.makedirs(sets_dir, exist_ok=True)
    os.makedirs(pieces_dir, exist_ok=True)
    os.makedirs(os.path.join(STORE, 'data'), exist_ok=True)
    coll_of = {s: c for c, ss in COLLECTIONS.items() for s in ss}
    items = {i['id']: i for i in cat['items']}
    sets = []
    for s in cat['sets']:
        sid = s['id']
        flat = os.path.join(sets_dir, f'{sid}-flatlay.webp')
        if glob.glob(f'{SRC}/{sid}-*_g_34.png'):
            flatlay(sid, flat)
        pieces = []
        for slug in s['pieces']:
            it = items[slug]
            src = os.path.join(SRC, f'{slug}_g_34.png')
            img = None
            if os.path.exists(src):
                c = Image.new('RGBA', (600, 600), BG + (255,))
                im = fit(cut(src), 520, 520)
                c.alpha_composite(im, ((600 - im.width) // 2, (600 - im.height) // 2))
                c.convert('RGB').save(os.path.join(pieces_dir, f'{slug}.webp'), quality=80)
                img = f'img/jewelry/pieces/{slug}.webp'
            v = {x['metal']: x for x in it['variants'] if x['stones']}
            pieces.append(dict(slug=slug, name=it['name'], type=it['type'], stone_count=it['stone_count'],
                               grams_silver=v['silver']['grams'], image=img,
                               price={m: dict(at_cost=v[m]['at_cost'], price=v[m]['price']) for m in v},
                               sizes=it['sizes']))
        sets.append(dict(id=sid, title=s['theme'], collection=coll_of.get(sid, 'Petal & Wing'),
                         description=s['description'], piece_count=s['piece_count'],
                         image=f'img/jewelry/sets/{sid}-flatlay.webp' if os.path.exists(flat) else None,
                         complete=s['piece_count'] >= 15, set_price=s['set_price'], pieces=pieces))
    out = dict(schema=1, brand='Petal & Wing', currency='USD', markup_pct=cat['markup_pct'], metals=cat['metals'],
               cost_basis=cat['cost_basis'], sizes=cat['sizes'],
               collections=[dict(name=c, sets=[x for x in ss if any(y['id'] == x for y in sets)])
                            for c, ss in COLLECTIONS.items()],
               sets=sets)
    json.dump(out, open(os.path.join(STORE, 'data', 'jewelry-sets.json'), 'w'), indent=1, ensure_ascii=False)
    print(len(sets), 'sets', sum(len(s['pieces']) for s in sets), 'pieces')


if __name__ == '__main__':
    main()
