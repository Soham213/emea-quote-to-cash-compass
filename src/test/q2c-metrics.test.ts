import { describe, expect, it } from "vitest";
import {
  deltaTone,
  funnelConversions,
  lastCompleteQuarter,
  priorQuarter,
  priorWindowDays,
  rankMovers,
  withinSlaShare,
  type QuarterMeta,
} from "@/lib/q2c/metrics";

const q = (quarter: string, elapsed: number, total: number, isCurrent = false): QuarterMeta => ({
  quarter,
  start: "",
  end: "",
  isCurrent,
  elapsedDays: elapsed,
  totalDays: total,
  lastDate: "",
});
const quarters = [q("Q1 2026", 90, 90), q("Q2 2026", 91, 91), q("Q3 2026", 74, 92, true)];

describe("Q2C metric rules", () => {
  it("lower cycle time is good, higher is bad", () => {
    expect(deltaTone(-0.4, "lower")).toBe("good");
    expect(deltaTone(0.4, "lower")).toBe("bad");
    expect(deltaTone(0.01, "higher")).toBe("good");
  });

  it("the in-progress quarter is compared with the same elapsed days of the prior quarter", () => {
    expect(priorWindowDays(quarters[2]!)).toBe(74);
    expect(priorWindowDays(quarters[1]!)).toBeGreaterThanOrEqual(92);
    expect(priorQuarter(quarters, "Q3 2026")?.quarter).toBe("Q2 2026");
  });

  it("the KPI row defaults to the last complete quarter", () => {
    expect(lastCompleteQuarter(quarters)?.quarter).toBe("Q2 2026");
  });

  it("funnel conversions use quoted -> provisioned -> billed", () => {
    const c = funnelConversions({
      quoted: 52000,
      provisioned: 49667,
      billed: 49102,
      cancelled: 1629,
    });
    expect(c.quoteToProvision).toBeCloseTo(49667 / 52000);
    expect(c.provisionToBill).toBeCloseTo(49102 / 49667);
    expect(c.cancelShare).toBeCloseTo(1629 / 52000);
  });

  it("worst mover (largest increase) comes first and rows missing a window are dropped", () => {
    const r = rankMovers([
      { country: "GB", channel: "A", prior: 5, last: 5.2 },
      { country: "DE", channel: "SAP", prior: 15.75, last: 27.85 },
      { country: "FR", channel: "B", prior: null, last: 4 },
    ]);
    expect(r.map((x) => x.country)).toEqual(["DE", "GB"]);
    expect(r[0]?.change).toBeCloseTo(12.1);
  });

  it("within-SLA share is 1 minus the average breach flag", () => {
    expect(withinSlaShare(0.15)).toBeCloseTo(0.85);
  });
});
