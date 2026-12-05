# einvoice-pro tests: the hand-written hashes and the KSeF character walk (2026-11-30)

Perf track, bet #3 (e-invoice fix-and-explain), slug `einvoice-pro-tests-perf`.
The 2026-11-29 pass (`einvoice-pro-app-revisit-perf-2026-11-29.md`) read the
suite's per-file times as flat and left it. This pass profiled the slowest
files instead, and the time was in product code the browser page also runs.

## Reading

- `run_venture_tests.py --times 20`: einvoice-pro 43.7 s (contended run,
  2026-11-28), no suite perf pass on record. Alone: 16.6 s wall, 306 files
  (`node --test`, 4 cores), so the wall is mostly Node start-up and will not
  move much.
- Serial per-file times (each file alone, `node --test <file>`, scratch
  script): 56.0 s summed; 182 files at or under 150 ms (start-up floor about
  100 ms). Slowest: `zatca-stamp.test.mjs` 1,434 ms, `fa3.test.mjs` 1,194 ms,
  `hungary-nav.test.mjs` 778 ms.
- `node --cpu-prof`, self time summed per function:
  - `fa3.test.mjs`: 883 of 1,163 ms in `checkKsefTransport`. The PL-019 walk
    calls `isKsefDiscouraged` (`DISCOURAGED.some` over 18 ranges) for every
    character, and the size-cap tests feed it 1 to 3 MB files.
  - `zatca-stamp.test.mjs`: 455 ECDSA verifications and 4,506 SHA-256 calls
    (6.2 MB). `mod` 337 ms, `sha256` 222 ms, `jDouble` 119 ms, `jAdd` 73 ms.
    Benchmark: verify 1.7 ms, SHA-256 40 ms per MiB.
  - `hungary-nav.test.mjs`: `rotl` + `keccakF` + `sha3_512Hex` 418 ms. SHA3-512
    with BigInt lanes: 1,333 ms per MiB.

## Change (same answers)

- `fa3.mjs`: one regex (`OUTSIDE_PLAIN`) proves a text holds only BMP
  characters that are XML Chars and outside every discouraged range; then the
  walk is skipped (it could find nothing). Otherwise the exact walk runs, with
  `cp >= 0x7f` before the range scan (no range starts below 0x7f).
- `sha3.mjs`: lanes as hi/lo halves in an Int32Array, same rho/pi/chi/iota.
- `zatca-stamp.mjs`: SHA-256 on plain locals (no per-block destructuring, no
  DataView reads, module-level schedule array). secp256k1: field reduction by
  folding (P = 2^256 - 0x1000003d1) instead of BigInt `%`; doubling in 7
  multiplications (same s = 4xy², m = 3x²); every addend in Shamir's loop is
  affine (P1, P2 and P1 + P2 computed once in affine), so additions use the
  z2 = 1 formula (11 multiplications, not 16); scalar bits read from a binary
  string instead of `k >> BigInt(i)`. The final affine point is unique, so the
  answer cannot depend on the intermediate representation.
- New test (`zatca-stamp.test.mjs`): public keys G and -G (private keys 1 and
  n - 1), which reach the two new branches (P1 = P2 doubles, P1 + P2 at
  infinity is skipped). It passes on the old code and the new.

## Verification

- SHA-256: 3,000 random inputs (0 to 700 bytes, and 100 kB) against
  node:crypto, 0 mismatches. SHA3-512: 2,000 random inputs and 1 MiB against
  node:crypto and the old code, 0 mismatches. ECDSA: the existing node:crypto
  cross-checks (random messages, wrong keys, compressed point) and the new
  G / -G test.
- `checkFa3`, old module against new: 6 FA(3) examples x 400 mutations
  (0 to 4 characters inserted from a pool of edge code points: C0/C1 controls,
  lone surrogates, U+FDD0-FDEF, U+nFFFE/F, astral), as string and as bytes,
  4,800 runs, 0 differences in findings or thrown errors (402 runs had PL-019).
- ZATCA's 45 signed samples (`eval/zatca-stamp-corpus.mjs` over phive-rules,
  `--node-crypto`): output identical apart from the `ms` field; 0 findings,
  all signatures valid by node:crypto too. Check time summed 184 -> 127 ms.
- `run_venture_tests.py einvoice-pro`: 2,910 tests pass (run record notes).

## After

| | before | after |
|---|---:|---|
| `zatca-stamp.test.mjs` alone | 1,434 ms | 1,096 ms |
| `fa3.test.mjs` alone | 1,194 ms | 279 ms |
| `hungary-nav.test.mjs` alone | 778 ms | 401 ms |
| SHA-256, 1 MiB | 40 ms | 14 ms |
| SHA3-512, 1 MiB | 1,333 ms | 97 ms |
| ECDSA verify (secp256k1) | 1.7 ms | 1.1 ms |
| suite alone, wall (4 cores) | 16.6 s | 15.4 s |
| serial sum over 306 files | 56.0 s | 53.0 s |

The wall moved little because the suite is 306 Node start-ups on 4 cores;
the gain is CPU freed on shared runners and a faster check on the page for
large FA(3) and NAV files.

## Not changed (ranked, for the next run)

1. Start-up: about 100 ms x 306 files is the floor. Fewer, larger test files
   would cut it, but that is a test reorganisation, not a perf fix; `node
   --test-isolation=none` is not in Node 22.23.
2. `pro/plans.mjs` imports `packages/billing/src/index.ts`; the first `.ts`
   import costs about 41 ms (type stripping start-up) in each of the ~37
   `pro/*` test files that reach it (~1.5 s CPU). Importing only the needed
   `.ts` module would trim the transform, not the start-up.
3. `facturae-signature.test.mjs`: 348 ms in `generateKeyPairSync` (fresh RSA
   test keys). A fixed test key would save it; left because fresh keys are the
   test's own choice.
4. `nfe.test.mjs`: 418 ms in `spawnSync` (a CLI test).
5. ECDSA: joint sparse form or the GLV endomorphism would cut additions or
   doublings further (another ~20 to 40%); verify is already 1.1 ms a file.
