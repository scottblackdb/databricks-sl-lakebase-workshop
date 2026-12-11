# Lab 3 (Instructor) — Genie space setup

Do this before class (or during the break). ~10 minutes.

## Create the space

1. **Genie → + New**. Name: **Exemption Requests**. Warehouse: the serverless workshop warehouse.
2. Data: add `main.default.exemption_requests` (primary), plus `main.default.exemption_decisions`
   and `main.default.exemption_cases` for audit-style questions.
3. **Instructions** (paste):

   ```text
   This space answers supervisor questions about requests for exemption from the H.R. 1 §71119
   Medicaid community engagement requirement (80 hours/month, effective January 2027).
   All data is synthetic training data for a fictional state, "Riverton".

   - Use main.default.exemption_requests for almost every question. One row per request.
   - case_set: 'production' = current requests, 'history' = decided requests from Nov–Dec 2026,
     'training' = Lab 4 practice cases (exclude unless asked).
   - status: new, in_review, info_requested, decided. "Open" means status <> 'decided'.
   - decision: approve, deny, request_info (NULL if not decided).
   - ai_recommendation: what the workbench recommended (approve, deny, request_info, manual_review).
   - overrode_ai = true when the caseworker's decision differed from the AI recommendation.
     Override rate = count(overrode_ai = true) / count(decision is not null).
   - ai_confidence: lowest extraction confidence among fields the rules used (0–1).
   - turnaround_hours: submitted_at to decided_at. Report turnaround in days (hours / 24).
   - Use category_label for display names of exemption categories.
   - caseworker is an email or a fictional name.
   ```

4. **Sample questions**: copy the five questions from the student guide (Lab 3, Part C).
5. (Optional) Add a SQL example for override rate:
   ```sql
   SELECT category_label,
          count_if(overrode_ai) / count_if(decision IS NOT NULL) AS override_rate
   FROM main.default.exemption_requests
   WHERE case_set IN ('production', 'history')
   GROUP BY category_label ORDER BY override_rate DESC;
   ```
6. **Share** the space with all workshop users (**Can run**), and grant them `SELECT` on the views
   (setup does `GRANT SELECT ON SCHEMA main.default TO \`account users\`` only if you opt in).
7. Test as a non-admin: ask each sample question.

## Link it to the dashboard (optional)

Open your copy of the dashboard → **Edit draft → Settings → Genie** → select **Exemption Requests** →
Publish. Students' imported copies can do the same.
