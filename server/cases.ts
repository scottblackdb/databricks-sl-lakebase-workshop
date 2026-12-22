import { z } from 'zod';
import type { LakebasePool as Pool } from '@databricks/appkit';
import type { PoolClient } from 'pg';
import { CATEGORY_INFO, EXEMPTION_CATEGORIES, type ExemptionCategory } from '../shared/domain/catalog';
import { normalizeExtraction, type BBoxCitation, type Extraction } from '../shared/domain/extraction';
import { evaluateCase, type CaseFacts, type Recommendation } from '../shared/domain/rules';
import type {
  AnalysisStatus,
  CaseDetail,
  CaseListResponse,
  CaseQueue,
  CaseSet,
  CaseStatus,
  CaseSummary,
  DecisionInput,
  DecisionRecord,
  DocumentAnalysis,
  DocumentView,
  ParsedElement,
} from '../shared/api';
import { SCHEMA } from './db/schema';
import { packetVolumeRoot } from './db/seed';
import { buildAnalysisSql, runAnalysis } from './docai';

const S = SCHEMA;

interface CaseListRow {
  case_id: string;
  case_set: CaseSummary['caseSet'];
  requested_category: ExemptionCategory;
  effective_month: string;
  submitted_at: Date;
  status: CaseSummary['status'];
  assigned_to: string | null;
  mine: boolean | null;
  full_name: string;
  county: string;
  document_count: number;
  analyzed_count: number;
  running_count: number;
  last_decision: string | null;
}

interface CaseRow {
  case_id: string;
  applicant_id: string;
  case_set: CaseDetail['caseSet'];
  requested_category: ExemptionCategory;
  effective_month: string;
  submitted_at: Date;
  status: CaseDetail['status'];
  assigned_to: string | null;
  full_name: string;
  dob: string;
  medicaid_id: string;
  county: string;
}

interface DocRow {
  document_id: string;
  file_name: string;
  volume_path: string;
  status: DocumentAnalysis['status'] | null;
  doc_type: string | null;
  fields: Extraction | null;
  citations: BBoxCitation[] | null;
  pages: DocumentAnalysis['pages'] | null;
  elements: ParsedElement[] | null;
  error: string | null;
  duration_ms: number | null;
  analyzed_at: Date | null;
  analyzed_by: string | null;
  sql_text: string | null;
}

interface DecisionRow {
  decision_id: string;
  decision: DecisionRecord['decision'];
  reason_code: string;
  notes: string | null;
  ai_recommendation: string | null;
  ai_confidence: string | null;
  overrode_ai: boolean;
  exemption_start: Date | string | null;
  exemption_end: Date | string | null;
  decided_by: string;
  decided_at: Date;
}

interface AuditRow {
  actor: string;
  action: string;
  details: unknown;
  at: Date;
}

interface LockRow {
  status: string;
  assigned_to: string | null;
}

interface AnalysisTodoRow {
  document_id: string;
  volume_path: string;
  status: string | null;
}

export class InvalidDecisionError extends Error {}
export class ConflictError extends Error {}
export class NotFoundError extends Error {}

/** First row of a result, or a NotFoundError naming what was missing. */
export function first<T>(rows: T[], what: string): T {
  const row = rows[0];
  if (row === undefined) throw new NotFoundError(`${what} not found`);
  return row;
}

// ---------------------------------------------------------------- queries

export interface ListCasesOptions {
  me: string;
  queue?: CaseQueue;
  set?: CaseSet;
  status?: CaseStatus;
  search?: string;
  category?: ExemptionCategory | 'all';
  page?: number;
  pageSize?: number;
}

interface CaseStatsRow {
  open: number;
  mine: number;
  decided: number;
  training: number;
  all_count: number;
  unassigned_open: number;
  my_open: number;
  ai_ready_open: number;
  approved: number;
  denied: number;
}

