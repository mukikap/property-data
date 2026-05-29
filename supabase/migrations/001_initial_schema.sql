-- ============================================================
-- Property Data Reliability Platform
-- Migration: 001_initial_schema
-- ============================================================

-- Extensions
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ============================================================
-- Organizations and Users
-- ============================================================

create table organizations (
  id            uuid primary key default uuid_generate_v4(),
  name          text not null,
  slug          text not null unique,
  created_at    timestamptz not null default now()
);

-- Extends Supabase auth.users with org membership
create table org_members (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  role            text not null check (role in ('admin', 'member')),
  joined_at       timestamptz not null default now(),
  unique (user_id, organization_id)
);

-- ============================================================
-- Properties
-- ============================================================

create table properties (
  id                  uuid primary key default uuid_generate_v4(),
  organization_id     uuid not null references organizations(id) on delete cascade,
  address             text not null,
  -- Resolved canonical values (confidence-weighted best value per field)
  beds                numeric,
  baths               numeric,
  sqft                integer,
  estimated_value     integer,
  rent_estimate       integer,
  last_sale_date      date,
  year_built          integer,
  property_type       text,
  -- Metadata
  data_completeness   numeric check (data_completeness between 0 and 1),
  last_ingested_at    timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index idx_properties_org on properties(organization_id);
create index idx_properties_address on properties(address);

-- ============================================================
-- Property Sources
-- One row per provider per ingestion pass
-- ============================================================

create table property_sources (
  id              uuid primary key default uuid_generate_v4(),
  property_id     uuid not null references properties(id) on delete cascade,
  organization_id uuid not null references organizations(id),
  provider        text not null check (provider in ('rentcast', 'attom', 'mls', 'user_edit')),
  confidence      numeric not null check (confidence between 0 and 1),
  raw_data        jsonb,
  -- Normalized fields captured at ingest time
  beds            numeric,
  baths           numeric,
  sqft            integer,
  estimated_value integer,
  rent_estimate   integer,
  last_sale_date  date,
  year_built      integer,
  property_type   text,
  fetched_at      timestamptz not null default now()
);

create index idx_property_sources_property on property_sources(property_id);

-- ============================================================
-- Normalized Property Snapshots
-- Point-in-time resolved views (one per ingestion cycle)
-- ============================================================

create table normalized_property_snapshots (
  id                  uuid primary key default uuid_generate_v4(),
  property_id         uuid not null references properties(id) on delete cascade,
  organization_id     uuid not null references organizations(id),
  -- Confidence-weighted resolved values
  beds                numeric,
  baths               numeric,
  sqft                integer,
  estimated_value     integer,
  rent_estimate       integer,
  rent_estimate_verified_at timestamptz,
  last_sale_date      date,
  year_built          integer,
  property_type       text,
  providers_used      text[] not null,
  conflict_count      integer not null default 0,
  resolved_at         timestamptz not null default now()
);

create index idx_snapshots_property on normalized_property_snapshots(property_id);
create index idx_snapshots_resolved_at on normalized_property_snapshots(property_id, resolved_at desc);

-- ============================================================
-- Data Conflicts
-- ============================================================

create table data_conflicts (
  id                uuid primary key default uuid_generate_v4(),
  property_id       uuid not null references properties(id) on delete cascade,
  organization_id   uuid not null references organizations(id),
  field_name        text not null,
  provider_a        text not null,
  value_a           text not null,
  provider_b        text not null,
  value_b           text not null,
  resolved_value    text not null,
  resolution_source text not null,
  detected_at       timestamptz not null default now()
);

create index idx_conflicts_property on data_conflicts(property_id);

-- ============================================================
-- Ingestion Jobs
-- ============================================================

create table ingestion_jobs (
  id                    uuid primary key default uuid_generate_v4(),
  property_id           uuid references properties(id) on delete set null,
  organization_id       uuid not null references organizations(id),
  property_address      text not null,
  providers_requested   text[] not null,
  providers_completed   text[] not null default '{}',
  status                text not null check (status in ('pending', 'running', 'complete', 'failed', 'rate_limited')),
  error_message         text,
  started_at            timestamptz,
  completed_at          timestamptz,
  created_at            timestamptz not null default now()
);

-- Prevent duplicate in-flight jobs for the same property
create unique index idx_ingestion_jobs_active
  on ingestion_jobs(property_id, status)
  where status in ('pending', 'running');

create index idx_ingestion_jobs_org on ingestion_jobs(organization_id, created_at desc);

-- ============================================================
-- Cache Entries
-- ============================================================

create table cache_entries (
  key             text primary key,
  property_id     uuid not null references properties(id) on delete cascade,
  organization_id uuid not null references organizations(id),
  cache_type      text not null check (cache_type in ('property_profile', 'rent_estimate', 'comps')),
  value           jsonb not null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  stale_at        timestamptz not null
);

create index idx_cache_property on cache_entries(property_id);

-- ============================================================
-- Audit Logs
-- Append-only. No deletes, no updates.
-- ============================================================

create table audit_logs (
  id              uuid primary key default uuid_generate_v4(),
  property_id     uuid not null references properties(id) on delete cascade,
  organization_id uuid not null references organizations(id),
  field_name      text not null,
  old_value       text,
  new_value       text not null,
  source          text not null check (source in ('rentcast', 'attom', 'mls', 'user_edit')),
  confidence      numeric not null,
  changed_at      timestamptz not null default now(),
  changed_by      uuid references auth.users(id)  -- null for provider-sourced changes
);

create index idx_audit_logs_property on audit_logs(property_id, changed_at desc);
create index idx_audit_logs_org on audit_logs(organization_id, changed_at desc);
