import { BQ, CAL_SCOPE, ERP_CRM_SCOPE, T, runQuery } from "./bq.server";
import {
  type QuarterMeta,
  priorQuarter,
  priorWindowDays,
  shortChannelName,
  withinSlaShare,
} from "./metrics";

const n = (v: unknown) => (v == null ? null : Number(v));
const s = (v: unknown) => (v == null ? "" : String(v));

let quartersCache: { at: number; data: QuarterMeta[] } | null = null;

export async function loadQuarters(): Promise<QuarterMeta[]> {
  if (quartersCache && Date.now() - quartersCache.at < 10 * 60_000) return quartersCache.data;
  const rows = await runQuery(`
    SELECT calendar_quarter AS quarter,
           CAST(MIN(full_date) AS STRING) AS start_date,
           CAST(MAX(full_date) AS STRING) AS end_date,
           MAX(is_current_quarter) AS cur,
           SUM(is_elapsed_as_of_cutoff) AS elapsed,
           COUNT(*) AS total,
           CAST(MAX(IF(is_elapsed_as_of_cutoff = 1, full_date, NULL)) AS STRING) AS last_date
    FROM ${T("dim_calendar")}
    WHERE full_date >= DATE '2025-04-01'
    GROUP BY 1
    HAVING SUM(is_elapsed_as_of_cutoff) > 0
    ORDER BY start_date`);
  const data = rows.map((r) => ({
    quarter: s(r["quarter"]),
    start: s(r["start_date"]),
    end: s(r["end_date"]),
    isCurrent: Number(r["cur"]) === 1,
    elapsedDays: Number(r["elapsed"]),
    totalDays: Number(r["total"]),
    lastDate: s(r["last_date"]),
  }));
  quartersCache = { at: Date.now(), data };
  return data;
}

export async function loadMeta() {
  const [quarters, countries, channels, roles] = await Promise.all([
    loadQuarters(),
    runQuery(`SELECT country_code, country_name, sub_region FROM ${T("dim_country")} ORDER BY country_name`),
    runQuery(`SELECT channel_code, channel_name, channel_category FROM ${T("dim_source_channel")} ORDER BY channel_sk`),
    // Departments and levels that actually appear on order lines, by role on the line.
    runQuery(`
      SELECT 'Sales rep' AS role, e.department, e.job_level, e.level_rank, COUNT(*) AS lines
      FROM ${T("fact_q2c_orders")} o JOIN ${T("dim_employee")} e ON e.employee_sk = o.sales_rep_sk
      GROUP BY 1,2,3,4
      UNION ALL
      SELECT 'Delivery lead', e.department, e.job_level, e.level_rank, COUNT(*)
      FROM ${T("fact_q2c_orders")} o JOIN ${T("dim_employee")} e ON e.employee_sk = o.delivery_lead_sk
      GROUP BY 1,2,3,4
      ORDER BY 2, 4`),
  ]);
  const deptMap = new Map<string, { department: string; role: string; levels: string[] }>();
  for (const r of roles) {
    const d = s(r["department"]);
    if (!deptMap.has(d)) deptMap.set(d, { department: d, role: s(r["role"]), levels: [] });
    const entry = deptMap.get(d)!;
    if (!entry.levels.includes(s(r["job_level"]))) entry.levels.push(s(r["job_level"]));
  }
  const levels = Array.from(new Set(roles.sort((a, b) => Number(a["level_rank"]) - Number(b["level_rank"])).map((r) => s(r["job_level"]))));
  return {
    source: `${BQ.dataProject}.${BQ.dataset}`,
    quarters,
    countries: countries.map((r) => ({ code: s(r["country_code"]), name: s(r["country_name"]), subRegion: s(r["sub_region"]) })),
    channels: channels.map((r) => ({
      code: s(r["channel_code"]),
      name: shortChannelName(s(r["channel_name"])),
      fullName: s(r["channel_name"]),
      category: s(r["channel_category"]),
    })),
    departments: Array.from(deptMap.values()),
    levels,
  };
}

const DQ = `DATE_DIFF(c.full_date, DATE_TRUNC(c.full_date, QUARTER), DAY) + 1`;

