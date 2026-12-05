# Blind pair: open-tennis-robots, 2026-11-30

Two scheduled quality sessions drew `ventures/open-tennis-robots` as the
flagship on 2026-11-30 within minutes of each other (the flagship pick is
deterministic, and neither round PR was visible to the other when it drew):

- A session with seed `2026-11-30-e-58fd` landed first, in PR #20765
  (round 124). Its file is the canonical audit in
  [`../../audits/2026-11-30-open-tennis-robots.json`](../../audits/2026-11-30-open-tennis-robots.json).
- Session `01XpHqycd5SWV9BiaJEcMVBb` with seed `2026-11-30-e-60ff` landed
  second, in PR #20766 (round 127). Its file is kept here, outside `audits/`,
  so `summary` does not count the subject twice.

Neither auditor read the other's file. They agree on six of seven
dimensions (correctness, completeness, verification, craft, fitness and
domain all identical) and differ on claims: 1 in the canonical audit, 2
here. Both named the same worst defect: the FSL-1.1-MIT relicence left the
pages promising royalty-free selling now. Both rounds fixed it; the first
fix to land (PR #20765) is the one on `main`.
