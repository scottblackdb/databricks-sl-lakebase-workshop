# Lab 4 — Your Own Lakebase Branch: Practice Without Touching Production

**Time:** ~25 minutes

## Story

New caseworkers need practice on tricky cases — but every decision in **production** is real (and
streams into the supervisor dashboards). A **Lakebase branch** is an instant, copy-on-write clone of
the database: it starts with everything in production, shares storage until you change something,
and has its own compute that scales to zero. You'll point your app at your own branch, load
harder **training cases**, and work them in isolation.

## Goals

- Create a Lakebase branch in the UI
- Repoint a Databricks App at a different database without changing code
- Prove isolation between branch and production

---

## Part A — Create your branch (≈5 min)

1. **Lakebase → Exemptions → Branches → Create branch**.
2. Name: `<your-first-name>-training` (e.g. `maria-training`). Parent: **production**.
   Expiration: **1 day**. Create.
3. Open the branch: it already has a **compute** and the database **databricks_postgres** — with all
   36 production cases and your Lab 1 decisions, copied instantly. Your app's role from Lab 1 was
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

## Part D — Clean up (≈2 min)

11. Your branch expires automatically in a day. To delete now: **Lakebase → Exemptions → Branches →**
    your branch **→ Delete**.
12. If you want your app back on production, edit the **postgres** resource back to **production**
    and redeploy — then **re-grant** your app's service principal the `databricks_superuser` role on
    production (Lab 1, Part B). Moving an app off a branch removes its role on that branch.

## Discussion

- What else would you use branches for? (Testing a schema migration, a what-if on policy changes,
  reproducing a bug from yesterday's data with point-in-time branching.)
- How is this different from a dev/test database refreshed by a nightly copy?

## Need help?

| Symptom | Fix |
|---|---|
| Header still says **Lakebase: production** | Make sure you saved the resource change *and* redeployed |
| Red database banner on the branch | Your branch was created before your Lab 1 grant — add the app's service principal with `databricks_superuser` under your **branch → Roles & Databases** |
| **Load training cases into production?** dialog | You're still on production — click **Cancel** and finish Part B |
