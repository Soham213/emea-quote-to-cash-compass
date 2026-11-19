// Pure, browser-safe metric helpers shared by the server functions and the UI.

export type Better = "lower" | "higher";
export type Tone = "good" | "bad" | "flat";

export interface QuarterMeta {
  quarter: string; // e.g. "Q2 2026"
  start: string;
  end: string;
  isCurrent: boolean;
  elapsedDays: number;
  totalDays: number;
  lastDate: string; // last elapsed date in the quarter
}

/** Quarter immediately before `quarter` in the ordered list, or null. */
export function priorQuarter(quarters: QuarterMeta[], quarter: string): QuarterMeta | null {
  const i = quarters.findIndex((q) => q.quarter === quarter);
  return i > 0 ? (quarters[i - 1] ?? null) : null;
}

/** Latest quarter that has fully elapsed. */
export function lastCompleteQuarter(quarters: QuarterMeta[]): QuarterMeta | null {
  const done = quarters.filter((q) => q.elapsedDays === q.totalDays);
  return done[done.length - 1] ?? null;
}

/**
 * Days of the prior quarter to compare against. An in-progress quarter is compared
 * with the same number of elapsed days of the prior quarter; a complete one with all of it.
 */
export function priorWindowDays(current: QuarterMeta): number {
  return current.isCurrent || current.elapsedDays < current.totalDays ? current.elapsedDays : 366;
}

export function absDelta(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null) return null;
  return cur - prev;
}

export function pctChange(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null || prev === 0) return null;
  return (cur - prev) / Math.abs(prev);
}

/** Classifies a change as good, bad or flat given which direction is better. */
export function deltaTone(delta: number | null, better: Better, epsilon = 1e-9): Tone {
  if (delta == null || Math.abs(delta) <= epsilon) return "flat";
  const up = delta > 0;
  return (better === "higher") === up ? "good" : "bad";
}

export interface FunnelCounts {
  quoted: number; // every quote line in scope
  provisioned: number; // reached provisioning (status Provisioned or Billed)
  billed: number; // status Billed
  cancelled: number; // status Cancelled
}

export function funnelConversions(c: FunnelCounts) {
  return {
    quoteToProvision: c.quoted ? c.provisioned / c.quoted : null,
    provisionToBill: c.provisioned ? c.billed / c.provisioned : null,
    quoteToBill: c.quoted ? c.billed / c.quoted : null,
    cancelShare: c.quoted ? c.cancelled / c.quoted : null,
  };
}

export interface MoverRow {
  country: string;
  channel: string;
  prior: number | null;
  last: number | null;
}

/** Rows with both windows, sorted so the largest increase (worst mover) is first. */
export function rankMovers<R extends MoverRow>(rows: R[]): (R & { change: number })[] {
  return rows
    .filter((r) => r.prior != null && r.last != null)
    .map((r) => ({ ...r, change: (r.last as number) - (r.prior as number) }))
    .sort((a, b) => b.change - a.change);
}

/** Share of escalations resolved within SLA, from the mean of sla_breached_flag. */
export function withinSlaShare(avgBreached: number | null): number | null {
  return avgBreached == null ? null : 1 - avgBreached;
}

export function sortDesc<R>(rows: R[], key: (r: R) => number | null): R[] {
  return [...rows].sort((a, b) => (key(b) ?? -Infinity) - (key(a) ?? -Infinity));
}

/** "CCW Direct (Cisco Commerce Workspace)" -> "CCW Direct" */
export function shortChannelName(name: string): string {
  return name.replace(/\s*\(.*\)\s*$/, "").trim();
}
