import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@databricks/appkit-ui/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  Inbox,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type { CaseSummary, HealthInfo } from '../../../shared/api';
import { CATEGORY_INFO, EXEMPTION_CATEGORIES, type ExemptionCategory } from '../../../shared/domain/catalog';
import { responseDueDate } from '../../../shared/domain/rules';
import { api, useApi } from '../lib/api';
import { AnalysisBadge, DecisionBadge, StatusBadge } from '../components/badges';

type Filter = 'open' | 'mine' | 'decided' | 'training' | 'all';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'mine', label: 'My cases' },
  { key: 'decided', label: 'Decided' },
  { key: 'training', label: 'Training' },
  { key: 'all', label: 'All' },
];

function applyTabFilter(rows: CaseSummary[], f: Filter) {
  switch (f) {
    case 'open':
      return rows.filter((r) => r.status !== 'decided');
    case 'mine':
      return rows.filter((r) => r.mine);
    case 'decided':
      return rows.filter((r) => r.status === 'decided');
    case 'training':
      return rows.filter((r) => r.caseSet === 'training');
    default:
      return rows;
  }
}

function isFilter(v: string): v is Filter {
  return FILTERS.some((f) => f.key === v);
}

export function QueuePage({ health }: { health: HealthInfo | null }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('open');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const { data, error, loading, reload } = useApi(() => api.cases(), 'cases');
  const [loadingTraining, setLoadingTraining] = useState(false);
  const [confirmProdOpen, setConfirmProdOpen] = useState(false);
  const [trainingMsg, setTrainingMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const onBranch = Boolean(health?.database.branch && health.database.branch !== 'production');
  const branchName = health?.database.branch ?? 'default';

  const executeLoadTraining = async () => {
    setConfirmProdOpen(false);
    setLoadingTraining(true);
    try {
      const r = await api.loadTraining();
      setTrainingMsg({
        text: `Loaded ${r.inserted} new training case(s) (${r.total} total) into Lakebase branch "${branchName}".`,
      });
      await reload();
      setFilter('training');
    } catch (e) {
      setTrainingMsg({
        text: e instanceof Error ? e.message : String(e),
        isError: true,
      });
    }
    setLoadingTraining(false);
  };

  const handleLoadTrainingClick = () => {
    if (!onBranch) {
      setConfirmProdOpen(true);
      return;
    }
    void executeLoadTraining();
  };

  const allCases = data ?? [];
  const openCases = allCases.filter((r) => r.status !== 'decided');
  const unassignedOpen = openCases.filter((r) => !r.assignedTo).length;
  const myOpen = openCases.filter((r) => r.mine).length;
  const myTotal = allCases.filter((r) => r.mine).length;
  const aiReadyOpen = openCases.filter((r) => r.analysisStatus === 'complete').length;
  const decidedCases = allCases.filter((r) => r.status === 'decided');
  const approvedCount = decidedCases.filter((r) => r.lastDecision === 'approve').length;
  const deniedCount = decidedCases.filter((r) => r.lastDecision === 'deny').length;
  const stats = {
    total: allCases.length,
    openCount: openCases.length,
    unassignedOpen,
    myOpen,
    myTotal,
    aiReadyOpen,
    aiReadyPct: openCases.length > 0 ? Math.round((aiReadyOpen / openCases.length) * 100) : 0,
    decidedCount: decidedCases.length,
    approvedCount,
    deniedCount,
  };

  const tabRows = applyTabFilter(allCases, filter);
  const query = search.trim().toLowerCase();
  const rows = tabRows.filter((r) => {
    if (categoryFilter !== 'all' && r.requestedCategory !== categoryFilter) return false;
    if (!query) return true;
    const catLabel = CATEGORY_INFO[r.requestedCategory]?.label.toLowerCase() ?? '';
    return (
      r.caseId.toLowerCase().includes(query) ||
      r.applicantName.toLowerCase().includes(query) ||
      r.county.toLowerCase().includes(query) ||
      catLabel.includes(query) ||
      (r.assignedTo?.toLowerCase().includes(query) ?? false)
    );
  });

  const hasSecondaryFilters = search.trim().length > 0 || categoryFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* Stratified KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiSummaryCard
          loading={loading && !data}
          title="Open exemption queue"
          value={String(stats.openCount)}
          unit="cases pending decision"
          detail={`${stats.unassignedOpen} unassigned · ${stats.openCount - stats.unassignedOpen} in review`}
          provenance={`Lakebase · ${branchName}`}
          icon={<Inbox className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
          active={filter === 'open'}
          onClick={() => setFilter('open')}
        />
        <KpiSummaryCard
          loading={loading && !data}
          title="Assigned to you"
          value={String(stats.myOpen)}
          unit="active in your queue"
          detail={`${stats.myTotal} total claimed by you`}
          provenance={health?.user ? `Caseworker · ${health.user}` : 'Current session'}
          icon={<UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />}
          active={filter === 'mine'}
          onClick={() => setFilter('mine')}
        />
        <KpiSummaryCard
          loading={loading && !data}
          title="AI document analysis"
          value={`${stats.aiReadyOpen} / ${stats.openCount}`}
          unit={`open cases analyzed (${stats.aiReadyPct}%)`}
          detail="Parsed & extracted with citations"
          provenance={health?.warehouseConfigured ? 'SQL Warehouse · ai_extract' : 'Warehouse unconfigured'}
          icon={<Sparkles className="h-4 w-4 text-success" aria-hidden="true" />}
        />
        <KpiSummaryCard
          loading={loading && !data}
          title="Decided cases"
          value={String(stats.decidedCount)}
          unit={`of ${stats.total} total cases`}
          detail={`${stats.approvedCount} approved · ${stats.deniedCount} denied`}
          provenance={`Audit log · ${branchName}`}
          icon={<CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />}
          active={filter === 'decided'}
          onClick={() => setFilter('decided')}
        />
      </div>

      {/* Main Queue Card */}
      <Card>
        <CardHeader className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-lg">Exemption request queue</CardTitle>
            <CardDescription>
              Requests for exemption from the H.R. 1 community engagement requirement (80 hours/month), effective January 2027.
              Select a case to inspect AI-extracted document citations and record an auditable determination.
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              variant={onBranch ? 'default' : 'outline'}
              onClick={handleLoadTrainingClick}
              disabled={loadingTraining}
            >
              <PlusCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {loadingTraining ? 'Loading…' : 'Load training cases'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {trainingMsg && (
            <Alert variant={trainingMsg.isError ? 'destructive' : 'default'}>
              <AlertTitle className="flex items-center justify-between">
                <span>{trainingMsg.isError ? 'Could not load training cases' : 'Training cases loaded'}</span>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setTrainingMsg(null)}>
                  Dismiss
                </Button>
              </AlertTitle>
              <AlertDescription>{trainingMsg.text}</AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load exemption cases</AlertTitle>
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
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs
              value={filter}
              onValueChange={(v) => {
                if (isFilter(v)) setFilter(v);
              }}
            >
              <TabsList className="flex-wrap h-auto">
                {FILTERS.map((f) => {
                  const count = applyTabFilter(allCases, f.key).length;
                  return (
                    <TabsTrigger key={f.key} value={f.key} className="gap-1.5">
                      <span>{f.label}</span>
                      <Badge variant={filter === f.key ? 'secondary' : 'outline'} className="h-5 px-1.5 text-[11px] tabular-nums">
                        {count}
                      </Badge>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-initial">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search case, applicant, county…"
                  className="h-9 pl-8 pr-8 text-sm"
                  aria-label="Search cases by ID, applicant name, or county"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger size="sm" className="h-9 w-[220px] text-sm" aria-label="Filter by exemption category">
                  <SelectValue placeholder="All exemption categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All exemption categories</SelectItem>
                  {EXEMPTION_CATEGORIES.map((cat: ExemptionCategory) => (
                    <SelectItem key={cat} value={cat}>
                      {CATEGORY_INFO[cat].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasSecondaryFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                  }}
                >
                  Reset filters
                </Button>
              )}
            </div>
          </div>

          {/* Data States: Loading Skeleton, Empty State, or Table */}
          {loading && !data ? (
            <div className="space-y-2 pt-2" aria-busy="true" aria-label="Loading case queue">
              {['s1', 's2', 's3', 's4', 's5'].map((rowKey) => (
                <div key={rowKey} className="flex items-center gap-4 rounded-md border p-3">
                  <Skeleton className="h-4 w-24" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-4 w-48 hidden md:block" />
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-5 w-20" />
                </div>
              ))}
            </div>
          ) : rows.length === 0 ? (
            <Empty className="my-6 border border-dashed py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderOpen className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>No cases match this view</EmptyTitle>
                <EmptyDescription>
                  {hasSecondaryFilters
                    ? 'No exemption cases matched your current search or category filter.'
                    : filter === 'training'
                      ? 'No training cases have been loaded into this Lakebase branch yet.'
                      : filter === 'mine'
                        ? 'You have not claimed any cases yet. Open an unassigned case from the queue to claim it.'
                        : 'There are no cases in this queue filter right now.'}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <div className="flex flex-wrap justify-center gap-2">
                  {hasSecondaryFilters && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch('');
                        setCategoryFilter('all');
                      }}
                    >
                      Clear search & filters
                    </Button>
                  )}
                  {filter === 'training' && (
                    <Button size="sm" onClick={handleLoadTrainingClick} disabled={loadingTraining}>
                      <PlusCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Load training cases
                    </Button>
                  )}
                  {filter !== 'all' && (
                    <Button variant="ghost" size="sm" onClick={() => setFilter('all')}>
                      View all cases ({allCases.length})
                    </Button>
                  )}
                </div>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Case ID</TableHead>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Requested exemption</TableHead>
                  <TableHead>Submitted / Due</TableHead>
                  <TableHead>Documents & AI</TableHead>
                  <TableHead>Status & Outcome</TableHead>
                  <TableHead>Caseworker</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const cat = CATEGORY_INFO[r.requestedCategory];
                  const dueDate = responseDueDate(r.submittedAt.slice(0, 10));
                  return (
                    <TableRow
                      key={r.caseId}
                      className="group cursor-pointer"
                      onClick={(e) => {
                        if (e.target instanceof Element && e.target.closest('a, button, input, select, textarea, [role="button"]')) {
                          return;
                        }
                        void navigate(`/cases/${r.caseId}`);
                      }}
                    >
                      <TableCell className="font-mono text-xs font-medium">
                        <div className="flex items-center gap-1.5">
                          <Link className="text-primary underline-offset-2 hover:underline" to={`/cases/${r.caseId}`}>
                            {r.caseId}
                          </Link>
                          {r.caseSet === 'training' && (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground">
                              training
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">{r.applicantName}</div>
                        <div className="text-xs text-muted-foreground">{r.county} County</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{cat?.label ?? r.requestedCategory}</div>
                        {cat?.citation && <div className="font-mono text-[11px] text-muted-foreground">{cat.citation}</div>}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        <div className="text-sm">{r.submittedAt.slice(0, 10)}</div>
                        <div className="text-xs text-muted-foreground">
                          Eff. {r.effectiveMonth} · Due {dueDate}
                        </div>
                      </TableCell>
                      <TableCell>
                        <AnalysisBadge status={r.analysisStatus} docCount={r.documentCount} />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={r.status} />
                          <DecisionBadge decision={r.lastDecision} />
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.mine ? (
                          <Badge variant="secondary" className="font-medium">
                            You
                          </Badge>
                        ) : r.assignedTo ? (
                          <span className="text-muted-foreground">{r.assignedTo}</span>
                        ) : (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
                          <Link to={`/cases/${r.caseId}`}>
                            Review
                            <ArrowRight className="ml-1 h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* AlertDialog replacing native window.confirm when on production branch */}
      <AlertDialog open={confirmProdOpen} onOpenChange={setConfirmProdOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Load training cases into production?</AlertDialogTitle>
            <AlertDialogDescription>
              You are currently connected to the shared <strong>production</strong> Lakebase branch. Loading training cases here
              will insert them for all caseworkers sharing this branch. In Lab 4, create an isolated Lakebase branch first so
              your training cases stay separate.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void executeLoadTraining()}>
              Load into production anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function KpiSummaryCard({
  loading,
  title,
  value,
  unit,
  detail,
  provenance,
  icon,
  active,
  onClick,
}: {
  loading: boolean;
  title: string;
  value: string;
  unit: string;
  detail: string;
  provenance: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Card
      onClick={onClick}
      className={`transition-colors ${onClick ? 'cursor-pointer hover:border-primary/50' : ''} ${
        active ? 'border-primary ring-1 ring-primary/20' : ''
      }`}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription className="text-xs font-medium text-muted-foreground">{title}</CardDescription>
        {icon}
      </CardHeader>
      <CardContent className="space-y-1">
        {loading ? (
          <>
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3.5 w-36" />
          </>
        ) : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-foreground">{value}</span>
              <span className="text-xs text-muted-foreground">{unit}</span>
            </div>
            <p className="text-xs text-muted-foreground">{detail}</p>
            <p className="pt-1 font-mono text-[10px] text-muted-foreground/80">{provenance}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
