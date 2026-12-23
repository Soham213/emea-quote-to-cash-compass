import { useEffect, useState } from "react";
import { Activity, Filter, Gauge, ShieldCheck, Waypoints, Database } from "lucide-react";
import { cn } from "@/lib/utils";

const groups = [
  { label: "Headline", items: [{ id: "kpis", label: "Q2C health", icon: Gauge }] },
  { label: "Lifecycle", items: [{ id: "funnel", label: "Quote-to-Cash funnel", icon: Filter }] },
  {
    label: "Operations",
    items: [
      { id: "billing", label: "Billing & integration", icon: Waypoints },
      { id: "channels", label: "Source channels", icon: Activity },
    ],
  },
  {
    label: "Assurance",
    items: [{ id: "readiness", label: "Escalations & compliance", icon: ShieldCheck }],
  },
];

export function Sidebar({ cutoff, source }: { cutoff: string; source: string }) {
  const [active, setActive] = useState("kpis");
  useEffect(() => {
    const els = groups
      .flatMap((g) => g.items.map((i) => document.getElementById(i.id)))
      .filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-10% 0px -60% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  return (
    <aside className="glass sticky top-4 hidden h-[calc(100vh-2rem)] w-60 shrink-0 flex-col p-4 lg:flex">
      <div className="flex items-center gap-2.5 px-2 pb-5 pt-1">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-foreground text-background">
          <Waypoints className="h-4.5 w-4.5" />
        </div>
        <div className="leading-tight">
          <p className="font-display text-sm font-semibold">Zensar</p>
          <p className="text-[11px] text-muted-foreground">EMEA EA · Q2C Health</p>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-5 overflow-y-auto">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {g.label}
            </p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((i) => (
                <li key={i.id}>
                  <a
                    href={`#${i.id}`}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                      active === i.id
                        ? "glass-strong text-foreground"
                        : "text-muted-foreground hover:bg-neutral-soft/60 hover:text-foreground",
                    )}
                  >
                    <i.icon className={cn("h-4 w-4", active === i.id && "text-foreground")} />
                    {i.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="glass-strong mt-4 rounded-xl p-3 text-[11px] leading-relaxed text-muted-foreground">
        <p className="flex items-center gap-1.5 font-semibold text-foreground">
          <Database className="h-3.5 w-3.5 text-foreground" /> BigQuery
        </p>
        <p className="mt-1 break-all">{source}</p>
        <p className="mt-1">Data from 1 Apr 2025 to {cutoff}</p>
      </div>
    </aside>
  );
}
