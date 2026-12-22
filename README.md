# H.R. 1 Caseworker Workshop — Lakebase, Databricks Apps & Document AI

A hands-on, browser-only workshop for State & Local government teams. Attendees act as
**county Medicaid caseworkers** deciding requests for exemption from the new **community
engagement (work) requirement** created by **H.R. 1 (Public Law 119-21) §71119**: starting
January 2027, expansion adults aged 19–64 must show 80 hours a month of work, service,
education, or qualifying income — unless an exemption applies.

The caseworker workbench is a **Databricks App** (AppKit · TypeScript/React) that:

- reads each applicant's uploaded documents with **`ai_parse_document`** and pulls the facts
  with **`ai_extract`** (with citations and confidence scores, drawn as highlights on the page);
- applies the **exemption rules built into the app** (`shared/domain/rules.ts`, each citing SSA §1902(xx));
- stores cases, decisions and a full audit trail in **Lakebase** (serverless Postgres).

> Synthetic data only. The rules are a **teaching simplification of §71119, not legal guidance**.

## Agenda (≈4 hours)

| Time | Module | Who | Guide |
|---|---|---|---|
| 0:00–0:15 | Welcome: §71119, the caseworker role, architecture | Instructor | this README |
| 0:15–1:20 | **Lab 1** — Deploy the workbench and review exemption requests | Students | [lab-1](lab-materials/lab-1/lab-1-deploy-and-review.md) |
| 1:20–1:30 | Break | | |
| 1:30–1:45 | **Lab 2** — Lakebase ⇄ Lakehouse: Lakehouse Sync (CDC) and Unity Catalog registration | Instructor demo | [sync](lab-materials/lab-2/lab-2-instructor-lakehouse-sync.md) · [registration](lab-materials/lab-2/lab-2-instructor-register-in-uc.md) |
| 1:45–2:30 | **Lab 3** — AI/BI dashboard and Genie | Students | [lab-3](lab-materials/lab-3/lab-3-dashboard-and-genie.md) |
| 2:30–3:00 | **Lab 4** — Your own Lakebase branch: repoint the app, review harder cases, move back to production | Students | [lab-4](lab-materials/lab-4/lab-4-branch-and-repoint.md) |
| 3:00–3:45 | **Lab 5** — Monitor and tune the shared production database | Students + instructor | [lab-5](lab-materials/lab-5/lab-5-monitor-performance.md) |
| 3:45–4:00 | Recap | | |

Students need only a browser — **no CLI**. Instructor setup uses the Databricks CLI.
Designed for **≤ 9 students** (a Lakebase project allows 10 active branches: production + one per student).

## Architecture

```
Applicant packets (PDF/PNG)          Caseworker (browser)
/Volumes/main/default/                      │
  exemption_packets/packets/                ▼
        │                  ┌──────────────────────────────────┐
        │  read_files      │  Databricks App  (AppKit)        │
        └────────────────► │  React UI · Express API          │
   SQL warehouse:          │  rules.ts (§1902(xx) exemptions) │
   ai_parse_document  ◄────┤  analytics · files · lakebase    │
   ai_extract (v2.1)       └──────────────┬───────────────────┘
   page images → volume                   │ OAuth (auto-refreshed)
                                          ▼
                           Lakebase project "Exemptions"
                           schema caseworker: cases, documents,
                           document_analyses, decisions, audit_log
                             │  production  ──┬── student branches (Lab 4) · monitored in Lab 5
                             │                │
           Lakehouse Sync ───┘                └── Unity Catalog registration
           (CDC → main.default.lb_*_history)       (exemptions_live, read-only, live)
                     │
                     ▼
           Views main.default.exemption_* → AI/BI dashboard + Genie (Lab 3)
```

## Repository layout

| Path | What |
|---|---|
| `client/`, `server/`, `shared/` | The AppKit app (React client, Express server, shared domain + rules) |
| `shared/domain/rules.ts` | Built-in exemption rules (7 categories), unit-tested against the answer key |
| `shared/domain/extraction.ts` | The `ai_extract` schema applied to every document |
| `server/docai.ts` | The `ai_parse_document` + `ai_extract` SQL the app runs (shown in the UI) |
| `server/db/` | Lakebase schema, idempotent bootstrap and seeding |
| `server/seed/` | 150 production + 12 training synthetic cases, 240 historical decisions, answer-key tests |
| `packets/` | 317 synthetic applicant documents (uploaded to the volume by setup) |
| `tools/generate_packets.py` | Deterministic generator for `packets/` and `server/seed/` |
| `lab-materials/` | Student and instructor guides, dashboard, SQL, answer key |
| `workshop_setup/` | Instructor setup, reset and teardown scripts |
| `app.yaml`, `databricks.yml` | App manifest and bundle (instructor deploy) |

## Instructor quick start

See **[lab-materials/lab-0-instructor-setup.md](lab-materials/lab-0-instructor-setup.md)**. In short:

```bash
export DATABRICKS_CONFIG_PROFILE=<profile>
./workshop_setup/setup_workshop.sh      # project, volume, packets, instructor app, sync, views, dashboard
./workshop_setup/reset_workshop.sh      # before each delivery: clear decisions/analyses, reseed
./workshop_setup/teardown_workshop.sh   # after the workshop
```

## Developing

```bash
npm install
npm run dev            # local dev server (uses .env; deploy the app FIRST so its SP owns the schema)
npm test               # rules + answer-key tests
npm run typecheck && npm run lint
uv run --with reportlab --with pillow python tools/generate_packets.py   # regenerate packets
```

## Source

H.R. 1, 119th Congress — Public Law 119-21, §71119 (adds SSA §1902(xx)) and §71107 (6-month
redeterminations): <https://www.govinfo.gov/app/details/PLAW-119publ21>. U.S. government work, public domain.
