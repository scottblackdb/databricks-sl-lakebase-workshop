-- Lab 2 (instructor): current-state views over the Lakehouse Sync history tables.
--
-- Lakehouse Sync writes every insert/update/delete from the Lakebase `caseworker`
-- schema to SCD Type 2 history tables  main.default.lb_<table>_history.
-- These views collapse that history to the latest version of each row, and
-- `exemption_requests` flattens cases + applicants + latest decision for the
-- AI/BI dashboard and Genie in Lab 3.
--
-- Run on a SQL warehouse after Lakehouse Sync shows all tables STREAMING.

CREATE OR REPLACE VIEW main.default.exemption_cases AS
SELECT * EXCEPT (_pg_change_type, _pg_lsn, _pg_xid, _timestamp, _sort_by, rn)
FROM (
  SELECT *, row_number() OVER (PARTITION BY case_id ORDER BY _sort_by DESC) AS rn
  FROM main.default.lb_cases_history
  WHERE _pg_change_type <> 'update_preimage'
)
WHERE rn = 1 AND _pg_change_type <> 'delete';

CREATE OR REPLACE VIEW main.default.exemption_applicants AS
SELECT * EXCEPT (_pg_change_type, _pg_lsn, _pg_xid, _timestamp, _sort_by, rn)
FROM (
  SELECT *, row_number() OVER (PARTITION BY applicant_id ORDER BY _sort_by DESC) AS rn
  FROM main.default.lb_applicants_history
  WHERE _pg_change_type <> 'update_preimage'
)
WHERE rn = 1 AND _pg_change_type <> 'delete';

CREATE OR REPLACE VIEW main.default.exemption_decisions AS
SELECT * EXCEPT (_pg_change_type, _pg_lsn, _pg_xid, _timestamp, _sort_by, rn)
FROM (
  SELECT *, row_number() OVER (PARTITION BY decision_id ORDER BY _sort_by DESC) AS rn
  FROM main.default.lb_decisions_history
  WHERE _pg_change_type <> 'update_preimage'
)
WHERE rn = 1 AND _pg_change_type <> 'delete';

CREATE OR REPLACE VIEW main.default.exemption_document_analyses AS
SELECT * EXCEPT (_pg_change_type, _pg_lsn, _pg_xid, _timestamp, _sort_by, rn)
FROM (
  SELECT *, row_number() OVER (PARTITION BY document_id ORDER BY _sort_by DESC) AS rn
  FROM main.default.lb_document_analyses_history
  WHERE _pg_change_type <> 'update_preimage'
)
WHERE rn = 1 AND _pg_change_type <> 'delete';

-- One row per exemption request, with its most recent decision (if any).
CREATE OR REPLACE VIEW main.default.exemption_requests
COMMENT 'One row per H.R. 1 community-engagement exemption request with its latest caseworker decision. Synthetic training data.'
AS
WITH latest_decision AS (
  SELECT * EXCEPT (rn)
  FROM (
    SELECT *, row_number() OVER (PARTITION BY case_id ORDER BY decided_at DESC, decision_id DESC) AS rn
    FROM main.default.exemption_decisions
  )
  WHERE rn = 1
),
analysis AS (
  SELECT d.case_id,
         count(*)                                         AS document_count,
         count_if(a.status = 'succeeded')                 AS documents_analyzed,
         max(a.duration_ms) / 1000.0                      AS analysis_seconds
  FROM main.default.lb_documents_history d
  LEFT JOIN main.default.exemption_document_analyses a USING (document_id)
  WHERE d._pg_change_type = 'insert'
  GROUP BY d.case_id
)
SELECT
  c.case_id,
  c.case_set,
  c.requested_category,
  CASE c.requested_category
    WHEN 'caregiver_child'          THEN 'Parent/caretaker of a child 13 or under'
    WHEN 'medically_frail'          THEN 'Medically frail / special medical needs'
    WHEN 'veteran_total_disability' THEN 'Veteran with total disability rating'
    WHEN 'pregnancy_postpartum'     THEN 'Pregnant or postpartum'
    WHEN 'tribal_member'            THEN 'American Indian / Alaska Native'
    WHEN 'inpatient_hardship'       THEN 'Short-term hardship: inpatient care'
    WHEN 'treatment_program'        THEN 'Drug or alcohol treatment program'
  END                                                     AS category_label,
  a.county,
  floor(months_between(to_date(c.effective_month || '-01'), a.dob) / 12) AS applicant_age,
  c.effective_month,
  c.submitted_at,
  c.status,
  c.assigned_to                                           AS caseworker,
  c.decided_at,
  round((unix_timestamp(c.decided_at) - unix_timestamp(c.submitted_at)) / 3600.0, 1) AS turnaround_hours,
  d.decision,
  d.reason_code,
  d.ai_recommendation,
  CAST(d.ai_confidence AS DOUBLE)                         AS ai_confidence,
  d.overrode_ai,
  d.exemption_start,
  d.exemption_end,
  coalesce(an.document_count, 0)                          AS document_count,
  coalesce(an.documents_analyzed, 0)                      AS documents_analyzed,
  an.analysis_seconds
FROM main.default.exemption_cases c
JOIN main.default.exemption_applicants a USING (applicant_id)
LEFT JOIN latest_decision d USING (case_id)
LEFT JOIN analysis an USING (case_id);