/** Read one page of the work queue plus whole-queue counts for the KPI cards and filter badges. */
export async function listCases(pool: Pool, opts: ListCasesOptions): Promise<CaseListResponse> {
  const baseParams: unknown[] = [opts.me];
  const baseWhere: string[] = [];
  if (opts.set) {
    baseParams.push(opts.set);
    baseWhere.push(`c.case_set = $${baseParams.length}`);
  } else {
    baseWhere.push(`c.case_set <> 'history'`);
  }

  const rollup = `SELECT c.case_id, c.case_set, c.requested_category, c.effective_month, c.submitted_at, c.status,
                        c.assigned_to, c.assigned_to = $1 AS mine, a.full_name, a.county,
                        count(d.document_id)::int AS document_count,
                        count(da.document_id) FILTER (WHERE da.status = 'succeeded')::int AS analyzed_count,
                        count(da.document_id) FILTER (WHERE da.status = 'running')::int AS running_count,
                        (SELECT decision FROM ${S}.decisions x WHERE x.case_id = c.case_id ORDER BY decided_at DESC LIMIT 1) AS last_decision
                   FROM ${S}.cases c
                   JOIN ${S}.applicants a USING (applicant_id)
                   LEFT JOIN ${S}.documents d ON d.case_id = c.case_id
                   LEFT JOIN ${S}.document_analyses da ON da.document_id = d.document_id
                  WHERE ${baseWhere.join(' AND ')}
                  GROUP BY c.case_id, a.full_name, a.county`;

  const filterParams = [...baseParams];
  const filters: string[] = [];
  switch (opts.queue ?? 'all') {
    case 'open':
      filters.push(`r.status <> 'decided'`);
      break;
    case 'mine':
      filters.push('r.assigned_to = $1');
      break;
    case 'decided':
      filters.push(`r.status = 'decided'`);
      break;
    case 'training':
      filters.push(`r.case_set = 'training'`);
      break;
    case 'all':
      break;
  }
  if (opts.status) {
    filterParams.push(opts.status);
    filters.push(`r.status = $${filterParams.length}`);
  }
  if (opts.category && opts.category !== 'all') {
    filterParams.push(opts.category);
    filters.push(`r.requested_category = $${filterParams.length}`);
  }
  const query = opts.search?.trim().toLowerCase();
  if (query) {
    filterParams.push(query);
    const searchParam = filterParams.length;
    const matchingCategories = EXEMPTION_CATEGORIES.filter(
      (category) => category.includes(query) || CATEGORY_INFO[category].label.toLowerCase().includes(query),
    );
    filterParams.push(matchingCategories);
    filters.push(`(
      POSITION($${searchParam} IN LOWER(r.case_id)) > 0 OR
      POSITION($${searchParam} IN LOWER(r.full_name)) > 0 OR
      POSITION($${searchParam} IN LOWER(r.county)) > 0 OR
      POSITION($${searchParam} IN LOWER(COALESCE(r.assigned_to, ''))) > 0 OR
      r.requested_category = ANY($${filterParams.length}::text[])
    )`);
  }
  const filteredWhere = filters.length ? filters.join(' AND ') : 'TRUE';

  const [statsResult, totalResult] = await Promise.all([
    pool.query<CaseStatsRow>(
      `WITH case_rollup AS (${rollup})
       SELECT count(*) FILTER (WHERE status <> 'decided')::int AS open,
              count(*) FILTER (WHERE assigned_to = $1)::int AS mine,
              count(*) FILTER (WHERE status = 'decided')::int AS decided,
              count(*) FILTER (WHERE case_set = 'training')::int AS training,
              count(*)::int AS all_count,
              count(*) FILTER (WHERE status <> 'decided' AND assigned_to IS NULL)::int AS unassigned_open,
              count(*) FILTER (WHERE status <> 'decided' AND assigned_to = $1)::int AS my_open,
              count(*) FILTER (WHERE status <> 'decided' AND document_count > 0
                                      AND analyzed_count = document_count)::int AS ai_ready_open,
              count(*) FILTER (WHERE status = 'decided' AND last_decision = 'approve')::int AS approved,
              count(*) FILTER (WHERE status = 'decided' AND last_decision = 'deny')::int AS denied
         FROM case_rollup`,
      baseParams,
    ),
    pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM (${rollup}) r WHERE ${filteredWhere}`,
      filterParams,
    ),
  ]);

  const total = Number(totalResult.rows[0]?.total ?? 0);
  const pageSize = Math.min(100, Math.max(1, Math.trunc(opts.pageSize ?? 25)));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.trunc(opts.page ?? 1)), totalPages);
  const pageParams: unknown[] = [...filterParams, pageSize, (page - 1) * pageSize];
  const { rows } = await pool.query<CaseListRow>(
    `SELECT r.* FROM (${rollup}) r
      WHERE ${filteredWhere}
      ORDER BY (r.status = 'decided'), r.submitted_at, r.case_id
      LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
    pageParams,
  );
  const stats = statsResult.rows[0];
  return {
    items: rows.map((r) => ({
      caseId: r.case_id,
      caseSet: r.case_set,
      applicantName: r.full_name,
      county: r.county,
      requestedCategory: r.requested_category,
      effectiveMonth: r.effective_month,
      submittedAt: iso(r.submitted_at),
      status: r.status,
      assignedTo: r.assigned_to,
      mine: !!r.mine,
      documentCount: r.document_count,
      analysisStatus: analysisStatus(r.document_count, r.analyzed_count, r.running_count),
      lastDecision: r.last_decision,
    })),
    total,
    page,
    pageSize,
    totalPages,
    counts: {
      open: Number(stats?.open ?? 0),
      mine: Number(stats?.mine ?? 0),
      decided: Number(stats?.decided ?? 0),
      training: Number(stats?.training ?? 0),
      all: Number(stats?.all_count ?? 0),
      unassignedOpen: Number(stats?.unassigned_open ?? 0),
      myOpen: Number(stats?.my_open ?? 0),
      aiReadyOpen: Number(stats?.ai_ready_open ?? 0),
      approved: Number(stats?.approved ?? 0),
      denied: Number(stats?.denied ?? 0),
    },
  };
}

export async function getCase(pool: Pool, caseId: string, me: string): Promise<CaseDetail> {
  return readCase(pool, caseId, me, () => recoverInterruptedAnalysis(pool, caseId));
}

async function readCase(
  pool: Pick<Pool, 'query'>,
  caseId: string,
  me: string,
  recover?: () => Promise<void>,
): Promise<CaseDetail> {
  const c = await pool.query<CaseRow>(
    `SELECT c.*, a.full_name, a.dob::text AS dob, a.medicaid_id, a.county
       FROM ${S}.cases c JOIN ${S}.applicants a USING (applicant_id) WHERE c.case_id = $1`,
    [caseId],
  );
  const row = first(c.rows, `Case ${caseId}`);

  const readDocuments = () =>
    pool.query<DocRow>(
      `SELECT d.document_id, d.file_name, d.volume_path, da.status, da.doc_type, da.fields, da.citations,
            da.pages, da.elements, da.error, da.duration_ms, da.analyzed_at, da.analyzed_by, da.sql_text
       FROM ${S}.documents d LEFT JOIN ${S}.document_analyses da USING (document_id)
      WHERE d.case_id = $1 ORDER BY d.sort_order, d.document_id`,
      [caseId],
    );
  let docs = await readDocuments();
  if (recover && docs.rows.some((d) => d.status === 'running') && !running.has(caseId)) {
    await recover();
    docs = await readDocuments();
  }
  const documents: DocumentView[] = docs.rows.map((d) => ({
    documentId: d.document_id,
    fileName: d.file_name,
    volumePath: d.volume_path,
    analysis: d.status
      ? {
          status: d.status,
          docType: d.doc_type,
          fields: d.fields ?? {},
          citations: d.citations ?? [],
          pages: d.pages ?? [],
          elements: d.elements ?? [],
          error: d.error,
          durationMs: d.duration_ms,
          analyzedAt: iso(d.analyzed_at),
          analyzedBy: d.analyzed_by,
        }
      : null,
  }));
  const sqlText = docs.rows.find((d) => d.sql_text)?.sql_text ?? null;

  const decisions = await pool.query<DecisionRow>(
    `SELECT * FROM ${S}.decisions WHERE case_id = $1 ORDER BY decided_at DESC`,
    [caseId],
  );
  const audit = await pool.query<AuditRow>(
    `SELECT actor, action, details, at FROM ${S}.audit_log WHERE case_id = $1 ORDER BY at DESC LIMIT 50`,
    [caseId],
  );

  const facts: CaseFacts = {
    caseId,
    applicant: { fullName: row.full_name, dob: row.dob, medicaidId: row.medicaid_id },
    requestedCategory: row.requested_category,
    effectiveMonth: row.effective_month,
    submittedDate: iso(row.submitted_at).slice(0, 10),
    documents: documents.flatMap((d) =>
      d.analysis?.status === 'succeeded'
        ? [{ documentId: d.documentId, fileName: d.fileName, fields: d.analysis.fields }]
        : [],
    ),
  };
  const allAnalyzed = documents.length > 0 && documents.every((d) => d.analysis?.status === 'succeeded');
  const recommendation = allAnalyzed ? evaluateCase(facts) : null;

  return {
    caseId,
    caseSet: row.case_set,
    status: row.status,
    assignedTo: row.assigned_to,
    mine: row.assigned_to === me,
    applicant: {
      applicantId: row.applicant_id,
      fullName: row.full_name,
      dob: row.dob,
      medicaidId: row.medicaid_id,
      county: row.county,
    },
    requestedCategory: row.requested_category,
    effectiveMonth: row.effective_month,
    submittedAt: iso(row.submitted_at),
    documents,
    analysisStatus: analysisStatus(
      documents.length,
      documents.filter((d) => d.analysis?.status === 'succeeded').length,
      documents.filter((d) => d.analysis?.status === 'running').length,
    ),
    analysisSql: sqlText,
    recommendation,
    aiConfidence: recommendation ? recommendationConfidence(recommendation, documents) : null,
    decisions: decisions.rows.map(toDecision),
    audit: audit.rows.map((a) => ({ actor: a.actor, action: a.action, details: a.details, at: iso(a.at) })),
  };
}

// ---------------------------------------------------------------- mutations

async function requireOpenCase(
  db: { query: Pool['query'] },
  caseId: string,
  me: string,
  opts: { requireClaimed?: string; forUpdate?: boolean } = {},
): Promise<void> {
  const sql = `SELECT status, assigned_to FROM ${S}.cases WHERE case_id = $1${opts.forUpdate ? ' FOR UPDATE' : ''}`;
  const { rows } = await db.query<LockRow>(sql, [caseId]);
  const { status, assigned_to } = first(rows, `Case ${caseId}`);
  if (status === 'decided') throw new ConflictError('Case is already decided.');
  if (assigned_to && assigned_to !== me) throw new ConflictError(`Case is being worked by ${assigned_to}.`);
  if (opts.requireClaimed && assigned_to !== me) throw new ConflictError(opts.requireClaimed);
}

export async function claimCase(pool: Pool, caseId: string, me: string): Promise<void> {
  await tx(pool, async (client) => {
    await requireOpenCase(client, caseId, me, { forUpdate: true });
    await client.query(
      `UPDATE ${S}.cases SET assigned_to = $2, claimed_at = now(), status = 'in_review', updated_at = now() WHERE case_id = $1`,
      [caseId, me],
    );
    await audit(client, caseId, me, 'claimed', null);
  });
}

export async function releaseCase(pool: Pool, caseId: string, me: string): Promise<void> {
  await tx(pool, async (client) => {
    await requireIdleAnalysis(client, caseId);
    const r = await client.query(
      `UPDATE ${S}.cases SET assigned_to = NULL, claimed_at = NULL,
              status = CASE WHEN status = 'in_review' THEN 'new' ELSE status END, updated_at = now()
        WHERE case_id = $1 AND assigned_to = $2`,
      [caseId, me],
    );
    if (r.rowCount) await audit(client, caseId, me, 'released', null);
  });
}

export async function recordDecision(
  pool: Pool,
  caseId: string,
  me: string,
  input: DecisionInput,
): Promise<DecisionRecord> {
  return tx(pool, async (client) => {
    await requireIdleAnalysis(client, caseId);
    await requireOpenCase(client, caseId, me, {
      forUpdate: true,
      requireClaimed: 'Claim the case before recording a decision.',
    });
    const detail = await readCase(client, caseId, me);
    const rec = detail.recommendation;
    const aiRec = rec?.outcome ?? null;
    const overrode =
      aiRec != null &&
      (aiRec === 'approve' || aiRec === 'deny' || aiRec === 'request_info') &&
      aiRec !== input.decision;
    let exemptionStart: string | null = null;
    let exemptionEnd: string | null = null;
    if (input.decision === 'approve') {
      const explicitPeriod = input.exemptionStart !== undefined || input.exemptionEnd !== undefined;
      const start = explicitPeriod ? input.exemptionStart : rec?.exemptionStart;
      const end = explicitPeriod ? input.exemptionEnd : rec?.exemptionEnd;
      const date = z.iso.date();
      if (
        !start ||
        !end ||
        !date.safeParse(start).success ||
        !date.safeParse(end).success ||
        start.startsWith('0000-') ||
        end.startsWith('0000-') ||
        start > end
      ) {
        throw new InvalidDecisionError(
          'Enter valid exemption start and end dates, with the end on or after the start.',
        );
      }
      exemptionStart = start;
      exemptionEnd = end;
    }
    const ins = await client.query<DecisionRow>(
      `INSERT INTO ${S}.decisions (case_id, decision, reason_code, notes, ai_recommendation, ai_confidence,
                                   overrode_ai, exemption_start, exemption_end, decided_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        caseId,
        input.decision,
        input.reasonCode,
        input.notes ?? null,
        aiRec,
        detail.aiConfidence,
        overrode,
        exemptionStart,
        exemptionEnd,
        me,
      ],
    );
    const newStatus = input.decision === 'request_info' ? 'info_requested' : 'decided';
    await client.query(
      `UPDATE ${S}.cases SET status = $2, assigned_to = $3, decided_at = CASE WHEN $2 = 'decided' THEN now() END,
              updated_at = now() WHERE case_id = $1`,
      [caseId, newStatus, me],
    );
    await audit(client, caseId, me, `decision:${input.decision}`, {
      reasonCode: input.reasonCode,
      aiRecommendation: aiRec,
      overrodeAi: overrode,
    });
    return toDecision(first(ins.rows, 'Inserted decision'));
  });
}

// ---------------------------------------------------------------- analysis

const running = new Set<string>();
const ANALYSIS_LOCK_NAMESPACE = 71120;

async function tryAnalysisTransactionLock(client: PoolClient, caseId: string): Promise<boolean> {
  const { rows } = await client.query<{ locked: boolean }>(
    'SELECT pg_try_advisory_xact_lock($1, hashtext($2)) AS locked',
    [ANALYSIS_LOCK_NAMESPACE, caseId],
  );
  return rows[0]?.locked === true;
}

async function requireIdleAnalysis(client: PoolClient, caseId: string): Promise<void> {
  if (!(await tryAnalysisTransactionLock(client, caseId))) {
    throw new ConflictError('Case analysis or another case update is in progress. Try again shortly.');
  }
}

// Recover on case reads, including when another app instance stopped after this one started.
async function recoverInterruptedAnalysis(pool: Pool, caseId: string): Promise<void> {
  await tx(pool, async (client) => {
    if (!(await tryAnalysisTransactionLock(client, caseId))) return;
    await client.query(
      `UPDATE ${S}.document_analyses da SET status = 'failed', error = 'Analysis was interrupted. Run analysis again to retry.'
         FROM ${S}.documents d
        WHERE da.document_id = d.document_id AND d.case_id = $1 AND da.status = 'running'`,
      [caseId],
    );
  });
}

/** Start (or reuse) background analysis of a case's documents. */
export async function startAnalysis(
  pool: Pool,
  caseId: string,
  me: string,
  force: boolean,
): Promise<'started' | 'already_running' | 'up_to_date'> {
  if (running.has(caseId)) return 'already_running';
  running.add(caseId);
  let client: PoolClient | undefined;
  let handedOff = false;
  try {
    client = await pool.connect();
    const db = client;
    const onConnectionError = (err: Error) =>
      console.error(`[analysis] Database connection for ${caseId} failed:`, err);
    db.once('error', onConnectionError);
    const lockArgs = [ANALYSIS_LOCK_NAMESPACE, caseId];
    const { rows: locks } = await db.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1, hashtext($2)) AS locked',
      lockArgs,
    );
    if (!locks[0]?.locked) {
      db.removeListener('error', onConnectionError);
      db.release();
      client = undefined;
      return 'already_running';
    }

    // Release and determination use this same lock, so the claim is stable
    // from this check through completion of the background task.
    await requireOpenCase(db, caseId, me, {
      requireClaimed: 'Claim the case before analyzing documents.',
    });

    const { rows } = await db.query<AnalysisTodoRow>(
      `SELECT d.document_id, d.volume_path, da.status
         FROM ${S}.documents d LEFT JOIN ${S}.document_analyses da USING (document_id)
        WHERE d.case_id = $1 ORDER BY d.sort_order`,
      [caseId],
    );
    if (!rows.length) throw new NotFoundError(`Case ${caseId} has no documents`);
    const todo = force ? rows : rows.filter((r) => r.status !== 'succeeded');
    if (!todo.length) return 'up_to_date';

    const imageOutputPath = `${packetVolumeRoot().replace(/\/packets$/, '')}/page_images/${caseId}/`;
    const sqlText = buildAnalysisSql(
      todo.map((r) => r.volume_path),
      imageOutputPath,
    );
    await inTransaction(db, async () => {
      await db.query(
        `INSERT INTO ${S}.document_analyses (document_id, status, analyzed_by, sql_text, analyzed_at)
         SELECT unnest($1::text[]), 'running', $2, $3, now()
         ON CONFLICT (document_id) DO UPDATE
           SET status = 'running', error = NULL, analyzed_by = $2, sql_text = $3, analyzed_at = now()`,
        [todo.map((r) => r.document_id), me, sqlText],
      );
      await audit(db, caseId, me, 'analysis_started', { documents: todo.length, force });
    });

    handedOff = true;
    void (async () => {
      try {
        const out = await runAnalysis(sqlText);
        const byPath = new Map(out.rows.map((r) => [r.path, r]));
        for (const r of todo) {
          const row = byPath.get(r.volume_path);
          if (!row) {
            await markFailed(db, r.document_id, 'File not found in the volume (was the packet uploaded?)');
            continue;
          }
          const { fields, citations, error } = normalizeExtraction(row.extraction);
          await db.query(
            `UPDATE ${S}.document_analyses
                SET status = $2, doc_type = $3, fields = $4, citations = $5, pages = $6, elements = $7,
                    error = $8, statement_id = $9, duration_ms = $10, analyzed_at = now()
              WHERE document_id = $1`,
            [
              r.document_id,
              error ? 'failed' : 'succeeded',
              typeof fields.doc_type?.value === 'string' ? fields.doc_type.value : null,
              JSON.stringify(fields),
              JSON.stringify(citations),
              JSON.stringify(row.pages ?? []),
              JSON.stringify(compactElements(row.elements)),
              error,
              out.statementId,
              out.durationMs,
            ],
          );
        }
        await audit(db, caseId, me, 'analysis_completed', { durationMs: out.durationMs, statementId: out.statementId });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[analysis] ${caseId} failed:`, msg);
        await db.query(
          `UPDATE ${S}.document_analyses SET status = 'failed', error = $2
            WHERE document_id = ANY($1) AND status = 'running'`,
          [todo.map((r) => r.document_id), msg],
        );
        await audit(db, caseId, me, 'analysis_failed', { error: msg }).catch(() => undefined);
      }
    })()
      .catch((err) => {
        console.error(`[analysis] Could not record failure for ${caseId}:`, err);
      })
      .finally(() => {
        // Close the session to release its advisory lock, even after a connection error.
        db.release(true);
        running.delete(caseId);
      });
    return 'started';
  } finally {
    if (!handedOff) {
      client?.release(true);
      running.delete(caseId);
    }
  }
}

