# CI perf, 2026-11-30: the Pages build caches the Shed gallery search (P064)

Every Pages build job ran `make-gallery.mjs` cold, because a fresh runner has no
`.gallery-stamp` (19 s median per job, 2026-11-08; about 12 s since the worker-thread
change). `priv-portfolio-pages.yml` now hashes the search inputs with the script's
own `inputsHash()` (plus `node --version`), restores `gallery-data.mjs` and
`.gallery-stamp` cached under that key, and saves them after a cold search on a
non-PR run.

## Why the output is cached, not only the stamp

The backlog row suggested caching the stamp alone. That skips the search but keeps
the *committed* `gallery-data.mjs`, which can lag main when a lane changes prices
without regenerating it, so a deploy would ship stale cards. Caching the output with
the stamp means a hit restores exactly what the search writes for those inputs.

## Reading (local, `main` at 431c17c61)

| run | wall |
|---|---|
| key step (`inputsHash()` via `node -e`) | 0.07 s |
| `make-gallery.mjs`, no stamp | 11.9 s |
| `make-gallery.mjs` after restoring output + stamp | 0.06 s (prints "skipping the search") |
| `make-gallery.mjs --check` | 11.8 s, "gallery-data.mjs is current" |

The cold write left `gallery-data.mjs` byte-identical to the committed file, so the
search is deterministic for a given input set. The CI after-number (`ci_profile.py
--steps`) is for a later run: the first hit needs one non-PR build to save the entry.
