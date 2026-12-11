/**
 * Lakebase (Postgres) schema for the caseworker workbench.
 *
 * Created by the app's service principal on first start, so the app owns it.
 * REPLICA IDENTITY FULL lets the instructor stream every change to Delta in Lab 2
 * (Lakebase -> Lakehouse CDC).
 */
export const SCHEMA = 'caseworker';

export const TABLES = ['applicants', 'cases', 'documents', 'document_analyses', 'decisions', 'audit_log'] as const;

export const DDL = [
  `CREATE SCHEMA IF NOT EXISTS ${SCHEMA}`,

  `CREATE TABLE IF NOT EXISTS ${SCHEMA}.applicants (
     applicant_id  TEXT PRIMARY KEY,
     full_name     TEXT NOT NULL,
     dob           DATE NOT NULL,
     medicaid_id   TEXT NOT NULL,
     county        TEXT NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS ${SCHEMA}.cases (
     case_id             TEXT PRIMARY KEY,
     applicant_id        TEXT NOT NULL REFERENCES ${SCHEMA}.applicants(applicant_id),
     case_set            TEXT NOT NULL CHECK (case_set IN ('production', 'training', 'history')),
     requested_category  TEXT NOT NULL,
     effective_month     TEXT NOT NULL,
     submitted_at        TIMESTAMPTZ NOT NULL,
     status              TEXT NOT NULL DEFAULT 'new'
                         CHECK (status IN ('new', 'in_review', 'info_requested', 'decided')),
     assigned_to         TEXT,
     claimed_at          TIMESTAMPTZ,
     decided_at          TIMESTAMPTZ,
     updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS cases_status_idx ON ${SCHEMA}.cases (status, submitted_at)`,

  `CREATE TABLE IF NOT EXISTS ${SCHEMA}.documents (
     document_id  TEXT PRIMARY KEY,
     case_id      TEXT NOT NULL REFERENCES ${SCHEMA}.cases(case_id),
     file_name    TEXT NOT NULL,
     volume_path  TEXT NOT NULL,
     sort_order   INT NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS documents_case_idx ON ${SCHEMA}.documents (case_id)`,

  `CREATE TABLE IF NOT EXISTS ${SCHEMA}.document_analyses (
     document_id   TEXT PRIMARY KEY REFERENCES ${SCHEMA}.documents(document_id),
     status        TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
     doc_type      TEXT,
     fields        JSONB,
     citations     JSONB,
     pages         JSONB,
     elements      JSONB,
     error         TEXT,
     statement_id  TEXT,
     sql_text      TEXT,
     duration_ms   INT,
     analyzed_by   TEXT,
     analyzed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,

  `CREATE TABLE IF NOT EXISTS ${SCHEMA}.decisions (
     decision_id        BIGSERIAL PRIMARY KEY,
     case_id            TEXT NOT NULL REFERENCES ${SCHEMA}.cases(case_id),
     decision           TEXT NOT NULL CHECK (decision IN ('approve', 'deny', 'request_info')),
     reason_code        TEXT NOT NULL,
     notes              TEXT,
     ai_recommendation  TEXT,
     ai_confidence      NUMERIC(4, 3),
     overrode_ai        BOOLEAN NOT NULL DEFAULT false,
     exemption_start    DATE,
     exemption_end      DATE,
     decided_by         TEXT NOT NULL,
     decided_at         TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS decisions_case_idx ON ${SCHEMA}.decisions (case_id)`,

  `CREATE TABLE IF NOT EXISTS ${SCHEMA}.audit_log (
     audit_id  BIGSERIAL PRIMARY KEY,
     case_id   TEXT,
     actor     TEXT NOT NULL,
     action    TEXT NOT NULL,
     details   JSONB,
     at        TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,

  ...TABLES.map((t) => `ALTER TABLE ${SCHEMA}.${t} REPLICA IDENTITY FULL`),
];
