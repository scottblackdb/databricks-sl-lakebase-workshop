import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@databricks/appkit-ui/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check as CheckMark,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crosshair,
  FileCheck2,
  FileText,
  History,
  Info,
  Loader2,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { REASON_CODES, type CaseDetail, type DecisionInput, type DocumentView } from '../../../shared/api';
import { CATEGORY_INFO, docTypeLabel } from '../../../shared/domain/catalog';
import { EXTRACTION_FIELDS, EXTRACTION_FIELD_NAMES, isExtractionField, type ExtractionFieldName } from '../../../shared/domain/extraction';
import { responseDueDate, RULE_CONSTANTS, type Check } from '../../../shared/domain/rules';
import { api, ApiError, useApi } from '../lib/api';
import { AnalysisBadge, CheckIcon, DecisionBadge, OutcomeBadge, StatusBadge } from '../components/badges';
import { DocumentViewer, type Highlight } from '../components/DocumentViewer';
import { AnalysisProgress } from '../components/AnalysisProgress';

type Selection = { documentId: string; fields: ExtractionFieldName[]; label: string } | null;
type DocTab = 'page' | 'fields' | 'parsed';
type DecisionChoice = 'approve' | 'deny' | 'request_info';

function isDecisionChoice(v: string): v is DecisionChoice {
  return v === 'approve' || v === 'deny' || v === 'request_info';
}

export function CasePage() {
  const { caseId = '' } = useParams();
  return <CaseWorkspace key={caseId} caseId={caseId} />;
}

