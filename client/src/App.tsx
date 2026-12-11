import { createBrowserRouter, RouterProvider, Link, Outlet, useMatch, useOutletContext } from 'react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Separator,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@databricks/appkit-ui/react';
import { Database, GitBranch, Scale, Server, User } from 'lucide-react';
import type { HealthInfo } from '../../shared/api';
import { STATUTE } from '../../shared/domain/catalog';
import { api, useApi } from './lib/api';
import { QueuePage } from './pages/QueuePage';
import { CasePage } from './pages/CasePage';

function useHealth() {
  // Poll while the database isn't ready (e.g. waiting for the Lakebase role grant in Lab 1).
  return useApi(() => api.health(), 'health', (h) => !h.database.ok);
}

function BranchBadge({ health }: { health: HealthInfo | null }) {
  const branch = health?.database.branch;
  if (!branch) return null;
  const prod = branch === 'production';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={prod ? 'secondary' : 'default'} className="gap-1.5 cursor-default">
          <GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Lakebase: {branch}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="max-w-xs space-y-1 text-xs">
        <p className="font-medium">
          {prod ? 'Shared production database branch' : `Isolated development branch (${branch})`}
        </p>
        {health?.database.endpoint && <p className="font-mono opacity-80">{health.database.endpoint}</p>}
        {health?.volume && <p className="font-mono opacity-80">Volume: {health.volume}</p>}
      </TooltipContent>
    </Tooltip>
  );
}

function WarehouseBadge({ health }: { health: HealthInfo | null }) {
  if (!health) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className={`hidden sm:inline-flex gap-1.5 cursor-default ${
            health.warehouseConfigured ? 'text-muted-foreground' : 'border-warning bg-warning/15 text-foreground'
          }`}
        >
          <Server className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{health.warehouseConfigured ? 'SQL AI ready' : 'No warehouse'}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="max-w-xs text-xs">
        {health.warehouseConfigured
          ? 'Connected to Databricks SQL Warehouse for ai_parse_document and ai_extract.'
          : 'DATABRICKS_WAREHOUSE_ID is not configured; document analysis is unavailable.'}
      </TooltipContent>
    </Tooltip>
  );
}

function DatabaseBanner({ health }: { health: HealthInfo | null }) {
  if (!health || health.database.ok) return null;
  return (
    <Alert variant="destructive" className="mb-4">
      <Database className="h-4 w-4" />
      <AlertTitle>The app can’t use its Lakebase database yet</AlertTitle>
      <AlertDescription>
        <p className="mb-2">{health.database.hint ?? 'Database setup has not finished. This page retries every 30 seconds.'}</p>
        {health.database.error && <p className="rounded bg-destructive/10 p-2 font-mono text-xs">{health.database.error}</p>}
      </AlertDescription>
    </Alert>
  );
}

function HeaderBreadcrumb() {
  const caseMatch = useMatch('/cases/:caseId');
  const caseId = caseMatch?.params.caseId;
  if (!caseId) return null;
  return (
    <>
      <Separator orientation="vertical" className="hidden h-4 md:block" />
      <Breadcrumb className="hidden md:block">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">Exemption Queue</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="font-mono text-xs font-medium">{caseId}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </>
  );
}

function Layout() {
  const { data: health } = useHealth();
  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:px-6">
          <Link to="/" className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>Riverton Caseworker Workbench</span>
          </Link>
          <HeaderBreadcrumb />
          <span className="hidden text-xs text-muted-foreground lg:inline">
            Community engagement exemptions · {STATUTE.act}
          </span>
          <div className="ml-auto flex items-center gap-2.5">
            <WarehouseBadge health={health} />
            <BranchBadge health={health} />
            {health?.user && (
              <Badge variant="outline" className="gap-1.5 font-normal text-muted-foreground">
                <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[180px] truncate">{health.user}</span>
              </Badge>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-6">
          <DatabaseBanner health={health} />
          <Outlet context={health} />
        </main>
        <footer className="border-t bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground md:px-6">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
            <span>Synthetic training data. {STATUTE.disclaimer}</span>
            <span className="font-mono text-[11px] opacity-80">{STATUTE.amends}</span>
          </div>
        </footer>
      </div>
    </TooltipProvider>
  );
}

function QueueRoute() {
  const health = useOutletContext<HealthInfo | null>();
  return <QueuePage health={health} />;
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <QueueRoute /> },
      { path: '/cases/:caseId', element: <CasePage /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
