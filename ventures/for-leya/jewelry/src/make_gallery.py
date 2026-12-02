"""Builds gallery/ : one 3-view sprite JPG per design + data.json for the picker page."""
import json, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
G = os.path.join(HERE, 'gallery')
os.makedirs(os.path.join(G, 'img'), exist_ok=True)
ranked = json.load(open(os.path.join(HERE, 'ranked.json')))
out = []
for r in ranked:
    ims = []
    for v in ('g_34', 'g_top', 'n_34'):
        p = os.path.join(HERE, 'render', 'png', f"{r['slug']}_{v}.png")
        ims.append(Image.open(p).convert('RGB').resize((360, 360), Image.LANCZOS) if os.path.exists(p)
                   else Image.new('RGB', (360, 360), 'white'))
    sheet = Image.new('RGB', (1080, 360), 'white')
    for i, im in enumerate(ims):
        sheet.paste(im, (i * 360, 0))
    sheet.save(os.path.join(G, 'img', f"{r['slug']}.jpg"), quality=82, optimize=True)
    spec = json.load(open(os.path.join(HERE, 'out', r['slug'], 'spec.json')))
    out.append(dict(rank=r['rank'], slug=r['slug'], title=r['title'], kind=r['kind'], desc=r['desc'],
                    beauty=r['beauty'], cast=r['cast'], tier=r['tier'], g=r['g_gems'], gn=r['g_nogems'],
                    stones=r['stones'], h=r['height'], folder=r['folder'], new=r['slug'][:1] == 'b' and r['slug'][3:4] == '-',
                    sl=[f"{x['qty']}× {x['shape']} {x['size_mm']} {x['color']}" for x in spec.get('stones', [])]))
json.dump(out, open(os.path.join(G, 'data.json'), 'w'))
print(len(out), 'cards;', round(sum(os.path.getsize(os.path.join(G, 'img', f)) for f in os.listdir(os.path.join(G, 'img'))) / 1e6, 1), 'MB images')
