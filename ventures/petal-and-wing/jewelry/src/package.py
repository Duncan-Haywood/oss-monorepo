"""Collect built designs + agent reports into a ranked deliverable folder and zip.

python3 package.py            # after `python3 build.py` and `python3 render_all.py`
"""
import csv, glob, json, os, re, shutil, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
PNG = os.path.join(HERE, 'render', 'png')
DEL = os.path.join(HERE, 'deliverable')


def read_reports():
    rep = {}
    for f in glob.glob(os.path.join(HERE, 'reports', '*.txt')):
        for line in open(f):
            parts = [p.strip() for p in line.split('|')]
            if len(parts) < 4:
                continue
            nums = lambda s: float(re.findall(r'[\d.]+', s)[0]) if re.findall(r'[\d.]+', s) else None
            rep[parts[0]] = dict(status=parts[1], beauty=nums(parts[2]), cast=nums(parts[3]),
                                 summary=parts[-1], agent=os.path.basename(f)[:-4])
    return rep


def main():
    rep = read_reports()
    rows = []
    for d in sorted(glob.glob(os.path.join(OUT, '*'))):
        sp = os.path.join(d, 'spec.json')
        if not os.path.exists(sp):
            continue
        s = json.load(open(sp))
        slug = s['id']
        r = rep.get(slug, {})
        if r.get('status', '').upper().startswith('DROP'):
            continue
        g, n = s['gems'], s['nogems']
        ok = g['parts'] == 1 and n['parts'] == 1 and max(g['bridges_mm'] + n['bridges_mm'] + [0]) <= 1.5
        thin = max(g['thin_p1_p5_mm'][2] if len(g['thin_p1_p5_mm']) > 2 else 0,
                   n['thin_p1_p5_mm'][2] if len(n['thin_p1_p5_mm']) > 2 else 0)
        stones = s.get('stones', [])
        nst = sum(x['qty'] for x in stones)
        score = (r.get('beauty') or 5) + 0.35 * (r.get('cast') or 6) - (2 if not ok else 0) - (1 if thin > 0.05 else 0)
        rows.append(dict(slug=slug, title=s['title'], kind=s['kind'], desc=r.get('summary') or s['description'],
                         beauty=r.get('beauty'), cast=r.get('cast'), score=round(score, 2), ok=ok, thin=thin,
                         g_gems=g['grams_925'], g_nogems=n['grams_925'], stones=nst, stone_list=stones,
                         height=g.get('top_height_mm'), bbox=g['bbox_mm'], src=s.get('source'), dir=d))
    rows.sort(key=lambda r: (-r['score'], r['slug']))
    if os.path.exists(DEL):
        shutil.rmtree(DEL)
    os.makedirs(DEL)
    top_n = 70
    for i, r in enumerate(rows):
        r['rank'] = i + 1
        r['tier'] = 'recommended' if i < top_n else 'also-built'
        r['folder'] = f"{r['tier']}/{i + 1:03d}-{r['slug']}"
        dst = os.path.join(DEL, r['folder'])
        os.makedirs(dst)
        for f in glob.glob(os.path.join(r['dir'], '*')):
            base = os.path.basename(f)
            os.symlink(f, os.path.join(dst, base))  # zip reads through; avoids a second 3 GB copy
        for v, name in (('g_34', 'preview_with-gems.png'), ('g_top', 'preview_top.png'), ('n_34', 'preview_no-gems.png')):
            p = os.path.join(PNG, f"{r['slug']}_{v}.png")
            if os.path.exists(p):
                os.symlink(p, os.path.join(dst, name))
        with open(os.path.join(dst, 'stones.txt'), 'w') as fh:
            fh.write(f"{r['title']}  ({r['slug']})\n{r['desc']}\n\nStones to source (calibrated sizes, mm):\n")
            for x in r['stone_list']:
                fh.write(f"  {x['qty']:3d} x {x['shape']:9s} {x['size_mm']:>7s}  {x['color']:10s} setting: {x['setting']}\n")
            fh.write(f"\nSterling weight: {r['g_gems']} g (with-gems model), {r['g_nogems']} g (no-gems model)\n")
    with open(os.path.join(DEL, 'catalogue.csv'), 'w', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['rank', 'tier', 'folder', 'title', 'type', 'beauty_1to10', 'castability_1to10', 'grams_with_gems',
                    'grams_no_gems', 'stone_count', 'height_off_finger_mm', 'description'])
        for r in rows:
            w.writerow([r['rank'], r['tier'], r['folder'], r['title'], r['kind'], r['beauty'], r['cast'], r['g_gems'],
                        r['g_nogems'], r['stones'], r['height'], r['desc']])
    # source so any design can be rebuilt at any size
    src = os.path.join(DEL, 'source')
    os.makedirs(src)
    for f in ['jlib.py', 'designs.py', 'catalog.py', 'build.py', 'make_size.py']:
        if os.path.exists(os.path.join(HERE, f)):
            shutil.copy(os.path.join(HERE, f), src)
    for sub in ('overrides', 'new'):
        shutil.copytree(os.path.join(HERE, sub), os.path.join(src, sub), ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copy(os.path.join(HERE, 'DELIVERABLE_README.md'), os.path.join(DEL, 'README.md'))
    json.dump([{k: v for k, v in r.items() if k not in ('dir', 'stone_list')} for r in rows],
              open(os.path.join(HERE, 'ranked.json'), 'w'), indent=1)
    sizes = {}
    for part, include in (('top70', 'recommended'), ('more', 'also-built')):
        zp = os.path.join(HERE, f'petal-and-wing-{part}.zip')
        with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for root, _, files in os.walk(DEL):
                rel_root = os.path.relpath(root, DEL)
                if rel_root.split(os.sep)[0] in ('recommended', 'also-built') and rel_root.split(os.sep)[0] != include:
                    continue
                for f in files:
                    full = os.path.join(root, f)
                    z.write(full, os.path.join('petal-and-wing', os.path.relpath(full, DEL)))
        sizes[part] = round(os.path.getsize(zp) / 1e6, 1)
    print(len(rows), 'designs;', sum(r['tier'] == 'recommended' for r in rows), 'recommended;',
          sum(not r['ok'] for r in rows), 'with connectivity issues; zips MB', sizes)


if __name__ == '__main__':
    main()