function CaseWorkspace({ caseId }: { caseId: string }) {
  const { data, error, reload, setData } = useApi(() => api.case(caseId), caseId, (d) => d.analysisStatus === 'running');
  const [activeDoc, setActiveDoc] = useState<string | null>(null);
  const [docTab, setDocTab] = useState<DocTab>('page');
  const [selection, setSelection] = useState<Selection>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ message: string; hint?: string } | null>(null);
  const [sqlOpen, setSqlOpen] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setActionError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      if (e instanceof ApiError) {
        setActionError({ message: e.message, hint: e.hint });
      } else {
        setActionError({ message: String(e) });
      }
    }
    setBusy(null);
  };

  if (error && !data) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Back to queue
          </Link>
        </Button>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Could not load case {caseId}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p>{error.message}</p>
              {error.hint && <p className="mt-1 text-xs opacity-90">{error.hint}</p>}
            </div>
            <Button variant="outline" size="sm" onClick={() => void reload()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading case details">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-6 w-20" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-40" />
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Skeleton className="h-28 w-full rounded-lg" />
            <Skeleton className="h-[680px] w-full rounded-lg" />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <Skeleton className="h-72 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  const doc = data.documents.find((d) => d.documentId === activeDoc) ?? data.documents[0];
  const info = CATEGORY_INFO[data.requestedCategory];
  const canWork = data.status !== 'decided' && data.mine;
  const latestDecision = data.decisions[0]?.decision ?? null;
  const dueDate = responseDueDate(data.submittedAt.slice(0, 10));

  const select = (s: Selection) => {
    setSelection(s);
    if (s) {
      setActiveDoc(s.documentId);
      setDocTab('page');
    }
  };

  const triggerAnalyze = () =>
    void run('analyze', async () => {
      await api.analyze(data.caseId, data.analysisStatus === 'complete');
      setData({ ...data, analysisStatus: 'running' });
    });

  const copySql = async () => {
    if (!data.analysisSql) return;
    try {
      await navigator.clipboard.writeText(data.analysisSql);
      setSqlCopied(true);
      setTimeout(() => setSqlCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <div className="space-y-4">
      {/* Case Action Header */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border bg-card px-4 py-3 shadow-xs">
        <Button variant="ghost" size="sm" asChild className="h-8 px-2.5 text-xs">
          <Link to="/">
            <ArrowLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Queue
          </Link>
        </Button>
        <Separator orientation="vertical" className="h-5" />
        <h2 className="font-mono text-base font-semibold tracking-tight md:text-lg">{data.caseId}</h2>
        <StatusBadge status={data.status} />
        <AnalysisBadge status={data.analysisStatus} docCount={data.documents.length} />
        {latestDecision && <DecisionBadge decision={latestDecision} />}
        {data.caseSet === 'training' && (
          <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
            training case
          </Badge>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {data.status !== 'decided' && !data.assignedTo && (
            <Button size="sm" onClick={() => void run('claim', () => api.claim(data.caseId))} disabled={!!busy}>
              <UserCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {busy === 'claim' ? 'Claiming…' : 'Claim case'}
            </Button>
          )}
          {data.mine && data.status === 'in_review' && (
            <Button variant="ghost" size="sm" onClick={() => void run('release', () => api.release(data.caseId))} disabled={!!busy || data.analysisStatus === 'running'}>
              {busy === 'release' ? 'Releasing…' : 'Release case'}
            </Button>
          )}
          <Button
            size="sm"
            variant={data.analysisStatus === 'complete' ? 'outline' : 'default'}
            onClick={triggerAnalyze}
            disabled={!!busy || data.analysisStatus === 'running' || !canWork}
            title={!canWork ? 'Claim the case to analyze its documents' : undefined}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {data.analysisStatus === 'running'
              ? 'Analyzing documents…'
              : data.analysisStatus === 'complete'
                ? 'Re-analyze documents'
                : 'Analyze documents'}
          </Button>
        </div>
      </div>

      {data.assignedTo && !data.mine && data.status !== 'decided' && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Case currently claimed by {data.assignedTo}</AlertTitle>
          <AlertDescription>
            This case is being reviewed by another caseworker. You can inspect the documents and recommendations in read-only mode.
          </AlertDescription>
        </Alert>
      )}

      {actionError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="flex items-center justify-between">
            <span>Action could not be completed</span>
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setActionError(null)}>
              Dismiss
            </Button>
          </AlertTitle>
          <AlertDescription>
            <p>{actionError.message}</p>
            {actionError.hint && <p className="mt-1 text-xs opacity-90">{actionError.hint}</p>}
          </AlertDescription>
        </Alert>
      )}

      {data.analysisStatus === 'running' && (
        <AnalysisProgress
          startedAt={
            data.documents
              .flatMap((d) => (d.analysis?.status === 'running' ? [d.analysis.analyzedAt] : []))
              .sort()[0] ?? null
          }
          documentCount={data.documents.filter((d) => d.analysis?.status === 'running').length}
        />
      )}

      {/* Split Workspace: Left 7 cols (Applicant + Evidence), Sticky Right 5 cols (Checklist + Decision + History) */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* Left: applicant + documents + collapsible warehouse SQL */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 pt-5 text-sm sm:grid-cols-4">
              <Fact label="Applicant" value={data.applicant.fullName} strong />
              <Fact label="Date of birth" value={data.applicant.dob} tabular />
              <Fact label="Medicaid ID" value={data.applicant.medicaidId} mono />
              <Fact label="County" value={`${data.applicant.county} County`} />
              <div className="col-span-2">
                <div className="text-xs text-muted-foreground">Requested exemption</div>
                <div className="font-medium text-foreground">{info.label}</div>
                <div className="font-mono text-[11px] text-muted-foreground">{info.citation}</div>
              </div>
              <Fact label="Effective month" value={data.effectiveMonth} tabular />
              <Fact label="Submitted / SLA due" value={`${data.submittedAt.slice(0, 10)} · Due ${dueDate}`} tabular />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Applicant packet ({data.documents.length} documents)</CardTitle>
                  <CardDescription>
                    Parsed with <code>ai_parse_document</code>; structured fields extracted with <code>ai_extract</code>. Click any check or field to highlight its source bounding box.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Document switcher */}
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Applicant documents">
                {data.documents.map((d) => {
                  const isActive = d.documentId === doc?.documentId;
                  const hasSelectedCitation = selection?.documentId === d.documentId;
                  const status = d.analysis?.status;
                  return (
                    <Button
                      key={d.documentId}
                      size="sm"
                      variant={isActive ? 'default' : 'outline'}
                      className={`h-auto py-1.5 px-3 text-left ${hasSelectedCitation && !isActive ? 'border-warning ring-1 ring-warning/40' : ''}`}
                      onClick={() => {
                        setActiveDoc(d.documentId);
                        setDocTab('page');
                        if (selection && selection.documentId !== d.documentId) {
                          setSelection(null);
                        }
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        {status === 'succeeded' ? (
                          <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-primary-foreground' : 'text-success'}`} aria-hidden="true" />
                        ) : status === 'running' ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                        ) : status === 'failed' ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                        )}
                        <div>
                          <div className="text-xs font-medium leading-tight">
                            {d.analysis?.docType ? docTypeLabel(d.analysis.docType) : d.fileName}
                          </div>
                          {d.analysis?.docType && (
                            <div className={`font-mono text-[10px] leading-tight ${isActive ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                              {d.fileName}
                            </div>
                          )}
                        </div>
                      </div>
                    </Button>
                  );
                })}
              </div>

              {doc && (
                <DocumentPanel
                  doc={doc}
                  docTab={docTab}
                  onTabChange={setDocTab}
                  selection={selection}
                  onSelect={select}
                />
              )}
            </CardContent>
          </Card>

          {data.analysisSql && (
            <Collapsible open={sqlOpen} onOpenChange={setSqlOpen}>
              <Card>
                <CardHeader className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <CollapsibleTrigger asChild>
                      <button
                        type="button"
                        className="flex flex-1 items-center justify-between text-left text-sm font-medium hover:text-primary"
                      >
                        <div>
                          <div className="font-semibold text-foreground">Warehouse SQL provenance (ai_parse_document + ai_extract)</div>
                          <div className="text-xs font-normal text-muted-foreground">
                            {sqlOpen ? 'Hide exact SQL statement executed on Databricks SQL Warehouse' : 'Inspect exact SQL statement executed on Databricks SQL Warehouse'}
                          </div>
                        </div>
                        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${sqlOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </CollapsibleTrigger>
                    {sqlOpen && (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => void copySql()}>
                        {sqlCopied ? (
                          <>
                            <CheckMark className="mr-1 h-3 w-3 text-success" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="mr-1 h-3 w-3" />
                            Copy SQL
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CollapsibleContent>
                  <CardContent className="pt-0">
                    <pre className="max-h-96 overflow-auto rounded-md border bg-muted/60 p-3 font-mono text-xs leading-relaxed">
                      {data.analysisSql}
                    </pre>
                  </CardContent>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          )}
        </div>

        {/* Right: sticky recommendation + decision + history */}
        <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-16">
          <RecommendationCard
            data={data}
            selection={selection}
            onSelect={select}
            canWork={canWork}
            busy={!!busy}
            onAnalyze={triggerAnalyze}
          />
          <DecisionCard
            key={data.recommendation?.outcome ?? 'pending'}
            data={data}
            canWork={canWork}
            busy={!!busy}
            onClaim={() => void run('claim', () => api.claim(data.caseId))}
            onDecide={(b) => void run('decide', () => api.decide(data.caseId, b))}
          />
          <HistoryCard data={data} />
        </div>
      </div>
    </div>
  );
}

function Fact({
  label,
  value,
  mono,
  tabular,
  strong,
}: {
  label: string;
  value: string;
  mono?: boolean;
  tabular?: boolean;
  strong?: boolean;
}) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={`${strong ? 'font-semibold' : 'font-medium'} ${
          mono ? 'font-mono text-xs pt-0.5' : tabular ? 'tabular-nums' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- documents

function DocumentPanel({
  doc,
  docTab,
  onTabChange,
  selection,
  onSelect,
}: {
  doc: DocumentView;
  docTab: DocTab;
  onTabChange: (t: DocTab) => void;
  selection: Selection;
  onSelect: (s: Selection) => void;
}) {
  const a = doc.analysis;
  const selectedFields: ExtractionFieldName[] = selection?.documentId === doc.documentId ? selection.fields : [];

  const highlights = ((): Highlight[] => {
    if (!a) return [];
    const byId = new Map(a.citations.map((c) => [c.id, c]));
    const out: Highlight[] = [];
    const seen = new Set<string>();
    const fields = selectedFields.length ? selectedFields : EXTRACTION_FIELD_NAMES.filter((f) => a.fields[f]);
    for (const f of fields) {
      for (const cid of a.fields[f]?.citationIds ?? []) {
        for (const b of byId.get(cid)?.bbox ?? []) {
          const key = `${b.page_id}:${b.coord.join(',')}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ pageId: b.page_id, coord: b.coord, label: f, strong: selectedFields.length > 0 });
        }
      }
    }
    return out;
  })();

  if (a?.status === 'failed') {
    return (
      <div className="space-y-3">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Document analysis failed</AlertTitle>
          <AlertDescription>{a.error}</AlertDescription>
        </Alert>
        <DocumentViewer key={doc.documentId} doc={doc} highlights={[]} />
      </div>
    );
  }

  const populated = a
    ? EXTRACTION_FIELD_NAMES.flatMap((k) => {
        const v = a.fields[k];
        return v && v.value !== null && k !== 'doc_type' ? [[k, v] as const] : [];
      })
    : [];

  const activeFieldDetails =
    selection?.documentId === doc.documentId && a
      ? selection.fields.flatMap((f) => {
          const val = a.fields[f];
          return val ? [{ name: f, value: val.value, confidence: val.confidence }] : [];
        })
      : [];

  return (
    <Tabs
      value={docTab}
      onValueChange={(v) => {
        if (v === 'page' || v === 'fields' || v === 'parsed') onTabChange(v);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="page">Document pages</TabsTrigger>
          <TabsTrigger value="fields" disabled={!a || a.status !== 'succeeded'} className="gap-1.5">
            <span>Extracted fields</span>
            {populated.length > 0 && (
              <Badge variant="outline" className="h-4 px-1 text-[10px] tabular-nums">
                {populated.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="parsed" disabled={!a || a.status !== 'succeeded'} className="gap-1.5">
            <span>Parsed elements</span>
            {a?.elements?.length ? (
              <Badge variant="outline" className="h-4 px-1 text-[10px] tabular-nums">
                {a.elements.length}
              </Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>

        {a?.durationMs != null && (
          <span className="text-[11px] text-muted-foreground tabular-nums">
            Analyzed in {(a.durationMs / 1000).toFixed(1)}s · {a.analyzedAt.slice(0, 16).replace('T', ' ')} UTC
          </span>
        )}
      </div>

      <TabsContent value="page" className="space-y-2.5 pt-2">
        {selection?.documentId === doc.documentId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="gap-1 font-normal">
                <Crosshair className="h-3 w-3" aria-hidden="true" />
                {selection.label}
              </Badge>
              {activeFieldDetails.map((fd) => (
                <span key={fd.name} className="text-foreground">
                  <span className="font-mono text-muted-foreground">{fd.name}:</span>{' '}
                  <strong>{String(fd.value ?? 'null')}</strong>
                  {fd.confidence != null && (
                    <span
                      className={`ml-1 font-mono text-[11px] ${
                        fd.confidence < RULE_CONSTANTS.minConfidence ? 'font-semibold text-destructive' : 'text-muted-foreground'
                      }`}
                    >
                      (conf {fd.confidence.toFixed(2)})
                    </span>
                  )}
                </span>
              ))}
            </div>
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onSelect(null)}>
              <X className="mr-1 h-3 w-3" aria-hidden="true" />
              Show all fields
            </Button>
          </div>
        )}
        <DocumentViewer
          key={doc.documentId}
          doc={doc}
          highlights={highlights}
          onSelectField={(field) => {
            if (isExtractionField(field)) {
              onSelect({ documentId: doc.documentId, fields: [field], label: field.replace(/_/g, ' ') });
            }
          }}
        />
      </TabsContent>

      <TabsContent value="fields" className="space-y-2 pt-2">
        <p className="text-xs text-muted-foreground">
          Click any extracted field row to jump to its highlighted bounding box on the document page.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Field</TableHead>
              <TableHead>Extracted value</TableHead>
              <TableHead className="text-right">AI confidence</TableHead>
              <TableHead className="text-right">Citation</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {populated.map(([k, v]) => {
              const isSelected = selectedFields.includes(k);
              const lowConf = v.confidence != null && v.confidence < RULE_CONSTANTS.minConfidence;
              return (
                <TableRow
                  key={k}
                  className={`cursor-pointer ${isSelected ? 'bg-muted/80' : ''}`}
                  onClick={() => onSelect({ documentId: doc.documentId, fields: [k], label: k.replace(/_/g, ' ') })}
                >
                  <TableCell className="font-mono text-xs">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="underline decoration-dotted underline-offset-2">{k}</span>
                      </TooltipTrigger>
                      <TooltipContent side="right" className="max-w-xs text-xs">
                        {EXTRACTION_FIELDS[k].description}
                      </TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell className="text-sm font-medium">{String(v.value)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {v.confidence == null ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <Badge
                        variant="outline"
                        className={`font-mono text-xs ${
                          lowConf
                            ? 'border-destructive bg-destructive/10 font-semibold text-destructive'
                            : 'border-success/40 bg-success/10 text-foreground'
                        }`}
                      >
                        {v.confidence.toFixed(2)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs">
                      <Crosshair className="mr-1 h-3 w-3" aria-hidden="true" />
                      Locate
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TabsContent>

      <TabsContent value="parsed" className="pt-2">
        <ol className="max-h-[36rem] space-y-1.5 overflow-auto rounded-md border p-2 text-sm">
          {(a?.elements ?? []).map((e) => (
            <li key={e.id} className="rounded border bg-card px-2.5 py-1.5">
              <Badge variant="secondary" className="mr-2 font-mono text-[10px]">
                {e.type}
              </Badge>
              <span className="text-xs leading-relaxed">{e.content}</span>
            </li>
          ))}
        </ol>
      </TabsContent>
    </Tabs>
  );
}

// ---------------------------------------------------------------- recommendation

function RecommendationCard({
  data,
  selection,
  onSelect,
  canWork,
  busy,
  onAnalyze,
}: {
  data: CaseDetail;
  selection: Selection;
  onSelect: (s: Selection) => void;
  canWork: boolean;
  busy: boolean;
  onAnalyze: () => void;
}) {
  const info = CATEGORY_INFO[data.requestedCategory];
  const rec = data.recommendation;

  const passCount = rec ? rec.checks.filter((c) => c.status === 'pass').length : 0;
  const totalChecks = rec ? rec.checks.length : 0;
  const attentionCount = totalChecks - passCount;

  // Put checks requiring attention (fail, missing, review) at the top so exceptions are immediately visible
  const orderedChecks = rec
    ? [...rec.checks].sort((a, b) => {
        const rank: Record<Check['status'], number> = { fail: 0, missing: 1, review: 2, pass: 3 };
        return rank[a.status] - rank[b.status];
      })
    : [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Statutory eligibility check</CardTitle>
            <CardDescription>
              {info.label} · <span className="font-mono text-xs">{info.citation}</span>
            </CardDescription>
          </div>
          {rec && (
            <Badge variant="outline" className="font-mono text-xs tabular-nums">
              {passCount}/{totalChecks} passed
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="rounded-md border bg-muted/40 p-2.5 text-xs leading-relaxed text-muted-foreground">
          {info.statuteSummary}
        </p>

        {!rec ? (
          <div className="rounded-md border border-dashed p-4 text-center space-y-2.5">
            <p className="text-sm text-muted-foreground">
              {data.analysisStatus === 'running'
                ? 'Analyzing uploaded documents on SQL Warehouse…'
                : canWork
                  ? 'Documents have not been analyzed yet. Run AI extraction to evaluate statutory rules.'
                  : 'Claim this case to analyze its documents and evaluate statutory rules.'}
            </p>
            {data.analysisStatus !== 'running' && (
              <Button
                size="sm"
                onClick={onAnalyze}
                disabled={busy || !canWork}
                title={!canWork ? 'Claim the case to analyze its documents' : undefined}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Analyze documents
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Message-in-lead summary banner */}
            <div className="rounded-md border bg-muted/20 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <OutcomeBadge outcome={rec.outcome} />
                {data.aiConfidence != null && (
                  <Badge
                    variant="outline"
                    className={`font-mono text-xs tabular-nums ${
                      data.aiConfidence < RULE_CONSTANTS.minConfidence
                        ? 'border-destructive text-destructive'
                        : 'text-muted-foreground'
                    }`}
                  >
                    min confidence {data.aiConfidence.toFixed(2)}
                  </Badge>
                )}
              </div>
              <p className="text-sm font-medium leading-snug text-foreground">{rec.summary}</p>
              {rec.exemptionEnd && (
                <p className="font-mono text-xs text-muted-foreground">
                  Recommended exemption window: {rec.exemptionStart} → {rec.exemptionEnd}
                </p>
              )}
            </div>

            {attentionCount > 0 && (
              <div className="text-xs font-medium text-muted-foreground">
                {attentionCount} check{attentionCount === 1 ? '' : 's'} flagged for caseworker attention (click a check to inspect document evidence):
              </div>
            )}

            <ul className="space-y-1.5">
              {orderedChecks.map((c) => (
                <CheckRow key={c.id} check={c} selected={selection?.label === c.label} onSelect={onSelect} />
              ))}
            </ul>

            <p className="text-[11px] text-muted-foreground">
              The workbench recommends; you decide. Every determination is recorded in Lakebase alongside the AI recommendation and confidence.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function CheckRow({ check, selected, onSelect }: { check: Check; selected: boolean; onSelect: (s: Selection) => void }) {
  const target: Selection =
    check.documentId && check.fields?.length ? { documentId: check.documentId, fields: check.fields, label: check.label } : null;
  const clickable = target !== null;
  const isAttention = check.status !== 'pass';

  return (
    <li
      className={`flex items-start gap-2.5 rounded-md border px-2.5 py-2 transition-colors ${
        clickable ? 'cursor-pointer hover:border-primary/50 hover:bg-muted/60' : ''
      } ${selected ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : isAttention ? 'border-warning/50 bg-warning/5' : 'bg-card'}`}
      onClick={() => target && onSelect(target)}
    >
      <div className="mt-0.5">
        <CheckIcon status={check.status} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-foreground">{check.label}</span>
          {clickable && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-primary">
              <Crosshair className="h-3 w-3" aria-hidden="true" />
              Citation
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground leading-relaxed">{check.detail}</div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- decision

function DecisionCard({
  data,
  canWork,
  busy,
  onClaim,
  onDecide,
}: {
  data: CaseDetail;
  canWork: boolean;
  busy: boolean;
  onClaim: () => void;
  onDecide: (b: DecisionInput) => void;
}) {
  const suggested = data.recommendation?.outcome;
  const initial: DecisionChoice =
    suggested === 'approve' || suggested === 'deny' || suggested === 'request_info' ? suggested : 'request_info';
  const [decision, setDecision] = useState<DecisionChoice>(initial);
  const [reason, setReason] = useState(REASON_CODES[initial][0]?.code ?? '');
  const [notes, setNotes] = useState('');
  const [exemptionStart, setExemptionStart] = useState('');
  const [exemptionEnd, setExemptionEnd] = useState('');
  const needsPeriod = decision === 'approve' &&
    (!data.recommendation?.exemptionStart || !data.recommendation?.exemptionEnd);
  const validPeriod = Boolean(exemptionStart && exemptionEnd && exemptionStart <= exemptionEnd);

  if (data.status === 'decided') return null;
  const needsClaim = !data.mine;

  const handleDecisionChange = (d: DecisionChoice) => {
    setDecision(d);
    setReason(REASON_CODES[d][0]?.code ?? '');
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Record determination</CardTitle>
        <CardDescription>
          Select an outcome and statutory reason code to record in Lakebase.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3.5 text-sm">
        {needsClaim && !data.assignedTo && (
          <Alert>
            <UserCheck className="h-4 w-4" />
            <AlertTitle>Claim this case to analyze documents and record a decision</AlertTitle>
            <AlertDescription className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs">Claiming assigns the case to you in Lakebase so another caseworker doesn’t duplicate work.</span>
              <Button size="sm" onClick={onClaim} disabled={busy} className="shrink-0">
                {busy ? 'Claiming…' : 'Claim case'}
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-1.5">
          <Label>Decision outcome</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={decision}
            onValueChange={(v) => {
              if (isDecisionChoice(v)) handleDecisionChange(v);
            }}
            disabled={!canWork || needsClaim}
            className="grid w-full grid-cols-3 gap-1.5"
          >
            <ToggleGroupItem
              value="approve"
              className="gap-1.5 data-[state=on]:border-success data-[state=on]:bg-success/15 data-[state=on]:text-foreground"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              Approve
            </ToggleGroupItem>
            <ToggleGroupItem
              value="request_info"
              className="gap-1.5 data-[state=on]:border-warning data-[state=on]:bg-warning/20 data-[state=on]:text-foreground"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
              Request info
            </ToggleGroupItem>
            <ToggleGroupItem
              value="deny"
              className="gap-1.5 data-[state=on]:border-destructive data-[state=on]:bg-destructive/15 data-[state=on]:text-destructive"
            >
              <XCircle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
              Deny
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reason-select">Reason code</Label>
          <Select
            value={reason}
            onValueChange={setReason}
            disabled={!canWork || needsClaim}
          >
            <SelectTrigger id="reason-select" className="w-full">
              <SelectValue placeholder="Select a reason code" />
            </SelectTrigger>
            <SelectContent>
              {REASON_CODES[decision].map((r) => (
                <SelectItem key={r.code} value={r.code}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="notes">Caseworker notes</Label>
            {decision === 'deny' && (
              <span className="text-xs font-medium text-destructive">Required for denial (min 5 chars)</span>
            )}
          </div>
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              decision === 'deny'
                ? 'Explain the specific statutory criteria not met…'
                : 'Optional context or verification notes for the audit log…'
            }
            rows={3}
            disabled={!canWork || needsClaim}
          />
        </div>

        {needsPeriod && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exemption-start">Exemption start date</Label>
              <input
                id="exemption-start"
                type="date"
                className="block w-full rounded-md border bg-background px-3 py-2"
                value={exemptionStart}
                max={exemptionEnd || undefined}
                onChange={(e) => setExemptionStart(e.target.value)}
                disabled={!canWork || needsClaim}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exemption-end">Exemption end date</Label>
              <input
                id="exemption-end"
                type="date"
                className="block w-full rounded-md border bg-background px-3 py-2"
                value={exemptionEnd}
                min={exemptionStart || undefined}
                onChange={(e) => setExemptionEnd(e.target.value)}
                disabled={!canWork || needsClaim}
                required
              />
            </div>
            {exemptionStart && exemptionEnd && !validPeriod && (
              <p className="text-xs text-destructive sm:col-span-2">The end date must be on or after the start date.</p>
            )}
          </div>
        )}

        {suggested && suggested !== decision && suggested !== 'manual_review' && (
          <Alert className="border-warning bg-warning/15">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">Override of AI recommendation</AlertTitle>
            <AlertDescription className="text-xs">
              This differs from the recommended outcome (<strong>{suggested.replace(/_/g, ' ')}</strong>) and will be logged as a caseworker override.
            </AlertDescription>
          </Alert>
        )}

        <Button
          className="w-full"
          disabled={!canWork || needsClaim || busy || data.analysisStatus === 'running' || (needsPeriod && !validPeriod) || (decision === 'deny' && notes.trim().length < 5)}
          onClick={() => onDecide({
            decision,
            reasonCode: reason,
            notes: notes.trim() || undefined,
            ...(needsPeriod ? { exemptionStart, exemptionEnd } : {}),
          })}
        >
          {busy ? 'Recording decision…' : `Record ${decision === 'approve' ? 'approval' : decision === 'deny' ? 'denial' : 'info request'}`}
        </Button>
      </CardContent>
    </Card>
  );
}

function HistoryCard({ data }: { data: CaseDetail }) {
  if (!data.decisions.length && !data.audit.length) return null;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span>Case history & audit log</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {data.decisions.map((d) => (
          <div key={d.decisionId} className="space-y-1.5 rounded-md border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <DecisionBadge decision={d.decision} />
                <span className="font-mono text-xs font-medium">{d.reasonCode}</span>
              </div>
              {d.overrodeAi && (
                <Badge variant="outline" className="border-warning bg-warning/15 text-[11px] font-normal text-foreground">
                  overrode AI “{d.aiRecommendation}”
                </Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              {d.decidedBy} · {d.decidedAt.slice(0, 16).replace('T', ' ')} UTC
              {d.exemptionEnd && ` · exempt ${d.exemptionStart} → ${d.exemptionEnd}`}
            </div>
            {d.notes && <p className="rounded bg-background p-2 text-xs text-foreground border">{d.notes}</p>}
          </div>
        ))}

        {data.audit.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-xs font-medium text-muted-foreground">Activity timeline</div>
            <ul className="space-y-1 border-l-2 border-border pl-3 text-xs text-muted-foreground">
              {data.audit.map((a) => (
                <li key={`${a.at}-${a.action}-${a.actor}`} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <strong className="font-medium text-foreground">{a.action.replace(/_/g, ' ')}</strong> by {a.actor}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">{a.at.slice(0, 16).replace('T', ' ')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
