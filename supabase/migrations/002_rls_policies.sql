-- ============================================================
-- Migration: 002_rls_policies
-- Row Level Security — organization-scoped access
-- ============================================================

-- Helper: extract org_id from JWT claims
-- JWT must include { "org_id": "<uuid>" } in the app_metadata or custom claims
create or replace function auth.org_id() returns uuid as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'org_id')::uuid,
    (auth.jwt() ->> 'org_id')::uuid
  );
$$ language sql stable;

-- ============================================================
-- properties
-- ============================================================
alter table properties enable row level security;

create policy "org members can read their properties"
  on properties for select
  using (organization_id = auth.org_id());

create policy "org members can insert properties"
  on properties for insert
  with check (organization_id = auth.org_id());

create policy "org members can update their properties"
  on properties for update
  using (organization_id = auth.org_id());

-- ============================================================
-- property_sources
-- ============================================================
alter table property_sources enable row level security;

create policy "org members can read property sources"
  on property_sources for select
  using (organization_id = auth.org_id());

create policy "org members can insert property sources"
  on property_sources for insert
  with check (organization_id = auth.org_id());

-- ============================================================
-- normalized_property_snapshots
-- ============================================================
alter table normalized_property_snapshots enable row level security;

create policy "org members can read snapshots"
  on normalized_property_snapshots for select
  using (organization_id = auth.org_id());

-- Snapshots are written by service role (Edge Functions) only
-- No insert/update policy for anon/authenticated roles

-- ============================================================
-- data_conflicts
-- ============================================================
alter table data_conflicts enable row level security;

create policy "org members can read conflicts"
  on data_conflicts for select
  using (organization_id = auth.org_id());

-- Conflicts are written by service role only

-- ============================================================
-- ingestion_jobs
-- ============================================================
alter table ingestion_jobs enable row level security;

create policy "org members can read ingestion jobs"
  on ingestion_jobs for select
  using (organization_id = auth.org_id());

create policy "org members can create ingestion jobs"
  on ingestion_jobs for insert
  with check (organization_id = auth.org_id());

-- Only admins can cancel jobs (update status)
create policy "org admins can update ingestion jobs"
  on ingestion_jobs for update
  using (
    organization_id = auth.org_id()
    and exists (
      select 1 from org_members
      where user_id = auth.uid()
        and organization_id = auth.org_id()
        and role = 'admin'
    )
  );

-- ============================================================
-- cache_entries
-- ============================================================
alter table cache_entries enable row level security;

create policy "org members can read cache"
  on cache_entries for select
  using (organization_id = auth.org_id());

-- Cache writes are service role only

-- ============================================================
-- audit_logs (read-only for all roles)
-- ============================================================
alter table audit_logs enable row level security;

create policy "org members can read audit logs"
  on audit_logs for select
  using (organization_id = auth.org_id());

-- No insert/update/delete policies: audit_logs written exclusively
-- by service role to prevent tampering
