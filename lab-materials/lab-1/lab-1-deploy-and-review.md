# Lab 1 — Deploy **Caseworker Workbench** and Review Exemption Requests

<!-- Steps are numbered continuously (1–24) across Parts A–D, so ordered-list prefix checks don't apply. -->
<!-- markdownlint-disable MD029 -->

**Time:** ~60 minutes · **You need:** a browser and your workspace login

## Story

You're a caseworker in the (fictional) Riverton Department of Health & Human Services. Beginning
**January 2027**, H.R. 1 §71119 requires Medicaid expansion adults aged 19–64 to show **80 hours a
month** of work, community service, a work program, or school — unless they qualify for an
exemption. Applicants who believe they're exempt send in documents. Your job: review each case (exemption request),
check the evidence, and decide.

## Goals

- Deploy a Databricks App from a Git repository using only the UI
- Connect it to Lakebase, a SQL warehouse, and a Unity Catalog volume
- Grant the app's service principal access to Lakebase
- Review exemption requests with document AI and record decisions in Lakebase

---

## Part A — Create your app

1. In the left sidebar, click **Compute → Apps** (or **+ New → App**).
2. Click **Create app**, then choose **Create a custom app**.
3. **Name:** `hr1-<your-first-name>` — lowercase letters, numbers and hyphens only, 30 characters max
   (e.g. `hr1-maria`). Click **Next: Configure**.
4. Under **Git repository**, enter the workshop repository URL your instructor gives you:
   `https://github.com/<org>/<repo>` and choose provider **GitHub**.
5. Under **App resources**, click **+ Add resource** three times and add exactly these.
   The **resource key** must match exactly — the app looks them up by key.

   | Resource type | Select | Permission | Resource key |
   | --- | --- | --- | --- |
   | **SQL warehouse** | the warehouse your instructor names (serverless) | Can use | `sql-warehouse` |
   | **Lakebase** (Postgres) | Project **Exemptions** → Branch **production** → Database **databricks_postgres** | Can connect and create | `postgres` |
   | **Unity Catalog volume** | `main.default.exemption_packets` | Can read and write | `files` |

6. Click **Create app**.
7. On the app page, click **Deploy → From Git**. Reference: `main`, type **Branch**, source code
   path: *leave empty*. Click **Deploy**.

Deployment installs packages and builds the app — **about 5–7 minutes**. Read Part B while you wait.

> ✅ **Checkpoint:** the app status shows **Running**.

## Part B — "Why can't my app see the database?"

