import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle, Badge, Button, Skeleton } from '@databricks/appkit-ui/react';
import { AlertCircle, ExternalLink, Eye, FileText, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type { DocumentAnalysis, DocumentView } from '../../../shared/api';
import { EXTRACTION_FIELD_NAMES, isExtractionField, type ExtractionFieldName } from '../../../shared/domain/extraction';
import { documentFileUrl, volumeImageUrl } from '../lib/api';

/** A box to draw on a page, in the page image's pixel coordinates. */
interface Highlight {
  pageId: number;
  coord: [number, number, number, number];
  label: string;
  strong?: boolean;
}

function formatFieldLabel(field: string): string {
  return field.replace(/_/g, ' ');
}

function buildHighlights(analysis: DocumentAnalysis | null, selectedFields: ExtractionFieldName[]): Highlight[] {
  if (!analysis || analysis.status !== 'succeeded') return [];
  const byId = new Map(analysis.citations.map((c) => [c.id, c]));
  const out: Highlight[] = [];
  const seen = new Set<string>();
  const fields = selectedFields.length ? selectedFields : EXTRACTION_FIELD_NAMES.filter((f) => analysis.fields[f]);
  for (const f of fields) {
    for (const cid of analysis.fields[f]?.citationIds ?? []) {
      for (const b of byId.get(cid)?.bbox ?? []) {
        const key = `${b.page_id}:${b.coord.join(',')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ pageId: b.page_id, coord: b.coord, label: f, strong: selectedFields.length > 0 });
      }
    }
  }
  return out;
}

/**
 * Renders the page images ai_parse_document saved to the volume, with
 * ai_extract citation bounding boxes drawn on top. Coordinates are pixels in
 * the rendered page image, so the SVG viewBox uses the image's natural size.
 */
export function DocumentViewer({
  doc,
  selectedFields = [],
  onSelectField,
}: {
  doc: DocumentView;
  selectedFields?: ExtractionFieldName[];
  onSelectField?: (field: ExtractionFieldName) => void;
}) {
  const pages = doc.analysis?.status === 'succeeded' ? (doc.analysis.pages ?? []) : [];
  const highlights = buildHighlights(doc.analysis, selectedFields);
  const [showOriginal, setShowOriginal] = useState(false);
  const [zoom, setZoom] = useState<100 | 125 | 150>(100);
  const rawUrl = documentFileUrl(doc.documentId);

  const strongCount = highlights.filter((h) => h.strong).length;

  // Before analysis there are no rendered page images yet — show the uploaded file itself.
  if (!pages.length || showOriginal) {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {pages.length
              ? 'Viewing original uploaded document.'
              : doc.analysis?.status === 'running'
                ? 'Original uploaded file — AI parsing in progress…'
                : 'Original uploaded file. Run "Analyze documents" to extract fields and highlight citations.'}
          </span>
          <div className="flex items-center gap-2">
            {pages.length > 0 && (
              <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => setShowOriginal(false)}>
                <Sparkles className="mr-1 h-3 w-3 text-success" aria-hidden="true" />
                Show AI-highlighted pages ({pages.length})
              </Button>
            )}
            <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
              <a href={rawUrl} target="_blank" rel="noreferrer">
                Open raw
                <ExternalLink className="ml-1 h-3 w-3" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
        <OriginalFile doc={doc} />
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <Badge variant="secondary" className="font-normal">
            {pages.length} {pages.length === 1 ? 'page' : 'pages'}
          </Badge>
          <span>
            {strongCount > 0
              ? `${strongCount} active citation box${strongCount === 1 ? '' : 'es'} highlighted`
              : `${highlights.length} extracted field citation${highlights.length === 1 ? '' : 's'} shown`}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-md border bg-background p-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              disabled={zoom === 100}
              onClick={() => setZoom((z) => (z === 150 ? 125 : 100))}
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <span className="px-1.5 font-mono text-[11px] tabular-nums">{zoom}%</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              disabled={zoom === 150}
              onClick={() => setZoom((z) => (z === 100 ? 125 : 150))}
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
          </div>
          <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => setShowOriginal(true)}>
            <Eye className="mr-1 h-3 w-3" aria-hidden="true" />
            Original file
          </Button>
        </div>
      </div>

      <div className="max-h-[820px] space-y-3 overflow-auto rounded-md border bg-muted/20 p-2">
        {pages.map((p, index) => (
          <PageImage
            key={p.id}
            pageNumber={index + 1}
            totalPages={pages.length}
            uri={p.image_uri}
            zoom={zoom}
            highlights={highlights.filter((h) => h.pageId === p.id)}
            onSelectField={(f) => {
              if (isExtractionField(f)) onSelectField?.(f);
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** The applicant's original upload: PDFs in the browser's PDF viewer, scans as images. */
function OriginalFile({ doc }: { doc: DocumentView }) {
  const url = documentFileUrl(doc.documentId);
  if (/\.pdf$/i.test(doc.fileName)) {
    return (
      <iframe
        key={doc.documentId}
        src={`${url}#toolbar=0&navpanes=0&view=FitH`}
        title={doc.fileName}
        className="h-[800px] w-full rounded-md border bg-card shadow-sm"
      />
    );
  }
  return <img key={doc.documentId} src={url} alt={doc.fileName} className="block w-full rounded-md border bg-card shadow-sm" />;
}

function PageImage({
  pageNumber,
  totalPages,
  uri,
  zoom,
  highlights,
  onSelectField,
}: {
  pageNumber: number;
  totalPages: number;
  uri: string;
  zoom: number;
  highlights: Highlight[];
  onSelectField?: (field: string) => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const strongRef = useRef<SVGGElement | null>(null);

  const firstStrongKey = highlights
    .filter((h) => h.strong)
    .map((h) => `${h.pageId}:${h.coord.join(',')}:${h.label}`)[0];

  useEffect(() => {
    if (firstStrongKey && size && strongRef.current) {
      strongRef.current.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
  }, [firstStrongKey, size]);

  if (failed) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Could not load rendered page image</AlertTitle>
        <AlertDescription className="font-mono text-xs">{uri}</AlertDescription>
      </Alert>
    );
  }

  const firstStrongIndex = highlights.findIndex((h) => h.strong);

  return (
    <div className="space-y-1">
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
          <span>
            Page {pageNumber} of {totalPages}
          </span>
          {firstStrongIndex >= 0 && (
            <Badge variant="outline" className="border-warning bg-warning/15 px-1.5 py-0 text-[10px] text-foreground">
              Highlighted citation on this page
            </Badge>
          )}
        </div>
      )}
      <div
        className="relative mx-auto overflow-hidden rounded-md border bg-card shadow-sm transition-all"
        style={{ width: `${zoom}%` }}
      >
        {!size && <Skeleton className="h-[640px] w-full rounded-none" />}
        <img
          src={volumeImageUrl(uri)}
          alt={`Document page ${pageNumber}`}
          className={`block w-full ${size ? ' opacity-100' : 'h-0 opacity-0'}`}
          onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          onError={() => setFailed(true)}
        />
        {size && (
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox={`0 0 ${size.w} ${size.h}`}
            preserveAspectRatio="none"
          >
            {highlights.map((h, idx) => {
              const [x0, y0, x1, y1] = h.coord;
              const isFirstStrong = idx === firstStrongIndex;
              const boxX = Math.max(0, x0 - 6);
              const boxY = Math.max(0, y0 - 6);
              const boxW = x1 - x0 + 12;
              const boxH = y1 - y0 + 12;
              const labelText = formatFieldLabel(h.label);
              const pillHeight = 26;
              const pillWidth = Math.max(90, labelText.length * 10 + 20);
              const pillY = boxY >= pillHeight + 4 ? boxY - pillHeight - 2 : boxY + boxH + 2;

              return (
                <g
                  key={`${h.pageId}:${h.coord.join(',')}:${h.label}`}
                  ref={isFirstStrong ? strongRef : undefined}
                  className={onSelectField ? 'cursor-pointer' : undefined}
                  onClick={() => onSelectField?.(h.label)}
                >
                  <title>{`${labelText} (click to inspect field)`}</title>
                  <rect
                    x={boxX}
                    y={boxY}
                    width={boxW}
                    height={boxH}
                    rx={6}
                    style={{
                      fill: h.strong
                        ? 'color-mix(in oklch, var(--warning) 34%, transparent)'
                        : 'color-mix(in oklch, var(--warning) 16%, transparent)',
                      stroke: h.strong ? 'var(--primary)' : 'var(--warning)',
                    }}
                    strokeWidth={h.strong ? 5 : 3}
                    strokeDasharray={h.strong ? undefined : '8 4'}
                  />
                  {h.strong && (
                    <g>
                      <rect
                        x={boxX}
                        y={pillY}
                        width={pillWidth}
                        height={pillHeight}
                        rx={5}
                        style={{ fill: 'var(--primary)' }}
                      />
                      <text
                        x={boxX + 10}
                        y={pillY + 18}
                        fontSize={14}
                        fontWeight={600}
                        fontFamily="var(--font-sans)"
                        style={{ fill: 'var(--primary-foreground)' }}
                      >
                        {labelText}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
