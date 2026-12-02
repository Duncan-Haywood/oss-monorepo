#!/usr/bin/env python3
"""Agent tool: build + check + render ONE design, under a shared concurrency limit.

  python3 jtool.py check <slug>     build STLs, print stats JSON, render 3 views, write a sheet PNG
  python3 jtool.py list              list slugs and their source files

The sheet PNG (path printed) shows: with-gems 3/4 view | with-gems top view | no-gems 3/4 view.
Pass criteria printed under "verdict": one connected part in both variants, bridges <= 1.5 mm,
under 4% of surface thinner than 0.5 mm (7% with bead/flush-set stones, whose drilled seat edges are thin by nature) (thin_p1_p5_mm = [p0.5, p5, fraction<0.5]), rings stand <= 9 mm off the finger, weight sensible.
"""
import fcntl, json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
SLOTS = 3


def slot():
    os.makedirs(os.path.join(HERE, '.locks'), exist_ok=True)
    while True:
        for i in range(SLOTS):
            f = open(os.path.join(HERE, '.locks', f'slot{i}'), 'w')
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return f
            except BlockingIOError:
                f.close()
        time.sleep(0.5)


def main():
    cmd = sys.argv[1]
    sys.path.insert(0, HERE)
    if cmd == 'list':
        import catalog
        for s, e in catalog.load_all().items():
            print(f"{s:40s} {e['kind']:9s} {e.get('source')}")
        return
    slug = sys.argv[2]
    lock = slot()
    try:
        import build
        os.makedirs(build.OUT, exist_ok=True); os.makedirs(build.RJ, exist_ok=True)
        tag, st, dt = build.build_one((0, slug))
        if st != 'ok':
            print(json.dumps(dict(slug=slug, status=st))); sys.exit(1)
        subprocess.run([sys.executable, os.path.join(HERE, 'render_all.py'), '--exact', slug], check=True,
                       stdout=subprocess.DEVNULL)
    finally:
        lock.close()
    spec = json.load(open(os.path.join(build.OUT, slug, 'spec.json')))
    from PIL import Image
    P = os.path.join(HERE, 'render', 'png')
    ims = [Image.open(os.path.join(P, f'{slug}_{v}.png')) for v in ('g_34', 'g_top', 'n_34')]
    sheet = Image.new('RGB', (1920, 640), 'white')
    for i, im in enumerate(ims):
        sheet.paste(im, (i * 640, 0))
    sheet = sheet.resize((1440, 480))
    sp = os.path.join(HERE, 'render', 'sheets', f'{slug}.png')
    os.makedirs(os.path.dirname(sp), exist_ok=True)
    sheet.save(sp)
    g, n = spec['gems'], spec['nogems']
    problems = []
    for k, v in (('with-gems', g), ('no-gems', n)):
        if v['parts'] != 1: problems.append(f'{k}: {v["parts"]} separate parts')
        if v['bridges_mm'] and max(v['bridges_mm']) > 1.5: problems.append(f'{k}: auto-bridge {max(v["bridges_mm"])} mm (parts not touching)')
        limit = 0.07 if (k == 'with-gems' and any(st.get('setting') in ('bead', 'flush') for st in spec.get('stones', []))) else 0.04
        if v['thin_p1_p5_mm'][2] > limit: problems.append(f'{k}: thin metal on {v["thin_p1_p5_mm"][2]*100:.0f}% of surface (<0.5 mm; check petal tips, prongs, slivers)')
        if v.get('top_height_mm') and v['top_height_mm'] > 9: problems.append(f'{k}: stands {v["top_height_mm"]} mm off finger')
    spec['verdict'] = 'PASS' if not problems else problems
    spec['sheet_png'] = sp
    print(json.dumps(spec, indent=1))


if __name__ == '__main__':
    main()
