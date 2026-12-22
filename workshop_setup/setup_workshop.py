#!/usr/bin/env python3
"""Instructor setup / reset / teardown for the H.R. 1 Caseworker Workshop.

Drives the Databricks CLI (>= v0.294), so the only prerequisites are the CLI, an authenticated
profile, Python 3.10+, and Node.js 22.23+ with npm (to deploy the instructor app).

  python3 workshop_setup/setup_workshop.py setup    --profile DEFAULT [--warehouse-id <id>]  # default: smallest serverless warehouse
  python3 workshop_setup/setup_workshop.py status   --profile DEFAULT
  python3 workshop_setup/setup_workshop.py reset    --profile DEFAULT   # before each delivery
  python3 workshop_setup/setup_workshop.py reseed   --profile DEFAULT   # after regenerating seed data
  python3 workshop_setup/setup_workshop.py teardown --profile DEFAULT   # after the workshop

Commands that run SQL (setup, teardown) use --warehouse-id, or else the smallest existing serverless
warehouse. setup grants the students group (default: all workspace users) CAN_MANAGE on it.

Every step is idempotent: re-running `setup` skips anything that already exists.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIEWS_SQL = ROOT / 'lab-materials' / 'lab-2' / 'current_state_views.sql'
DASHBOARD_JSON = ROOT / 'lab-materials' / 'lab-3' / 'exemptions_dashboard.lvdash.json'
SCHEMA_TABLES = ['applicants', 'cases', 'documents', 'document_analyses', 'decisions', 'audit_log']


class Cfg:
    def __init__(self, a: argparse.Namespace):
        self.profile: str = a.profile
        self.project: str = a.project
        self.catalog: str = a.catalog
        self.schema: str = a.schema
        self.volume: str = a.volume
        self.warehouse_id: str | None = a.warehouse_id
        self.app_name: str = a.app_name
        self.live_catalog: str = a.live_catalog
        self.cdf_id: str = 'caseworker_sync'
        self.students_group: str = a.students_group
        self.grants: bool = not a.skip_student_grants
        self.dashboard_name = 'Community Engagement Exemptions'

    @property
    def branch(self) -> str:
        return f'projects/{self.project}/branches/production'

    @property
    def database(self) -> str:
        return f'{self.branch}/databases/databricks-postgres'

    @property
    def volume_full(self) -> str:
        return f'{self.catalog}.{self.schema}.{self.volume}'

    @property
    def volume_path(self) -> str:
        return f'/Volumes/{self.catalog}/{self.schema}/{self.volume}'


# ----------------------------------------------------------------------------- CLI helpers

def log(msg: str) -> None:
    print(f'==> {msg}', flush=True)


def cli(cfg: Cfg, *args: str, check: bool = True, json_out: bool = True, cwd: Path | None = None, timeout: int = 1800):
    flags = ['--profile', cfg.profile] + (['-o', 'json'] if json_out else [])
    args_l = list(args)
    # Global flags must come before a `--` passthrough separator (e.g. `databricks psql ... -- -c`).
    cmd = ['databricks', *(args_l[: args_l.index('--')] + flags + args_l[args_l.index('--'):] if '--' in args_l else args_l + flags)]
    p = subprocess.run(cmd, capture_output=True, text=True, cwd=cwd, timeout=timeout)
    if check and p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd[:6])} … failed:\n{p.stderr.strip() or p.stdout.strip()}")
    if not json_out:
        return p
    out = p.stdout.strip()
    if p.returncode != 0:
        return None
    try:
        return json.loads(out) if out else None
    except json.JSONDecodeError:
        return out


def exists(cfg: Cfg, *args: str) -> bool:
    p = subprocess.run(['databricks', *args, '--profile', cfg.profile, '-o', 'json'], capture_output=True, text=True)
    return p.returncode == 0


SIZE_RANK = {s: i for i, s in enumerate(
    ['2X-Small', 'X-Small', 'Small', 'Medium', 'Large', 'X-Large', '2X-Large', '3X-Large', '4X-Large'])}


def warehouse_rank(w: dict) -> tuple:
    """Smallest size first; among equal sizes prefer a running warehouse, then sort by name."""
    return SIZE_RANK.get(w.get('cluster_size'), len(SIZE_RANK)), w.get('state') != 'RUNNING', w.get('name', '')


def resolve_warehouse(cfg: Cfg) -> str | None:
    """Return --warehouse-id if given, else the smallest existing serverless SQL warehouse (None if there is none)."""
    if cfg.warehouse_id:
        return cfg.warehouse_id
    whs = cli(cfg, 'warehouses', 'list') or []
    whs = whs if isinstance(whs, list) else whs.get('warehouses', [])
    serverless = [w for w in whs if w.get('enable_serverless_compute')]
    if not serverless:
        return None
    w = min(serverless, key=warehouse_rank)
    cfg.warehouse_id = w['id']
    log(f"No --warehouse-id given; using serverless warehouse {w.get('name')} ({w['id']}, {w.get('cluster_size')}). "
        f"Pass --warehouse-id {w['id']} to pin it.")
    return cfg.warehouse_id


def run_sql(cfg: Cfg, sql: str, fetch: bool = False):
    if not resolve_warehouse(cfg):
        raise SystemExit('No serverless SQL warehouse found; create one or pass --warehouse-id')
    body = {'warehouse_id': cfg.warehouse_id, 'statement': sql, 'wait_timeout': '50s',
            'on_wait_timeout': 'CONTINUE', 'format': 'JSON_ARRAY', 'disposition': 'INLINE'}
    d = cli(cfg, 'api', 'post', '/api/2.0/sql/statements', '--json', json.dumps(body), json_out=False)
    resp = json.loads(d.stdout)
    while resp['status']['state'] in ('PENDING', 'RUNNING'):
        time.sleep(3)
        resp = json.loads(cli(cfg, 'api', 'get', f"/api/2.0/sql/statements/{resp['statement_id']}", json_out=False).stdout)
    if resp['status']['state'] != 'SUCCEEDED':
        raise RuntimeError(f"SQL failed: {resp['status'].get('error', {}).get('message')}\n{sql[:300]}")
    return resp.get('result', {}).get('data_array', []) if fetch else None


def psql(cfg: Cfg, sql: str, branch: str = 'production') -> str:
    p = cli(cfg, 'psql', '--project', cfg.project, '--branch', branch, '--', '-At', '-c', sql, json_out=False, check=False)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip())
    lines = [ln for ln in p.stdout.splitlines() if ln and not ln.startswith(('Project:', 'Branch:', 'Endpoint:', 'Connecting'))]
    return '\n'.join(lines)


def wait(desc: str, fn, timeout_s: int = 900, every: int = 10):
    start = time.time()
    while True:
        v = fn()
        if v:
            return v
        if time.time() - start > timeout_s:
            raise TimeoutError(f'Timed out waiting for {desc}')
        time.sleep(every)


# ----------------------------------------------------------------------------- setup steps

def ensure_project(cfg: Cfg):
    if exists(cfg, 'postgres', 'get-project', f'projects/{cfg.project}'):
        log(f'Lakebase project {cfg.project} exists')
    else:
        log(f'Creating Lakebase project {cfg.project} (Postgres 19, computes auto-suspend after 5 min idle)')
        cli(cfg, 'postgres', 'create-project', cfg.project, '--json', json.dumps({'spec': {
            'display_name': 'Exemptions',
            'pg_version': 19,
            # Project default: every compute (production + student branches) scales to zero after 5 idle minutes.
            'default_endpoint_settings': {'suspend_timeout_duration': '300s'},
        }}))
    if not cfg.grants:
        return
    log(f'Granting {cfg.students_group} CAN_MANAGE on the project (lab convenience: branches + roles)')
    cli(cfg, 'permissions', 'update', 'database-projects', cfg.project, '--json',
        json.dumps({'access_control_list': [{'group_name': cfg.students_group, 'permission_level': 'CAN_MANAGE'}]}))


def ensure_volume_and_packets(cfg: Cfg):
    if exists(cfg, 'volumes', 'read', cfg.volume_full):
        log(f'Volume {cfg.volume_full} exists')
    else:
        log(f'Creating volume {cfg.volume_full}')
        cli(cfg, 'volumes', 'create', cfg.catalog, cfg.schema, cfg.volume, 'MANAGED',
            '--comment', 'H.R.1 caseworker workshop: synthetic applicant exemption packets')
    log('Uploading packets/ to the volume')
    for d in ('packets', 'page_images'):
        cli(cfg, 'fs', 'mkdir', f'dbfs:{cfg.volume_path}/{d}', json_out=False)
    cli(cfg, 'fs', 'cp', '-r', str(ROOT / 'packets'), f'dbfs:{cfg.volume_path}/packets', '--overwrite', json_out=False)
    if not cfg.grants:
        return
    log(f'Granting {cfg.students_group} READ/WRITE/MANAGE on the volume (students attach it to their apps)')
    for priv in ('USE CATALOG', 'USE SCHEMA'):
        target = f'CATALOG {cfg.catalog}' if priv == 'USE CATALOG' else f'SCHEMA {cfg.catalog}.{cfg.schema}'
        run_sql(cfg, f'GRANT {priv} ON {target} TO `{cfg.students_group}`')
    run_sql(cfg, f'GRANT READ VOLUME, WRITE VOLUME, MANAGE ON VOLUME {cfg.volume_full} TO `{cfg.students_group}`')


def ensure_warehouse_access(cfg: Cfg):
    if not cfg.grants:
        log('Skipping student grants (--skip-student-grants)')
        return
    # Adding a warehouse as an app resource requires CAN_MANAGE on it (Databricks Apps resource prerequisites).
    log(f'Granting {cfg.students_group} CAN_MANAGE on warehouse {cfg.warehouse_id} (needed to attach it to an app)')
    cli(cfg, 'permissions', 'update', 'warehouses', cfg.warehouse_id, '--json',
        json.dumps({'access_control_list': [{'group_name': cfg.students_group, 'permission_level': 'CAN_MANAGE'}]}))


def deploy_instructor_app(cfg: Cfg):
    log(f'Deploying instructor app {cfg.app_name} (bundle: build, upload, start)')
    args = ['bundle', 'deploy', '--var', f'sql_warehouse_id={cfg.warehouse_id}', '--var', f'files_path={cfg.volume_full}',
            '--var', f'postgres_branch={cfg.branch}', '--var', f'postgres_database={cfg.database}']
    subprocess.run(['npm', 'install', '--no-audit', '--no-fund'], cwd=ROOT, check=True)
    subprocess.run(['npm', 'run', 'build'], cwd=ROOT, check=True)
    cli(cfg, *args, json_out=False, cwd=ROOT)
    cli(cfg, 'bundle', 'run', 'app', '--var', f'sql_warehouse_id={cfg.warehouse_id}', '--var', f'files_path={cfg.volume_full}',
        '--var', f'postgres_branch={cfg.branch}', '--var', f'postgres_database={cfg.database}', json_out=False, cwd=ROOT)


def grant_app_superuser(cfg: Cfg, app_name: str, branch: str = 'production'):
    app = cli(cfg, 'apps', 'get', app_name)
    sp = app['service_principal_client_id']
    role = f'projects/{cfg.project}/branches/{branch}/roles/dbrx-apps-{sp}'
    if not exists(cfg, 'postgres', 'get-role', role):
        # The platform creates the app's Postgres role when the database resource is attached.
        # If the project was recreated under the same name, re-apply the resources to trigger it.
        log(f'Re-applying {app_name} resources so the platform creates its Postgres role')
        body = {'update_mask': 'resources', 'app': {'resources': app['resources']}}
        cli(cfg, 'apps', 'create-update', app_name, '--json', json.dumps(body))
    wait(f'Postgres role for {app_name}', lambda: exists(cfg, 'postgres', 'get-role', role), 600)
    log(f'Granting databricks_superuser to {app_name} service principal on {branch}')
    cli(cfg, 'postgres', 'update-role', role, 'spec.membership_roles', '--json',
        json.dumps({'spec': {'membership_roles': ['DATABRICKS_SUPERUSER']}}))


def schema_ready(cfg: Cfg) -> bool:
    try:
        n = psql(cfg, "select count(*) from information_schema.tables where table_schema='caseworker'")
        return int(n.strip() or 0) >= len(SCHEMA_TABLES)
    except RuntimeError:
        return False


def ensure_lakehouse_sync(cfg: Cfg):
    name = f'{cfg.database}/cdf-configs/{cfg.cdf_id}'
    if exists(cfg, 'postgres', 'get-cdf-config', name):
        log('Lakehouse Sync config exists')
    else:
        log(f'Starting Lakehouse Sync caseworker -> {cfg.catalog}.{cfg.schema}')
        cli(cfg, 'postgres', 'create-cdf-config', cfg.database, cfg.catalog, cfg.schema, 'caseworker', '--cdf-config-id', cfg.cdf_id)

    def streaming():
        s = cli(cfg, 'postgres', 'list-cdf-statuses', name, check=False) or []
        s = s if isinstance(s, list) else s.get('cdf_statuses', [])
        return len(s) >= len(SCHEMA_TABLES) and all(x.get('state') == 'CDF_STATE_STREAMING' for x in s)

    wait('Lakehouse Sync tables to stream', streaming, 900, 15)
    log('All caseworker tables streaming to Delta')


def ensure_views(cfg: Cfg):
    log('Creating current-state views (lab-2/current_state_views.sql)')
    sql = re.sub(r'--[^\n]*', '', VIEWS_SQL.read_text())
    sql = sql.replace('main.default.', f'{cfg.catalog}.{cfg.schema}.')
    for stmt in [s.strip() for s in re.split(r';\s*\n', sql) if s.strip()]:
        run_sql(cfg, stmt)
    if cfg.grants:
        run_sql(cfg, f'GRANT SELECT ON SCHEMA {cfg.catalog}.{cfg.schema} TO `{cfg.students_group}`')


def ensure_live_catalog(cfg: Cfg):
    if exists(cfg, 'postgres', 'get-catalog', f'catalogs/{cfg.live_catalog}'):
        log(f'Registered catalog {cfg.live_catalog} exists')
    else:
        log(f'Registering Lakebase database in Unity Catalog as {cfg.live_catalog}')
        cli(cfg, 'postgres', 'create-catalog', cfg.live_catalog, '--json',
            json.dumps({'spec': {'postgres_database': 'databricks_postgres', 'branch': cfg.branch}}))
    if cfg.grants:
        run_sql(cfg, f'GRANT USE CATALOG, USE SCHEMA, SELECT ON CATALOG {cfg.live_catalog} TO `{cfg.students_group}`')


def ensure_dashboard(cfg: Cfg):
    me = cli(cfg, 'current-user', 'me')['userName']
    folder = f'/Workspace/Users/{me}/hr1-caseworker-workshop'
    cli(cfg, 'workspace', 'mkdirs', folder, json_out=False)
    if exists(cfg, 'workspace', 'get-status', f'{folder}/{cfg.dashboard_name}.lvdash.json'):
        log('Instructor dashboard exists')
        return
    log('Creating and publishing the instructor dashboard')
    serialized = DASHBOARD_JSON.read_text().replace('main.default.', f'{cfg.catalog}.{cfg.schema}.')
    d = cli(cfg, 'lakeview', 'create', '--display-name', cfg.dashboard_name, '--warehouse-id', cfg.warehouse_id,
            '--dataset-catalog', cfg.catalog, '--dataset-schema', cfg.schema, '--serialized-dashboard', serialized,
            '--json', json.dumps({'parent_path': folder}))
    cli(cfg, 'lakeview', 'publish', d['dashboard_id'], '--warehouse-id', cfg.warehouse_id)


def setup(cfg: Cfg):
    if not resolve_warehouse(cfg):
        raise SystemExit('No serverless SQL warehouse found; create one or pass --warehouse-id')
    ensure_project(cfg)
    ensure_volume_and_packets(cfg)
    ensure_warehouse_access(cfg)
    deploy_instructor_app(cfg)
    grant_app_superuser(cfg, cfg.app_name)
    wait('caseworker schema (created by the instructor app on first start)', lambda: schema_ready(cfg), 900)
    ensure_lakehouse_sync(cfg)
    ensure_views(cfg)
    ensure_live_catalog(cfg)
    ensure_dashboard(cfg)
    status(cfg)
    log('Setup complete. Remaining manual step: create the Genie space (lab-3/lab-3-instructor-genie-setup.md).')


# ----------------------------------------------------------------------------- status / reset / teardown

def status(cfg: Cfg):
    app = cli(cfg, 'apps', 'get', cfg.app_name, check=False)
    log(f"Instructor app: {app and app.get('url')} ({app and app.get('app_status', {}).get('state')})")
    try:
        log('Cases on production:\n' + psql(cfg, "select case_set || ' / ' || status || ': ' || count(*) from caseworker.cases group by case_set, status order by 1"))
    except RuntimeError as e:
        log(f'Cannot read caseworker schema yet: {e}')
    branches = cli(cfg, 'postgres', 'list-branches', f'projects/{cfg.project}', check=False) or []
    log(f"Branches ({len(branches)}/10): {', '.join(b['name'].split('/')[-1] for b in branches)}")
    apps = cli(cfg, 'apps', 'list', check=False) or []
    hr1 = [a['name'] for a in apps if a.get('name', '').startswith('hr1-')]
    log(f"Workshop apps ({len(hr1)}): {', '.join(hr1)}")


def reset(cfg: Cfg):
    """Clear student activity on production and return all production cases to 'new'."""
    log('Resetting production: deleting analyses, live decisions and audit; reopening cases')
    psql(cfg, """
      BEGIN;
      DELETE FROM caseworker.document_analyses;
      DELETE FROM caseworker.decisions WHERE case_id IN (SELECT case_id FROM caseworker.cases WHERE case_set <> 'history');
      DELETE FROM caseworker.audit_log;
      DELETE FROM caseworker.documents WHERE case_id IN (SELECT case_id FROM caseworker.cases WHERE case_set = 'training');
      DELETE FROM caseworker.cases WHERE case_set = 'training';
      UPDATE caseworker.cases SET status = 'new', assigned_to = NULL, claimed_at = NULL, decided_at = NULL, updated_at = now()
       WHERE case_set = 'production';
      COMMIT;""")
    log('Deleting rendered page images')
    cli(cfg, 'fs', 'rm', '-r', f'dbfs:{cfg.volume_path}/page_images', json_out=False, check=False)
    cli(cfg, 'fs', 'mkdir', f'dbfs:{cfg.volume_path}/page_images', json_out=False)
    for b in cli(cfg, 'postgres', 'list-branches', f'projects/{cfg.project}', check=False) or []:
        if not b['name'].endswith('/production'):
            log(f"Deleting student branch {b['name']}")
            cli(cfg, 'postgres', 'delete-branch', b['name'], check=False)
    status(cfg)


def reseed(cfg: Cfg):
    """Replace ALL case data (incl. history) with the current server/seed files and re-upload packets."""
    log('Re-uploading packets/ to the volume')
    cli(cfg, 'fs', 'rm', '-r', f'dbfs:{cfg.volume_path}/packets', json_out=False, check=False)
    cli(cfg, 'fs', 'mkdir', f'dbfs:{cfg.volume_path}/packets', json_out=False)
    cli(cfg, 'fs', 'cp', '-r', str(ROOT / 'packets'), f'dbfs:{cfg.volume_path}/packets', '--overwrite', json_out=False)
    log('Deleting all case data on production')
    psql(cfg, """
      BEGIN;
      DELETE FROM caseworker.audit_log;
      DELETE FROM caseworker.decisions;
      DELETE FROM caseworker.document_analyses;
      DELETE FROM caseworker.documents;
      DELETE FROM caseworker.cases;
      DELETE FROM caseworker.applicants;
      COMMIT;""")
    cli(cfg, 'fs', 'rm', '-r', f'dbfs:{cfg.volume_path}/page_images', json_out=False, check=False)
    cli(cfg, 'fs', 'mkdir', f'dbfs:{cfg.volume_path}/page_images', json_out=False)
    log(f'Restarting {cfg.app_name} so its startup bootstrap reseeds the empty tables')
    cli(cfg, 'apps', 'stop', cfg.app_name, json_out=False)
    cli(cfg, 'apps', 'start', cfg.app_name, json_out=False)
    wait('reseeded cases', lambda: (psql(cfg, 'select count(*) from caseworker.cases').strip() or '0') != '0', 600)
    status(cfg)


def teardown(cfg: Cfg):
    if input(f'Delete ALL workshop resources (project {cfg.project}, apps hr1-*, volume, views, catalog; the SQL warehouse is kept)? type "yes": ') != 'yes':
        return
    for a in cli(cfg, 'apps', 'list', check=False) or []:
        if a.get('name', '').startswith('hr1-'):
            log(f"Deleting app {a['name']}")
            cli(cfg, 'apps', 'delete', a['name'], check=False)
    cli(cfg, 'postgres', 'delete-cdf-config', f'{cfg.database}/cdf-configs/{cfg.cdf_id}', check=False)
    cli(cfg, 'postgres', 'delete-catalog', f'catalogs/{cfg.live_catalog}', check=False)
    try:
        wh = resolve_warehouse(cfg)
    except RuntimeError as e:
        wh = None
        log(f'Could not list warehouses: {e}')
    if not wh:
        log('Skipping view/table cleanup (no serverless SQL warehouse)')
    else:
        for v in ['exemption_requests', 'exemption_document_analyses', 'exemption_decisions', 'exemption_applicants', 'exemption_cases']:
            run_sql(cfg, f'DROP VIEW IF EXISTS {cfg.catalog}.{cfg.schema}.{v}')
        for t in SCHEMA_TABLES:
            run_sql(cfg, f'DROP TABLE IF EXISTS {cfg.catalog}.{cfg.schema}.lb_{t}_history')
    cli(cfg, 'volumes', 'delete', cfg.volume_full, check=False)
    log(f'Deleting Lakebase project {cfg.project}')
    cli(cfg, 'postgres', 'delete-project', f'projects/{cfg.project}', check=False)
    # The SQL warehouse is shared infrastructure: teardown only uses it to drop views/tables, never deletes it.
    log('Teardown complete. The SQL warehouse is kept; dashboards and the Genie space are left for you to delete.')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('command', choices=['setup', 'status', 'reset', 'reseed', 'teardown'])
    p.add_argument('--profile', required=True)
    p.add_argument('--warehouse-id', help='SQL warehouse to use (default: smallest existing serverless warehouse)')
    p.add_argument('--project', default='exemptions')
    p.add_argument('--catalog', default='main')
    p.add_argument('--schema', default='default')
    p.add_argument('--volume', default='exemption_packets')
    p.add_argument('--app-name', default='hr1-caseworker')
    p.add_argument('--live-catalog', default='exemptions_live')
    p.add_argument('--students-group', default='users', help='workspace group containing the students')
    p.add_argument('--skip-student-grants', action='store_true',
                   help='do not grant the students group access to the project, warehouse, volume, views or catalog')
    cfg = Cfg(p.parse_args())
    {'setup': setup, 'status': status, 'reset': reset, 'reseed': reseed, 'teardown': teardown}[p.parse_args().command](cfg)


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, TimeoutError) as e:
        sys.exit(f'ERROR: {e}')
