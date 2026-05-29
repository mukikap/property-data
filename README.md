# Property Data Reliability Platform

**Demonstrates how to ingest, normalize, cache, reconcile, and audit property data from multiple external providers while handling rate limits, retries, stale data, and conflicting records.**

---

## Stack

- **Next.js 14** (App Router)
- **TypeScript**
- **Supabase** (Postgres, Auth, RLS, Edge Functions)
- **Tailwind CSS** + shadcn/ui
- **Recharts**

## The Problem This Solves

RentCast, ATTOM, and MLS return different schemas, trust levels, and freshness guarantees for the same property. Without a reliability layer, those disagreements silently corrupt underwriting decisions.

This platform models that problem explicitly: provider adapters → normalization → conflict detection → confidence scoring → audit trail.

## Repo Structure

```
apps/web/                     Next.js frontend + API routes
supabase/migrations/          Schema and RLS policies
supabase/functions/           Edge Functions (Deno)
src/lib/
  ingestion/                  Provider adapters + retry logic
  normalization/              Canonical model + field mapping
  scoring/                    Source confidence weights
  cache/                      TTL rules + stale detection
  audit/                      Audit log writers
docs/                         Architecture, failure modes, roadmap
```

## Getting Started

```bash
# Install dependencies
pnpm install

# Start Supabase locally
supabase start

# Apply migrations
supabase db push

# Run dev server
pnpm dev
```

## Docs

- [Vision](./docs/vision.md) — Why this is not a CRUD app
- [Architecture](./docs/architecture.md) — Data flow and design decisions
- [Failure Modes](./docs/failure-modes.md) — What breaks and how we handle it
- [Roadmap](./docs/roadmap.md) — Phased build plan
