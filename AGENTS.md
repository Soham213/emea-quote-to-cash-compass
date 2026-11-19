<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Dashboard data is read live from BigQuery through the connector gateway; run project, data project, dataset and location live only in `src/lib/q2c/bq.server.ts` (`BQ`), so switching to another copy of the tables is a one-place change.
- All SQL lives in `src/lib/q2c/queries.server.ts` and uses named query parameters for filters; never interpolate user input into SQL.
- Metric rules shared by server and UI (deltas, prior-quarter window, funnel conversions, worst-mover ranking) live in `src/lib/q2c/metrics.ts` and are covered by `src/test/q2c-metrics.test.ts`.
- Dashboard filters live in URL search params (`searchSchema` / `resolveFilters` in `src/lib/q2c/query-options.ts`); views use `useDeferredValue` so old data stays visible while new queries load.