async function markFailed(pool: PoolClient, documentId: string, error: string) {
  await pool.query(`UPDATE ${S}.document_analyses SET status = 'failed', error = $2 WHERE document_id = $1`, [
    documentId,
    error,
  ]);
}

const RawElements = z.array(
  z.object({ id: z.number().optional(), type: z.string().optional(), content: z.unknown(), bbox: z.unknown() }),
);

/** Keep the parts of ai_parse_document elements the UI shows (content truncated). */
function compactElements(raw: unknown) {
  const parsed = RawElements.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data.map((e) => ({
    id: e.id,
    type: e.type,
    content: typeof e.content === 'string' ? e.content.slice(0, 2000) : null,
    bbox: e.bbox,
  }));
}

// ---------------------------------------------------------------- helpers

function analysisStatus(total: number, done: number, runningCount: number): AnalysisStatus {
  if (runningCount > 0) return 'running';
  if (total > 0 && done === total) return 'complete';
  if (done > 0) return 'partial';
  return 'not_started';
}

/** Lowest confidence among fields the recommendation relied on. */
function recommendationConfidence(rec: Recommendation, docs: DocumentView[]): number | null {
  let min: number | null = null;
  for (const c of rec.checks) {
    if (!c.documentId || !c.fields) continue;
    const doc = docs.find((d) => d.documentId === c.documentId);
    for (const f of c.fields) {
      const conf = doc?.analysis?.fields[f]?.confidence;
      if (conf != null) min = min == null ? conf : Math.min(min, conf);
    }
  }
  return min;
}

