import { useEffect, useState } from 'react';
import { Progress, Spinner } from '@databricks/appkit-ui/react';

/** Typical warehouse time per case: a fixed cost plus parsing/extraction per document. */
const BASE_SECONDS = 20;
const SECONDS_PER_DOCUMENT = 15;

/**
 * "Analysis running" bar shown while ai_parse_document + ai_extract run on the warehouse.
 * The SQL Statement API doesn't report progress, so the bar fills against the expected
 * duration (based on document count) and holds just short of 100% until results arrive.
 */
export function AnalysisProgress({ startedAt, documentCount }: { startedAt: string | null; documentCount: number }) {
  const [mountedAt] = useState(() => Date.now());
  const [now, setNow] = useState(mountedAt);
  const started = startedAt ? Date.parse(startedAt) : mountedAt;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const elapsed = Math.max(0, (now - started) / 1000);
  const expected = BASE_SECONDS + SECONDS_PER_DOCUMENT * Math.max(1, documentCount);
  // Ease toward 95%: linear up to the expected time, then creep so it never looks finished early.
  const pct = elapsed <= expected ? (elapsed / expected) * 85 : 85 + 10 * (1 - Math.exp(-(elapsed - expected) / expected));
  const stage =
    elapsed < expected * 0.15
      ? 'Reading files from the volume…'
      : elapsed < expected * 0.6
        ? 'ai_parse_document: parsing pages and rendering page images…'
        : 'ai_extract: extracting fields with citations and confidence scores…';

  return (
    <div className="rounded-md border border-primary/30 bg-primary/5 p-4" role="status" aria-live="polite">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">
        <Spinner className="h-4 w-4" />
        Analysis running
        <span className="ml-auto tabular-nums text-xs font-normal text-muted-foreground">
          {Math.floor(elapsed)} s elapsed · usually ~{expected} s for {documentCount} document{documentCount === 1 ? '' : 's'}
        </span>
      </div>
      <Progress value={Math.min(95, pct)} className="h-2" aria-label="Analysis progress" />
      <p className="mt-2 text-xs text-muted-foreground">{stage} You can keep reading the documents while you wait.</p>
    </div>
  );
}
