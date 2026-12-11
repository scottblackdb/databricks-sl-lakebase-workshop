# Lab 2b (Instructor demo) — Query Lakebase live from the lakehouse

**Time:** ~7 minutes

## Story

Lakehouse Sync (Lab 2a) gives analysts **history**, a few seconds behind. Sometimes a supervisor needs
the **live** queue — *right now, which cases are claimed and by whom?* — joined with lakehouse data.
Registering the Lakebase database in **Unity Catalog** exposes its schemas and tables as a read-only,
governed catalog that SQL warehouses query in place (a federated, Lakehouse-Federation-style query —
no data is copied).

## Demo steps (UI)

1. **Catalog Explorer → + → Create a catalog**.
2. Name: `exemptions_live`. Type: **Lakebase Postgres → Autoscaling**.
   Project **Exemptions**, branch **production**, database **databricks_postgres**. **Create**.
3. Browse `exemptions_live.caseworker` — the same tables the app writes.
4. In a SQL editor on a **serverless** SQL warehouse (classic/pro warehouses can't query it):
   ```sql
   -- Live queue, straight from Postgres
   SELECT c.case_id, a.full_name, c.requested_category, c.status, c.assigned_to, c.claimed_at
   FROM exemptions_live.caseworker.cases c
   JOIN exemptions_live.caseworker.applicants a USING (applicant_id)
   WHERE c.case_set = 'production' AND c.status <> 'decided'
   ORDER BY c.claimed_at DESC NULLS LAST;
   ```
5. Have a student claim a case, re-run: it appears immediately. Compare with
   `main.default.exemption_cases` (synced copy).

CLI equivalent:

```bash
databricks postgres create-catalog exemptions_live \
  --json '{"spec":{"postgres_database":"databricks_postgres","branch":"projects/exemptions/branches/production"}}'
```

## Live vs. synced — when to use which

| | Registered catalog (`exemptions_live`) | Lakehouse Sync (`main.default.lb_*_history`) |
|---|---|---|
| Freshness | Live | Seconds behind |
| History | Current rows only | Every version (SCD 2) |
| Load on Postgres | Every query hits the database | None after capture |
| Writes | Read-only | Read-only copy |
| Best for | Operational lookups, small live joins | Dashboards, Genie, ML, audit |

## Governance

Access is Unity Catalog permissions (`USE CATALOG`, `USE SCHEMA`, `SELECT`). Grant supervisors
`SELECT` on `exemptions_live` without giving them Postgres credentials.

**Next:** Lab 3 — students build analytics on the synced tables.