function toDecision(r: DecisionRow): DecisionRecord {
  return {
    decisionId: Number(r.decision_id),
    decision: r.decision,
    reasonCode: r.reason_code,
    notes: r.notes,
    aiRecommendation: r.ai_recommendation,
    aiConfidence: r.ai_confidence == null ? null : Number(r.ai_confidence),
    overrodeAi: r.overrode_ai,
    exemptionStart: dateOnly(r.exemption_start),
    exemptionEnd: dateOnly(r.exemption_end),
    decidedBy: r.decided_by,
    decidedAt: iso(r.decided_at),
  };
}

async function audit(
  db: { query(text: string, values?: unknown[]): Promise<unknown> },
  caseId: string,
  actor: string,
  action: string,
  details: unknown,
) {
  await db.query(`INSERT INTO ${S}.audit_log (case_id, actor, action, details) VALUES ($1, $2, $3, $4)`, [
    caseId,
    actor,
    action,
    details == null ? null : JSON.stringify(details),
  ]);
}

async function tx<T>(pool: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    return await inTransaction(client, fn);
  } finally {
    client.release();
  }
}

async function inTransaction<T>(client: PoolClient, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  }
}

function iso(v: Date | string | null): string {
  if (v instanceof Date) return v.toISOString();
  return v ?? '';
}

function dateOnly(v: Date | string | null): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return v.slice(0, 10);
}
