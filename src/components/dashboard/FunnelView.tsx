import { useDeferredValue } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { funnelQ, periodOptions, type Filters } from "@/lib/q2c/query-options";
import { funnelConversions, type QuarterMeta } from "@/lib/q2c/metrics";
import { fmtInt, fmtPct } from "@/lib/q2c/format";
import { Panel, PillSelect } from "./ui";
import { cn } from "@/lib/utils";

interface Meta {
  quarters: QuarterMeta[];
  countries: { code: string; name: string }[];
  tiers: string[];
  architectures: string[];
  levels: string[];
}

type Key = "fp" | "fc" | "ft" | "fa" | "fl";

export function FunnelView({
  meta,
  filters,
  set,
}: {
  meta: Meta;
  filters: Pick<Filters, Key>;
  set: (patch: Partial<Record<Key, string>>) => void;
}) {
  const fp = useDeferredValue(filters.fp);
  const fc = useDeferredValue(filters.fc);
  const ft = useDeferredValue(filters.ft);
  const fa = useDeferredValue(filters.fa);
  const fl = useDeferredValue(filters.fl);
  const busy =
    fp !== filters.fp ||
    fc !== filters.fc ||
    ft !== filters.ft ||
    fa !== filters.fa ||
    fl !== filters.fl;
  const { data } = useSuspenseQuery(
    funnelQ({ period: fp, country: fc, tier: ft, architecture: fa, level: fl }),
  );
  const conv = funnelConversions(data);

  const steps = [
    { label: "Quoted", count: data.quoted, note: `${fmtInt(data.openQuotes)} still open` },
    {
      label: "Provisioned",
      count: data.provisioned,
      note: `${fmtInt(data.awaitingBill)} awaiting bill`,
    },
    { label: "Billed", count: data.billed, note: "" },
  ];
  const convs = [conv.quoteToProvision, conv.provisionToBill];
  const biggest = [
    { label: "cancellation", v: data.cancelled },
    { label: "quotes still open", v: data.openQuotes },
    { label: "provisioned lines awaiting a bill", v: data.awaitingBill },
  ].sort((a, b) => b.v - a.v)[0] ?? { label: "cancellation", v: data.cancelled };

  const scope = [
    fc === "all" ? "all countries" : meta.countries.find((c) => c.code === fc)?.name,
    ft === "all" ? null : `${ft} tier`,
    fa === "all" ? null : `${fa} architecture`,
    fl === "all" ? null : `sales rep ${fl}`,
    fp === "all" ? "since April 2025" : fp,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Panel
      id="funnel"
      eyebrow="Quote-to-Cash funnel"
      busy={busy}
      title={
        data.quoted
          ? `${fmtPct(conv.quoteToBill)} of quote lines reach a bill; ${biggest.label} is the largest gap at ${fmtInt(biggest.v)} lines`
          : "No quote lines match these filters"
      }
      subtitle="Enterprise Agreement (EA) order lines by furthest Quote-to-Cash stage reached, by quote date. Cancelled lines are counted as quoted and shown separately."
      actions={
        <>
          <PillSelect
            label="Period"
            value={filters.fp}
            options={periodOptions(meta.quarters)}
            onChange={(v) => set({ fp: v })}
          />
          <PillSelect
            label="Country"
            value={filters.fc}
            options={[
              { value: "all", label: "All countries" },
              ...meta.countries.map((c) => ({ value: c.code, label: c.name })),
            ]}
            onChange={(v) => set({ fc: v })}
          />
          <PillSelect
            label="Enterprise tier"
            value={filters.ft}
            options={[
              { value: "all", label: "All tiers" },
              ...meta.tiers.map((t) => ({ value: t, label: t })),
            ]}
            onChange={(v) => set({ ft: v })}
          />
          <PillSelect
            label="Cisco architecture"
            value={filters.fa}
            options={[
              { value: "all", label: "All architectures" },
              ...meta.architectures.map((a) => ({ value: a, label: a })),
            ]}
            onChange={(v) => set({ fa: v })}
          />
          <PillSelect
            label="Sales rep level"
            value={filters.fl}
            options={[
              { value: "all", label: "All levels" },
              ...meta.levels.map((l) => ({ value: l, label: l })),
            ]}
            onChange={(v) => set({ fl: v })}
          />
        </>
      }
      takeaway={
        data.quoted
          ? `Across ${scope}: ${fmtInt(data.quoted)} quote lines, ${fmtPct(conv.quoteToProvision)} provisioned and ${fmtPct(conv.provisionToBill)} of those billed; ${fmtInt(data.cancelled)} (${fmtPct(conv.cancelShare)}) were cancelled. Tier comes from the customer, architecture from the EA suite, and level from the Enterprise Sales rep on the line.`
          : "Widen the filters to see the funnel."
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-3">
          {steps.map((s, i) => (
            <div key={s.label}>
              <div className="flex items-center gap-4">
                <div className="w-24 shrink-0">
                  <p className="text-sm font-medium text-foreground">{s.label}</p>
                  {s.note && <p className="tnum text-[10px] text-muted-foreground">{s.note}</p>}
                </div>
                <div className="relative h-11 flex-1 overflow-hidden rounded-xl bg-neutral-soft/70">
                  <div
                    className={cn(
                      "h-full rounded-xl",
                      i === 2 ? "bg-chart-ink" : i === 1 ? "bg-chart-2" : "bg-chart-muted",
                    )}
                    style={{ width: `${data.quoted ? (s.count / data.quoted) * 100 : 0}%` }}
                  />
                  <div className="absolute inset-0 flex items-center px-4">
                    <span
                      className={cn(
                        "tnum text-sm font-semibold",
                        i === 0 ? "text-foreground" : "text-background",
                      )}
                    >
                      {fmtInt(s.count)} lines
                    </span>
                  </div>
                </div>
              </div>
              {i < 2 && (
                <div className="ml-28 mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <ArrowRight className="h-3 w-3 rotate-90" />
                  <span className="tnum font-semibold text-foreground">
                    {fmtPct(convs[i] ?? null)}
                  </span>{" "}
                  convert to {steps[i + 1]?.label.toLowerCase()}
                </div>
              )}
            </div>
          ))}
          <div className="ml-28 flex justify-between text-[10px] text-muted-foreground">
            <span>0</span>
            <span>Order lines (share of quoted)</span>
            <span className="tnum">{fmtInt(data.quoted)}</span>
          </div>
        </div>
        <div className="glass-strong flex min-w-[11rem] flex-col justify-center rounded-2xl p-4">
          <p className="text-xs font-medium text-muted-foreground">Cancelled</p>
          <p className="tnum mt-1 font-display text-3xl font-semibold">{fmtInt(data.cancelled)}</p>
          <p className="tnum mt-1 text-[11px] text-muted-foreground">
            {fmtPct(conv.cancelShare)} of quoted lines
          </p>
        </div>
      </div>
    </Panel>
  );
}
