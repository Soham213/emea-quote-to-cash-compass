import { Suspense } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  funnelQ,
  kpisQ,
  metaQ,
  mixQ,
  moversQ,
  readinessQ,
  resolveFilters,
  searchSchema,
  syncQ,
  type DashSearch,
} from "@/lib/q2c/query-options";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { FunnelView } from "@/components/dashboard/FunnelView";
import { BillingHealthView } from "@/components/dashboard/BillingHealthView";
import { ChannelView } from "@/components/dashboard/ChannelView";
import { ReadinessView } from "@/components/dashboard/ReadinessView";
import { PanelSkeleton } from "@/components/dashboard/ui";

export const Route = createFileRoute("/")({
  validateSearch: (s) => searchSchema.parse(s),
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient: qc }, deps, cause }) => {
    const [meta, movers] = await Promise.all([
      qc.ensureQueryData(metaQ()),
      qc.ensureQueryData(moversQ()),
    ]);
    const f = resolveFilters(deps, meta, movers);
    const tasks = [
      qc.ensureQueryData(kpisQ(f.kq)),
      qc.ensureQueryData(
        funnelQ({ period: f.fp, country: f.fc, tier: f.ft, architecture: f.fa, level: f.fl }),
      ),
      qc.ensureQueryData(syncQ(f.bc)),
      qc.ensureQueryData(mixQ(f.cp)),
      qc.ensureQueryData(readinessQ(f.rp)),
    ];
    // On filter changes the views keep showing the previous data while the new query loads.
    if (cause === "stay") tasks.forEach((t) => t.catch(() => undefined));
    else await Promise.all(tasks);
  },
  head: () => ({
    meta: [
      { title: "Zensar · Enterprise Agreements · EMEA Quote-to-Cash Health" },
      {
        name: "description",
        content:
          "Quote-to-Cash health for EMEA Enterprise Agreements (EA): bookings, unbilled backlog, order-to-bill cycle time, pricing errors, sync integrity and licensing compliance.",
      },
      {
        property: "og:title",
        content: "Zensar · Enterprise Agreements · EMEA Quote-to-Cash Health",
      },
      {
        property: "og:description",
        content:
          "Is EMEA Quote-to-Cash running cleanly? Cycle times, billing, integration and licensing compliance for sales, finance, and delivery teams.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
  errorComponent: DashboardError,
  notFoundComponent: () => <div className="p-10 text-sm text-muted-foreground">Nothing here.</div>,
});

function DashboardError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="glass max-w-lg p-8 text-center">
        <h1 className="text-lg font-semibold">The dashboard could not load its data</h1>
        <p className="mt-2 break-words text-xs text-muted-foreground">
          {error instanceof Error ? error.message : String(error)}
        </p>
        <button
          type="button"
          onClick={() => router.invalidate()}
          className="mt-5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

function Dashboard() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const { data: meta } = useSuspenseQuery(metaQ());
  const { data: movers } = useSuspenseQuery(moversQ());
  const f = resolveFilters(search, meta, movers);
  const set = (patch: Partial<DashSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false });
  const cutoff = meta.quarters[meta.quarters.length - 1]?.lastDate ?? "";

  return (
    <div className="mx-auto flex max-w-[1600px] gap-5 p-4">
      <Sidebar cutoff={cutoff} source={meta.source} />
      <main className="flex min-w-0 flex-1 flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-3 px-1 pt-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Enterprise Agreements (EA) · for sales, finance, and delivery teams
            </p>
            <h1 className="text-2xl font-semibold text-foreground md:text-[1.75rem]">
              Zensar · Enterprise Agreements · EMEA Quote-to-Cash Health
            </h1>
          </div>
          <p className="text-[11px] text-muted-foreground">
            10 countries · 7 source channels · data to {cutoff} (Q3 2026 in progress)
          </p>
        </header>

        <Suspense fallback={<PanelSkeleton className="h-[320px]" />}>
          <KpiRow quarter={f.kq} quarters={meta.quarters} onQuarter={(kq) => set({ kq })} />
        </Suspense>
        <Suspense fallback={<PanelSkeleton />}>
          <FunnelView meta={meta} filters={f} set={set} />
        </Suspense>
        <Suspense fallback={<PanelSkeleton />}>
          <BillingHealthView meta={meta} channel={f.bc} country={f.hc} set={set} />
        </Suspense>
        <Suspense fallback={<PanelSkeleton />}>
          <ChannelView quarters={meta.quarters} period={f.cp} onPeriod={(cp) => set({ cp })} />
        </Suspense>
        <Suspense fallback={<PanelSkeleton />}>
          <ReadinessView quarters={meta.quarters} period={f.rp} onPeriod={(rp) => set({ rp })} />
        </Suspense>
        <footer className="flex flex-col gap-1 px-1 pb-4 text-[11px] leading-relaxed text-muted-foreground">
          <p>
            Every figure is computed live from the BigQuery tables. Order metrics are dated by quote
            date, unbilled backlog by order and invoice date, syncs by sync date, escalations by
            created date and Cisco Commerce Workspace Reporting (CCWR) audits by snapshot date.
          </p>
          <p>
            100% synthetic dataset generated for a portfolio exercise modelled on the Zensar
            Technologies Business Analyst, Enterprise Agreements (EA) job description. Not Zensar or
            Cisco data; no affiliation or endorsement implied.
          </p>
        </footer>
      </main>
    </div>
  );
}
