# Analysis Note — Buried Country × Channel Finding

> **Synthetic portfolio finding.** Confirm exact prior-vs-current cycle-time days and record failure % against the live BigQuery dashboard (`project-1869f19e-35ce-478b-96f.DA_with_AI`) before sharing externally.

*(This note is kept strictly separate from the dashboard UI so the app surfaces the interactive slice and neutral numbers rather than spoiling the analytical conclusion.)*

---

## Summary

- **Slice:** **Germany (`DE`) × SAP S/4HANA ERP** source channel (`channel_code = 'SAP'`).
- **What happens:** Average order-to-bill cycle time spikes sharply in the Germany × SAP slice following a **mid-January 2026 tax-ledger regression** (~15 January 2026). Over the same quarters, record-level integration sync failures in `fact_integration_sync_logs` rise markedly for Germany × SAP—driven by **tax code mapping errors and SKU mismatches**—pulling down batch processing reliability and delaying invoice generation.

## Why It Is Hidden in Aggregate Views

Viewing either dimension alone masks the issue:

1. **Country view (Germany across all channels):** Non-SAP channels in Germany continue to bill and sync normally, diluting the SAP spike when averaged together.
2. **Channel view (SAP across all EMEA countries):** SAP S/4HANA performs normally in the other 9 EMEA countries, pulling the channel-wide average back toward baseline.
3. **Combined country × channel view (Billing & Integration Health):** Placing the country × channel order-to-bill mover chart side by side with the channel-filterable sync record failure trend immediately isolates **Germany × SAP** at the top of the worst-movers list and shows the simultaneous rise in failed records.

## Operational Mechanism

- **Pre-regression baseline (Q2 2025 – early January 2026):** Germany × SAP order-to-bill cycle time and sync record failure rate track in line with the rest of EMEA.
- **Post-regression period (mid-January 2026 onward, through Q3 2026 cut-off 12 September 2026):**
  - Tax-ledger mapping changes cause **tax code mapping errors** and **SKU mismatches** during SAP S/4HANA integration sync batches.
  - Affected order lines stall between provisioning and invoicing, increasing `order_to_bill_days` and adding to the unbilled provisioned backlog.
  - Record-level failure rate (`SUM(records_failed) / SUM(records_processed)`) diverges from peer EMEA countries over the same quarters.

## Verification Queries (BigQuery)

Run against `project-1869f19e-35ce-478b-96f.DA_with_AI` (`asia-south1`) to capture exact live figures before quoting them externally:

```sql
-- 1. Order-to-bill days: prior 2 quarters vs latest 2 quarters by country × channel
SELECT
  co.country_code,
  co.country_name,
  ch.channel_code,
  ch.channel_name,
  AVG(IF(c.calendar_quarter IN ('Q4 2025', 'Q1 2026'), o.order_to_bill_days, NULL)) AS prior_otb_days,
  AVG(IF(c.calendar_quarter IN ('Q2 2026', 'Q3 2026'), o.order_to_bill_days, NULL)) AS last_otb_days,
  COUNTIF(c.calendar_quarter IN ('Q4 2025', 'Q1 2026')) AS prior_lines,
  COUNTIF(c.calendar_quarter IN ('Q2 2026', 'Q3 2026')) AS last_lines
FROM `project-1869f19e-35ce-478b-96f.DA_with_AI.fact_q2c_orders` o
JOIN `project-1869f19e-35ce-478b-96f.DA_with_AI.dim_calendar` c ON c.date_sk = o.quote_date_sk
JOIN `project-1869f19e-35ce-478b-96f.DA_with_AI.dim_country` co ON co.country_sk = o.country_sk
JOIN `project-1869f19e-35ce-478b-96f.DA_with_AI.dim_source_channel` ch ON ch.channel_sk = o.channel_sk
WHERE c.full_date >= DATE '2025-04-01'
  AND c.is_elapsed_as_of_cutoff = 1
  AND o.order_status = 'Billed'
  AND c.calendar_quarter IN ('Q4 2025', 'Q1 2026', 'Q2 2026', 'Q3 2026')
GROUP BY 1, 2, 3, 4
ORDER BY (last_otb_days - prior_otb_days) DESC
LIMIT 10;

-- 2. Record-level sync failure rate for Germany vs other countries on SAP
SELECT
  c.calendar_quarter,
  IF(co.country_code = 'DE', 'Germany', 'Other EMEA') AS group_name,
  SUM(l.records_processed) AS processed,
  SUM(l.records_failed) AS failed,
  SAFE_DIVIDE(SUM(l.records_failed), SUM(l.records_processed)) AS record_failure_rate
FROM `project-1869f19e-35ce-478b-96f.DA_with_AI.fact_integration_sync_logs` l
JOIN `project-1869f19e-35ce-478b-96f.DA_with_AI.dim_calendar` c ON c.date_sk = l.sync_date_sk
JOIN `project-1869f19e-35ce-478b-96f.DA_with_AI.dim_country` co ON co.country_sk = l.country_sk
JOIN `project-1869f19e-35ce-478b-96f.DA_with_AI.dim_source_channel` ch ON ch.channel_sk = l.channel_sk
WHERE c.full_date >= DATE '2025-04-01'
  AND c.is_elapsed_as_of_cutoff = 1
  AND ch.channel_code = 'SAP'
GROUP BY 1, 2
ORDER BY 1, 2;
```

## Caveats

- **Q3 2026 is in progress** (data cut-off **12 September 2026**). Cycle-time averages for open quarters include only lines already billed and therefore tend to read lower than closed-quarter finals.
- **Root cause verification:** In a production investigation, confirm the tax-ledger regression timestamp against SAP release notes, tax-condition table change logs, and failed-record error payloads before triggering remediation.
