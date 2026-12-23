# Zensar · Enterprise Agreements · EMEA Quote-to-Cash Health
**[Live Interactive Dashboard](https://emea-quote-to-cash-compass.lovable.app)** · **[Data Model](DATA_MODEL.md)** · **[Hidden Finding Note](FINDING_NOTE.md)** · **[Synthetic Data Generator](generate.py)**

> *100% synthetic dataset (~150K rows) modelled on a Zensar Technologies Limited Business Analyst (Enterprise Agreements) job description. Not Zensar or Cisco data; no affiliation or endorsement implied.*
> **Disclaimer:** 100% synthetic dataset — no real Zensar Technologies or Cisco figures. Built for portfolio demonstration.

An interactive Quote-to-Cash (Q2C) health dashboard for **EMEA Enterprise Agreements (EA)**, designed for Enterprise Sales, Finance & Billing Operations, Cisco Delivery & Fulfillment, EA Commercial & Licensing, IT Systems & Integration, and Compliance & Audit Assurance teams.

## Dashboard Views

1. **Q2C health (Header KPI row):** Order-to-bill cycle time (hero metric with quarterly series), Net EA bookings, unbilled provisioned backlog (rebuilt as point-in-time stock), end-to-end Q2C cycle time, pricing error rate, and ERP/CRM data integrity score (`SFDC`, `SAP`, `ORACLE`). Partial-quarter deltas compare against the same elapsed days of the prior quarter.
2. **Quote-to-Cash funnel:** Quoted → Provisioned → Billed (with Cancelled shown separately), line counts, step conversion rates, and pill filters for period, country, enterprise tier, Cisco architecture, and sales rep level.
3. **Billing & integration health:** Side-by-side comparison of order-to-bill worst movers (country × source channel, latest 2 quarters vs prior 2 quarters) and record-level integration sync failure rate (`failed ÷ processed`) across all 7 source channels. Clicking a bar follows that country and channel on the sync trend.
4. **Source channels:** Pricing error rate and rework rate by source channel with order line volume on the secondary axis.
5. **Escalations & compliance:** Escalations resolved within SLA (`1 − AVG(sla_breached_flag)`) and CCWR licensing compliance rate by country against a 95% target line.

## Live BigQuery Data Source

All dashboard metrics are queried live through the server-side BigQuery connector (`src/lib/q2c/bq.server.ts` and `src/lib/q2c/queries.server.ts`):

- **Project & dataset:** `project-1869f19e-35ce-478b-96f.DA_with_AI`
- **Location:** `asia-south1`
- **Window:** 1 April 2025 – 30 September 2026 (`Q3 2026` in progress, cut-off **12 September 2026**)

## Repository Guide

- [`DATA_MODEL.md`](./DATA_MODEL.md) — 11-table star schema (7 dimensions, 4 facts, 150,449 rows), grain definitions, job-ad traceability matrix, and KPIs grouped by stakeholder team.
- [`FINDING_NOTE.md`](./FINDING_NOTE.md) — Standalone analysis note documenting the buried country × channel finding, kept strictly separate from the dashboard so the UI shows the slice and numbers rather than spoiling the conclusion.
- [`generate.py`](./generate.py) — Reproducible standard-library Python generator (seed `42`) that writes all 11 synthetic CSV tables into `data/`.
- `data/` — Local CSV output produced by running `python generate.py` (the live deployed app reads directly from BigQuery `DA_with_AI`).

## Local Development

```sh
# 1. Regenerate the 11 synthetic CSV tables into data/
python generate.py

# 2. Install dependencies & run the app locally
npm install
npm run dev

# 3. Run unit tests & production build
npm test
npm run build
```

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/1067c82f-7236-42ac-ad36-eb916b6f1faa).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: push to `main` on GitHub and changes sync back into Lovable.
