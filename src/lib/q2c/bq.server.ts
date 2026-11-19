// Server-only BigQuery runner. Calls go through the Lovable connector gateway.
// Location of the data, dataset and run project are fixed in one place.
export const BQ = {
  runProject: "project-1869f19e-35ce-478b-96f",
  dataProject: "project-1869f19e-35ce-478b-96f",
  dataset: "DA_with_AI",
  location: "asia-south1",
  maxBytesBilled: "1073741824",
} as const;

export const T = (table: string) => `\`${BQ.dataProject}.${BQ.dataset}.${table}\``;

const GATEWAY = "https://connector-gateway.lovable.dev/bigquery/bigquery/v2";

type Param = string | number;
type Row = Record<string, string | number | null>;

interface BqField {
  name: string;
  type: string;
}
interface BqResponse {
  jobComplete?: boolean;
  jobReference?: { jobId: string; location?: string };
  schema?: { fields: BqField[] };
  rows?: { f: { v: string | null }[] }[];
  pageToken?: string;
}

function headers() {
  const lovable = process.env["LOVABLE_API_KEY"];
  const conn = process.env["BIGQUERY_API_KEY"];
  if (!lovable) throw new Error("LOVABLE_API_KEY is not configured");
  if (!conn) throw new Error("BIGQUERY_API_KEY is not configured");
  return {
    Authorization: `Bearer ${lovable}`,
    "X-Connection-Api-Key": conn,
    "Content-Type": "application/json",
  };
}

async function call(url: string, init: RequestInit): Promise<BqResponse> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.text();
    console.error(`BigQuery request failed [${res.status}]: ${body}`);
    throw new Error(`BigQuery request failed [${res.status}]: ${body.slice(0, 400)}`);
  }
  return (await res.json()) as BqResponse;
}

function decode(fields: BqField[], rows: BqResponse["rows"]): Row[] {
  return (rows ?? []).map((r) => {
    const out: Row = {};
    fields.forEach((f, i) => {
      const v = r.f[i]?.v ?? null;
      if (v === null) out[f.name] = null;
      else if (["INTEGER", "INT64", "FLOAT", "FLOAT64", "NUMERIC", "BIGNUMERIC"].includes(f.type))
        out[f.name] = Number(v);
      else out[f.name] = v;
    });
    return out;
  });
}

export async function runQuery<T extends Row = Row>(
  query: string,
  params: Record<string, Param> = {},
): Promise<T[]> {
  const h = headers();
  const queryParameters = Object.entries(params).map(([name, value]) => ({
    name,
    parameterType: { type: typeof value === "number" ? "INT64" : "STRING" },
    parameterValue: { value: String(value) },
  }));
  let r = await call(`${GATEWAY}/projects/${BQ.runProject}/queries`, {
    method: "POST",
    headers: h,
    body: JSON.stringify({
      query,
      useLegacySql: false,
      location: BQ.location,
      maximumBytesBilled: BQ.maxBytesBilled,
      parameterMode: "NAMED",
      queryParameters,
      timeoutMs: 30000,
    }),
  });
  // Poll until the job completes (rare for these small aggregates).
  let tries = 0;
  while (!r.jobComplete && r.jobReference && tries < 20) {
    tries++;
    r = await call(
      `${GATEWAY}/projects/${BQ.runProject}/queries/${r.jobReference.jobId}?location=${BQ.location}&timeoutMs=10000`,
      { method: "GET", headers: h },
    );
  }
  if (!r.jobComplete || !r.schema) throw new Error("BigQuery query did not complete in time");
  return decode(r.schema.fields, r.rows) as T[];
}

// Shared WHERE fragment: analysis window starts 1 April 2025 and stops at the data cut-off.
export const CAL_SCOPE = (alias: string) =>
  `${alias}.full_date >= DATE '2025-04-01' AND ${alias}.is_elapsed_as_of_cutoff = 1`;

// ERP/CRM scope for sync logs: a sync counts when either end is Salesforce CRM, SAP ERP or Oracle Billing.
export const ERP_CRM_CODES = ["SFDC", "SAP", "ORACLE"] as const;
export const ERP_CRM_SCOPE = (src: string, tgt: string) =>
  `(${src}.system_code IN ('SFDC','SAP','ORACLE') OR ${tgt}.system_code IN ('SFDC','SAP','ORACLE'))`;
