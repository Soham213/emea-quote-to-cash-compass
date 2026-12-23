# Data Model — EMEA Enterprise Agreements Quote-to-Cash Star Schema

This document describes the 11-table star schema queried live by the dashboard via BigQuery (`src/lib/q2c/bq.server.ts` and `src/lib/q2c/queries.server.ts`).

- **Live BigQuery dataset:** `project-1869f19e-35ce-478b-96f.DA_with_AI` (location: `asia-south1`)
- **Calendar window:** 18 months — **1 April 2025 to 30 September 2026** (548 calendar days)
- **Current quarter:** **Q3 2026** (in progress), data cut-off **12 September 2026**
- **Total rows across 11 tables:** **150,449** (1,249 dimension rows + 149,200 fact rows)
- **Dataset nature:** 100% synthetic dataset generated for a portfolio exercise modelled on the Zensar Technologies Limited *Business Analyst, Enterprise Agreements (EA)* job description.

```mermaid
flowchart LR
  CAL["dim_calendar (548)"]
  CO["dim_country (10)"]
  CU["dim_customer (450)"]
  SU["dim_ea_suite (48)"]
  CH["dim_source_channel (7)"]
  EMP["dim_employee (180)"]
  SYS["dim_integration_system (6)"]

  Q2C["fact_q2c_orders (52,000)"]
  AUD["fact_ea_compliance_audits (42,000)"]
  SYNC["fact_integration_sync_logs (36,000)"]
  ESC["fact_escalations_uat (19,200)"]

  CAL --> Q2C
  CO --> Q2C
  CU --> Q2C
  SU --> Q2C
  CH --> Q2C
  EMP --> Q2C

  CAL --> AUD
  CO --> AUD

  CAL --> SYNC
  CO --> SYNC
  CH --> SYNC
  SYS --> SYNC

  CAL --> ESC
  CO --> ESC
```

---

## Dimension Tables (7 tables · 1,249 rows)

| Table | Rows | Key Columns & Attributes | Notes |
| --- | ---: | --- | --- |
| `dim_calendar` | 548 | `date_sk`, `full_date`, `calendar_quarter`, `is_current_quarter`, `is_elapsed_as_of_cutoff` | Role-playing date dimension joined on `quote_date_sk`, `order_date_sk`, `invoice_date_sk`, `snapshot_date_sk`, `sync_date_sk`, and `created_date_sk`. |
| `dim_country` | 10 | `country_sk`, `country_code`, `country_name`, `sub_region` | 10 EMEA countries. |
| `dim_customer` | 450 | `customer_sk`, `enterprise_tier` | Customer enterprise tier used in Quote-to-Cash funnel filtering. |
| `dim_ea_suite` | 48 | `suite_sk`, `architecture` | Cisco Enterprise Agreement (EA) suite and architecture grouping used in funnel filtering. |
| `dim_source_channel` | 7 | `channel_sk`, `channel_code`, `channel_name`, `channel_category` | 7 quote/order intake and integration source channels. Parenthetical suffixes in `channel_name` are trimmed for chart labels by `shortChannelName()`. |
| `dim_employee` | 180 | `employee_sk`, `job_level`, `level_rank` | Sales representatives linked from `fact_q2c_orders.sales_rep_sk`; ordered by `level_rank` in UI filters. |
| `dim_integration_system` | 6 | `system_sk`, `system_code` | Connected platforms including `SFDC`, `SAP`, and `ORACLE`. Role-playing on `source_system_sk` and `target_system_sk`. |

---

## Fact Tables (4 tables · 149,200 rows)

| Table | Rows | Surrogate Keys | Measures & Flags | Grain |
| --- | ---: | --- | --- | --- |
| `fact_q2c_orders` | 52,000 | `quote_date_sk`, `order_date_sk`, `invoice_date_sk`, `country_sk`, `channel_sk`, `customer_sk`, `suite_sk`, `sales_rep_sk` | `order_status` (`Quoted` / `Provisioned` / `Billed` / `Cancelled`), `net_contract_value_usd`, `order_to_bill_days`, `total_q2c_cycle_days`, `pricing_error_flag`, `rework_flag` | One row per Enterprise Agreement quote/order line. |
| `fact_ea_compliance_audits` | 42,000 | `snapshot_date_sk`, `country_sk` | `ea_contract_id`, `audit_finding_flag` | One row per EA contract per CCWR audit snapshot. |
| `fact_integration_sync_logs` | 36,000 | `sync_date_sk`, `country_sk`, `channel_sk`, `source_system_sk`, `target_system_sk` | `data_integrity_score_pct`, `records_processed`, `records_failed` | One row per integration sync batch. |
| `fact_escalations_uat` | 19,200 | `created_date_sk`, `country_sk` | `sla_breached_flag` | One row per escalation or UAT ticket. |

### Shared Query Scoping Rules (`src/lib/q2c/bq.server.ts` & `src/lib/q2c/queries.server.ts`)

