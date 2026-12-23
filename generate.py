"""Reproducible synthetic dataset generator for the EMEA EA Quote-to-Cash star schema.

Generates 11 CSV files into ``data/`` (150,449 total rows across 7 dimension tables
and 4 fact tables) using only the Python standard library and fixed seed ``42``.

Note:
    This script reproduces the 11-table star schema and the Germany x SAP
    post-15-January-2026 billing/sync regression locally for portfolio
    reproducibility. The live Lovable dashboard queries the BigQuery snapshot in
    ``project-1869f19e-35ce-478b-96f.DA_with_AI`` (location: ``asia-south1``).
"""

from __future__ import annotations

import csv
import random
from datetime import date, timedelta
from pathlib import Path

SEED = 42
START_DATE = date(2025, 4, 1)
END_DATE = date(2026, 9, 30)
CUTOFF_DATE = date(2026, 9, 12)
REGRESSION_DATE = date(2026, 1, 15)
OUT_DIR = Path(__file__).resolve().parent / "data"

# Row counts (total: 150,449)
N_CUSTOMERS = 450
N_SUITES = 48
N_EMPLOYEES = 180
N_ORDERS = 52_000
N_AUDITS = 42_000
N_SYNC_LOGS = 36_000
N_ESCALATIONS = 19_200


def date_sk(d: date) -> int:
    return d.year * 10_000 + d.month * 100 + d.day


def calendar_quarter(d: date) -> str:
    q = (d.month - 1) // 3 + 1
    return f"Q{q} {d.year}"


def write_csv(filename: str, fieldnames: list[str], rows: list[list[object]]) -> None:
    path = OUT_DIR / filename
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(fieldnames)
        writer.writerows(rows)
    print(f"Wrote {filename}: {len(rows):,} rows")


