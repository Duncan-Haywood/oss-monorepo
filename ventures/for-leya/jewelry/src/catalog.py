"""Loads the full catalogue: designs.py, then new/*.py (new designs), then overrides/*.py (replace by slug)."""
import glob, importlib.util, os
HERE = os.path.dirname(os.path.abspath(__file__))


def load_all():
    import designs
    base = list(designs.REG)
    for e in base:
        e.setdefault('source', 'designs.py')
    for sub in ('new', 'overrides', 'sets'):
        for f in sorted(glob.glob(os.path.join(HERE, sub, '*.py'))):
            if f.endswith('__init__.py'):
                continue
            before = len(designs.REG)
            spec = importlib.util.spec_from_file_location(f'{sub}_{os.path.basename(f)[:-3]}', f)
            try:
                mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
            except Exception as ex:
                print(f'!! failed to load {f}: {ex}')
                del designs.REG[before:]
                continue
            for e in designs.REG[before:]:
                e['source'] = os.path.relpath(f, HERE)
    out = {}
    for e in designs.REG:
        out[e['slug']] = e  # later registrations (new/, overrides/) win
    return out