- **Elapsed calendar scope (`CAL_SCOPE`):** `full_date >= DATE '2025-04-01' AND is_elapsed_as_of_cutoff = 1` (excludes dates before 1 April 2025 and after 12 September 2026).
- **Partial-quarter comparisons:** For an in-progress quarter (`Q3 2026`), prior-quarter KPI deltas compare against the same number of elapsed days of the prior quarter (`priorWindowDays`).
- **Unbilled provisioned backlog:** Rebuilt as a point-in-time stock at each snapshot date `d` using `quote_date_sk >= 20250401`, `order_status != 'Cancelled'`, `order_date_sk <= d`, and `(invoice_date_sk > d OR invoice_date_sk IS NULL)`.
- **ERP/CRM data integrity scope (`ERP_CRM_SCOPE`):** Header integrity KPI filters `fact_integration_sync_logs` where either `source_system_sk` or `target_system_sk` maps to `SFDC`, `SAP`, or `ORACLE`. The sync failure trend chart covers **all 7 source channels** with no `ERP_CRM_SCOPE` restriction and reports record-level failure rate (`SUM(records_failed) / SUM(records_processed)`).

---

## Job-Description Traceability Matrix

Every one of the 11 tables maps directly to requirements in the Zensar Technologies Limited job advertisement (*Business Analyst, Enterprise Agreements*):

| Job Ad Line (exact excerpt) | Mapped Tables |
| --- | --- |
| "end-to-end Quote-to-Cash operations" / "accurate pricing, ordering, and contract fulfillment" | `fact_q2c_orders`, `dim_calendar`, `dim_source_channel`, `dim_customer` |
| "Enterprise Agreements (EA)" / "EA lifecycle management" | `dim_ea_suite`, `fact_q2c_orders` |
| "Cisco Commerce Workspace (CCW) and reporting (CCWR) management" / "Monitor compliance with licensing, renewal, and audit requirements" | `fact_ea_compliance_audits`, `dim_ea_suite` |
| "Support system integrations between ERP, CRM, and Cisco commerce platforms" / "ERP/CRM integration (SAP, Oracle, Salesforce)" | `fact_integration_sync_logs`, `dim_integration_system` |
| "Facilitate user acceptance testing (UAT)" / "liaison between technical teams and business units to resolve escalations" | `fact_escalations_uat`, `dim_employee` |
| "30+ global locations" / EMEA scope | `dim_country` |

*(All 11 tables accounted for: `dim_calendar`, `dim_country`, `dim_customer`, `dim_ea_suite`, `dim_source_channel`, `dim_employee`, `dim_integration_system`, `fact_q2c_orders`, `fact_ea_compliance_audits`, `fact_integration_sync_logs`, `fact_escalations_uat`.)*

---

## Supported KPIs & Metrics by Stakeholder Team

### 1. Enterprise Sales
- **Net EA bookings (USD):** `SUM(net_contract_value_usd)` for `order_status IN ('Provisioned', 'Billed')`
- **Quote-to-Cash funnel volumes & conversion rates:** Quoted, Provisioned, Billed, Cancelled counts; Quote→Provision, Provision→Bill, Quote→Bill, and Cancellation share
- **Funnel slice dimensions:** Period, Country, Enterprise tier (`dim_customer.enterprise_tier`), Cisco architecture (`dim_ea_suite.architecture`), Sales rep level (`dim_employee.job_level`)

### 2. Finance & Billing Operations
- **Order-to-bill cycle time (days — Hero metric):** `AVG(order_to_bill_days)` on `Billed` lines, plus quarterly series and 2-quarter vs prior 2-quarter worst-mover ranking by country × source channel
- **Unbilled provisioned backlog (USD & line count):** Point-in-time stock of ordered, uninvoiced, non-cancelled lines with QoQ delta
- **End-to-end Q2C cycle time (days):** `AVG(total_q2c_cycle_days)` on `Billed` lines

### 3. Cisco Delivery & Fulfillment
- **Provisioned-to-billed conversion & awaiting-bill queue:** Lines in `Provisioned` status awaiting invoicing
- **Escalations resolved within SLA (%):** `1 - AVG(sla_breached_flag)` by country vs 95% target
- **Ticket volume (`fact_escalations_uat`):** Count of escalation/UAT tickets per country and period

### 4. EA Commercial & Licensing
- **Pricing error rate (%):** `AVG(pricing_error_flag)` across all quote lines (header KPI and by source channel)
- **Rework rate (%):** `AVG(rework_flag)` by source channel alongside order line volume
- **EA suite & architecture mix:** Order line distribution across `dim_ea_suite.architecture` and `dim_customer.enterprise_tier`

### 5. IT Systems & Integration
- **ERP/CRM data integrity score (%):** `AVG(data_integrity_score_pct) / 100` for sync batches touching `SFDC`, `SAP`, or `ORACLE`
- **Record-level sync failure rate (%):** `SUM(records_failed) / SUM(records_processed)` by quarter, country, and source channel (all 7 channels)
- **Batch throughput & volume:** Sync batch count and processed record totals

### 6. Compliance & Audit Assurance
- **CCWR licensing compliance rate (%):** `1 - AVG(audit_finding_flag)` by country vs 95% target
- **Audit snapshot & contract coverage:** Total audit snapshots and `COUNT(DISTINCT ea_contract_id)` by country and period
- **Audit finding exceptions:** Countries falling below the 95% compliance threshold
