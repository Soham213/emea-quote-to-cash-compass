import { useDeferredValue, useMemo, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { moversQ, syncQ } from "@/lib/q2c/query-options";
import { rankMovers, recordFailureRate } from "@/lib/q2c/metrics";
import { fmtDays, fmtInt, fmtPct, fmtSigned } from "@/lib/q2c/format";
import { ChartTooltipBox, Panel, PillSelect } from "./ui";
import { cn } from "@/lib/utils";

interface Meta {
  countries: { code: string; name: string }[];
  channels: { code: string; name: string }[];
}

export function BillingHealthView({
  meta,
  channel,
  country,
  set,
}: {
  meta: Meta;
  channel: string;
  country: string;
  set: (patch: { bc?: string; hc?: string }) => void;
}) {
  const { data: movers } = useSuspenseQuery(moversQ());
  const deferredChannel = useDeferredValue(channel);
  const { data: sync } = useSuspenseQuery(syncQ(deferredChannel));
  const [showAll, setShowAll] = useState(false);

  const ranked = useMemo(() => rankMovers(movers.rows), [movers.rows]);
  const shown = (showAll ? ranked : ranked.slice(0, 10)).map((r) => ({
    ...r,
    label: `${r.countryName} · ${r.channelName}`,
    changeLabel: fmtSigned(r.change, `${Math.abs(r.change).toFixed(2)} d`),
  }));
  const worst = ranked[0];
  const lastLbl = movers.lastQuarters.join(" + ");
  const priorLbl = movers.priorQuarters.join(" + ");

  const quarters = Array.from(new Set(sync.map((r) => r.quarter)));
  const pivot = quarters.map((q) => {
    const row: Record<string, string | number | null> = { quarter: q };
    sync.filter((r) => r.quarter === q).forEach((r) => (row[r.country] = r.failureRate));
    return row;
  });
  const countriesInSync = meta.countries.filter((c) => sync.some((r) => r.country === c.code));
  const hiName = meta.countries.find((c) => c.code === country)?.name ?? country;
  const chName =
    channel === "all"
      ? "all channels"
      : (meta.channels.find((c) => c.code === channel)?.name ?? channel);
  const hiSeries = sync.filter((r) => r.country === country);

  // Record-level failure rate for a set of quarters, for the highlighted country or everyone else.
  const windowRate = (qs: string[], mine: boolean) =>
    recordFailureRate(
      sync.filter((r) => qs.includes(r.quarter) && (r.country === country) === mine),
    );
  const hiPrior = windowRate(movers.priorQuarters, true);
  const hiLast = windowRate(movers.lastQuarters, true);
  const otPrior = windowRate(movers.priorQuarters, false);
  const otLast = windowRate(movers.lastQuarters, false);
  const rowHeight = 30;
  const selectedMatches =
    !!worst && worst.country === country && (worst.channel === channel || channel === "all");
  const pct = (v: number | null) => fmtPct(v, v != null && v < 0.1 ? 2 : 1);

  // Same windows and numbers as the panel title and takeaway.
  const syncTitle = hiSeries.length
    ? `${hiName}'s sync record failure rate on ${chName} went from ${pct(hiPrior)} to ${pct(hiLast)} (${priorLbl} → ${lastLbl}); other countries ${pct(otPrior)} to ${pct(otLast)}`
    : `No sync batches for ${hiName} on ${chName}`;

  return (
    <Panel
      id="billing"
      eyebrow="Billing & integration health"
      busy={deferredChannel !== channel}
      title={
        worst
          ? `Billing slowed most in ${worst.countryName} · ${worst.channelName}`
          : "No country and channel has billed lines in both windows"
      }
      subtitle="Click a bar to follow that country and channel on the sync chart."
      takeaway={
        worst
          ? `${worst.countryName} · ${worst.channelName} order-to-bill went from ${fmtDays(worst.prior)} to ${fmtDays(worst.last)} days (${priorLbl} → ${lastLbl}); ${
              selectedMatches
                ? `over the same quarters ${hiName}'s ${chName} sync record failure rate went from ${pct(hiPrior)} to ${pct(hiLast)}, while other countries went from ${pct(otPrior)} to ${pct(otLast)}.`
                : `select it to compare with its sync failures.`
            } ${movers.lastQuarters.includes("Q3 2026") ? "Q3 2026 is still open and only includes lines already billed." : ""}`
          : undefined
      }
    >
      <div className="grid gap-5 xl:grid-cols-2">
        {/* Left: worst movers */}
        <div className="min-w-0">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground">
                {worst
                  ? `${worst.countryName} · ${worst.channelName} added ${worst.change.toFixed(1)} days to order-to-bill`
                  : "Order-to-bill change"}
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Avg order-to-bill days, billed lines by quote date · {priorLbl} vs {lastLbl} · worst
                mover first
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="glass-strong shrink-0 rounded-full px-3 py-1 text-[11px] font-medium text-foreground hover:bg-neutral-soft"
            >
              {showAll ? "Top 10" : `All ${ranked.length}`}
            </button>
          </div>
          <div className="mb-1 flex gap-4 text-[11px] text-muted-foreground">
            <Legend swatch="bg-chart-muted" label={priorLbl} />
            <Legend swatch="bg-chart-ink" label={lastLbl} />
          </div>
          <div className={cn(showAll && "max-h-[520px] overflow-y-auto pr-1")}>
            <ResponsiveContainer width="100%" height={shown.length * rowHeight + 50}>
              <BarChart
                data={shown}
                layout="vertical"
                margin={{ top: 4, right: 64, left: 4, bottom: 22 }}
                barCategoryGap={5}
                onClick={(s: { activePayload?: { payload: (typeof shown)[number] }[] }) => {
                  const p = s?.activePayload?.[0]?.payload;
                  if (p) set({ hc: p.country, bc: p.channel });
                }}
              >
                <CartesianGrid horizontal={false} />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={false}
                  label={{
                    value: "Average order-to-bill days",
                    position: "insideBottom",
                    offset: -12,
                  }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={215}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: "var(--neutral-soft)", opacity: 0.7 }}
                  content={({ payload }) => {
                    const p = payload?.[0]?.payload as (typeof shown)[number] | undefined;
                    if (!p) return null;
                    return (
                      <ChartTooltipBox>
                        <p className="font-semibold">{p.label}</p>
                        <p>
                          {priorLbl}: {fmtDays(p.prior)} d · {fmtInt(p.priorLines)} lines
                        </p>
                        <p>
                          {lastLbl}: {fmtDays(p.last)} d · {fmtInt(p.lastLines)} lines
                        </p>
                        <p className="font-semibold">Change {p.changeLabel}</p>
                      </ChartTooltipBox>
                    );
                  }}
                />
                <Bar
                  dataKey="prior"
                  fill="var(--chart-muted)"
                  radius={[0, 4, 4, 0]}
                  className="cursor-pointer"
                >
                  {shown.map((r) => (
                    <Cell key={r.label} fillOpacity={isSel(r, country, channel) ? 1 : 0.7} />
                  ))}
                </Bar>
                <Bar
                  dataKey="last"
                  fill="var(--chart-ink)"
                  radius={[0, 4, 4, 0]}
                  className="cursor-pointer"
                >
                  {shown.map((r) => (
                    <Cell key={r.label} fillOpacity={isSel(r, country, channel) ? 1 : 0.55} />
                  ))}
                  <LabelList
                    dataKey="changeLabel"
                    position="right"
                    style={{ fontSize: 11, fontWeight: 600, fill: "var(--foreground)" }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: sync failure trend */}
        <div className="min-w-0">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground">{syncTitle}</h4>
              <p className="text-[11px] text-muted-foreground">
                Failed records ÷ records processed,{" "}
                {channel === "all" ? "all 7 source channels" : chName}, by sync quarter · one line
                per country
              </p>
            </div>
            <PillSelect
              label="Channel"
              value={channel}
              options={[
                { value: "all", label: "All channels" },
                ...meta.channels.map((c) => ({ value: c.code, label: c.name })),
              ]}
              onChange={(v) => set({ bc: v })}
            />
          </div>
          <div className="mb-1 flex flex-wrap gap-1.5">
            {countriesInSync.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => set({ hc: c.code })}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                  c.code === country
                    ? "bg-primary text-primary-foreground"
                    : "bg-neutral-soft text-muted-foreground hover:bg-chart-faint hover:text-foreground",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
          <ResponsiveContainer width="100%" height={330}>
            <LineChart data={pivot} margin={{ top: 12, right: 16, left: 8, bottom: 22 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="quarter"
                tickLine={false}
                axisLine={false}
                label={{ value: "Quarter (sync date)", position: "insideBottom", offset: -12 }}
              />
              <YAxis
                tickFormatter={(v: number) => `${Number((v * 100).toFixed(1))}%`}
                tickLine={false}
                axisLine={false}
                width={52}
                domain={[0, "auto"]}
                label={{
                  value: "Record failure rate",
                  angle: -90,
                  position: "insideLeft",
                  offset: 4,
                  style: { textAnchor: "middle" },
                }}
              />
              <Tooltip
                content={({ payload, label }) => {
                  if (!payload?.length) return null;
                  const sorted = [...payload].sort((a, b) => Number(b.value) - Number(a.value));
                  return (
                    <ChartTooltipBox>
                      <p className="mb-1 font-semibold">{label}</p>
                      {sorted.map((p) => {
                        const name = meta.countries.find((c) => c.code === p.dataKey)?.name;
                        return (
                          <p
                            key={String(p.dataKey)}
                            className={cn(p.dataKey === country && "font-semibold")}
                          >
                            {name}: {fmtPct(Number(p.value), 2)}
                          </p>
                        );
                      })}
                    </ChartTooltipBox>
                  );
                }}
              />
              {countriesInSync
                .filter((c) => c.code !== country)
                .map((c) => (
                  <Line
                    key={c.code}
                    dataKey={c.code}
                    stroke="var(--chart-faint-line)"
                    strokeWidth={1.25}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              <Line
                dataKey={country}
                stroke="var(--chart-ink)"
                strokeWidth={3}
                dot={{ r: 3.5, fill: "var(--chart-ink)" }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Panel>
  );
}

const isSel = (r: { country: string; channel: string }, country: string, channel: string) =>
  r.country === country && (channel === "all" || r.channel === channel);

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2.5 w-2.5 rounded-sm", swatch)} />
      {label}
    </span>
  );
}
