# Lab 3 — Supervisor Analytics: AI/BI Dashboard and Genie

**Time:** ~45 minutes

## Story

You've been promoted to **unit supervisor**. Leadership asks: How many exemption requests are we
getting? How fast are we deciding them? And — since an AI is now recommending outcomes — **how often
do caseworkers overrule it, and when?** Your data is the `main.default.exemption_requests` view built
on the Lakehouse Sync tables from Lab 2: every decision you and your classmates made in
**Caseworker Workbench**, plus ~240 historical decisions.

## Goals

- Import and explore an AI/BI dashboard
- Add your own visualizations
- Ask questions in natural language with Genie

---

## Part A — Import the dashboard (≈10 min)

1. Download [`exemptions_dashboard.lvdash.json`](exemptions_dashboard.lvdash.json) from the
   workshop repository (GitHub → file → **Download raw file**).
2. In the workspace: **Dashboards → Create dashboard ▾ → Import dashboard from file**, choose the file.
   Rename it `Exemptions – <your name>`.
3. Explore:
   - **KPIs** — requests, open requests, approval rate, AI override rate
   - **Requests by week and decision** and **by category**
   - **AI override rate by extraction confidence** — the key chart. Low-confidence extractions are
     overruled far more often. What does that tell you about where caseworkers add the most value?
   - **Open requests** — the live work queue (as of the last sync)
4. Use the **Exemption category**, **County** and **Caseworker** filters. Click a bar to cross-filter.
5. Find your own decisions: filter **Caseworker** to your email.

> ✅ **Checkpoint:** you can see your Lab 1 decisions counted in the KPIs.

## Part B — Add your own widgets (≈15 min)

Click **Edit draft**, then **Add a visualization** and pick the **Exemption requests** dataset. Build
at least two:

| Build this | Hints |
|---|---|
| Requests by **county**, stacked by decision | Bar · X: `county` · Y: COUNT(`case_id`) · Color: `decision` |
| Approval rate by **category** | Bar · X: `category_label` · Y: measure **Approval Rate** · format percent |
| Turnaround distribution | Histogram on `turnaround_days` |
| Overrides table | Table · filter `override_flag = 1` · columns case, category, `ai_recommendation`, `decision`, `ai_confidence` |

Try the **AI assistant** in the dashboard editor: *"Show average turnaround days by week"*.
**Publish** when you're happy.

> ✅ **Checkpoint:** your dashboard is published with at least two visualizations you built.

## Part C — Ask Genie (≈15 min)

Your instructor has created a Genie space, **Exemption Requests**, over the same views (see
[instructor setup](lab-3-instructor-genie-setup.md)). Open it from the link provided (or from the
dashboard's **Ask Genie** button if linked) and try:

- *How many exemption requests were submitted each week, by decision?*
- *Which exemption category has the highest AI override rate?*
- *What's the average turnaround in days for each caseworker this month?*
- *How many open requests are older than 14 days?*
- *Show requests where the caseworker approved but the AI recommended something else.*

For each answer, click **Show code** — Genie writes SQL against the governed views. Ask a follow-up
that refines the previous answer (*"only Cedar County"*).

> ✅ **Checkpoint:** you asked Genie a question and a follow-up, and inspected the generated SQL.

## Discussion

- Override rate is a **quality signal** for the AI — and for training caseworkers. Who should see it?
- Which of these metrics would you share with the state, and which stay internal?
- The dashboard is seconds behind the app. When is that fine, and when do you need the live catalog?

## Need help?

| Symptom | Fix |
|---|---|
| Your Lab 1 decisions are missing | Lakehouse Sync may still be catching up; wait a moment and refresh, then ask the instructor to check the sync from Lab 2 |
| You can't find the **Exemption requests** dataset | Click **Edit draft → Add a visualization** and select the dataset used by the imported dashboard |
| Genie is not linked from the dashboard | Open the **Exemption Requests** Genie space using the instructor's link |

## Recap

- You imported and explored a supervisor dashboard, including your own decisions.
- You added and published at least two visualizations of your own.
- You asked Genie questions, refined an answer and inspected the generated SQL.

**Next:** Lab 4 — Your Own Lakebase Branch: Practice Without Touching Production.
