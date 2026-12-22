import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { DOC_TYPES, EXEMPTION_CATEGORIES } from '../../shared/domain/catalog';
import { SCHEMA } from './schema';

const Scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const SeedDocumentSchema = z.object({
  documentId: z.string(),
  fileName: z.string(),
  relPath: z.string(),
  docType: z.enum(DOC_TYPES),
});

export const SeedCaseSchema = z.object({
  caseId: z.string(),
  set: z.enum(['production', 'training']),
  applicant: z.object({
    applicantId: z.string(),
    fullName: z.string(),
    dob: z.string(),
    medicaidId: z.string(),
    county: z.string(),
  }),
  requestedCategory: z.enum(EXEMPTION_CATEGORIES),
  effectiveMonth: z.string(),
  submittedDate: z.string(),
  documents: z.array(SeedDocumentSchema),
  groundTruth: z.record(z.string(), z.record(z.string(), Scalar)),
  expected: z.object({
    outcome: z.enum(['approve', 'deny', 'request_info', 'manual_review']),
    plantedIssue: z.string().nullable().optional(),
    teachingNote: z.string().optional(),
  }),
});

export const SeedHistorySchema = z.object({
  caseId: z.string(),
  category: z.enum(EXEMPTION_CATEGORIES),
  county: z.string(),
  applicantAge: z.number(),
  submittedAt: z.string(),
  decidedAt: z.string(),
  caseworker: z.string(),
  aiRecommendation: z.string(),
  aiConfidence: z.number(),
  decision: z.enum(['approve', 'deny', 'request_info']),
  reasonCode: z.string(),
  overrodeAi: z.boolean(),
});

export type SeedDocument = z.infer<typeof SeedDocumentSchema>;
export type SeedCase = z.infer<typeof SeedCaseSchema>;
export type SeedHistory = z.infer<typeof SeedHistorySchema>;

const SEED_DIR = path.resolve(process.cwd(), 'server', 'seed');

export async function loadSeedCases(): Promise<SeedCase[]> {
  return z.array(SeedCaseSchema).parse(JSON.parse(await readFile(path.join(SEED_DIR, 'cases.json'), 'utf8')));
}

export async function loadSeedHistory(): Promise<SeedHistory[]> {
  return z.array(SeedHistorySchema).parse(JSON.parse(await readFile(path.join(SEED_DIR, 'history.json'), 'utf8')));
}

/** Volume folder where the instructor setup uploads `packets/`. */
export function packetVolumeRoot(): string {
  const vol = process.env.DATABRICKS_VOLUME_FILES;
  if (!vol) throw new Error('DATABRICKS_VOLUME_FILES is not set — attach the "files" volume resource to the app.');
  return `${vol.replace(/\/$/, '')}/packets`;
}

/** Insert seed cases for one set. Idempotent: existing rows are left untouched. Returns rows inserted. */
export async function insertCases(client: PoolClient, cases: SeedCase[]): Promise<number> {
  if (!cases.length) return 0;
  const root = packetVolumeRoot();
  let inserted = 0;
  for (const c of cases) {
    const a = c.applicant;
    await client.query(
      `INSERT INTO ${SCHEMA}.applicants (applicant_id, full_name, dob, medicaid_id, county)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (applicant_id) DO NOTHING`,
      [a.applicantId, a.fullName, a.dob, a.medicaidId, a.county],
    );
    const r = await client.query(
      `INSERT INTO ${SCHEMA}.cases (case_id, applicant_id, case_set, requested_category, effective_month, submitted_at)
       VALUES ($1, $2, $3, $4, $5, $6::date + time '09:00') ON CONFLICT (case_id) DO NOTHING`,
      [c.caseId, a.applicantId, c.set, c.requestedCategory, c.effectiveMonth, c.submittedDate],
    );
    inserted += r.rowCount ?? 0;
    for (const [i, d] of c.documents.entries()) {
      await client.query(
        `INSERT INTO ${SCHEMA}.documents (document_id, case_id, file_name, volume_path, sort_order)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (document_id) DO NOTHING`,
        [d.documentId, c.caseId, d.fileName, `${root}/${d.relPath}`, i],
      );
    }
  }
  return inserted;
}

/** Historical decided cases (no documents) so dashboards and Genie have data on day one. */
export async function insertHistory(client: PoolClient, rows: SeedHistory[]): Promise<number> {
  let inserted = 0;
  for (const h of rows) {
    const applicantId = `A-${h.caseId}`;
    const submitted = new Date(h.submittedAt);
    const dob = new Date(Date.UTC(submitted.getUTCFullYear() - h.applicantAge, 5, 15)).toISOString().slice(0, 10);
    await client.query(
      `INSERT INTO ${SCHEMA}.applicants (applicant_id, full_name, dob, medicaid_id, county)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (applicant_id) DO NOTHING`,
      [applicantId, `Applicant ${h.caseId.slice(-5)}`, dob, `RV-H${h.caseId.slice(-4)}`, h.county],
    );
    const r = await client.query(
      `INSERT INTO ${SCHEMA}.cases (case_id, applicant_id, case_set, requested_category, effective_month,
                                    submitted_at, status, assigned_to, claimed_at, decided_at, updated_at)
       VALUES ($1, $2, 'history', $3, '2027-01', $4, 'decided', $5, $4, $6, $6)
       ON CONFLICT (case_id) DO NOTHING`,
      [h.caseId, applicantId, h.category, h.submittedAt, h.caseworker, h.decidedAt],
    );
    if (!r.rowCount) continue;
    inserted++;
    await client.query(
      `INSERT INTO ${SCHEMA}.decisions (case_id, decision, reason_code, ai_recommendation, ai_confidence,
                                        overrode_ai, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [h.caseId, h.decision, h.reasonCode, h.aiRecommendation, h.aiConfidence, h.overrodeAi, h.caseworker, h.decidedAt],
    );
  }
  return inserted;
}
