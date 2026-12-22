# Lab 5 — Monitor and Diagnose the Shared Production Database

**Time:** ~45 minutes · **You need:** **Caseworker Workbench** pointed at **production** (end of Lab 4)

## Story

Everyone in the class is now working the same **production** Lakebase branch. The unit supervisor
asks: *is the database healthy, which queries are slow?* You'll generate
real load by using the app, watch it in Lakebase **Monitoring**, diagnose the slowest query, and
decide which index you would recommend. **Nothing is created or changed in this lab; it is read-only diagnosis.**

## Goals

- Read Lakebase **Metrics**, **Active queries** and **Query performance**
- Find the app's heaviest query with `pg_stat_statements`
- Read a query plan with **Explain (Analyze)**, spot sequential scans and name the index you would recommend
- Understand scale-to-zero, cache hit rate and cold starts
- Discuss pagination at scale and choose the first metric to alert on

## Timing

| Time | Part |
|---|---|
| 0:00–0:05 | A. Orient: open Monitoring |
| 0:05–0:15 | B. Generate load as a class |
| 0:15–0:25 | C. Read the dashboards |
| 0:25–0:40 | D. Diagnose: table stats, read the plan, recommend an index |
| 0:40–0:45 | E. Discussion: pagination and alerts |

## Prerequisites

- The app shows **Lakebase: production** (Lab 4, Part D).
- Instructor: production must stay **warm** (see the instructor callout in Part B).

---

## Part A — Open Monitoring (≈5 min)

1. **Lakebase → Exemptions → production → Monitoring**.
2. Tour the three tabs:
   - **Metrics** — RAM, CPU (in compute units), Postgres connections (active / idle / total / max), database
     size, deadlocks, rows inserted/updated/deleted, **compute cache hit rate**, working set size, and
     replication delay bytes/seconds (read replicas only). Time ranges include Last hour, Last day,
     Last 7 days and custom.
   - **Active queries** — up to 100 currently running queries (from `pg_stat_activity`): PID,
     duration, query text. Filter by compute, database or role.
   - **Query performance** — the top 100 normalized queries for the selected branch, compute and
     database (from `pg_stat_statements`): role, calls, average time and total time.
3. Set Metrics to **Last hour**. Note the current **connections** and **CPU** before the class starts.

