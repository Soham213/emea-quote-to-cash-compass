export const fmtUsd = (v: number | null) => {
  if (v == null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
};
export const fmtDays = (v: number | null, dp = 2) => (v == null ? "—" : `${v.toFixed(dp)}`);
export const fmtPct = (v: number | null, dp = 1) => (v == null ? "—" : `${(v * 100).toFixed(dp)}%`);
export const fmtInt = (v: number | null) => (v == null ? "—" : Math.round(v).toLocaleString("en-GB"));
export const fmtSigned = (v: number, s: string) =>
  `${parseFloat(s.replace(/[^0-9.]/g, "")) === 0 ? "±" : v > 0 ? "+" : v < 0 ? "−" : "±"}${s}`;