def main() -> None:
    rng = random.Random(SEED)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. dim_calendar (548 rows: 2025-04-01 .. 2026-09-30)
    all_dates: list[date] = []
    cur = START_DATE
    while cur <= END_DATE:
        all_dates.append(cur)
        cur += timedelta(days=1)
    assert len(all_dates) == 548, f"Expected 548 days, got {len(all_dates)}"

    elapsed_dates = [d for d in all_dates if d <= CUTOFF_DATE]
    dim_calendar_rows = [
        [
            date_sk(d),
            d.isoformat(),
            calendar_quarter(d),
            1 if calendar_quarter(d) == "Q3 2026" else 0,
            1 if d <= CUTOFF_DATE else 0,
        ]
        for d in all_dates
    ]
    write_csv(
        "dim_calendar.csv",
        ["date_sk", "full_date", "calendar_quarter", "is_current_quarter", "is_elapsed_as_of_cutoff"],
        dim_calendar_rows,
    )

    # 2. dim_country (10 rows)
    countries = [
        (1, "GB", "United Kingdom", "Northern Europe"),
        (2, "DE", "Germany", "Central Europe"),
        (3, "FR", "France", "Western Europe"),
        (4, "NL", "Netherlands", "Western Europe"),
        (5, "ES", "Spain", "Southern Europe"),
        (6, "IT", "Italy", "Southern Europe"),
        (7, "SE", "Sweden", "Northern Europe"),
        (8, "CH", "Switzerland", "Central Europe"),
        (9, "AE", "United Arab Emirates", "Middle East"),
        (10, "ZA", "South Africa", "Africa"),
    ]
    write_csv(
        "dim_country.csv",
        ["country_sk", "country_code", "country_name", "sub_region"],
        [list(c) for c in countries],
    )
    country_weights = [0.16, 0.16, 0.12, 0.09, 0.08, 0.09, 0.07, 0.08, 0.08, 0.07]
    country_sks = [c[0] for c in countries]
    de_sk = 2

    # 3. dim_customer (450 rows)
    tiers = ["Global Strategic", "Enterprise", "Commercial", "Public Sector"]
    tier_weights = [0.12, 0.36, 0.37, 0.15]
    dim_customer_rows = [[i, rng.choices(tiers, weights=tier_weights, k=1)[0]] for i in range(1, N_CUSTOMERS + 1)]
    write_csv("dim_customer.csv", ["customer_sk", "enterprise_tier"], dim_customer_rows)

    # 4. dim_ea_suite (48 rows)
    architectures = ["Networking", "Security", "Collaboration", "Data Center", "Cloud & Observability"]
    dim_ea_suite_rows = [[i, architectures[(i - 1) % len(architectures)]] for i in range(1, N_SUITES + 1)]
    write_csv("dim_ea_suite.csv", ["suite_sk", "architecture"], dim_ea_suite_rows)

    # 5. dim_source_channel (7 rows)
    channels = [
        (1, "CCW", "CCW Direct (Cisco Commerce Workspace)", "Direct Commerce"),
        (2, "SAP", "SAP S/4HANA ERP (Order Sync)", "ERP"),
        (3, "SFDC", "Salesforce CPQ (CRM Quote)", "CRM"),
        (4, "ORACLE", "Oracle Billing (ERP Finance)", "ERP"),
        (5, "DISTI", "Distributor EDI (Partner API)", "Partner"),
        (6, "PORTAL", "Partner Portal (Self-Service)", "Partner"),
        (7, "MANUAL", "Manual Spreadsheet (Email Intake)", "Manual"),
    ]
    write_csv(
        "dim_source_channel.csv",
        ["channel_sk", "channel_code", "channel_name", "channel_category"],
        [list(ch) for ch in channels],
    )
    channel_sks = [ch[0] for ch in channels]
    channel_weights = [0.24, 0.18, 0.17, 0.13, 0.12, 0.11, 0.05]
    sap_channel_sk = 2
    manual_channel_sk = 7

    # 6. dim_employee (180 rows)
    levels = [
        ("Associate", 1),
        ("Account Executive", 2),
        ("Senior AE", 3),
        ("Principal", 4),
        ("Director", 5),
        ("VP", 6),
    ]
    level_weights = [0.16, 0.30, 0.26, 0.14, 0.10, 0.04]
    dim_employee_rows = []
    for i in range(1, N_EMPLOYEES + 1):
        lvl, rank = rng.choices(levels, weights=level_weights, k=1)[0]
        dim_employee_rows.append([i, lvl, rank])
    write_csv("dim_employee.csv", ["employee_sk", "job_level", "level_rank"], dim_employee_rows)

    # 7. dim_integration_system (6 rows)
    systems = [
        (1, "SFDC"),
        (2, "SAP"),
        (3, "ORACLE"),
        (4, "CCW"),
        (5, "CCWR"),
        (6, "EDI"),
    ]
    write_csv("dim_integration_system.csv", ["system_sk", "system_code"], [list(sy) for sy in systems])
    system_sks = [sy[0] for sy in systems]

    # Map source channel to its primary source system
    channel_to_system = {1: 4, 2: 2, 3: 1, 4: 3, 5: 6, 6: 4, 7: 1}

    # 8. fact_q2c_orders (52,000 rows)
    # Injects Germany (DE) x SAP order-to-bill spike for quotes on/after 2026-01-15.
    fact_order_rows: list[list[object]] = []
    for _ in range(N_ORDERS):
        q_date = rng.choice(elapsed_dates)
        c_sk = rng.choices(country_sks, weights=country_weights, k=1)[0]
        ch_sk = rng.choices(channel_sks, weights=channel_weights, k=1)[0]
        cust_sk = rng.randint(1, N_CUSTOMERS)
        su_sk = rng.randint(1, N_SUITES)
        rep_sk = rng.randint(1, N_EMPLOYEES)

        is_de_sap_post = c_sk == de_sk and ch_sk == sap_channel_sk and q_date >= REGRESSION_DATE

        # Pricing error & rework elevated on Manual channel
        pricing_err_p = 0.115 if ch_sk == manual_channel_sk else (0.048 if ch_sk == 5 else 0.024)
        rework_p = 0.145 if ch_sk == manual_channel_sk else (0.062 if is_de_sap_post else 0.036)
        pricing_error_flag = 1 if rng.random() < pricing_err_p else 0
        rework_flag = 1 if rng.random() < rework_p else 0

        # Contract value USD
        net_value = round(rng.lognormvariate(10.7, 0.75), 2)

        # Quote -> order lead time and order -> bill cycle time
        days_to_order = max(1, int(round(rng.gauss(7.5, 3.0))))
        if is_de_sap_post:
            otb_days = max(12, int(round(rng.gauss(31.0, 5.5))))
        else:
            otb_days = max(2, int(round(rng.gauss(11.2, 3.2))))

        roll = rng.random()
        if roll < 0.07:
            status = "Cancelled"
            o_sk: object = ""
            i_sk: object = ""
            otb_val: object = ""
            e2e_val: object = ""
        elif q_date + timedelta(days=days_to_order) > CUTOFF_DATE or roll < 0.12:
            status = "Quoted"
            o_sk = ""
            i_sk = ""
            otb_val = ""
            e2e_val = ""
        else:
            o_date = q_date + timedelta(days=days_to_order)
            i_date = o_date + timedelta(days=otb_days)
            if i_date > CUTOFF_DATE or roll < 0.17:
                status = "Provisioned"
                o_sk = date_sk(o_date)
                i_sk = ""
                otb_val = ""
                e2e_val = ""
            else:
                status = "Billed"
                o_sk = date_sk(o_date)
                i_sk = date_sk(i_date)
                otb_val = otb_days
                e2e_val = (i_date - q_date).days

        fact_order_rows.append(
            [
                date_sk(q_date),
                o_sk,
                i_sk,
                c_sk,
                ch_sk,
                cust_sk,
                su_sk,
                rep_sk,
                status,
                net_value,
                otb_val,
                e2e_val,
                pricing_error_flag,
                rework_flag,
            ]
        )

    write_csv(
        "fact_q2c_orders.csv",
        [
            "quote_date_sk",
            "order_date_sk",
            "invoice_date_sk",
            "country_sk",
            "channel_sk",
            "customer_sk",
            "suite_sk",
            "sales_rep_sk",
            "order_status",
            "net_contract_value_usd",
            "order_to_bill_days",
            "total_q2c_cycle_days",
            "pricing_error_flag",
            "rework_flag",
        ],
        fact_order_rows,
    )

    # 9. fact_ea_compliance_audits (42,000 rows)
    # Contracts per country audited periodically across elapsed snapshots
    n_contracts = 2_800
    contract_country = {i: rng.choices(country_sks, weights=country_weights, k=1)[0] for i in range(1, n_contracts + 1)}
    # Slightly higher audit finding rates in DE and IT so a couple of countries sit below 95% compliance
    finding_rate_by_country = {
        1: 0.025, 2: 0.068, 3: 0.032, 4: 0.022, 5: 0.044,
        6: 0.061, 7: 0.021, 8: 0.019, 9: 0.038, 10: 0.046,
    }
    fact_audit_rows: list[list[object]] = []
    for _ in range(N_AUDITS):
        s_date = rng.choice(elapsed_dates)
        cid = rng.randint(1, n_contracts)
        c_sk = contract_country[cid]
        finding = 1 if rng.random() < finding_rate_by_country[c_sk] else 0
        fact_audit_rows.append([date_sk(s_date), c_sk, f"EA-{cid:05d}", finding])

    write_csv(
        "fact_ea_compliance_audits.csv",
        ["snapshot_date_sk", "country_sk", "ea_contract_id", "audit_finding_flag"],
        fact_audit_rows,
    )

    # 10. fact_integration_sync_logs (36,000 rows)
    # Injects elevated DE x SAP record-level failure rate & lower integrity on/after 2026-01-15.
    fact_sync_rows: list[list[object]] = []
    for _ in range(N_SYNC_LOGS):
        s_date = rng.choice(elapsed_dates)
        c_sk = rng.choices(country_sks, weights=country_weights, k=1)[0]
        ch_sk = rng.choices(channel_sks, weights=channel_weights, k=1)[0]
        src_sk = channel_to_system[ch_sk]
        tgt_candidates = [sy for sy in system_sks if sy != src_sk]
        tgt_sk = rng.choice(tgt_candidates)

        is_de_sap_post = c_sk == de_sk and ch_sk == sap_channel_sk and s_date >= REGRESSION_DATE
        processed = rng.randint(250, 2_400)
        if is_de_sap_post:
            fail_rate = max(0.035, min(0.16, rng.gauss(0.082, 0.018)))
            integrity = round(max(72.0, min(95.0, rng.gauss(86.5, 3.2))), 2)
        else:
            fail_rate = max(0.001, min(0.03, rng.gauss(0.0095, 0.0035)))
            integrity = round(max(91.0, min(100.0, rng.gauss(97.8, 1.1))), 2)
        failed = int(round(processed * fail_rate))

        fact_sync_rows.append(
            [date_sk(s_date), c_sk, ch_sk, src_sk, tgt_sk, integrity, processed, failed]
        )

    write_csv(
        "fact_integration_sync_logs.csv",
        [
            "sync_date_sk",
            "country_sk",
            "channel_sk",
            "source_system_sk",
            "target_system_sk",
            "data_integrity_score_pct",
            "records_processed",
            "records_failed",
        ],
        fact_sync_rows,
    )

    # 11. fact_escalations_uat (19,200 rows)
    breach_rate_by_country = {
        1: 0.062, 2: 0.118, 3: 0.074, 4: 0.058, 5: 0.089,
        6: 0.095, 7: 0.055, 8: 0.052, 9: 0.079, 10: 0.086,
    }
    fact_esc_rows: list[list[object]] = []
    for _ in range(N_ESCALATIONS):
        cr_date = rng.choice(elapsed_dates)
        c_sk = rng.choices(country_sks, weights=country_weights, k=1)[0]
        breached = 1 if rng.random() < breach_rate_by_country[c_sk] else 0
        fact_esc_rows.append([date_sk(cr_date), c_sk, breached])

    write_csv(
        "fact_escalations_uat.csv",
        ["created_date_sk", "country_sk", "sla_breached_flag"],
        fact_esc_rows,
    )

    total_rows = (
        len(dim_calendar_rows)
        + len(countries)
        + len(dim_customer_rows)
        + len(dim_ea_suite_rows)
        + len(channels)
        + len(dim_employee_rows)
        + len(systems)
        + len(fact_order_rows)
        + len(fact_audit_rows)
        + len(fact_sync_rows)
        + len(fact_esc_rows)
    )
    print(f"Total rows generated: {total_rows:,}")
    assert total_rows == 150_449, f"Expected 150,449 total rows, got {total_rows:,}"


if __name__ == "__main__":
    main()
