# H.R. 1 Caseworker Workshop — Plan

Sibling of `databricks-sl-workshop`; student flow modeled on `disaster-recovery-tracker`.
Students act as Medicaid caseworkers deciding exemption requests from the
H.R. 1 (P.L. 119-21) §71119 community-engagement requirement (80 hrs/month).
Students use the **workspace UI only** (no CLI). ~3 hours.

## Agenda

| Time | Lab | Summary |
|---|---|---|
| 0:00–0:15 | Intro | §71119, caseworker role, architecture |
| 0:15–1:20 | 1 Deploy & review | Apps UI → Custom App from Git; first start fails, grant app SP role in Lakebase UI, redeploy; review 3–4 requests (app runs `ai_parse_document` + `ai_extract` on applicant docs) |
| 1:20–1:30 | Break | |
| 1:30–1:45 | 2 Instructor demo | Lakebase → Delta CDC (Lakehouse Sync) and Lakehouse Federation to Lakebase |
| 1:45–2:30 | 3 Analytics | Import AI/BI dashboard, add widgets; shared Genie space |
| 2:30–2:55 | 4 Branch | Create Lakebase branch in UI, repoint app, redeploy, load training cases, review |
| 2:55–3:00 | Recap | |

## Workspace resources (DEFAULT profile, adb-3011697725699826 / Azure eastus2)

| Resource | Value |
|---|---|
| Lakebase project | `projects/exemptions` (display "Exemptions", Postgres 19) |
| Branch / endpoint | `production` / `primary` (`ep-round-shape-e1sry3kv.database.eastus2.azuredatabricks.net`) |
| Database | `databricks_postgres` (`.../databases/databricks-postgres`) |
| UC volume | `/Volumes/main/default/exemption_packets` |
| SQL warehouse (dev) | `1Serverless Starter Warehouse` `17f6d9fabd1c7633` |

## App (`hr1-caseworker`, AppKit 0.84.0, repo root)

- Plugins: `lakebase()` (cases/decisions/audit; token refresh handled), `analytics()` (warehouse), `files()` (packets volume), `server()`.
- `app.yaml`: `LAKEBASE_ENDPOINT valueFrom: postgres` so Lab 4 branch repoint follows the attached resource.
- Built: `rules.ts` (shared typed exemption rules, each citing §71119 subsection, Vitest-tested against answer key); doc-AI server route (`ai_parse_document` v2.0 + `ai_extract` v2.1 with citations, cached in Lakebase); idempotent startup bootstrap (schema, `REPLICA IDENTITY FULL`, seed cases with backdated history, advisory lock); "Load training cases" button; React case queue / citation viewer / decision panel.
- Resource keys students attach in the Apps UI must match `app.yaml`: `sql-warehouse`, `files`, `postgres`.

## Status (2026-12-11)

Built and verified end to end on the DEFAULT workspace (instructor app + a throwaway student app):

| Lab | Verified |
|---|---|
| 1 | Student app first start fails with permission hint → `databricks_superuser` grant → app self-recovers in ≤30 s (no redeploy). Claim, analyze (ai_parse_document + ai_extract v2.1, ~45–55 s / 2 docs), field-level bbox citations, rules recommendation, decision write. |
| 2 | Lakehouse Sync `caseworker` → `main.default.lb_*_history` (all 6 tables streaming); views `exemption_*`; UC registration `exemptions_live` queried live. |
| 3 | Dashboard "Community Engagement Exemptions" created + published; all dataset SQL tested. Override story: 28% override when confidence < 0.75 vs 2–10% otherwise. |
| 4 | Branch from production, repoint app resource, redeploy → header shows branch, training cases load only on branch, production untouched. |

## Open issues

1. **GitHub repo** for student deploys — not created/pushed yet. Guides use `https://github.com/<org>/<repo>`.
2. **Screenshots** for student guides (take during a dry run).
3. **Genie space** is a manual instructor step (guide written; not created).
4. Dashboard visual review in the browser (JSON validated, not eyeballed).
5. Branch limit 10 per project → ≤ 9 students (confirmed acceptable).
6. Lab-convenience grants (`users` CAN_MANAGE on project/warehouse, volume MANAGE, `databricks_superuser`) — call out as non-production.
7. `rules.ts` is a teaching simplification of §71119 — **owner review requested** before delivery.
