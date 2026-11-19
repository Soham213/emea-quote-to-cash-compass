# Emea Quote To Cash Compass

Build an internal analytics dashboard called **EMEA Enterprise Agreements Q2C Health** for an Enterprise Agreements & Quote-to-Cash analytics team.

**Audience:** Enterprise Sales, Finance & Billing Operations, Cisco Delivery & Fulfillment, EA Commercial & Licensing, plus IT Systems & Integration and Compliance & Audit Assurance. Senior leaders read the top row and nothing else, so it must answer *"is our Quote-to-Cash running cleanly"* in one screen without scrolling.

**Data** is in BigQuery via the connected BigQuery connection, project `analytics-automation-academy`, dataset `emea_ea_q2c` (location EU). **Tables:** `dim_calendar`, `dim_country`, `dim_customer`, `dim_ea_suite`, `dim_source_channel`, `dim_employee`, `dim_integration_system`, `fact_q2c_orders`, `fact_ea_compliance_audits`, `fact_integration_sync_logs`, `fact_escalations_uat`. Join facts to dimensions on their surrogate keys (`country_sk`, `channel_sk`, `customer_sk`, `suite_sk`, `system_sk`, `employee_sk`) and to `dim_calendar` on `quote_date_sk`, `snapshot_date_sk`, `sync_date_sk`, and `created_date_sk`. Exclude anything before 1 April 2025; note that the current quarter (Q3 2026, cut-off 12 September 2026) is still in progress.

**Five views, in this order**:

1. **Header KPI row.** Net EA Bookings (USD), Unbilled Provisioned Backlog (USD), Order-to-Bill Cycle Time (days), End-to-End Q2C Cycle Time (days), Pricing Error Rate (%), and ERP/CRM Data Integrity Score (%). Each with the change against the prior quarter. **Order-to-Bill Cycle Time** is the hero number.


2. **Quote-to-Cash funnel.** Quoted, Provisioned, Billed (with Cancelled shown separately). Show both the order line count and the conversion rate between steps. Filterable by country, department, and level.


3. **Billing & integration health.** The most important view. A grouped bar (or matrix) of average Order-to-Bill cycle time by country and source channel for the last two quarters against the prior two, sorted by change so the worst mover is first. Next to it, a line of ERP/CRM sync failure rate by quarter, one series per country (filterable by source channel). These two must sit side by side, because the story is the relationship between them.


4. **Source channel effectiveness.** Pricing error rate and rework rate by source channel, sorted descending, with order volume as a secondary bar so a high rate on tiny volume is visible.


5. **Escalation & compliance readiness.** Share of escalations resolved within SLA (`1 - AVG(sla_breached_flag)`) by country, alongside CCWR licensing compliance rate, with a target line at 95 percent.



**Design:** follow the attached reference for layout, hierarchy and surface. Left sidebar with grouped navigation, one headline KPI in large type with small supporting metrics beside it, filters as rounded pills, callout pills for deltas. Match its surface too: a soft light gradient page background, every card and the sidebar as frosted glass panels (semi-transparent white, backdrop blur, 1px translucent border, 16 to 20px radius, soft diffuse shadow). Keep it light and airy, text high contrast, one accent colour, tabular figures on every number. Do not copy the reference's colours, product name or content. Charts get axis labels and a plain-language title that states the finding, not the metric name. Every view has a one-line takeaway underneath in smaller muted text.

Every number must be reproducible from the tables. Do not invent categories or fill gaps with placeholder data. If a metric cannot be computed from the schema, leave it out and tell me.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/1067c82f-7236-42ac-ad36-eb916b6f1faa).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
