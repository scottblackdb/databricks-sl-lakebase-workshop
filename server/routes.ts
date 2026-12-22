import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import type { Application, Request, Response } from 'express';
import type { LakebasePool as Pool } from '@databricks/appkit';
import { z } from 'zod';
import type { HealthInfo } from '../shared/api';
import { EXEMPTION_CATEGORIES } from '../shared/domain/catalog';
import {
  claimCase,
  ConflictError,
  first,
  getCase,
  InvalidDecisionError,
  listCases,
  NotFoundError,
  recordDecision,
  releaseCase,
  startAnalysis,
} from './cases';
import type { BootstrapResult } from './db/bootstrap';
import { SCHEMA } from './db/schema';
import { insertCases, loadSeedCases } from './db/seed';

/** Caseworker identity from the Databricks Apps proxy headers. */
export function currentUser(req: Request): string {
  const h = (n: string) => {
    const v = req.headers[n];
    return Array.isArray(v) ? v[0] : v;
  };
  return h('x-forwarded-email') ?? h('x-forwarded-preferred-username') ?? h('x-forwarded-user') ?? 'local-developer';
}

const DecisionBody = z.object({
  decision: z.enum(['approve', 'deny', 'request_info']),
  reasonCode: z.string().min(1).max(80),
  notes: z.string().max(2000).optional(),
  exemptionStart: z.string().optional(),
  exemptionEnd: z.string().optional(),
});
const CaseIdParam = z.string().regex(/^EX-[0-9A-Z-]{4,20}$/);
export const CaseListQuery = z.object({
  queue: z.enum(['open', 'mine', 'decided', 'training', 'all']).default('all'),
  set: z.enum(['production', 'training', 'history']).optional(),
  status: z.enum(['new', 'in_review', 'info_requested', 'decided']).optional(),
  search: z.string().trim().max(200).optional(),
  category: z.union([z.literal('all'), z.enum(EXEMPTION_CATEGORIES)]).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  tif: 'image/tiff',
  tiff: 'image/tiff',
};

type Download = (path: string) => Promise<{ contents?: WebReadableStream | undefined }>;

export function registerRoutes(app: Application, pool: Pool, getBootstrap: () => BootstrapResult, download: Download) {
  const guard = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
    const boot = getBootstrap();
    if (!boot.ok) {
      res.status(503).json({ error: boot.error ?? 'Database not ready', hint: boot.hint });
      return;
    }
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof NotFoundError) res.status(404).json({ error: err.message });
      else if (err instanceof InvalidDecisionError) res.status(400).json({ error: err.message });
      else if (err instanceof ConflictError) res.status(409).json({ error: err.message });
      else {
        console.error(`[api] ${req.method} ${req.path}:`, err);
        res.status(500).json({ error: err instanceof Error ? err.message : 'Internal error' });
      }
    }
  };

  const caseId = (req: Request) => {
    const p = CaseIdParam.safeParse(req.params.caseId);
    if (!p.success) throw new NotFoundError('Invalid case id');
    return p.data;
  };

  app.get('/api/health', async (req, res) => {
    const boot = getBootstrap();
    const endpoint = process.env.LAKEBASE_ENDPOINT ?? null;
    const info: HealthInfo = {
      ok: boot.ok,
      user: currentUser(req),
      database: {
        ok: boot.ok,
        error: boot.error,
        hint: boot.hint,
        endpoint,
        branch: endpoint?.match(/branches\/([^/]+)/)?.[1] ?? null,
        host: process.env.PGHOST ?? null,
      },
      warehouseConfigured: !!process.env.DATABRICKS_WAREHOUSE_ID,
      volume: process.env.DATABRICKS_VOLUME_FILES ?? null,
    };
    if (boot.ok) {
      try {
        const { rows } = await pool.query<NonNullable<HealthInfo['counts']>>(
          `SELECT count(*) FILTER (WHERE case_set = 'production')::int AS production,
                  count(*) FILTER (WHERE case_set = 'training')::int AS training,
                  count(*) FILTER (WHERE case_set <> 'history' AND status <> 'decided')::int AS open,
                  count(*) FILTER (WHERE case_set <> 'history' AND status = 'decided')::int AS decided
             FROM ${SCHEMA}.cases`,
        );
        info.counts = rows[0];
      } catch (err) {
        info.database.ok = false;
        info.database.error = err instanceof Error ? err.message : String(err);
      }
    }
    res.json(info);
  });

  app.get(
    '/api/cases',
    guard(async (req, res) => {
      const query = CaseListQuery.safeParse(req.query);
      if (!query.success) {
        res.status(400).json({ error: 'Invalid case list query', issues: query.error.issues });
        return;
      }
      res.json(await listCases(pool, { ...query.data, me: currentUser(req) }));
    }),
  );

  app.get(
    '/api/cases/:caseId',
    guard(async (req, res) => {
      res.json(await getCase(pool, caseId(req), currentUser(req)));
    }),
  );

  /** Stream an applicant's original document (PDF or scan) so it can be viewed before analysis. */
  app.get(
    '/api/documents/:documentId/file',
    guard(async (req, res) => {
      const id = z
        .string()
        .regex(/^EX-[0-9A-Z-]{4,30}$/)
        .safeParse(req.params.documentId);
      if (!id.success) throw new NotFoundError('Invalid document id');
      const { rows } = await pool.query<{ volume_path: string; file_name: string }>(
        `SELECT volume_path, file_name FROM ${SCHEMA}.documents WHERE document_id = $1`,
        [id.data],
      );
      const { volume_path, file_name } = first(rows, `Document ${id.data}`);
      const file = await download(volume_path);
      if (!file.contents) throw new NotFoundError(`File ${file_name} is missing from the volume`);
      const ext = file_name.split('.').pop()?.toLowerCase() ?? '';
      res.setHeader('Content-Type', CONTENT_TYPES[ext] ?? 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${file_name.replace(/"/g, '')}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      try {
        await pipeline(Readable.fromWeb(file.contents), res);
      } catch (err) {
        console.error(`[documents] Stream for ${id.data} ended early:`, err);
      }
    }),
  );

  app.post(
    '/api/cases/:caseId/claim',
    guard(async (req, res) => {
      await claimCase(pool, caseId(req), currentUser(req));
      res.json(await getCase(pool, caseId(req), currentUser(req)));
    }),
  );

  app.post(
    '/api/cases/:caseId/release',
    guard(async (req, res) => {
      await releaseCase(pool, caseId(req), currentUser(req));
      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/cases/:caseId/analyze',
    guard(async (req, res) => {
      const force = req.query.force === 'true';
      const result = await startAnalysis(pool, caseId(req), currentUser(req), force);
      res.status(result === 'started' ? 202 : 200).json({ result });
    }),
  );

  app.post(
    '/api/cases/:caseId/decision',
    guard(async (req, res) => {
      const body = DecisionBody.safeParse(req.body);
      if (!body.success) {
        res.status(400).json({ error: 'Invalid decision', issues: body.error.issues });
        return;
      }
      const decision = await recordDecision(pool, caseId(req), currentUser(req), body.data);
      res.status(201).json(decision);
    }),
  );

  /** Lab 4: load the harder training cases into whichever branch this app is connected to. */
  app.post(
    '/api/training-cases',
    guard(async (_req, res) => {
      const cases = (await loadSeedCases()).filter((c) => c.set === 'training');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const inserted = await insertCases(client, cases);
        await client.query('COMMIT');
        res.json({ inserted, total: cases.length });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }),
  );
}