export async function loadKpis(quarter: string) {
  const quarters = await loadQuarters();
  const cur = quarters.find((q) => q.quarter === quarter) ?? quarters[quarters.length - 1];
  if (!cur) throw new Error("No quarters in dim_calendar");
  const prev = priorQuarter(quarters, cur.quarter);
  const window = priorWindowDays(cur);
  const params = { cur: cur.quarter, prev: prev?.quarter ?? "", window };
  const scopeWhere = `(c.calendar_quarter = @cur OR (c.calendar_quarter = @prev AND ${DQ} <= @window))`;

  const [orders, sync, backlog, series] = await Promise.all([
    runQuery(
      `SELECT c.calendar_quarter AS q,
              SUM(IF(o.order_status IN ('Provisioned','Billed'), o.net_contract_value_usd, 0)) AS bookings,
              AVG(IF(o.order_status = 'Billed', o.order_to_bill_days, NULL)) AS otb,
              AVG(IF(o.order_status = 'Billed', o.total_q2c_cycle_days, NULL)) AS e2e,
              AVG(o.pricing_error_flag) AS pricing_error_rate,
              COUNT(*) AS lines,
              COUNTIF(o.order_status = 'Billed') AS billed_lines
       FROM ${T("fact_q2c_orders")} o
       JOIN ${T("dim_calendar")} c ON c.date_sk = o.quote_date_sk
       WHERE ${CAL_SCOPE("c")} AND ${scopeWhere}
       GROUP BY 1`,
      params,
    ),
    runQuery(
      `SELECT c.calendar_quarter AS q,
              AVG(l.data_integrity_score_pct) / 100 AS integrity,
              COUNT(*) AS batches
       FROM ${T("fact_integration_sync_logs")} l
       JOIN ${T("dim_calendar")} c ON c.date_sk = l.sync_date_sk
       JOIN ${T("dim_integration_system")} src ON src.system_sk = l.source_system_sk
       JOIN ${T("dim_integration_system")} tgt ON tgt.system_sk = l.target_system_sk
       WHERE ${CAL_SCOPE("c")} AND ${ERP_CRM_SCOPE("src", "tgt")} AND ${scopeWhere}
       GROUP BY 1`,
      params,
    ),
    runQuery(
      `SELECT SUM(o.net_contract_value_usd) AS value, COUNT(*) AS lines
       FROM ${T("fact_q2c_orders")} o
       JOIN ${T("dim_calendar")} c ON c.date_sk = o.quote_date_sk
       WHERE ${CAL_SCOPE("c")} AND o.order_status = 'Provisioned'`,
    ),
    runQuery(
      `SELECT c.calendar_quarter AS q, MIN(c.date_sk) AS k,
              AVG(o.order_to_bill_days) AS otb, COUNT(*) AS billed_lines
       FROM ${T("fact_q2c_orders")} o
       JOIN ${T("dim_calendar")} c ON c.date_sk = o.quote_date_sk
       WHERE ${CAL_SCOPE("c")} AND o.order_status = 'Billed'
       GROUP BY 1 ORDER BY k`,
    ),
  ]);

  const pick = <R extends Record<string, unknown>>(rows: R[], q: string | undefined) =>
    rows.find((r) => r["q"] === q);
  const oc = pick(orders, cur.quarter);
  const op = pick(orders, prev?.quarter);
  const sc = pick(sync, cur.quarter);
  const sp = pick(sync, prev?.quarter);
  const pair = (a: unknown, b: unknown) => ({ cur: n(a), prev: n(b) });

  return {
    quarter: cur,
    prior: prev,
    priorWindowDays: prev && window < prev.totalDays ? window : null,
    metrics: {
      bookings: pair(oc?.["bookings"], op?.["bookings"]),
      otb: pair(oc?.["otb"], op?.["otb"]),
      e2e: pair(oc?.["e2e"], op?.["e2e"]),
      pricingErrorRate: pair(oc?.["pricing_error_rate"], op?.["pricing_error_rate"]),
      integrity: pair(sc?.["integrity"], sp?.["integrity"]),
    },
    lines: pair(oc?.["lines"], op?.["lines"]),
    billedLines: pair(oc?.["billed_lines"], op?.["billed_lines"]),
    backlog: { value: n(backlog[0]?.["value"]) ?? 0, lines: n(backlog[0]?.["lines"]) ?? 0 },
    otbSeries: series.map((r) => ({ quarter: s(r["q"]), otb: n(r["otb"]), billedLines: n(r["billed_lines"]) })),
  };
}

