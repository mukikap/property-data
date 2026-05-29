import type { AuditLogEntry, NormalizedProperty, ProviderName } from '@/types'

/**
 * Compares two NormalizedProperty snapshots and writes an audit log entry
 * for every field that changed. Called after each ingestion or user edit.
 */
export async function auditPropertyUpdate(
  supabase: SupabaseClient,
  propertyId: string,
  previous: Partial<NormalizedProperty> | null,
  next: NormalizedProperty,
  source: ProviderName,
  changedBy: string | null = null
): Promise<void> {
  const fieldsToAudit: (keyof NormalizedProperty)[] = [
    'beds', 'baths', 'sqft', 'estimated_value',
    'rent_estimate', 'last_sale_date', 'year_built', 'property_type',
  ]

  const entries: Omit<AuditLogEntry, 'id'>[] = []

  for (const field of fieldsToAudit) {
    const oldVal = previous?.[field] ?? null
    const newVal = next[field] ?? null

    // Only log if the value actually changed
    if (String(oldVal) === String(newVal)) continue

    entries.push({
      property_id: propertyId,
      field_name: field,
      old_value: oldVal !== null ? String(oldVal) : null,
      new_value: String(newVal),
      source,
      confidence: next.confidence,
      changed_at: new Date().toISOString(),
      changed_by: changedBy,
    })
  }

  if (entries.length === 0) return

  const { error } = await supabase.from('audit_logs').insert(entries)
  if (error) {
    // Audit failures should not block the main write — log and continue
    console.error('[audit] Failed to write audit entries:', error.message)
  }
}

/**
 * Writes a single manual audit entry. Used for user edits where
 * we want to record the override even if it matches the current resolved value.
 */
export async function auditUserEdit(
  supabase: SupabaseClient,
  propertyId: string,
  fieldName: string,
  oldValue: string | null,
  newValue: string,
  userId: string
): Promise<void> {
  const entry: Omit<AuditLogEntry, 'id'> = {
    property_id: propertyId,
    field_name: fieldName,
    old_value: oldValue,
    new_value: newValue,
    source: 'user_edit',
    confidence: 0.9,
    changed_at: new Date().toISOString(),
    changed_by: userId,
  }

  await supabase.from('audit_logs').insert(entry)
}

// Minimal type stub
type SupabaseClient = {
  from: (table: string) => {
    insert: (data: unknown) => Promise<{ error: { message: string } | null }>
  }
}
