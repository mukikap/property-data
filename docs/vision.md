# Vision

## Why This Is Not a CRUD App

A CRUD app treats data as authoritative. You write a record; you read it back. Consistency is assumed.

Real estate data doesn't work that way.

---

## The Actual Problem

Three providers — RentCast, ATTOM, MLS — describe the same property differently:

| Field          | RentCast | ATTOM  | MLS    |
|----------------|----------|--------|--------|
| Bedrooms       | 3        | 3      | 4      |
| Sqft           | 1,820    | 1,850  | 1,810  |
| Rent Estimate  | $2,100   | —      | $2,250 |
| Last Sale Date | 2021-03  | 2021-04| —      |

Which value is correct? That depends on:

- **When** each provider last refreshed their record
- **How** each provider derived their estimate (tax records vs. listing data vs. model)
- **Whether** a human edited the field locally

A CRUD app would just pick one and store it. An underwriting decision made on that record might be silently wrong.

---

## What This Platform Does Instead

1. **Ingests all sources** independently into `property_sources`
2. **Normalizes** each into a canonical `NormalizedProperty` shape
3. **Detects conflicts** across fields and records them in `data_conflicts`
4. **Scores** each source by a configurable trust weight
5. **Selects** the best value by confidence-weighted resolution
6. **Caches** with explicit TTL and stale-data warnings
7. **Audits** every field change with source, timestamp, and old/new values

The result: downstream consumers (underwriting, dashboards, deal review) always know *where a value came from*, *when it was last verified*, and *whether any source disagrees*.

---

## What a Hiring Manager Should See

This platform models the data reliability problem that every real estate SaaS hits at scale — after the MVP, when three API contracts, user edits, cache expiry, and rate limits all collide on the same record.
