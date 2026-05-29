# Architecture

## Data Flow

```
User Address Input
       │
       ▼
  API Route: /api/ingest
       │
       ├──► RentCast Adapter ──► NormalizedProperty
       ├──► ATTOM Adapter    ──► NormalizedProperty
       └──► MLS Adapter      ──► NormalizedProperty
                                        │
                              ┌─────────▼──────────┐
                              │  Normalization Engine │
                              │  (canonical model)    │
                              └─────────┬────────────┘
                                        │
                              ┌─────────▼──────────┐
                              │  Conflict Detector   │
                              │  per-field mismatch  │
                              └─────────┬────────────┘
                                        │
                              ┌─────────▼──────────┐
                              │  Confidence Scorer   │
                              │  weighted resolution │
                              └─────────┬────────────┘
                                        │
                         ┌──────────────┼──────────────┐
                         ▼              ▼               ▼
                  property_sources  data_conflicts  normalized_
                                                  property_snapshots
                                        │
                              ┌─────────▼──────────┐
                              │   Cache Layer        │
                              │   TTL + stale flags  │
                              └─────────┬────────────┘
                                        │
                              ┌─────────▼──────────┐
                              │   Audit Logger       │
                              │   every field change │
                              └────────────────────┘
```

---

## Provider Adapters

Each adapter is responsible for:
1. Calling the provider (real or mock)
2. Handling retries and 429s
3. Returning a typed `RawProviderResponse`

Adapters do **not** normalize. They only translate the raw API response into a typed shape.

```
src/lib/ingestion/
  rentcast.adapter.ts
  attom.adapter.ts
  mls.adapter.ts
  retry.ts
  types.ts
```

---

## Normalization

The normalization engine maps each `RawProviderResponse` to a `NormalizedProperty`:

```typescript
interface NormalizedProperty {
  address: string
  beds: number | null
  baths: number | null
  sqft: number | null
  estimated_value: number | null
  rent_estimate: number | null
  last_sale_date: string | null
  year_built: number | null
  provider: ProviderName
  fetched_at: string
  confidence: number
}
```

Field-level mapping handles unit differences (e.g., ATTOM uses `calcBaths` vs RentCast's `bathrooms`).

---

## Conflict Resolution

For each normalized field, if two or more provider values disagree beyond a tolerance:

1. A `data_conflicts` row is created with `field_name`, `provider_a`, `value_a`, `provider_b`, `value_b`
2. Resolution selects the value from the provider with the highest `confidence` weight
3. If confidence weights are equal, the most recently fetched value wins
4. Resolved value written to `normalized_property_snapshots`

**Tolerance rules** (configurable):
- Numeric fields: conflict if values differ by more than 5%
- Date fields: conflict if values differ by more than 30 days
- String fields: conflict on any mismatch

---

## Cache Strategy

| Cache Type         | TTL      | Stale Warning At |
|--------------------|----------|------------------|
| Property profile   | 7 days   | 5 days           |
| Rent estimate      | 3 days   | 2 days           |
| Comps              | 1 day    | 18 hours         |

Cache entries stored in `cache_entries` table. All reads check `stale_at`; stale reads return data with a `stale: true` flag in the API response.

---

## Audit Trail

Every field write triggers an audit log entry:

```typescript
interface AuditLogEntry {
  property_id: string
  field_name: string
  old_value: string | null
  new_value: string
  source: ProviderName | 'user_edit'
  confidence: number
  changed_at: string
  changed_by: string | null  // user ID if user_edit
}
```

Audit logs are append-only. No deletes. Used for: debugging bad underwriting decisions, tracking user override history, and compliance.

---

## RLS Model

Row-level security is enforced at the `organization_id` level:

- Every data table has an `organization_id` FK
- RLS policies allow reads/writes only where `organization_id = auth.jwt() -> 'org_id'`
- `audit_logs` and `data_conflicts` are read-only for non-admin roles
- `ingestion_jobs` can be created by any authenticated org member; cancellation restricted to org admin

Service role key (used by Edge Functions) bypasses RLS. All Edge Function writes are validated at the application layer before DB write.