8. Open your app's URL. You should see a red banner: **The app can't use its Lakebase database yet.**
   *This is expected.*

   Every Databricks App runs as its own **service principal** — a non-human identity. Attaching the
   Lakebase resource let the app *connect*, but the case tables were created by another app (your
   instructor's), so your app's identity has no rights on them yet. In a real agency this is the
   point where a DBA grants least-privilege access; in the lab we use a broad built-in role.

9. Back on your app's page, open the **Authorization** tab and copy the **service principal** name/ID.
10. Open **Lakebase** (left sidebar, or **Compute → Lakebase**) → project **Exemptions** → branch
    **production** → **Roles & Databases** → **Add role**.
11. Choose your app's service principal and give it the **databricks_superuser** role. Save.
12. Return to your app and wait up to 30 seconds — the app retries the database automatically and the
    banner disappears. (If it doesn't, click **Deploy** again.)

> ✅ **Checkpoint:** the header shows **Lakebase: production** and the queue counts 150 production requests.

## Part C — Review your first request

Everyone shares the same **production** queue, so
claim only a case that has not been claimed by someone else.

To assist you in reviewing exemption documents the app uses two Databricks SQL AI functions:

| Function | What it does here |
| --- | --- |
| `ai_parse_document` | Turns each PDF or scanned image into structured elements (text, titles, signatures) with page coordinates, and saves page images |
| `ai_extract` | Pulls required information (names, dates, ratings, signatures…) from the parsed document, with a **citation** (where on the page) and a **confidence score** for each value |

The app then applies the **exemption rules built into the app** and recommends approve, deny,
request information, or manual review. **The AI recommends; you decide.**

13. **Find your case.** The queue has tabs (**Open**, **My cases**, **Decided**, **Training**, **All**,
    each with a count), a **Search case, applicant, county…** box, and an **All exemption categories**
    filter (**Reset filters** clears them). Use **Rows per page**, **Previous**, and **Next** below the
    table to browse; the indicator shows the current page and total matching cases. Search for your case
    (e.g. **EX-27-0001**) and open it.
14. **Read the documents first.** The applicant's documents open right away under **Applicant
    documents** — before any AI runs. What is being requested, and does the evidence support it?
    Use **Zoom in** / **Zoom out**, or **Open raw** to open the file in a new tab.
15. Click **Claim case**. Claiming assigns the case to you in Lakebase (in a transaction that locks
    the row), so other caseworkers see **Case currently claimed by …** and can only view it. You need
    to claim a case before you can analyze it or record a decision. (**Release case** hands it back.)
16. Click **Analyze documents**. The app sends one SQL statement to the warehouse that runs
    `ai_parse_document` and `ai_extract` on every file in the packet. An **Analysis running** bar shows
    elapsed time against the usual duration (~50 seconds for two documents) and the current stage. You
    can keep reading the documents; the page updates by itself when the analysis finishes.
17. Expand **Warehouse SQL provenance (ai_parse_document + ai_extract)** → **Inspect exact SQL
    statement executed on Databricks SQL Warehouse** (**Copy SQL** copies it). Find:
    - `read_files(..., format => 'binaryFile')` — reads the PDFs from the volume
    - `ai_parse_document(content, map('version','2.0', 'imageOutputPath', ...))`
    - `ai_extract(parsed, '<schema>', map('version','2.1','enableCitations','true','enableConfidenceScores','true'))`
18. When analysis completes, explore each document's tabs:
    - **Document pages** — the pages `ai_parse_document` rendered, with a box around every value
      `ai_extract` found. Click a box to see which field it is. **Original file** switches back to the
      upload; **Show AI-highlighted pages** returns to the highlighted view.
    - **Extracted fields** — each value with its **AI confidence**. Click **Locate** (or the row) to
      highlight its source on the page; **Show all fields** clears the selection.
    - **Parsed elements** — a simplified list of the elements `ai_parse_document` found (type and text;
      long text is truncated).
19. In **Statutory eligibility check**, read the statute summary, the recommendation and the
    checklist. Checks marked **Citation** are linked to evidence: click one (e.g. *Child is 13 or
    under*) to highlight it on the page. (If you're viewing the **Original file**, switch to
    **Show AI-highlighted pages** to see the box.)
20. In **Record determination**, choose a **Decision outcome** (**Approve**, **Request info**, or
    **Deny**), a **Reason code**, and optional **Caseworker notes** — notes are **required for a
    denial** (at least 5 characters). When you **Approve**, the exemption period comes from the
    recommendation (**Recommended exemption window: … → …**). If there isn't one — for example the
    AI said *Needs caseworker review* or *Deny* — enter an **Exemption start date** and **Exemption
    end date** yourself (the end can't be before the start). If your choice differs from the AI's
    recommendation, an **Override of AI recommendation** notice appears. Click **Record approval** / **Record info
    request** / **Record denial**. Your decision, the AI recommendation, whether you overrode it, and
    an audit entry are written to Lakebase in one transaction.

> ✅ **Checkpoint:** an approval or denial shows **Decided**; a **Request info** shows **Info requested**
> and stays assigned to you. Your entry appears under **Case history & audit log**.

## Part D — Work the queue

21. Go back to the queue and claim 2–3 more open cases. Some are clean; some have a problem
    planted in them. For each one, find the problem *before* reading the recommendation:
    - Is every form and certificate **signed**?
    - Do the **names and dates of birth** match the applicant?
    - Is the evidence **current** (physician certifications ≤ 90 days, treatment letters ≤ 60 days)?
    - Does the evidence actually meet the **criterion** (child ≤ 13, 100% VA rating, inpatient stay…)?
22. Try one **scanned** document (a PNG). How does extraction confidence compare to the PDFs?
23. If you disagree with a recommendation, decide your way — the override is recorded and you'll
    analyze overrides in Lab 3. (When the recommendation is **Needs caseworker review**, there's
    nothing to override: your decision is simply recorded.)
24. Need to rerun the AI (e.g. after a failure)? **Re-analyze documents** runs it again.

## Discussion

If the app was not using Databricks what cloud services would be needed?

    List the cloud services needed to store the document files, database, application tier, AI models and secret management.

## Need help?

| Symptom | Fix |
| --- | --- |
| Deploy fails right away | Check the three resource **keys** are exactly `sql-warehouse`, `postgres`, `files` |
| Red database banner after the grant | Confirm you granted the **app's** service principal (not yourself) on branch **production**; click **Deploy** again |
| **Case currently claimed by …** | Someone else claimed it — pick another case (you can still view it) |
| **Analyze documents** is greyed out | Claim the case first |
| **Record denial** is greyed out | Add at least 5 characters of **Caseworker notes** |
| **Record approval** is greyed out | Enter an **Exemption start date** and **Exemption end date** (end on or after start) |
| "Claim the case before recording a decision." | Click **Claim case** first — decisions can only be recorded on a case assigned to you |
| Analysis fails with a volume error | Ask the instructor to confirm the packets were uploaded and the volume permission is **Can read and write** |
| Analysis takes > 2 minutes | The serverless warehouse may be starting; the bar keeps waiting and the page updates by itself |
| **Document analysis failed** | Click **Re-analyze documents**; if it fails again, tell the instructor |

## Recap

- You deployed the app with Lakebase, a SQL warehouse and a Unity Catalog volume.
- You granted the app's service principal access and reviewed document evidence, AI findings and SQL provenance.
- You claimed cases, recorded decisions and verified their case history and audit entries.
