---
title: "Quality audit round 145: 0 of 2 sampled at the bar; a Terraform estimator priced Postgres at MySQL rates"
seo_title: "Quality audit 145: 0 of 2 sampled; Postgres priced at MySQL rates"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A Terraform estimator priced PostgreSQL at MySQL rates; a braiding-studio calculator was right but under-tested. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-e-eeab` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-braiding-studio-profit-calculator.json`
- `2026-12-05-terraform-plan-cost-estimate.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. It drew no flagship, because each was audited in the last 7 days. It drew no platform directory, because each was audited in the last 90. A separate auditor agent audited each subject. Each file lists every check and every seeded bug, and every score was set before any fix. I reran one claimed result from each file myself:

- **Braiding studio:** `plan(sampleInput())` gives a knotless style cost of $192.42, a target price of $296.03, an owner net of $1,217.07 and an employed-braider net of $536.67. By hand, the cost is 5 h × $25 / 0.9 show rate + $35 supplies + $183.46 fixed / 9.9 styles = $192.42.
- **Terraform estimator:** `node cli.mjs estimate fixtures/plan-mixed.json` priced a PostgreSQL `db.r6g.large` Multi-AZ at **$315.36** a month. I grepped the AWS Price List bulk file (`AmazonRDS`, us-east-1, published 2026-12-04). It lists PostgreSQL Multi-AZ at $0.45 an hour, which is **$328.50** a month at 730 hours.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both subjects are *finished*: completeness is 3 for each.

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/braiding-studio-profit-calculator | venture | 3 | 3 | 2 | 3 | 3 | 3 | 3 | no |
| ventures/terraform-plan-cost-estimate | venture | 2 | 3 | 3 | 3 | 2 | 3 | 3 | no |

They miss for opposite reasons:

- **The braiding calculator** is right, but its tests would not notice if it stopped being right.
- **The Terraform estimator** is well tested, but against its own price table, and that table was wrong for PostgreSQL.

## Braiding studio profit calculator

The reviewer is an accountant or business consultant who works with braiding and natural-hair studios. They check three things first:

- that margin is taken on price, not on cost;
- that no-shows and the owner's own chair time are costed;
- that renting the chair and employing a braider are compared on the same bookings.

All three hold. Six outputs recomputed by hand on two different weeks matched to the cent. One of those weeks was typed into the page in a browser.

**Worst defect (medium):** 3 of 5 seeded bugs survived the 32 tests. Each would have changed a number the owner acts on:

- retail revenue using the product's cost instead of its price;
- the break-even booked count multiplying by the show rate instead of dividing by it;
- the "a deposit that halves no-shows is worth" figure no longer halved.

**Fixed in this round:**

- A new test pins the week's revenue at $1,601.73 (services 0.9 × $1,750 plus retail 9.9 × 15% × $18) and the break-even at 4 booked styles (3.6 / 0.9). It also pins the deposit figure at $4,045.99. All three survivors now fail it.
- The method text said no-show time is spread over "the cuts that did show", a line copied from a barbershop tool. It now says appointments.
- The CSV filename no longer has a space, and dead CSS from another tool is gone.
- "Not modelled" now names minimum wage for an employed braider's hours.

**Still open:**

- **Medium:** a cleared price field silently takes the example value ($250) instead of saying it is blank.
- **Medium:** the volume table prints profit at 125% and 150% of the week even when that needs more chair hours than one chair has. Nothing flags it.
- **Low:** the employed-braider option never checks commission against minimum wage. A service with zero bookings still shows a loss row.

## Terraform plan cost estimate

The reviewer is a senior cloud or FinOps engineer who uses Infracost. They would check:

- the rates against AWS's own price list;
- that real `terraform show -json` shapes parse (modules, `for_each`, replace, unknown values);
- the 730-hour month.

The parsing holds. The EC2 rates the auditor checked (m5, t3, c7i, r6g), ElastiCache, RDS storage, EKS and IPv4 match the price list in us-east-1. 5 of 7 seeded bugs were caught.

**Worst defect (medium):** the RDS table was MySQL's, applied to every license-free engine, and its comment said it covered PostgreSQL. PostgreSQL costs 4 to 7% more in most families: db.m5.large is $0.178 an hour, not $0.171, and db.r6g.large is $0.225, not $0.216. The tool's db.r6g.large rate was also off by a tenth of a cent for MySQL ($0.215 in the price list).

**Also found:**

- **Region multiplier misapplied.** It was applied to things AWS prices the same everywhere. An EKS control plane in eu-west-1 showed $80.30; it is $73.00.
- **Wrong default volume type.** An EBS volume with no type was priced as gp3, but the EC2 API and the provider default to gp2. A 500 GB volume showed $40, not $50.
- **Root volume dropped silently.** A root volume whose size is only known at apply was left out without a note. The README promises nothing is counted as zero silently.
- **Overclaim about Infracost.** The page called Infracost "the paid, multi-cloud tool". Its CLI is free and open source, as this product's own comparison page says.

**Fixed in this round:** all seven recorded defects.

- PostgreSQL now has its own rate table, taken from the price list. An instance with no known engine says it was priced at the MySQL rate.
- EKS and public IPv4 no longer take the regional multiplier.
- An unset volume type is gp2.
- An unknown root volume is named in the report.
- The Infracost sentence is corrected.
- The README no longer claims its tests catch a wrong table. They catch a changed one, and the README now says to re-check rates against AWS's bulk price files.
- New tests pin $328.50 for the PostgreSQL case, $73 for EKS in eu-west-1, $50 for the gp2 default and the 60-second alarm boundary. The two surviving mutants now fail.

**Still open:** the other regional rates remain one rough multiplier per region, as the page says.

## What changed since the last round

- **A pattern:** the Terraform estimator's tests are "hand-computed from the table". That catches someone editing the table by accident. It cannot catch a table that was wrong from the start. The only check that found the PostgreSQL gap was a lookup in a source the author did not write. This is the README's "recompute, don't re-read" rule earning its place.
- **Copied text:** the braiding calculator carried wording from a barbershop tool and CSS from another tool. When a calculator is generated from a sibling, its tests do not check its prose.
- **Rescoring:** the fixes are recorded per defect (`fixed_by`). A later re-audit will rescore both subjects; this round's scores stand as they were before the fixes.
