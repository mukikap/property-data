# Failure Modes

This document catalogs the failure scenarios this platform is designed to handle explicitly.

---

## 1. RentCast Unavailable

**Trigger**: Provider returns 5xx or times out after retry exhaustion.

**Behavior**:
- `ingestion_jobs` record created with `status: 'failed'`, `error_message` populated
- Existing cached data retained with `stale_warning: true` if TTL exceeded
- UI surfaces a provider status indicator; does not block property view
- Downstream scoring excludes RentCast from confidence calculation for that record

**Risk if unhandled**: Silent missing data; underwriting runs on incomplete record.

---

## 2. ATTOM Disagrees with MLS

**Trigger**: Normalized field values from two providers differ beyond tolerance threshold.

**Behavior**:
- `data_conflicts` row created per conflicting field
- Conflict resolution uses source confidence weights (MLS: 0.95 > ATTOM: 0.85)
- Resolved value stored in `normalized_property_snapshots` with `resolution_source` noted
- UI flags the conflict in the Property Detail and Conflicts views

**Risk if unhandled**: Wrong sqft or bedroom count passed to ARV/MAO calculation.

---

## 3. MLS Data Arrives Late

**Trigger**: MLS ingestion completes hours after RentCast and ATTOM on the same job.

**Behavior**:
- Each provider ingestion runs as an independent `ingestion_jobs` record
- `properties.data_completeness` score updated incrementally as each source resolves
- MLS arrival triggers re-reconciliation of any existing conflicts it can resolve
- Audit log records the late arrival and any field value changes it caused

**Risk if unhandled**: Deal reviewed before MLS data; listing price derived from lower-confidence sources.

---

## 4. User Manually Edits a Property

**Trigger**: Authenticated user overrides a normalized field value.

**Behavior**:
- Edit stored as a `property_sources` row with `source: 'user_edit'`, `confidence: 0.90`
- `audit_logs` records old value, new value, editor user ID, and timestamp
- Conflict detection re-runs; user edit participates in confidence-weighted resolution
- User edits do not automatically win — MLS (0.95) still outweighs a user edit (0.90) by default

**Risk if unhandled**: User correction gets overwritten on next provider refresh with no trace.

---

## 5. Cache Becomes Stale

**Trigger**: Cached `property_profile` or `rent_estimate` exceeds its TTL without a refresh.

**Behavior**:
- `cache_entries.stale_at` timestamp checked on every read
- Stale reads return cached value with `stale: true` flag in API response
- UI renders a stale data banner with last-verified timestamp
- Background refresh job triggered; consumer notified via revalidation

**Risk if unhandled**: Rent estimate used for underwriting is 60+ days old; market has moved.

---

## 6. API Rate Limit Exceeded (429)

**Trigger**: Provider returns 429 Too Many Requests.

**Behavior**:
- Retry handler reads `Retry-After` header if present; falls back to exponential backoff
- Max retry attempts: 3 (configurable per provider)
- After exhaustion: `ingestion_jobs.status = 'rate_limited'`; job queued for later retry
- Rate limit events logged to audit trail with provider name and timestamp

**Risk if unhandled**: Silent ingestion failure; downstream sees stale data with no indicator.

---

## 7. Underwriting Uses Stale Rent Estimate

**Trigger**: `rent_estimate` in `normalized_property_snapshots` has exceeded its TTL but no stale warning is surfaced to the consumer.

**Behavior**:
- `normalized_property_snapshots.rent_estimate_verified_at` exposed in API response
- Underwriting module checks `verified_at` against configurable max-age before using value
- If stale: blocks calculation, returns `DATA_STALENESS_ERROR` with field and age
- Audit log records any calculation that was blocked due to stale data

**Risk if unhandled**: MAO/ARV calculated on a rent estimate that no longer reflects market.

---

## 8. Duplicate Ingestion Job

**Trigger**: User triggers a refresh while a job for the same property is already in-flight.

**Behavior**:
- `ingestion_jobs` table has a partial unique index on `(property_id, status)` where `status IN ('pending', 'running')`
- Duplicate insert attempt returns the existing job ID with a `duplicate: true` flag
- UI disables the refresh button while an active job exists for that property

**Risk if unhandled**: Concurrent writes to `property_sources` from two jobs; race condition on normalization.
