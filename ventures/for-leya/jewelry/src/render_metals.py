"""Metal-colour previews: python3 render_metals.py [slug ...]   (all built designs when no slug given)

Writes render/metal/<slug>_<metal>.png (3/4 view with stones) for silver, yellow, rose and white gold.
Reuses render_all.py's viewer and driver; only the metal material changes.
"""
import json, os, glob, socket, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ast  # noqa: E402


def _consts():
    """VIEWER_HTML, RENDER_MJS and COL from render_all.py, read without running it (it renders on import)."""
    tree = ast.parse(open(os.path.join(HERE, 'render_all.py')).read())
    out = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and getattr(node.targets[0], 'id', None) in ('VIEWER_HTML', 'RENDER_MJS', 'COL'):
            out[node.targets[0].id] = ast.literal_eval(node.value)
    return out


K = _consts()

METALS = {  # PBR base colours (linear-ish sRGB hex) for a metalness=1 material
    'silver': '#dfe1e6', 'yellow': '#f2c86b', 'rose': '#eab0a0', 'white': '#ecebe6'}
OUT = os.path.join(HERE, 'render', 'metal')


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(HERE, 'render'), exist_ok=True)
    viewer = K['VIEWER_HTML']
    viewer = viewer.replace("const silver=new THREE.MeshStandardMaterial({color:0xdfe1e6,metalness:1.0,roughness:0.22});",
                            "const silver=new THREE.MeshStandardMaterial({color:0xdfe1e6,metalness:1.0,roughness:0.22});\n"
                            "window.setMetal=(hex)=>{silver.color.set(hex);};")
    assert 'window.setMetal' in viewer, 'viewer changed: update render_metals.py'
    open(os.path.join(HERE, 'render', 'viewer_metal.html'), 'w').write(viewer)
    mjs = K['RENDER_MJS']
    mjs = mjs.replace('/render/viewer.html', '/render/viewer_metal.html').replace(
        "const imgs = await page.evaluate(async (j)=>await window.renderPiece(j.metal,j.stones,j.views), j);",
        "if (j.metalColor) await page.evaluate((c)=>window.setMetal(c), j.metalColor);\n"
        "  const imgs = await page.evaluate(async (j)=>await window.renderPiece(j.metal,j.stones,j.views), j);")
    open(os.path.join(HERE, 'render', 'render_metal.mjs'), 'w').write(mjs)
    slugs = sys.argv[1:] or sorted(os.path.basename(d) for d in glob.glob(os.path.join(HERE, 'out', '*')) if os.path.isdir(d))
    jobs = []
    for s in slugs:
        st = [dict(url=f'/render/jobs/{os.path.basename(f)}', color=K['COL'].get(f.rsplit('_st_', 1)[1][:-4], '#fff'))
              for f in sorted(glob.glob(os.path.join(HERE, 'render', 'jobs', f'{s}_st_*.stl')))]
        if not os.path.exists(os.path.join(HERE, 'render', 'jobs', f'{s}_metal_g.stl')):
            continue
        for name, hexc in METALS.items():
            jobs.append(dict(metal=f'/render/jobs/{s}_metal_g.stl', stones=st, views=[[1, -1.3, 1.1]],
                             metalColor=hexc, out=[os.path.join(OUT, f'{s}_{name}.png')]))
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=HERE,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    jf = os.path.join(HERE, 'render', f'jobs_metal_{os.getpid()}.json')
    json.dump(jobs, open(jf, 'w'))
    try:
        subprocess.run(['node', os.path.join(HERE, 'render', 'render_metal.mjs'), jf, str(port)], cwd=HERE, check=True,
                       stdout=subprocess.DEVNULL)
    finally:
        srv.terminate(); os.remove(jf)
    print(len(jobs), 'metal previews')


if __name__ == '__main__':
    main()
