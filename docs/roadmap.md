# Roadmap

## Phase 1 — Foundation
- RentCast adapter (mock)
- Normalization engine + canonical `NormalizedProperty` model
- Supabase schema: `users`, `organizations`, `properties`, `property_sources`, `ingestion_jobs`
- Basic dashboard: property search + property detail
- Cache layer with TTL rules

## Phase 2 — Conflict Detection
- ATTOM adapter (mock)
- Conflict detection across beds, baths, sqft, estimated_value, rent_estimate
- Source confidence scoring
- `data_conflicts` table + Conflicts UI
- Retry logic + 429 handling

## Phase 3 — Audit Trail + MLS
- MLS adapter (mock)
- `audit_logs` table
- Audit history UI
- `normalized_property_snapshots` for point-in-time views
- Stale data warnings in UI

## Phase 4 — Underwriting Logic
- ARV calculation (After Repair Value)
- MAO calculation (Maximum Allowable Offer)
- Comps ingestion + caching
- Underwriting block on stale rent estimate

## Phase 5 — Portfolio + AI
- Portfolio analytics dashboard (Recharts)
- Market trend overlays
- AI-powered deal review (flag high-conflict or stale-data records)
- Bulk ingestion jobs across portfolio
