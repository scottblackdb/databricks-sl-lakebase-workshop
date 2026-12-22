# Lab 0 (Instructor) — Workshop setup

Allow **~30 minutes** the first time (mostly waiting on deploys). Do it the day before.

## Requirements

- Workspace with **Lakebase Autoscaling**, **Databricks Apps**, **Lakehouse Sync (Beta)** and AI
  Functions (`ai_parse_document`, `ai_extract`) available in your region
- A **serverless** SQL warehouse (AI functions and registered Lakebase catalogs need serverless)
- A Unity Catalog catalog/schema for the packets and sync tables (default `main.default`; it must not
  use *default storage* — Lakehouse Sync can't write there)
- Instructor machine: Databricks CLI ≥ 0.294 (authenticated profile), Python ≥ 3.10, Node.js ≥ 22.23 + npm (see `.nvmrc`)
- **≤ 9 students** (a Lakebase project allows 10 active branches: production + one per student)
- The workshop repo pushed to a **public GitHub repository** (students deploy from its URL)

## 1. Run setup

```bash
python3 workshop_setup/setup_workshop.py setup --profile <PROFILE> --warehouse-id <SERVERLESS_WAREHOUSE_ID>
```

`--warehouse-id` is optional. Without it, setup uses the smallest existing serverless warehouse and
prints its id.

What it does (idempotent — safe to re-run):

| Step | Result |
|---|---|
| Lakebase project | `exemptions` (Postgres 19); group `users` gets **CAN_MANAGE** (students create branches and roles) |
| Volume + packets | `main.default.exemption_packets/packets/…` (317 synthetic documents); students get READ/WRITE/MANAGE on the volume |
| Warehouse | group `users` gets **CAN_MANAGE** (required to attach it to their app) |
| Instructor app | `hr1-caseworker` deployed by bundle; its service principal gets `databricks_superuser`; first start creates the `caseworker` schema with `REPLICA IDENTITY FULL` and seeds 150 production cases + 240 historical decisions |
| Lakehouse Sync | `caseworker` → `main.default.lb_*_history` (streaming) |
| Views | `main.default.exemption_*` from [`lab-2/current_state_views.sql`](lab-2/current_state_views.sql); students get SELECT |
| Live catalog | Lakebase registered in UC as `exemptions_live` |
| Dashboard | "Community Engagement Exemptions", published, in `/Users/<you>/hr1-caseworker-workshop` |

Options: `--catalog`, `--schema`, `--volume`, `--project`, `--students-group` (default `users`).
`--skip-student-grants` sets everything up **without** granting the students group access — use it
for a dev/test build, then rerun without the flag (or grant manually) once you've confirmed the
group and the grants are acceptable in your workspace.
If you change catalog/schema, also update `lab-materials/lab-3/exemptions_dashboard.lvdash.json`
(run `lab-3/build_dashboard.py` after editing `SRC`) and the student guides.

> Want to demo Lakehouse Sync and the UC registration *live* in Lab 2? Delete them after setup
> (`databricks postgres delete-cdf-config …`, `databricks postgres delete-catalog …`) and recreate
> them in the UI during the demo; then run `current_state_views.sql`.

## 2. Create the Genie space

Follow [`lab-3/lab-3-instructor-genie-setup.md`](lab-3/lab-3-instructor-genie-setup.md) (~10 min).

## 3. Smoke test as a student

1. Open the instructor app URL (`setup … status` prints it). Claim **EX-27-0001**, click **Analyze
   documents**, confirm highlights render and the recommendation is **Approve**. Record a decision.
2. Within a minute, `SELECT * FROM main.default.exemption_requests WHERE case_id = 'EX-27-0001'`
   shows the decision.
3. Then reset (below) so the queue is fresh.

## 4. Before each delivery

```bash
python3 workshop_setup/setup_workshop.py reset --profile <PROFILE>
```

Clears analyses, live decisions, audit entries, training cases and page images; reopens all 150
production cases; deletes student branches. Historical decisions stay.

For **additive** seed changes on an existing workshop, rerun `setup_workshop.py setup …` to upload
the packets and redeploy the instructor app. Startup bootstrap inserts only missing production/history
seed IDs; existing cases, decisions and document analyses are left untouched. Students should redeploy
the latest Git source to receive the UI changes (their app restart performs the same additive seed
reconciliation). The new packets must be uploaded before anyone analyzes the new cases.

Changed the synthetic data and want a clean slate instead? Run `… setup_workshop.py reseed …`:
it re-uploads `packets/`, deletes **all** case data including history, and restarts the instructor
app so its startup bootstrap reloads `server/seed/`. Then:

- **Warm the warehouse** 10 minutes before Lab 1.
- Assign warm-up cases: **EX-27-0001**, **0002**, **0003** are clean; give each student a different
  one, then let them work the queue. See the [answer key](instructor-answer-key.md).
- Hand out: the GitHub repo URL, the warehouse name, and the Genie space link.

## 5. After the workshop

```bash
python3 workshop_setup/setup_workshop.py status   --profile <PROFILE>
python3 workshop_setup/setup_workshop.py teardown --profile <PROFILE> [--warehouse-id <ID>]
```

Teardown deletes all `hr1-*` apps, the sync config, the live catalog, views and history tables,
the volume, and the Lakebase project. Delete dashboards and the Genie space manually.

## Known behaviors (read once)

- **Moving an app's `postgres` resource off a branch removes the app's Postgres role on that branch**
  and reassigns anything it owned to the project owner. Never repoint the *instructor* app. Students
  who move back to production in Lab 4 must re-grant `databricks_superuser` (the guide says so).
- **Lab 5 runs on shared production.** Check the Query performance tab shows data (create `pg_stat_statements` only if it is empty), and keep the compute warm (stats reset on suspend; optionally raise the suspend timeout from 5 min to ~60 min for Lab 5 and set it back after). Lab 5 is read-only; no schema or index changes.
- Student apps never own the `caseworker` tables — the app only runs DDL when tables are missing.
- First deploy of each student app takes **5–7 minutes** (`npm install` + build). Nine concurrent
  deploys are fine; start Lab 1 Part A promptly.
- Each "Analyze documents" runs one warehouse statement per case (~45–60 s, 2 documents). Results
  are cached in Lakebase; re-analysis is explicit.
- Lab convenience grants (`CAN_MANAGE` on project and warehouse, `databricks_superuser` for app
  service principals) are **not** a production pattern — say so when you show them.
