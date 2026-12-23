import { useDeferredValue } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { kpisQ } from "@/lib/q2c/query-options";
import { absDelta, deltaTone, pctChange, type Better } from "@/lib/q2c/metrics";
import { fmtDays, fmtPct, fmtSigned, fmtUsd } from "@/lib/q2c/format";
import { DeltaPill, PillSelect, StatusPill } from "./ui";
import { cn } from "@/lib/utils";
import type { QuarterMeta } from "@/lib/q2c/metrics";

type Kind = "usd" | "days" | "pct";

function delta(kind: Kind, cur: number | null, prev: number | null, better: Better) {
  if (kind === "usd") {
    const p = pctChange(cur, prev);
    return {
      tone: deltaTone(p, better),
      text: p == null ? "n/a" : fmtSigned(p, `${Math.abs(p * 100).toFixed(1)}%`),
    };
  }
  const d = absDelta(cur, prev);
  if (d == null) return { tone: deltaTone(null, better), text: "n/a" };
  const text =
    kind === "days"
      ? fmtSigned(d, `${Math.abs(d).toFixed(2)} d`)
      : fmtSigned(d, `${Math.abs(d * 100).toFixed(2)} pp`);
  return { tone: deltaTone(d, better, kind === "days" ? 0.005 : 0.00005), text };
}

const fmt = (kind: Kind, v: number | null) =>
  kind === "usd" ? fmtUsd(v) : kind === "days" ? fmtDays(v) : fmtPct(v, kind === "pct" ? 2 : 1);