export async function loadFunnel(f: { period: string; country: string; department: string; level: string }) {
  const rows = await runQuery(
    `SELECT COUNT(*) AS quoted,
            COUNTIF(o.order_status IN ('Provisioned','Billed')) AS provisioned,
            COUNTIF(o.order_status = 'Billed') AS billed,
            COUNTIF(o.order_status = 'Cancelled') AS cancelled,
            COUNTIF(o.order_status = 'Quoted') AS open_quotes,
            COUNTIF(o.order_status = 'Provisioned') AS awaiting_bill
     FROM ${T("fact_q2c_orders")} o
     JOIN ${T("dim_calendar")} c ON c.date_sk = o.quote_date_sk
     JOIN ${T("dim_country")} co ON co.country_sk = o.country_sk
     JOIN ${T("dim_employee")} rep ON rep.employee_sk = o.sales_rep_sk
     JOIN ${T("dim_employee")} lead ON lead.employee_sk = o.delivery_lead_sk
     WHERE ${CAL_SCOPE("c")}
       AND (@period = 'all' OR c.calendar_quarter = @period)
       AND (@country = 'all' OR co.country_code = @country)
       AND (@dept = 'all' OR rep.department = @dept OR lead.department = @dept)
       AND (@level = 'all'
            OR (rep.job_level = @level AND (@dept = 'all' OR rep.department = @dept))
            OR (lead.job_level = @level AND (@dept = 'all' OR lead.department = @dept)))`,
    { period: f.period, country: f.country, dept: f.department, level: f.level },
  );
  const r: Record<string, unknown> = rows[0] ?? {};
  return {
    quoted: n(r["quoted"]) ?? 0,
    provisioned: n(r["provisioned"]) ?? 0,
    billed: n(r["billed"]) ?? 0,
    cancelled: n(r["cancelled"]) ?? 0,
    openQuotes: n(r["open_quotes"]) ?? 0,
    awaitingBill: n(r["awaiting_bill"]) ?? 0,
  };
}

export async function loadOtbMovers() {
  const qs = await loadQuarters();
  const last = qs.slice(-2).map((q) => q.quarter);
  const prior = qs.slice(-4, -2).map((q) => q.quarter);
  const rows = await runQuery(
    `SELECT co.country_code, co.country_name, ch.channel_code, ch.channel_name,
            AVG(IF(c.calendar_quarter IN (@p1, @p2), o.order_to_bill_days, NULL)) AS prior_otb,
            COUNTIF(c.calendar_quarter IN (@p1, @p2)) AS prior_lines,
            AVG(IF(c.calendar_quarter IN (@l1, @l2), o.order_to_bill_days, NULL)) AS last_otb,
            COUNTIF(c.calendar_quarter IN (@l1, @l2)) AS last_lines
     FROM ${T("fact_q2c_orders")} o
     JOIN ${T("dim_calendar")} c ON c.date_sk = o.quote_date_sk
     JOIN ${T("dim_country")} co ON co.country_sk = o.country_sk
     JOIN ${T("dim_source_channel")} ch ON ch.channel_sk = o.channel_sk
     WHERE ${CAL_SCOPE("c")} AND o.order_status = 'Billed'
       AND c.calendar_quarter IN (@p1, @p2, @l1, @l2)
     GROUP BY 1,2,3,4`,
    { p1: prior[0] ?? "", p2: prior[1] ?? "", l1: last[0] ?? "", l2: last[1] ?? "" },
  );
  return {
    lastQuarters: last,
    priorQuarters: prior,
    rows: rows.map((r) => ({
      country: s(r["country_code"]),
      countryName: s(r["country_name"]),
      channel: s(r["channel_code"]),
      channelName: shortChannelName(s(r["channel_name"])),
      prior: n(r["prior_otb"]),
      last: n(r["last_otb"]),
      priorLines: n(r["prior_lines"]) ?? 0,
      lastLines: n(r["last_lines"]) ?? 0,
    })),
  };
}

