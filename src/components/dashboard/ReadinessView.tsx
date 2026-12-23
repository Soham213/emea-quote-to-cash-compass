import { useDeferredValue } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { periodOptions, readinessQ } from "@/lib/q2c/query-options";
import type { QuarterMeta } from "@/lib/q2c/metrics";
import { fmtInt, fmtPct } from "@/lib/q2c/format";
import { Panel, PillSelect } from "./ui";
import { cn } from "@/lib/utils";

const TARGET = 0.95;
const MIN = 0.8;
const MAX = 1;
const pos = (v: number | null) =>
  v == null ? 0 : Math.max(0, Math.min(1, (v - MIN) / (MAX - MIN))) * 100;

export function ReadinessView({
  quarters,
  period,
  onPeriod,
}: {
  quarters: QuarterMeta[];
  period: string;
  onPeriod: (v: string) => void;
}) {
  const deferred = useDeferredValue(period);
  const { data } = useSuspenseQuery(readinessQ(deferred));
  const rows = [...data].sort((a, b) => (a.withinSla ?? 0) - (b.withinSla ?? 0));
  const slaBelow = rows.filter((r) => r.withinSla != null && r.withinSla < TARGET);
  const compBelow = rows.filter((r) => r.compliance != null && r.compliance < TARGET);
  const worst = rows[0];
  const ticks = [0.8, 0.85, 0.9, 0.95, 1];

  return (
    <Panel
      id="readiness"
      eyebrow="Escalation & compliance readiness"
      busy={deferred !== period}
      title={`${slaBelow.length === rows.length ? `All ${rows.length}` : `${slaBelow.length} of ${rows.length}`} countries resolve fewer than 95% of escalations within SLA; ${compBelow.length} miss 95% CCWR licensing compliance`}
      subtitle="Within SLA = 1 − average SLA-breach flag, escalations by created date. Compliance = share of CCWR audit snapshots with no audit finding."
      actions={
        <PillSelect
          label="Period"
          value={period}
          options={periodOptions(quarters)}
          onChange={onPeriod}
        />
      }
      takeaway={
        worst
          ? `${worst.countryName} is furthest from target on escalations at ${fmtPct(worst.withinSla)} within SLA (${fmtInt(worst.tickets)} tickets)${
              compBelow.length
                ? `; ${compBelow.map((r) => `${r.countryName} (${fmtPct(r.compliance)})`).join(", ")} sit below the compliance target`
                : "; every country meets the compliance target"
            }. Axis starts at 80% to separate countries.`
          : undefined
      }
    >
      <div className="mb-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-chart-ink" />
          Escalations resolved within SLA
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-chart-ink bg-background" />
          CCWR licensing compliance
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-0 border-l-2 border-dashed border-primary" />
          95% target
        </span>
      </div>
      <div className="grid grid-cols-[9.5rem_1fr_7.5rem] items-center gap-x-4 gap-y-1">
        <span />
        <div className="relative h-4">
          {ticks.map((t) => (
            <span
              key={t}
              className="tnum absolute -translate-x-1/2 text-[10px] text-muted-foreground"
              style={{ left: `${pos(t)}%` }}
            >
              {Math.round(t * 100)}%
            </span>
          ))}
        </div>
        <span className="text-right text-[10px] text-muted-foreground">SLA · compliance</span>
        {rows.map((r) => (
          <Row key={r.country} r={r} />
        ))}
        <span />
        <p className="pt-1 text-center text-[11px] text-muted-foreground">
          Share meeting the standard
        </p>
        <span />
      </div>
    </Panel>
  );
}

function Row({
  r,
}: {
  r: {
    country: string;
    countryName: string;
    withinSla: number | null;
    compliance: number | null;
    tickets: number;
    contracts: number;
  };
}) {
  return (
    <>
      <span className="truncate text-xs font-medium text-foreground">{r.countryName}</span>
      <div className="relative h-8">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-chart-faint" />
        <div
          className="absolute inset-y-0 border-l-2 border-dashed border-primary"
          style={{ left: `${pos(TARGET)}%` }}
        />
        <div
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-chart-faint"
          style={{
            left: `${Math.min(pos(r.withinSla), pos(r.compliance))}%`,
            width: `${Math.abs(pos(r.withinSla) - pos(r.compliance))}%`,
          }}
        />
        <span
          title={`Within SLA ${fmtPct(r.withinSla)} · ${r.tickets} tickets`}
          className={cn(
            "absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-ink ring-2 ring-background",
          )}
          style={{ left: `${pos(r.withinSla)}%` }}
        />
        <span
          title={`Compliance ${fmtPct(r.compliance)} · ${r.contracts} contracts`}
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-chart-ink bg-background"
          style={{ left: `${pos(r.compliance)}%` }}
        />
      </div>
      <span className="tnum text-right text-xs">
        <span
          className={cn(
            "font-semibold",
            (r.withinSla ?? 1) < TARGET ? "text-adverse" : "text-foreground",
          )}
        >
          {fmtPct(r.withinSla)}
        </span>
        <span className="text-muted-foreground"> · </span>
        <span
          className={cn(
            (r.compliance ?? 1) < TARGET ? "font-semibold text-adverse" : "text-muted-foreground",
          )}
        >
          {fmtPct(r.compliance)}
        </span>
      </span>
    </>
  );
}