export function KpiRow({
  quarter,
  quarters,
  onQuarter,
}: {
  quarter: string;
  quarters: QuarterMeta[];
  onQuarter: (q: string) => void;
}) {
  const deferred = useDeferredValue(quarter);
  const { data: raw } = useSuspenseQuery(kpisQ(deferred));
  const data = { ...raw, quarter: raw.quarter as QuarterMeta };
  const busy = deferred !== quarter;
  const m = data.metrics;
  const prior = data.prior?.quarter ?? "prior quarter";
  const vs = data.priorWindowDays
    ? `vs first ${data.priorWindowDays} days of ${prior}`
    : `vs ${prior}`;
  const hero = delta("days", m.otb.cur, m.otb.prev, "lower");
  const partial = data.quarter.elapsedDays < data.quarter.totalDays;
  const maxOtb = Math.max(...data.otbSeries.map((s) => s.otb ?? 0));

  const cards: {
    label: string;
    kind: Kind;
    cur: number | null;
    prev: number | null;
    better: Better;
    note: string;
  }[] = [
    {
      label: "Net EA bookings",
      kind: "usd",
      cur: m.bookings.cur,
      prev: m.bookings.prev,
      better: "higher",
      note: "Net contract value, provisioned + billed lines",
    },
    {
      label: "End-to-end Quote-to-Cash cycle",
      kind: "days",
      cur: m.e2e.cur,
      prev: m.e2e.prev,
      better: "lower",
      note: "Quote to bill, avg days, billed lines",
    },
    {
      label: "Pricing error rate",
      kind: "pct",
      cur: m.pricingErrorRate.cur,
      prev: m.pricingErrorRate.prev,
      better: "lower",
      note: "Share of quote lines flagged",
    },
    {
      label: "ERP/CRM data integrity",
      kind: "pct",
      cur: m.integrity.cur,
      prev: m.integrity.prev,
      better: "higher",
      note: "Avg score, syncs touching SFDC, SAP or Oracle",
    },
  ];

  const bookingsD = delta("usd", m.bookings.cur, m.bookings.prev, "higher");
  // Backlog is a stock: a growing unbilled balance is unfavourable.
  const backlogD = delta("usd", data.backlog.value, data.backlog.prevValue, "lower");

  return (
    <section id="kpis" className="scroll-mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill>
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                partial ? "bg-chart-muted" : "bg-chart-ink",
              )}
            />
            {partial
              ? `${data.quarter.quarter} in progress · data to ${data.quarter.lastDate}`
              : `${data.quarter.quarter} · complete quarter`}
          </StatusPill>
          <StatusPill>Changes {vs}</StatusPill>
        </div>
        <PillSelect
          label="Quarter"
          value={quarter}
          onChange={onQuarter}
          options={[...quarters].reverse().map((q) => ({
            value: q.quarter,
            label: q.quarter,
            hint: q.isCurrent ? "to date" : undefined,
          }))}
        />
      </div>

      <div className={cn("grid gap-4 transition-opacity lg:grid-cols-12", busy && "opacity-50")}>
        {/* Hero: Order-to-Bill */}
        <article className="glass flex flex-col justify-between p-6 lg:col-span-5 lg:row-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Hero metric
              </p>
              <h2 className="mt-1 text-lg font-semibold">Order-to-bill cycle time</h2>
              <p className="text-xs text-muted-foreground">
                Avg days from order to invoice · billed lines · {data.quarter.quarter}
              </p>
            </div>
            <DeltaPill tone={hero.tone}>{hero.text}</DeltaPill>
          </div>
          <div className="mt-4 flex items-end gap-3">
            <span className="hero-figure text-7xl text-primary md:text-8xl">
              {fmtDays(m.otb.cur)}
            </span>
            <span className="mb-2 text-lg font-medium text-muted-foreground">days</span>
          </div>
          <div className="mt-5">
            <div
              className="flex h-20 items-end gap-2"
              role="img"
              aria-label="Order-to-bill days by quarter"
            >
              {data.otbSeries.map((s) => {
                const on = s.quarter === data.quarter.quarter;
                return (
                  <div key={s.quarter} className="flex flex-1 flex-col items-center gap-1">
                    <span
                      className={cn(
                        "tnum text-[10px]",
                        on ? "font-semibold text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {fmtDays(s.otb, 1)}
                    </span>
                    <div
                      className={cn("w-full rounded-md", on ? "bg-primary" : "bg-chart-faint")}
                      style={{ height: `${((s.otb ?? 0) / maxOtb) * 52}px` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-2">
              {data.otbSeries.map((s) => (
                <span
                  key={s.quarter}
                  className="tnum flex-1 text-center text-[10px] text-muted-foreground"
                >
                  {s.quarter.replace(" 20", " ’")}
                </span>
              ))}
            </div>
          </div>
        </article>

        {/* Bookings */}
        <KpiCard
          className="lg:col-span-4"
          label="Net EA bookings"
          value={fmtUsd(m.bookings.cur)}
          delta={bookingsD}
          note={`Net contract value · provisioned + billed lines${partial ? " · partial quarter" : ""}`}
        />
        {/* Backlog: stock as at the snapshot date, rebuilt from order and invoice dates */}
        <KpiCard
          className="lg:col-span-3"
          label="Unbilled provisioned backlog"
          value={fmtUsd(data.backlog.value)}
          delta={data.backlog.prevValue == null ? null : backlogD}
          note={`${data.backlog.lines.toLocaleString("en-GB")} lines ordered, not yet invoiced · as at ${data.backlog.curDate}${data.backlog.prevDate ? ` vs ${data.backlog.prevDate}` : ""}`}
        />
        {cards.slice(1).map((c) => (
          <KpiCard
            key={c.label}
            className={c.label.startsWith("ERP") ? "lg:col-span-3" : "lg:col-span-2"}
            label={c.label}
            value={`${fmt(c.kind, c.cur)}${c.kind === "days" ? " d" : ""}`}
            delta={delta(c.kind, c.cur, c.prev, c.better)}
            note={c.note}
          />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {headline(data, hero.text, bookingsD.text)}
      </p>
    </section>
  );
}

function headline(
  data: {
    quarter: QuarterMeta;
    prior: QuarterMeta | null;
    metrics: {
      otb: { cur: number | null; prev: number | null };
      pricingErrorRate: { cur: number | null };
    };
  },
  heroText: string,
  bookingsText: string,
) {
  const d = absDelta(data.metrics.otb.cur, data.metrics.otb.prev);
  const dir = d == null ? "" : d > 0.005 ? "slower" : d < -0.005 ? "faster" : "flat";
  const partial = data.quarter.elapsedDays < data.quarter.totalDays;
  return `Order-to-bill averaged ${fmtDays(data.metrics.otb.cur)} days in ${data.quarter.quarter} (${heroText}, ${dir}); bookings ${bookingsText} and ${fmtPct(data.metrics.pricingErrorRate.cur, 2)} of quote lines carried a pricing error.${
    partial
      ? " Cycle times for the open quarter only include lines already billed, so they read low until it closes."
      : ""
  }`;
}

function KpiCard({
  label,
  value,
  delta,
  note,
  className,
}: {
  label: string;
  value: string;
  delta: { tone: "good" | "bad" | "flat"; text: string } | null;
  note: string;
  className?: string;
}) {
  return (
    <article className={cn("glass flex min-h-[132px] flex-col justify-between p-4", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {delta && <DeltaPill tone={delta.tone}>{delta.text}</DeltaPill>}
      </div>
      <p className="tnum mt-2 font-display text-[1.75rem] font-semibold leading-none tracking-tight text-foreground">
        {value}
      </p>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{note}</p>
    </article>
  );
}
