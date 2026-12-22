import type { LakebasePool as Pool } from '@databricks/appkit';
import { DDL, SCHEMA, TABLES } from './schema';
import { insertCases, insertHistory, loadSeedCases, loadSeedHistory } from './seed';

/** Arbitrary constant key so concurrent app instances don't bootstrap at the same time. */
const BOOTSTRAP_LOCK_KEY = 71119;

export interface BootstrapResult {
  ok: boolean;
  error?: string;
  hint?: string;
  seededCases?: number;
  seededHistory?: number;
}

/**
 * Create the schema and add missing production + history seed cases on start.
 * Runs inside one transaction holding an advisory lock, so many student apps
 * starting together against the shared production branch don't double-seed.
 */
export async function bootstrapDatabase(pool: Pool): Promise<BootstrapResult> {
  let client;
  try {
    client = await pool.connect();
  } catch (err) {
    return failure(err);
  }
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [BOOTSTRAP_LOCK_KEY]);
    // Only create objects when they're missing. Apps that didn't create the schema
    // (every student app) don't own these tables, so ALTER/CREATE INDEX would fail.
    const existing = await client.query<{ n: string }>(
      `SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = $1 AND table_name = ANY($2)`,
      [SCHEMA, [...TABLES]],
    );
    if (Number(existing.rows[0]?.n ?? 0) < TABLES.length) {
      for (const stmt of DDL) await client.query(stmt);
      console.log('[bootstrap] created caseworker schema objects');
    }

    // Reconcile canonical seed IDs on every start. This adds newly generated cases to
    // already-bootstrapped branches without overwriting existing cases, decisions or analyses.
    const { rows } = await client.query<{ case_id: string; case_set: 'production' | 'history' }>(
      `SELECT case_id, case_set FROM ${SCHEMA}.cases WHERE case_set IN ('production', 'history')`,
    );
    const existingIds = new Set(rows.map((row) => `${row.case_set}:${row.case_id}`));
    const cases = (await loadSeedCases()).filter(
      (c) => c.set === 'production' && !existingIds.has(`production:${c.caseId}`),
    );
    const history = (await loadSeedHistory()).filter((h) => !existingIds.has(`history:${h.caseId}`));
    const seededCases = await insertCases(client, cases);
    const seededHistory = await insertHistory(client, history);
    await client.query('COMMIT');
    console.log(`[bootstrap] schema ready; seeded ${seededCases} cases, ${seededHistory} history rows`);
    return { ok: true, seededCases, seededHistory };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    return failure(err);
  } finally {
    client.release();
  }
}

function failure(err: unknown): BootstrapResult {
  const message = err instanceof Error ? err.message : String(err);
  const code = err instanceof Error && 'code' in err && typeof err.code === 'string' ? err.code : undefined;
  let hint: string | undefined;
  if (code === '42501' || /permission denied/i.test(message)) {
    hint =
      "The app's service principal can't create or use the caseworker schema. In Lakebase, open the " +
      'Exemptions project → production branch → Roles & Databases, add the app service principal ' +
      'with the databricks_superuser role, then redeploy the app.';
  } else if (/password authentication failed|role .* does not exist/i.test(message)) {
    hint =
      "The app's service principal has no Postgres role on this branch yet. Add it under Lakebase → " +
      'Roles & Databases (databricks_superuser), then redeploy.';
  }
  console.error('[bootstrap] database setup failed:', message);
  return { ok: false, error: message, hint };
}
