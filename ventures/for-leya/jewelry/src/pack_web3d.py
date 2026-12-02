#!/usr/bin/env python3
"""Pack the web 3D models into one file per set for the store.

    python3 pack_web3d.py              # after export_web3d.py --all (reads web3d/*.glb and *.anchors.json)

The site's static host allows a limited number of files (platform/pages/cloudflare/README.md),
so the ~700 per-piece GLBs ship as one pack per set instead of one file each:

  ../../store/web3d/<set>-pack.glb   the set's GLBs back to back (each one a whole, valid GLB)
  ../web3d-index.json                {slug: {pack, offset, length, type, kb}} plus every piece's anchors

The store's viewer fetches just its piece with an HTTP Range request (bytes offset..offset+length-1),
or the whole pack when the host ignores Range, and parses the slice as a GLB. Pieces outside a set
(the standalone designs) go in `extra-pack.glb`.
"""
import glob, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'web3d')
STORE = os.path.normpath(os.path.join(HERE, '..', '..', 'store', 'web3d'))
INDEX = os.path.normpath(os.path.join(HERE, '..', 'web3d-index.json'))


def pack_name(slug):
    m = re.match(r'^(s\d{2})-', slug)
    return f"{m.group(1) if m else 'extra'}-pack.glb"


def main():
    os.makedirs(STORE, exist_ok=True)
    groups = {}
    for glb in sorted(glob.glob(os.path.join(SRC, '*.glb'))):
        slug = os.path.basename(glb)[:-4]
        groups.setdefault(pack_name(slug), []).append(slug)
    # Drop packs from an earlier run that no longer have members.
    for old in glob.glob(os.path.join(STORE, '*-pack.glb')):
        if os.path.basename(old) not in groups:
            os.remove(old)
    index = {}
    for name, slugs in sorted(groups.items()):
        out = bytearray()
        for slug in slugs:
            data = open(os.path.join(SRC, f'{slug}.glb'), 'rb').read()
            assert data[:4] == b'glTF', f'{slug}.glb is not a GLB'
            # 4-byte alignment keeps each GLB's own chunk alignment valid inside the pack.
            while len(out) % 4:
                out.append(0)
            entry = dict(pack=f'web3d/{name}', offset=len(out), length=len(data), kb=round(len(data) / 1024))
            ap = os.path.join(SRC, f'{slug}.anchors.json')
            if os.path.exists(ap):
                a = json.load(open(ap))
                entry.update(type=a.get('type'), anchor=a.get('anchor'), bounds_m=a.get('bounds_m'))
            index[slug] = entry
            out += data
        open(os.path.join(STORE, name), 'wb').write(out)
        print(f'{name:18s} {len(slugs):3d} models {len(out) / 1048576:6.2f} MB')
    json.dump(dict(schema=1, about=__doc__.strip().splitlines()[0], models=index),
              open(INDEX, 'w'), indent=None, separators=(',', ':'))
    print(f'{len(index)} models in {len(groups)} packs; index {os.path.relpath(INDEX, HERE)}')


if __name__ == '__main__':
    main()
