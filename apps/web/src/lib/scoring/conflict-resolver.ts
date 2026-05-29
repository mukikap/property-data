import type { NormalizedProperty, DataConflict, ProviderName } from '@/types'

// Configurable tolerance thresholds for conflict detection
const NUMERIC_CONFLICT_THRESHOLD = 0.05  // 5% difference = conflict
const DATE_CONFLICT_DAYS = 30            // 30-day window before date disagreement = conflict

type NumericField = 'beds' | 'baths' | 'sqft' | 'estimated_value' | 'rent_estimate'
type DateField = 'last_sale_date'
type ConflictableField = NumericField | DateField

const NUMERIC_FIELDS: NumericField[] = ['beds', 'baths', 'sqft', 'estimated_value', 'rent_estimate']
const DATE_FIELDS: DateField[] = ['last_sale_date']

/**
 * Detects field-level conflicts across a set of normalized provider responses.
 * Returns one DataConflict per (field, provider pair) that exceeds threshold.
 */
export function detectConflicts(
  propertyId: string,
  normalized: NormalizedProperty[]
): Omit<DataConflict, 'id'>[] {
  const conflicts: Omit<DataConflict, 'id'>[] = []

  for (const field of NUMERIC_FIELDS) {
    const values = normalized
      .filter((n) => n[field] !== null)
      .map((n) => ({ provider: n.provider, value: n[field] as number, confidence: n.confidence }))

    conflicts.push(...detectNumericConflicts(propertyId, field, values))
  }

  for (const field of DATE_FIELDS) {
    const values = normalized
      .filter((n) => n[field] !== null)
      .map((n) => ({ provider: n.provider, value: n[field] as string, confidence: n.confidence }))

    conflicts.push(...detectDateConflicts(propertyId, field, values))
  }

  return conflicts
}

function detectNumericConflicts(
  propertyId: string,
  field: NumericField,
  values: { provider: ProviderName; value: number; confidence: number }[]
): Omit<DataConflict, 'id'>[] {
  const conflicts: Omit<DataConflict, 'id'>[] = []

  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      const a = values[i]
      const b = values[j]
      const avg = (a.value + b.value) / 2
      const diffPct = Math.abs(a.value - b.value) / avg

      if (diffPct > NUMERIC_CONFLICT_THRESHOLD) {
        const resolved = a.confidence >= b.confidence ? a : b
        conflicts.push({
          property_id: propertyId,
          field_name: field,
          provider_a: a.provider,
          value_a: String(a.value),
          provider_b: b.provider,
          value_b: String(b.value),
          resolved_value: String(resolved.value),
          resolution_source: resolved.provider,
          detected_at: new Date().toISOString(),
        })
      }
    }
  }

  return conflicts
}

function detectDateConflicts(
  propertyId: string,
  field: DateField,
  values: { provider: ProviderName; value: string; confidence: number }[]
): Omit<DataConflict, 'id'>[] {
  const conflicts: Omit<DataConflict, 'id'>[] = []

  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      const a = values[i]
      const b = values[j]
      const diffDays =
        Math.abs(new Date(a.value).getTime() - new Date(b.value).getTime()) /
        (1000 * 60 * 60 * 24)

      if (diffDays > DATE_CONFLICT_DAYS) {
        const resolved = a.confidence >= b.confidence ? a : b
        conflicts.push({
          property_id: propertyId,
          field_name: field,
          provider_a: a.provider,
          value_a: a.value,
          provider_b: b.provider,
          value_b: b.value,
          resolved_value: resolved.value,
          resolution_source: resolved.provider,
          detected_at: new Date().toISOString(),
        })
      }
    }
  }

  return conflicts
}

/**
 * Produces a single resolved NormalizedProperty by taking the highest-confidence
 * value for each field across all providers. Ties broken by most recent fetch.
 */
export function resolveByConfidence(
  normalized: NormalizedProperty[]
): Omit<NormalizedProperty, 'provider' | 'confidence'> & {
  providers_used: ProviderName[]
  resolved_at: string
} {
  const providers_used = normalized.map((n) => n.provider)

  // Sort descending by confidence, then by fetched_at recency
  const ranked = [...normalized].sort((a, b) => {
    if (b.confidence !== a.confidence) return b.confidence - a.confidence
    return new Date(b.fetched_at).getTime() - new Date(a.fetched_at).getTime()
  })

  const resolved = {
    address: ranked[0].address,
    beds: firstNonNull(ranked, 'beds'),
    baths: firstNonNull(ranked, 'baths'),
    sqft: firstNonNull(ranked, 'sqft'),
    estimated_value: firstNonNull(ranked, 'estimated_value'),
    rent_estimate: firstNonNull(ranked, 'rent_estimate'),
    last_sale_date: firstNonNull(ranked, 'last_sale_date'),
    year_built: firstNonNull(ranked, 'year_built'),
    property_type: firstNonNull(ranked, 'property_type'),
    fetched_at: ranked[0].fetched_at,
    providers_used,
    resolved_at: new Date().toISOString(),
  }

  return resolved
}

function firstNonNull<K extends keyof NormalizedProperty>(
  ranked: NormalizedProperty[],
  field: K
): NormalizedProperty[K] {
  return ranked.find((n) => n[field] !== null)?.[field] ?? null as NormalizedProperty[K]
}