export async function loadSyncTrend(channel: string) {
  const rows = await runQuery(
    `SELECT c.calendar_quarter AS q, MIN(c.date_sk) AS k, co.country_code, co.country_name,
            COUNT(*) AS batches,
            AVG(IF(l.sync_status = 'Success', 0, 1)) AS failure_rate
     FROM ${T("fact_integration_sync_logs")} l
     JOIN ${T("dim_calendar")} c ON c.date_sk = l.sync_date_sk
     JOIN ${T("dim_country")} co ON co.country_sk = l.country_sk
     JOIN ${T("dim_source_channel")} ch ON ch.channel_sk = l.channel_sk
     JOIN ${T("dim_integration_system")} src ON src.system_sk = l.source_system_sk
     JOIN ${T("dim_integration_system")} tgt ON tgt.system_sk = l.target_system_sk
     WHERE ${CAL_SCOPE("c")} AND ${ERP_CRM_SCOPE("src", "tgt")}
       AND (@channel = 'all' OR ch.channel_code = @channel)
     GROUP BY 1,3,4 ORDER BY k`,
    { channel },
  );
  return rows.map((r) => ({
    quarter: s(r["q"]),
    country: s(r["country_code"]),
    countryName: s(r["country_name"]),
    batches: n(r["batches"]) ?? 0,
    failureRate: n(r["failure_rate"]),
  }));
}

export async function loadChannelMix(period: string) {
  const rows = await runQuery(
    `SELECT ch.channel_code, ch.channel_name, COUNT(*) AS lines,
            AVG(o.pricing_error_flag) AS pricing_error_rate,
            AVG(o.rework_flag) AS rework_rate
     FROM ${T("fact_q2c_orders")} o
     JOIN ${T("dim_calendar")} c ON c.date_sk = o.quote_date_sk
     JOIN ${T("dim_source_channel")} ch ON ch.channel_sk = o.channel_sk
     WHERE ${CAL_SCOPE("c")} AND (@period = 'all' OR c.calendar_quarter = @period)
     GROUP BY 1,2`,
    { period },
  );
  return rows.map((r) => ({
    channel: s(r["channel_code"]),
    channelName: shortChannelName(s(r["channel_name"])),
    lines: n(r["lines"]) ?? 0,
    pricingErrorRate: n(r["pricing_error_rate"]),
    reworkRate: n(r["rework_rate"]),
  }));
}

export async function loadReadiness(period: string) {
  const [esc, audits] = await Promise.all([
    runQuery(
      `SELECT co.country_code, co.country_name, COUNT(*) AS tickets, AVG(e.sla_breached_flag) AS breach_rate
       FROM ${T("fact_escalations_uat")} e
       JOIN ${T("dim_calendar")} c ON c.date_sk = e.created_date_sk
       JOIN ${T("dim_country")} co ON co.country_sk = e.country_sk
       WHERE ${CAL_SCOPE("c")} AND (@period = 'all' OR c.calendar_quarter = @period)
       GROUP BY 1,2`,
      { period },
    ),
    runQuery(
      `SELECT co.country_code, COUNT(*) AS snapshots, COUNT(DISTINCT a.ea_contract_id) AS contracts,
              AVG(a.audit_finding_flag) AS finding_rate
       FROM ${T("fact_ea_compliance_audits")} a
       JOIN ${T("dim_calendar")} c ON c.date_sk = a.snapshot_date_sk
       JOIN ${T("dim_country")} co ON co.country_sk = a.country_sk
       WHERE ${CAL_SCOPE("c")} AND (@period = 'all' OR c.calendar_quarter = @period)
       GROUP BY 1`,
      { period },
    ),
  ]);
  return esc.map((r) => {
    const a = audits.find((x) => x["country_code"] === r["country_code"]);
    const finding = n(a?.["finding_rate"]);
    return {
      country: s(r["country_code"]),
      countryName: s(r["country_name"]),
      tickets: n(r["tickets"]) ?? 0,
      withinSla: withinSlaShare(n(r["breach_rate"])),
      snapshots: n(a?.["snapshots"]) ?? 0,
      contracts: n(a?.["contracts"]) ?? 0,
      compliance: finding == null ? null : 1 - finding,
    };
  });
}
