import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import {
  getChannelMix,
  getFunnel,
  getKpis,
  getMeta,
  getOtbMovers,
  getReadiness,
  getSyncTrend,
} from "./dashboard.functions";
import { lastCompleteQuarter, rankMovers, type QuarterMeta } from "./metrics";

const STALE = 5 * 60_000;

export const metaQ = () =>
  queryOptions({ queryKey: ["q2c", "meta"], queryFn: () => getMeta(), staleTime: 30 * 60_000 });
export const kpisQ = (quarter: string) =>
  queryOptions({
    queryKey: ["q2c", "kpis", quarter],
    queryFn: () => getKpis({ data: { quarter } }),
    staleTime: STALE,
  });
export const funnelQ = (f: {
  period: string;
  country: string;
  tier: string;
  architecture: string;
  level: string;
}) =>
  queryOptions({
    queryKey: ["q2c", "funnel", f],
    queryFn: () => getFunnel({ data: f }),
    staleTime: STALE,
  });
export const moversQ = () =>
  queryOptions({ queryKey: ["q2c", "movers"], queryFn: () => getOtbMovers(), staleTime: STALE });
export const syncQ = (channel: string) =>
  queryOptions({
    queryKey: ["q2c", "sync", channel],
    queryFn: () => getSyncTrend({ data: { channel } }),
    staleTime: STALE,
  });
export const mixQ = (period: string) =>
  queryOptions({
    queryKey: ["q2c", "mix", period],
    queryFn: () => getChannelMix({ data: { period } }),
    staleTime: STALE,
  });
export const readinessQ = (period: string) =>
  queryOptions({
    queryKey: ["q2c", "readiness", period],
    queryFn: () => getReadiness({ data: { period } }),
    staleTime: STALE,
  });

export const searchSchema = z.object({
  kq: z.string().optional(), // KPI quarter
  fp: z.string().optional(), // funnel period
  fc: z.string().optional(), // funnel country
  ft: z.string().optional(), // funnel enterprise tier
  fa: z.string().optional(), // funnel Cisco architecture
  fl: z.string().optional(), // funnel sales rep level
  bc: z.string().optional(), // billing: sync channel
  hc: z.string().optional(), // billing: highlighted country
  cp: z.string().optional(), // channel effectiveness period
  rp: z.string().optional(), // readiness period
});
export type DashSearch = z.infer<typeof searchSchema>;

type Meta = Awaited<ReturnType<typeof getMeta>>;
type Movers = Awaited<ReturnType<typeof getOtbMovers>>;

const isPeriod = (quarters: QuarterMeta[], p: string | undefined) =>
  p === "all" || quarters.some((q) => q.quarter === p);

/** Applies defaults and drops values that are not in the data. */
export function resolveFilters(s: DashSearch, meta: Meta, movers: Movers) {
  const q = meta.quarters;
  const worst = rankMovers(movers.rows)[0];
  const kq = q.some((x) => x.quarter === s.kq)
    ? (s.kq as string)
    : (lastCompleteQuarter(q)?.quarter ?? q[q.length - 1]?.quarter ?? "");
  return {
    kq,
    fp: isPeriod(q, s.fp) ? (s.fp as string) : "all",
    fc: meta.countries.some((c) => c.code === s.fc) ? (s.fc as string) : "all",
    ft: meta.tiers.includes(s.ft ?? "") ? (s.ft as string) : "all",
    fa: meta.architectures.includes(s.fa ?? "") ? (s.fa as string) : "all",
    fl: meta.levels.includes(s.fl ?? "") ? (s.fl as string) : "all",
    bc:
      s.bc === "all" || meta.channels.some((c) => c.code === s.bc)
        ? (s.bc as string)
        : (worst?.channel ?? "all"),
    hc: meta.countries.some((c) => c.code === s.hc) ? (s.hc as string) : (worst?.country ?? ""),
    cp: isPeriod(q, s.cp) ? (s.cp as string) : "all",
    rp: isPeriod(q, s.rp) ? (s.rp as string) : "all",
  };
}
export type Filters = ReturnType<typeof resolveFilters>;

export function periodOptions(quarters: QuarterMeta[]) {
  return [
    { value: "all", label: "Since Apr 2025" },
    ...[...quarters].reverse().map((q) => ({
      value: q.quarter,
      label: q.quarter,
      hint: q.isCurrent ? "to date" : undefined,
    })),
  ];
}