Docs: [Metrics](https://docs.databricks.com/aws/en/oltp/projects/metrics.md) ·
[Active queries](https://docs.databricks.com/aws/en/oltp/projects/active-queries.md) ·
[Query performance](https://docs.databricks.com/aws/en/oltp/projects/query-performance.md)

## Part B — Generate load together (≈10 min)

> **Instructor:** `pg_stat_statements` data is **not retained when the compute suspends or
> restarts**. This workshop configures production to suspend after 300 s (5 min) idle; a busy class
> keeps it warm, but to be safe open **production → Computes → Edit** and raise the scale-to-zero
> inactivity timeout to ~60 minutes for this lab (reset it in Cleanup). If the **Query performance**
> tab is empty, the extension may be missing in the database; only then run
> `CREATE EXTENSION IF NOT EXISTS pg_stat_statements;`
> ([docs](https://docs.databricks.com/aws/en/oltp/projects/pg-stat-statements.md)). Note the start time.

4. Everyone, at the same time, use the app for **about 5 minutes**:
   - Page through the **All** and **Open** queue tabs; change **Rows per page** (10, 25, 100).
   - Use the **Search** box (try `Garcia`, a county, `EX-27-01`) and the category filter.
   - Open several cases; **Claim**, then record a few decisions (use *Request info*).
5. Keep a tab on **Monitoring → Active queries** and refresh a few times. Do you ever catch your own
   queue query running? How long does it take?

> ✅ **Checkpoint:** Metrics show a CPU and connection bump; Query performance lists queries.

## Part C — Read the dashboards (≈10 min)

6. **Metrics:** find the peak **connections** (active vs idle vs max), CPU and **cache hit rate**.
   Why would idle connections outnumber active ones? (Each student app keeps a connection pool.)
7. **Query performance:** sort by **Total** time, then by **Avg**. Which statement is on top? It
   should be the queue rollup (a `SELECT ... FROM caseworker.cases ... GROUP BY ... last_decision`).
   Record its **calls** and **average ms**.
8. Which role issued most calls? (Each student app runs as its own service principal.)
9. **Why the numbers can vanish:** if the compute suspends or restarts, Query performance data
   (`pg_stat_statements`) and row metrics reset. Cache metrics drop during inactive periods and dip
   after a cold start while the cache refills. Table counters you'll use in Part D
   (`pg_stat_user_tables`) survive a suspend.

Docs: [Scale to zero](https://docs.databricks.com/aws/en/oltp/projects/scale-to-zero.md)

## Part D — Diagnose and recommend (≈15 min)

Open **Lakebase → Exemptions → SQL Editor**, then select branch **production** and database
**databricks_postgres**. Pick your own role in the role selector (not a service principal). The
editor offers **Explain** and **Explain (Analyze)**.
Docs: [SQL editor](https://docs.databricks.com/aws/en/oltp/projects/sql-editor.md)

> **Warning:** **Explain (Analyze) actually executes the statement** and returns actual row counts,
> run times, and Lakebase prefetch/file-cache statistics. Use it only on `SELECT`s. It would really
> insert, update or delete for `INSERT`/`UPDATE`/`DELETE`/`MERGE`.

10. **Which tables are scanned without indexes?**

    ```sql
    SELECT relname, seq_scan, seq_tup_read, idx_scan, n_live_tup
      FROM pg_stat_user_tables
     WHERE schemaname = 'caseworker'
     ORDER BY seq_scan DESC;
    ```
    Tables with high `seq_scan` and low `idx_scan` are candidates. Existing indexes are only
    `cases(status, submitted_at)`, `documents(case_id)` and `decisions(case_id)`.

11. **Read the queue query's plan.** This is the app's queue query (page 1, 25 rows, **All**-style
    filter, user `student`) with the parameters filled in. Select it all and click **Explain (Analyze)**:

    ```sql
    SELECT r.* FROM (
      SELECT c.case_id, c.case_set, c.requested_category, c.effective_month, c.submitted_at, c.status,
             c.assigned_to, c.assigned_to = 'student' AS mine, a.full_name, a.county,
             count(d.document_id)::int AS document_count,
             count(da.document_id) FILTER (WHERE da.status = 'succeeded')::int AS analyzed_count,
             count(da.document_id) FILTER (WHERE da.status = 'running')::int AS running_count,
             (SELECT decision FROM caseworker.decisions x
               WHERE x.case_id = c.case_id ORDER BY decided_at DESC LIMIT 1) AS last_decision
        FROM caseworker.cases c
        JOIN caseworker.applicants a USING (applicant_id)
        LEFT JOIN caseworker.documents d ON d.case_id = c.case_id
        LEFT JOIN caseworker.document_analyses da ON da.document_id = d.document_id
       WHERE c.case_set <> 'history'
       GROUP BY c.case_id, a.full_name, a.county
    ) r
    WHERE r.status <> 'decided'
    ORDER BY (r.status = 'decided'), r.submitted_at, r.case_id
    LIMIT 25 OFFSET 0;
    ```
    Find: the **Execution Time**, any **Seq Scan** nodes, and the **SubPlan** for `last_decision`
    (it runs once per case: look at its `loops`). Write down the execution time.

12. **Stretch (optional): Look closer at the plan.** Rerun with **Explain** (no Analyze) and compare it to **Explain
    (Analyze)**: estimated rows versus actual rows, `loops` on the `last_decision` SubPlan, and whether
    a Sort node appears. Run the plan once more with `LIMIT 25 OFFSET 100`: does the work grow with
    the offset?

13. **Write down your recommendation (nothing is created).** Which index would help the
    `last_decision` lookup (`WHERE case_id = ... ORDER BY decided_at DESC LIMIT 1`)? Which columns, in
    what order, and why? Which other tables look like candidates from step 10? Share with the
    instructor, who compares to the answer key. **We will not change shared production.**

> ✅ **Checkpoint:** you can state (a) the queue query's average time, (b) which scan type its
> `decisions` lookup uses, and (c) the index you would recommend.

## Part E — Discussion (≈5 min)

- The queue uses `LIMIT/OFFSET` and runs a counts query, a total query and a page query on every load. What breaks as the queue grows to millions of rows? (Keyset pagination: `WHERE (submitted_at, case_id) > (…)`; precomputed counters.)
- Which metric would you alert on first for a program with a hard deadline?

## Cleanup

- **Instructor:** set the production compute suspend timeout back to **5 minutes**
  (production → Computes → Edit). Drop the optional demo read replica if you added one.
- Students: nothing to delete; nothing was changed.

## Need help?

| Symptom | Fix |
|---|---|
| Query performance is empty | The extension has not been created, or the compute restarted; rerun Part B briefly |
| Explain (Analyze) is greyed out or errors | Choose your own role in the role selector and select the whole statement |
| `permission denied for table` in the SQL editor | Choose a role with `SELECT` on `caseworker` (your own user); service principals can be selected too if the instructor allows it |
| Cache hit rate low right after a pause | The compute just resumed; wait a minute while it warms |

## Recap

- You generated load with the app and read Lakebase **Metrics**, **Active queries** and **Query performance**.
- You diagnosed the queue query and recommended an index without changing shared production.
- You discussed pagination at scale and chose the first metric to alert on.

**Next:** Workshop wrap-up — bring your index recommendation and one monitoring takeaway.
