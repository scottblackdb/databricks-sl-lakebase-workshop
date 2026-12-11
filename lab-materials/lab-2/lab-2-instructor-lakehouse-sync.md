# Lab 2a (Instructor demo) — Lakehouse Sync: stream Lakebase changes into Delta

**Time:** ~8 minutes · **Audience:** students watch while they keep reviewing cases

## Story

Caseworkers write decisions to Lakebase — an OLTP database tuned for fast row-level reads and writes.
Supervisors and analysts need history and aggregates: turnaround, approval rates, how often
caseworkers overrule the AI. Running those scans against the operational database would compete
with caseworkers. **Lakehouse Sync** continuously streams every insert, update and delete into Delta
tables in Unity Catalog — no pipelines or jobs to run.

## Prerequisites (done by `workshop_setup/setup_workshop.py setup`, or do them live)

- Lakebase project **Exemptions** on **Postgres 19** (Lakebase CDF supports 16–19), tables in database `databricks_postgres`
- Every table in schema `caseworker` has `REPLICA IDENTITY FULL` — the app sets this when it
  creates the schema (`server/db/schema.ts`). Show it:
  ```sql
  SELECT c.relname, c.relreplident  -- 'f' = full
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'caseworker' AND c.relkind = 'r';
  ```
- Destination `main.default` exists; you have CAN MANAGE on the project and USE CATALOG / USE SCHEMA /
  CREATE TABLE on the destination.

## Demo steps (UI)

1. **Lakebase → Exemptions → production → Lakehouse sync** tab → **Start sync**.
2. Source Postgres schema: `caseworker`. Destination: catalog `main`, schema `default`. Start.
3. Within a minute each table shows **Streaming**. In Catalog Explorer open
   `main.default.lb_cases_history` and `main.default.lb_decisions_history`.
4. Point out the CDC columns: `_pg_change_type` (`insert`, `update_preimage`, `update_postimage`,
   `delete`), `_pg_lsn`, `_pg_xid`, `_timestamp`, `_sort_by`. This is an **SCD Type 2** history —
   every version of every row.

CLI equivalent (what setup runs):

```bash
databricks postgres create-cdf-config \
  projects/exemptions/branches/production/databases/databricks-postgres \
  main default caseworker --cdf-config-id caseworker_sync
databricks postgres list-cdf-statuses \
  projects/exemptions/branches/production/databases/databricks-postgres/cdf-configs/caseworker_sync
```

## Show it live

5. Ask a student to claim and decide a case. Then in a SQL editor (serverless warehouse):
   ```sql
   SELECT _pg_change_type, _timestamp, case_id, status, assigned_to
   FROM main.default.lb_cases_history
   WHERE case_id = 'EX-27-00xx'
   ORDER BY _sort_by;
   ```
   Students see `insert` → `update_preimage`/`update_postimage` (claimed) → … (decided).
6. Create the **current-state views** that Lab 3 uses — run
   [`current_state_views.sql`](current_state_views.sql). They keep the latest version of each row
   (`row_number() … ORDER BY _sort_by DESC`, dropping deletes) and flatten everything into
   `main.default.exemption_requests` for the dashboard and Genie.
7. ```sql
   SELECT status, decision, count(*) FROM main.default.exemption_requests
   WHERE case_set = 'production' GROUP BY ALL;
   ```

## Talking points

- OLTP for the app, lakehouse for analytics — **one copy of the truth**, no ETL code.
- History enables audit questions: *who changed this case, when, and what was it before?*
- Supported column types are standard Postgres scalars + `jsonb` (the app's `document_analyses`
  stores extraction results as `jsonb`, which arrive in Delta as strings).
- Lakehouse Sync is **Beta**; catalogs on *default storage* aren't supported as destinations.

**Next:** [Lab 2b — register Lakebase in Unity Catalog](lab-2-instructor-register-in-uc.md)
