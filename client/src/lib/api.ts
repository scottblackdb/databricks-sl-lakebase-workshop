import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import type {
  CaseDetail,
  CaseListResponse,
  CaseQueue,
  DecisionInput,
  DecisionRecord,
  HealthInfo,
} from '../../../shared/api';
import type { ExemptionCategory } from '../../../shared/domain/catalog';

export class ApiError extends Error {
  status: number;
  hint?: string;
  constructor(message: string, status: number, hint?: string) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = ErrorBody.safeParse(data);
    const body = err.success ? err.data : {};
    throw new ApiError(body.error ?? `${res.status} ${res.statusText}`, res.status, body.hint);
  }
  // The server and client share these response types (shared/api.ts); the server is the source of truth.
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return data as T;
}

const ErrorBody = z.object({ error: z.string().optional(), hint: z.string().optional() });

export const api = {
  health: () => request<HealthInfo>('GET', '/api/health'),
  cases: (params: {
    queue: CaseQueue;
    search: string;
    category: ExemptionCategory | 'all';
    page: number;
    pageSize: number;
  }) => {
    const query = new URLSearchParams({
      queue: params.queue,
      search: params.search,
      category: params.category,
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    return request<CaseListResponse>('GET', `/api/cases?${query.toString()}`);
  },
  case: (id: string) => request<CaseDetail>('GET', `/api/cases/${id}`),
  claim: (id: string) => request<CaseDetail>('POST', `/api/cases/${id}/claim`),
  release: (id: string) => request<{ ok: boolean }>('POST', `/api/cases/${id}/release`),
  analyze: (id: string, force = false) =>
    request<{ result: string }>('POST', `/api/cases/${id}/analyze${force ? '?force=true' : ''}`),
  decide: (id: string, body: DecisionInput) => request<DecisionRecord>('POST', `/api/cases/${id}/decision`, body),
  loadTraining: () => request<{ inserted: number; total: number }>('POST', '/api/training-cases'),
};

/** URL of an applicant's original uploaded document (PDF or scan). */
export function documentFileUrl(documentId: string): string {
  return `/api/documents/${encodeURIComponent(documentId)}/file`;
}

/** URL that streams a volume file (page image) through the AppKit files plugin. */
export function volumeImageUrl(path: string): string {
  return `/api/files/files/raw?path=${encodeURIComponent(path)}`;
}

/**
 * Small data hook: load, reload, and optional polling while `pollWhile(data)` is true.
 * `key` identifies what is loaded (e.g. the case id); changing it reloads.
 */
export function useApi<T>(load: () => Promise<T>, key: string, pollWhile?: (d: T) => boolean) {
  const [data, setData] = useState<T | null>(null);
  const [dataKey, setDataKey] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loadRef = useRef(load);
  const keyRef = useRef(key);
  const requestId = useRef(0);
  // Keep the latest loader without re-running the effects (runs before them each render).
  useEffect(() => {
    loadRef.current = load;
    keyRef.current = key;
  });

  // Stable for the component's lifetime; always calls the latest `load`.
  const [reload] = useState(() => async (): Promise<T | null> => {
    const requestedKey = keyRef.current;
    const id = ++requestId.current;
    const isCurrent = () => id === requestId.current && requestedKey === keyRef.current;
    try {
      const d = await loadRef.current();
      if (!isCurrent()) return null;
      setData(d);
      setDataKey(requestedKey);
      setError(null);
      setLoadedKey(requestedKey);
      return d;
    } catch (e) {
      if (!isCurrent()) return null;
      setError(e instanceof ApiError ? e : new ApiError(String(e), 0));
      setLoadedKey(requestedKey);
      return null;
    }
  });

  // Load whenever the key changes.
  useEffect(() => {
    void reload();
    return () => {
      requestId.current += 1;
    };
  }, [key, reload]);

  // Poll every 3 s for as long as the current data says so (e.g. analysis running) — however the
  // data got into that state (first load, or an action like "Analyze documents" followed by reload).
  const loading = loadedKey !== key;
  const currentData = dataKey === key ? data : null;
  const polling = currentData !== null && (pollWhile?.(currentData) ?? false);
  useEffect(() => {
    if (!polling) return undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        void reload().then(() => {
          if (active) schedule();
        });
      }, 3000);
    };
    schedule();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [polling, reload]);

  return { data: currentData, error: loading ? null : error, loading, reload, setData };
}
