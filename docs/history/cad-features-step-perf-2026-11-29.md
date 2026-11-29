# cad-features STEP reader: memory and time on drilled plates (2026-11-29)

Perf track run. Target: `ventures/jobshop-quote/packages/cad-features`, the
parser the jobshop-quote Worker (bet #2) runs on every STEP upload
(`apps/jobshop-quote/src/worker/ports/geometry.ts`; uploads up to 15 MB,
`MAX_FILE_BYTES`). A Cloudflare Worker isolate has 128 MB of memory.

## Reading

The package's own tests take 0.8 s, so the suite was not the target. What a
customer waits on is one `extractStep` call, and the fixtures are small
(the largest public STEP is 162 kB, 25 ms). A drilled plate written with the
test helper (`test/helpers/step-writer.ts`, n × n holes in three sizes)
showed the scaling:

| holes | file | before | heap after the call |
|------:|-----:|-------:|------:|
| 100 | 0.19 MB | 0.30 s | |
| 400 | 0.77 MB | 0.85 s | |
| 1,600 | 3.1 MB | 3.5 s | 1,218 MB |
| 6,400 | 13 MB | 42 s | |

With `node --max-old-space-size=128` (a stand-in for the Worker's limit) the
old reader ran out of memory on a 196-hole plate. A perforated or drilled
plate is an ordinary job-shop part, so that upload would have failed in the
Worker.

## Profile

`node --cpu-prof` on the 1,600-hole plate: 50 to 57% garbage collector,
then `len3` (Math.hypot on temporary vectors), `cylinders`, `sampleCurve`,
`cylinderPatchArea`. `--trace-gc` showed the heap climbing to 1.1 GB and
staying there: retained data, not only garbage. The cause is the circle
sampling: `FULL_CIRCLE_SAMPLES = 1440`, each sample a `{x, y, z}` object, and
a plain object of three doubles measured 106 bytes in this Node 22
(`--expose-gc`, 1 M objects), because V8 with pointer compression boxes each
double. Each hole's four circle edges are about 5,800 such objects, held by the
edge cache and the face loops until the body is measured.

## Change (`src/step.ts`)

1. **Packed points.** Edge samples and face loops are `Float64Array`s
   (x, y, z, ...: 24 bytes a point). `planarMoments`, `newell`,
   `vectorArea`, `cylinderPatchArea` and `cylinders` read them directly.
2. **No temporaries in the hot loops.** The circle sampler, the loop
   builder's duplicate-point test, the patch-area and cylinder loops computed
   each point through 4 to 8 throwaway vectors (`add3`, `sub3`, `scale3`,
   `cross3`, `norm3`). They are written out in the same operation order, so
   every floating-point result is bit-for-bit the same. `Math.hypot` is kept
   where `len3` was used (swapping it for `Math.sqrt` would change last bits).
3. **Grid index for cylinder grouping and hole axes.** Both were a linear
   `find` over all earlier groups (quadratic in holes). `AxisPointIndex`
   buckets the axis points in cells twice the largest match distance
   (10·max(1e-6, r·1e-6)), searches the 27 neighbouring cells, and returns the
   earliest-added match, as the linear `find` did. Non-finite points and
   cells fall back to the linear scan.

## Verification

- Same answers: `JSON.stringify(extractStep(...))` from the old and new
  `step.ts` compared on both public STEP fixtures and 300 random plates (mm,
  m and in; 1 to 31 holes; repeated radii; holes sharing an axis; extra rod
  bodies), plus 1,600-, 625- and 900-hole plates with cross holes in mm, in
  and m: 305 cases, 0 differences.
- `node --test test/*.test.ts`: 78 pass (one new: a 400-hole plate's
  cylinder groups, 400 hole axes and volume). `pnpm typecheck` and
  `biome check` clean. `apps/jobshop-quote` `pnpm test:unit`: 982 pass.

## After

Medians, old and new `step.ts` run in turn in separate processes, two rounds
(same container):

| input | before | after |
|------|------:|------:|
| nema-17 bracket (162 kB, real file) | 23 to 31 ms | 15 to 24 ms |
| 400-hole plate | 1.00 to 1.27 s | 0.51 to 0.59 s |
| 1,600-hole plate | 5.6 to 6.8 s | 2.3 to 2.5 s |
| 6,400-hole plate (single run) | 42 s | 15.6 s |

Heap after the 1,600-hole call: 1,218 MB → 82 MB. Under a 128 MB heap limit
the reader now finishes a 1,600-hole plate (2.9 s); before, 196 holes ran
out of memory.

## Not changed, ranked

1. **Analytic circles.** The memory and most of the remaining time are the
   1,440 samples per circle. Lines and circles integrate exactly (area,
   vector area, cylinder patch area), so circles need not be sampled at all
   for volume; the box needs only the arc's extremes. That changes volumes in
   the last rounded digit (it removes the polygon error), so it is a
   behaviour change with tests to re-pin, not a perf-track "same answers"
   change. Worth doing in a product run.
2. **Per-face streaming.** Planar faces are kept until the body's volume is
   summed; computing each face's flux when it is built would drop them
   early. Smaller win now that points are packed.
3. **IGES and DXF readers** were not profiled at scale (IGES fixtures: 300 kB
   in 15 ms).
