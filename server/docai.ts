/**
 * Document AI: ai_parse_document + ai_extract on the SQL warehouse.
 *
 * One statement per case analyzes every document in the packet:
 *   read_files(binaryFile) -> ai_parse_document (v2.0, page images saved to the volume)
 *   -> ai_extract (v2.1, union schema, citations + confidence scores)
 *
 * The exact SQL is stored with each analysis so caseworkers can see it in the app.
 */
import { getExecutionContext, getWarehouseId, type WorkspaceClient } from '@databricks/appkit';
import { EXTRACTION_INSTRUCTIONS, EXTRACTION_SCHEMA_JSON } from '../shared/domain/extraction';

const SAFE_PATH = /^\/Volumes\/[A-Za-z0-9_\-./]+$/;

function sqlString(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function assertSafePath(p: string): string {
  if (!SAFE_PATH.test(p) || p.includes('..')) throw new Error(`Unsafe volume path: ${p}`);
  return p;
}

/** Build the analysis SQL for a set of files (all in the same case folder). */
export function buildAnalysisSql(filePaths: string[], imageOutputPath: string): string {
  const paths = filePaths.map(assertSafePath);
  const sources = paths
    .map((p) => `SELECT path, content FROM read_files(${sqlString(p)}, format => 'binaryFile')`)
    .join('\n  UNION ALL\n  ');
  return `-- Caseworker workbench: parse and extract applicant documents
WITH files AS (
  ${sources}
),
parsed AS (
  SELECT
    path,
    ai_parse_document(
      content,
      map('version', '2.0',
          'imageOutputPath', ${sqlString(assertSafePath(imageOutputPath))},
          'descriptionElementTypes', '')
    ) AS parsed
  FROM files
)
SELECT
  path,
  to_json(parsed:document:pages)    AS pages,
  to_json(parsed:document:elements) AS elements,
  to_json(parsed:error_status)      AS parse_errors,
  to_json(
    ai_extract(
      parsed,
      ${sqlString(EXTRACTION_SCHEMA_JSON)},
      map('version', '2.1',
          'instructions', ${sqlString(EXTRACTION_INSTRUCTIONS)},
          'enableCitations', 'true',
          'enableConfidenceScores', 'true')
    )
  ) AS extraction
FROM parsed`;
}

export interface AnalysisRow {
  path: string;
  pages: unknown;
  elements: unknown;
  parseErrors: unknown;
  extraction: unknown;
}

export interface StatementOutcome {
  statementId: string | null;
  rows: AnalysisRow[];
  durationMs: number;
}

type StatementResponse = Awaited<ReturnType<WorkspaceClient['statementExecution']['getStatementResult']>>;

function serviceClient(): WorkspaceClient {
  const ctx = getExecutionContext();
  if ('client' in ctx && ctx.client) return ctx.client;
  throw new Error('No Databricks workspace client available in this execution context.');
}

const TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'CANCELED', 'CLOSED']);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function parseJson(v: unknown): unknown {
  if (typeof v !== 'string') return v ?? null;
  const parsed: unknown = JSON.parse(v);
  return parsed;
}

/** Execute on the app's warehouse and wait (polling) up to `timeoutMs`. */
export async function runAnalysis(sqlText: string, timeoutMs = 10 * 60_000): Promise<StatementOutcome> {
  const started = Date.now();
  const client = serviceClient();
  const warehouseId = await getWarehouseId();
  let resp: StatementResponse = await client.statementExecution.executeStatement({
    warehouseId,
    statement: sqlText,
    waitTimeout: '30s',
    onWaitTimeout: 'CONTINUE',
    disposition: 'INLINE',
    format: 'JSON_ARRAY',
  });
  const statementId = resp.statementId ?? null;
  while (!TERMINAL.has(resp.status?.state ?? '') && statementId) {
    if (Date.now() - started > timeoutMs) throw new Error(`Analysis timed out after ${Math.round(timeoutMs / 1000)}s`);
    await sleep(3000);
    resp = await client.statementExecution.getStatementResult({ statementId });
  }
  if (resp.status?.state !== 'SUCCEEDED') {
    throw new Error(resp.status?.error?.message ?? `Statement ended in state ${resp.status?.state ?? 'unknown'}`);
  }
  if (resp.manifest?.truncated) {
    throw new Error('The SQL warehouse returned a truncated analysis result.');
  }
  const data = [...(resp.result?.dataArray ?? [])];
  let next = resp.result?.nextChunkIndex;
  while (next != null) {
    if (!statementId) throw new Error('Cannot fetch analysis result chunks without a statement ID.');
    if (Date.now() - started > timeoutMs) throw new Error('Timed out retrieving analysis result chunks.');
    const chunk = await client.statementExecution.getResultData({ statementId, chunkIndex: next });
    for (const row of chunk.dataArray ?? []) data.push(row);
    if (chunk.nextChunkIndex != null && chunk.nextChunkIndex <= next) {
      throw new Error('The SQL warehouse returned an invalid next analysis chunk index.');
    }
    next = chunk.nextChunkIndex;
  }
  const rows = data.map(([p, pages, elements, parseErrors, extraction]) => ({
    path: (typeof p === 'string' ? p : '').replace(/^dbfs:/, ''),
    pages: parseJson(pages),
    elements: parseJson(elements),
    parseErrors: parseJson(parseErrors),
    extraction: parseJson(extraction),
  }));
  return { statementId, rows, durationMs: Date.now() - started };
}
