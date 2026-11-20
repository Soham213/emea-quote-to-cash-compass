import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  loadChannelMix,
  loadFunnel,
  loadKpis,
  loadMeta,
  loadOtbMovers,
  loadReadiness,
  loadSyncTrend,
} from "./queries.server";

const period = z.string().regex(/^(all|Q[1-4] \d{4})$/);
const code = z.string().regex(/^(all|[A-Z_]{2,20})$/);
const label = z.string().min(1).max(80);

export const getMeta = createServerFn({ method: "GET" }).handler(() => loadMeta());

export const getKpis = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ quarter: z.string().regex(/^Q[1-4] \d{4}$/) }).parse(d))
  .handler(({ data }) => loadKpis(data.quarter));

export const getFunnel = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z.object({ period, country: code, tier: label, architecture: label, level: label }).parse(d),
  )
  .handler(({ data }) => loadFunnel(data));

export const getOtbMovers = createServerFn({ method: "GET" }).handler(() => loadOtbMovers());

export const getSyncTrend = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ channel: code }).parse(d))
  .handler(({ data }) => loadSyncTrend(data.channel));

export const getChannelMix = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ period }).parse(d))
  .handler(({ data }) => loadChannelMix(data.period));

export const getReadiness = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ period }).parse(d))
  .handler(({ data }) => loadReadiness(data.period));
