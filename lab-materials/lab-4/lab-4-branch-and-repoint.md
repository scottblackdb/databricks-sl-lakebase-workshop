# Lab 4 — Your Own Lakebase Branch: Practice Without Touching Production

**Time:** ~30 minutes

## Story

New caseworkers need practice on tricky cases — but every decision in **production** is real (and
streams into the supervisor dashboards). A **Lakebase branch** is an instant, copy-on-write clone of
the database: it starts with everything in production, shares storage until you change something,
and has its own compute that scales to zero. You'll point **Caseworker Workbench** at your own
branch, load harder **training cases**, and work them in isolation.

## Goals

- Create a Lakebase branch in the UI
- Repoint a Databricks App at a different database without changing code
- Prove isolation between branch and production
- Repoint your app back to production and confirm it still works

---

## Part A — Create your branch (≈5 min)

1. **Lakebase → Exemptions → Branches → Create branch**.
2. Name: `<your-first-name>-training` (e.g. `maria-training`). Parent: **production**.
   Expiration: **1 day**. Create.
3. Open the branch: it already has a **compute** and the database **databricks_postgres** — with all
   150 production cases and your Lab 1 decisions, copied instantly. Your app's role from Lab 1 was
   copied too.

> ✅ **Checkpoint:** your branch shows **Ready**.

## Part B — Point your app at the branch (≈8 min)

4. **Compute → Apps →** your app → **Edit** (or the **Resources** section).
5. Edit the **postgres** resource: keep project **Exemptions**, change **Branch** to your branch,
   database **databricks_postgres**. Save.
6. Click **Deploy** (same Git source as before). Wait for **Running** (~1–2 minutes; no rebuild of
   resources needed).
7. Open the app. The header now reads **Lakebase: maria-training**.

   *No code changed.* The app reads its connection from the attached resource
   (`LAKEBASE_ENDPOINT valueFrom: postgres` in `app.yaml`) and AppKit's `lakebase()` plugin generates
   fresh OAuth credentials for whichever branch is attached.

## Part C — Load and review training cases (≈10 min)

8. In the queue, click **Load training cases**. Twelve harder cases (`EX-27-T001` …) are added to the
   branch the app is attached to — your branch — and the queue switches to the **Training** tab.
   (If a **Load training cases into production?** dialog appears, you're still on production:
   click **Cancel** and finish Part B.)
9. Work at least three. Watch for:
   - a child who turns 14 partway through the exemption period (what end date does the app pick?)
   - a VA rating below 100% that still counts as total (individual unemployability)
   - names written "Last, First M."
   - an extra, irrelevant document in the packet
   - a married-name mismatch and a date-of-birth conflict — what's the right call?
   - a low-quality scan — check the confidence scores
   - a hospital stay that overlaps the effective month by a single day
10. **Prove isolation:** ask a neighbor to open *their* app — your training cases and decisions
    aren't there. The supervisor dashboard (production) doesn't show them either.

## Part D — Move your app back to production (≈5 min)

Lab 5 uses the **shared production** branch, so point your app back at it now.

11. **Compute → Apps →** your app → **Edit**. Edit the **postgres** resource: project **Exemptions**,
    Branch **production**, database **databricks_postgres**. Save.
12. **Re-grant the role.** Moving an app off a branch removes its Postgres role on the branch it left, and
    your app left **production** in Part B. Open **Lakebase → Exemptions → production → Roles & Databases →
    Add role**, choose your app's service principal (Authorization tab → copy its name), give it
    **databricks_superuser**, and Save. (If it is already listed, skip this.)
13. Click **Deploy** (same Git source) and wait for **Running**.
14. Open the app. Verify:
    - The header reads **Lakebase: production**.
    - The **Training** tab is empty (count 0). Your training cases and decisions lived only on your branch.
    - The **Decided** tab shows the cases you decided in Lab 1. Those were made *before* you branched,
      so they exist in production, and your branch's copy of them is now a separate, divergent copy.

    Why? A branch is copy-on-write from the moment you create it: changes in either direction after
    that point are invisible to the other. Nothing you did in Part C was written to production.

> ✅ **Checkpoint:** header shows **Lakebase: production**, no training cases, Lab 1 decisions visible.

15. **Your branch:** you can leave it. It expires on its own, and its compute scales to zero (suspends)
    when idle, so it costs almost nothing. To delete it now: **Lakebase → Exemptions → Branches → your
    branch → Delete**. Delete it only after the app is back on production.

## Discussion

- What else would you use branches for? (Testing a schema migration, a what-if on policy changes,
  reproducing a bug from yesterday's data with point-in-time branching.)
- How is this different from a dev/test database refreshed by a nightly copy?

## Need help?

| Symptom | Fix |
|---|---|
| Header still says **Lakebase: production** | Make sure you saved the resource change *and* redeployed |
| Red database banner after moving back to **production** | The role was dropped when you left production. Re-add your app's service principal with **databricks_superuser** under **production → Roles & Databases**, then **Deploy** again (the app retries the database automatically; the startup only creates tables if they are missing, so no schema change is attempted) |
| Red database banner on the branch | Your branch was created before your Lab 1 grant — add the app's service principal with `databricks_superuser` under your **branch → Roles & Databases** |
| **Load training cases into production?** dialog | You're still on production — click **Cancel** and finish Part B |
| Header still says **Lakebase: maria-training** after moving back | Save the resource change *and* click **Deploy** |
| Moved back but Lab 1 decisions are missing | You are on a different branch; check the resource says **production** |

## Recap

- You created a copy-on-write Lakebase branch and loaded harder training cases.
- You repointed the app without changing code and proved that branch work stayed isolated.
- You moved back to production and confirmed your Lab 1 decisions were still there.

**Next:** Lab 5 — Monitor and Diagnose the Shared Production Database.
