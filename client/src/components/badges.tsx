import { Badge } from '@databricks/appkit-ui/react';
import { AlertTriangle, CheckCircle2, Clock, FileCheck2, HelpCircle, Loader2, Sparkles, XCircle } from 'lucide-react';
import type { AnalysisStatus, CaseStatus } from '../../../shared/api';
import type { CheckStatus, Outcome } from '../../../shared/domain/rules';
import { OUTCOME_LABELS } from '../../../shared/domain/rules';

const OUTCOME_CONFIG: Record<
  Outcome,
  { solidCls: string; outlineCls: string; decisionLabel: string; Icon: typeof CheckCircle2 }
> = {
  approve: {
    solidCls: 'bg-success text-success-foreground',
    outlineCls: 'border-success/50 bg-success/10 text-foreground',
    decisionLabel: 'Approved',
    Icon: CheckCircle2,
  },
  deny: {
    solidCls: 'bg-destructive text-destructive-foreground',
    outlineCls: 'border-destructive/50 bg-destructive/10 text-destructive',
    decisionLabel: 'Denied',
    Icon: XCircle,
  },
  request_info: {
    solidCls: 'bg-warning text-warning-foreground',
    outlineCls: 'border-warning bg-warning/15 text-foreground',
    decisionLabel: 'Info requested',
    Icon: FileCheck2,
  },
  manual_review: {
    solidCls: 'bg-secondary text-secondary-foreground border border-border',
    outlineCls: 'border-border bg-secondary text-secondary-foreground',
    decisionLabel: 'Manual review',
    Icon: HelpCircle,
  },
};

function isOutcome(v: string): v is Outcome {
  return Object.prototype.hasOwnProperty.call(OUTCOME_CONFIG, v);
}

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const { solidCls, Icon } = OUTCOME_CONFIG[outcome];
  return (
    <Badge className={`gap-1.5 ${solidCls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {OUTCOME_LABELS[outcome]}
    </Badge>
  );
}

export function DecisionBadge({ decision }: { decision: string | null }) {
  if (!decision) return null;
  if (!isOutcome(decision)) return <Badge variant="outline">{decision}</Badge>;
  const { outlineCls, decisionLabel, Icon } = OUTCOME_CONFIG[decision];
  return (
    <Badge variant="outline" className={`gap-1 font-normal ${outlineCls}`}>
      <Icon className={`h-3 w-3 shrink-0 ${decision === 'approve' ? 'text-success' : ''}`} aria-hidden="true" />
      {decisionLabel}
    </Badge>
  );
}

const STATUS_CONFIG: Record<CaseStatus, { label: string; variant: 'default' | 'secondary' | 'outline'; cls?: string }> = {
  new: { label: 'New', variant: 'default' },
  in_review: { label: 'In review', variant: 'outline', cls: 'border-primary/40 text-foreground' },
  info_requested: { label: 'Info requested', variant: 'outline', cls: 'border-warning bg-warning/15 text-foreground' },
  decided: { label: 'Decided', variant: 'secondary' },
};

export function StatusBadge({ status }: { status: CaseStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <Badge variant={cfg.variant} className={cfg.cls}>
      {cfg.label}
    </Badge>
  );
}

const ANALYSIS_CONFIG: Record<
  AnalysisStatus,
  { label: string; cls: string; Icon: typeof CheckCircle2; spin?: boolean }
> = {
  not_started: {
    label: 'Unanalyzed',
    cls: 'text-muted-foreground border-border bg-muted/40',
    Icon: Clock,
  },
  running: {
    label: 'Analyzing',
    cls: 'border-warning bg-warning/15 text-foreground',
    Icon: Loader2,
    spin: true,
  },
  partial: {
    label: 'Partial / check failed',
    cls: 'border-destructive/50 bg-destructive/10 text-destructive',
    Icon: AlertTriangle,
  },
  complete: {
    label: 'AI analyzed',
    cls: 'border-success/50 bg-success/10 text-foreground',
    Icon: Sparkles,
  },
};

export function AnalysisBadge({ status, docCount }: { status: AnalysisStatus; docCount?: number }) {
  const cfg = ANALYSIS_CONFIG[status];
  const { Icon } = cfg;
  return (
    <Badge variant="outline" className={`gap-1.5 font-normal ${cfg.cls}`} title={`Document analysis status: ${cfg.label}`}>
      <Icon className={`h-3 w-3 shrink-0 ${cfg.spin ? 'animate-spin' : ''} ${status === 'complete' ? 'text-success' : ''}`} aria-hidden="true" />
      <span>{docCount !== undefined ? `${docCount} doc${docCount === 1 ? '' : 's'} · ${cfg.label}` : cfg.label}</span>
    </Badge>
  );
}

const CHECK_ICON: Record<CheckStatus, { Icon: typeof CheckCircle2; cls: string; label: string }> = {
  pass: { Icon: CheckCircle2, cls: 'text-success', label: 'Pass' },
  fail: { Icon: XCircle, cls: 'text-destructive', label: 'Fail' },
  missing: { Icon: AlertTriangle, cls: 'text-warning', label: 'Missing' },
  review: { Icon: HelpCircle, cls: 'text-muted-foreground', label: 'Needs review' },
};

export function CheckIcon({ status }: { status: CheckStatus }) {
  const c = CHECK_ICON[status];
  const { Icon } = c;
  return (
    <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center ${c.cls}`} aria-label={c.label} title={c.label}>
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}
