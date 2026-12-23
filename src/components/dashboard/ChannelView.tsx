import { useDeferredValue, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { mixQ, periodOptions } from "@/lib/q2c/query-options";
import { sortDesc, type QuarterMeta } from "@/lib/q2c/metrics";
import { fmtInt, fmtPct } from "@/lib/q2c/format";
import { ChartTooltipBox, Panel, PillSelect } from "./ui";
import { cn } from "@/lib/utils";

export function ChannelView({
  quarters,
  period,
  onPeriod,
}: {
  quarters: QuarterMeta[];
  period: string;
  onPeriod: (v: string) => void;
}) {
  const deferred = useDeferredValue(period);
  const { data } = useSuspenseQuery(mixQ(deferred));
  const [sortBy, setSortBy] = useState<"pricing" | "rework">("pricing");
  const rows = sortDesc(data, (r) => (sortBy === "pricing" ? r.pricingErrorRate : r.reworkRate));
  const total = data.reduce((a, r) => a + r.lines, 0);
  const top = rows[0];
  const others = rows.slice(1);
  const otherLines = others.reduce((a, r) => a + r.lines, 0);
  const key = sortBy === "pricing" ? "pricingErrorRate" : "reworkRate";
  const othersRate = otherLines
    ? others.reduce((a, r) => a + (r[key] ?? 0) * r.lines, 0) / otherLines
    : null;
  const metricName = sortBy === "pricing" ? "pricing error" : "rework";
  const multiple = top && othersRate ? (top[key] ?? 0) / othersRate : null;
  const smallest = [...data].sort((a, b) => a.lines - b.lines)[0];

  return (
    <Panel
      id="channels"
      eyebrow="Source channel effectiveness"
      busy={deferred !== period}
      title={
        top
          ? `${top.channelName} has the highest ${metricName} rate at ${fmtPct(top[key])}${multiple ? `, ${multiple.toFixed(1)}× the rest of the channels` : ""}`
          : "No order lines in this period"
      }
      subtitle="Share of quote lines flagged for a pricing error or rework, by source channel. Grey bars show line volume on the right axis."
      actions={
        <>
          <PillSelect
            label="Sort"
            value={sortBy}
            options={[
              { value: "pricing", label: "Pricing error rate" },
              { value: "rework", label: "Rework rate" },
            ]}
            onChange={(v) => setSortBy(v as "pricing" | "rework")}
          />
          <PillSelect
            label="Period"
            value={period}
            options={periodOptions(quarters)}
            onChange={onPeriod}
          />
        </>
      }
      takeaway={
        top
          ? `${top.channelName} carries ${fmtInt(top.lines)} lines (${fmtPct(top.lines / total)} of volume)${top.lines / total >= 0.05 ? ", so its rate is not a small-sample effect" : ", so read its rate with care"}${
              smallest && smallest.channel !== top.channel
                ? `; the smallest channel, ${smallest.channelName}, has ${fmtInt(smallest.lines)} lines`
                : ""
            }. Rates use all quote lines in the period, including cancelled ones.`
          : undefined
      }
    >
      <div className="mb-2 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
        <Swatch c="bg-chart-ink" l="Pricing error rate" />
        <Swatch c="bg-chart-2" l="Rework rate" />
        <Swatch c="bg-chart-faint" l="Order lines (right axis)" />
      </div>
      <ResponsiveContainer width="100%" height={320}>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 40 }} barGap={2}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="channelName"
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={{ fontSize: 11 }}
            label={{ value: "Source channel", position: "insideBottom", offset: -30 }}
          />
          <YAxis
            yAxisId="rate"
            tickFormatter={(v: number) => `${Number((v * 100).toFixed(1))}%`}
            tickLine={false}
            axisLine={false}
            width={48}
            label={{
              value: "Share of quote lines",
              angle: -90,
              position: "insideLeft",
              style: { textAnchor: "middle" },
            }}
          />
          <YAxis
            yAxisId="vol"
            orientation="right"
            tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
            tickLine={false}
            axisLine={false}
            width={52}
            label={{
              value: "Order lines",
              angle: 90,
              position: "insideRight",
              style: { textAnchor: "middle" },
            }}
          />
          <Tooltip
            cursor={{ fill: "var(--neutral-soft)", opacity: 0.4 }}
            content={({ payload }) => {
              const p = payload?.[0]?.payload as (typeof rows)[number] | undefined;
              if (!p) return null;
              return (
                <ChartTooltipBox>
                  <p className="font-semibold">{p.channelName}</p>
                  <p>Pricing error rate {fmtPct(p.pricingErrorRate, 2)}</p>
                  <p>Rework rate {fmtPct(p.reworkRate, 2)}</p>
                  <p>{fmtInt(p.lines)} order lines</p>
                </ChartTooltipBox>
              );
            }}
          />
          <Bar
            yAxisId="vol"
            dataKey="lines"
            fill="var(--chart-faint)"
            radius={[6, 6, 0, 0]}
            barSize={46}
          />
          <Bar
            yAxisId="rate"
            dataKey="pricingErrorRate"
            fill="var(--chart-ink)"
            radius={[4, 4, 0, 0]}
            barSize={14}
          />
          <Bar
            yAxisId="rate"
            dataKey="reworkRate"
            fill="var(--chart-2)"
            radius={[4, 4, 0, 0]}
            barSize={14}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </Panel>
  );
}

function Swatch({ c, l }: { c: string; l: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2.5 w-2.5 rounded-sm", c)} />
      {l}
    </span>
  );
}
