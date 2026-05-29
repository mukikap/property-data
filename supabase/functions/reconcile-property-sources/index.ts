// supabase/functions/reconcile-property-sources/index.ts
// Re-runs conflict detection and confidence-weighted resolution on existing sources.
// Useful after a late-arriving provider (e.g. MLS) or a user edit.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const { property_id, organization_id } = await req.json()

  if (!property_id || !organization_id) {
    return new Response(JSON.stringify({ error: 'property_id and organization_id required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

  // Fetch all existing sources for this property
  const { data: sources, error: srcError } = await supabase
    .from('property_sources')
    .select('*')
    .eq('property_id', property_id)
    .eq('organization_id', organization_id)
    .order('fetched_at', { ascending: false })

  if (srcError || !sources || sources.length === 0) {
    return new Response(JSON.stringify({ error: 'No sources found for property' }), { status: 404 })
  }

  // Use the most recent source per provider (deduplicate)
  const latestByProvider = new Map<string, typeof sources[0]>()
  for (const source of sources) {
    if (!latestByProvider.has(source.provider)) {
      latestByProvider.set(source.provider, source)
    }
  }

  const normalized = Array.from(latestByProvider.values())

  // Re-detect conflicts from current source set
  const conflicts = detectConflicts(normalized)

  // Delete stale conflict records for this property before re-inserting
  await supabase.from('data_conflicts').delete().eq('property_id', property_id)

  if (conflicts.length > 0) {
    await supabase.from('data_conflicts').insert(
      conflicts.map((c) => ({ ...c, property_id, organization_id }))
    )
  }

  // Re-resolve by confidence and write a new snapshot
  const resolved = resolveByConfidence(normalized)

  const { error: snapError } = await supabase.from('normalized_property_snapshots').insert({
    property_id,
    organization_id,
    ...resolved,
    providers_used: Array.from(latestByProvider.keys()),
    conflict_count: conflicts.length,
    rent_estimate_verified_at: new Date().toISOString(),
    resolved_at: new Date().toISOString(),
  })

  if (snapError) {
    return new Response(JSON.stringify({ error: snapError.message }), { status: 500 })
  }

  // Update canonical fields on properties table
  await supabase
    .from('properties')
    .update({ ...resolved, updated_at: new Date().toISOString() })
    .eq('id', property_id)

  return new Response(
    JSON.stringify({
      reconciled: true,
      providers_reconciled: Array.from(latestByProvider.keys()),
      conflict_count: conflicts.length,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  )
})

// ── Shared resolution logic (duplicated from ingest function for Edge isolation) ──

interface Source {
  provider: string
  confidence: number
  beds: number | null
  baths: number | null
  sqft: number | null
  estimated_value: number | null
  rent_estimate: number | null
  last_sale_date: string | null
  year_built: number | null
}

function resolveByConfidence(sources: Source[]) {
  const ranked = [...sources].sort((a, b) => b.confidence - a.confidence)
  const first = <K extends keyof Source>(key: K) =>
    ranked.find((s) => s[key] !== null)?.[key] ?? null

  return {
    beds: first('beds'),
    baths: first('baths'),
    sqft: first('sqft'),
    estimated_value: first('estimated_value'),
    rent_estimate: first('rent_estimate'),
    last_sale_date: first('last_sale_date'),
    year_built: first('year_built'),
  }
}

function detectConflicts(sources: Source[]): Array<Record<string, unknown>> {
  const conflicts: Array<Record<string, unknown>> = []
  const fields: (keyof Source)[] = ['beds', 'baths', 'sqft', 'estimated_value', 'rent_estimate']
  const THRESHOLD = 0.05

  for (const field of fields) {
    const values = sources.filter((s) => s[field] !== null)
    for (let i = 0; i < values.length; i++) {
      for (let j = i + 1; j < values.length; j++) {
        const a = values[i][field] as number
        const b = values[j][field] as number
        if (Math.abs(a - b) / ((a + b) / 2) > THRESHOLD) {
          const resolved = values[i].confidence >= values[j].confidence ? values[i] : values[j]
          conflicts.push({
            field_name: field,
            provider_a: values[i].provider, value_a: String(a),
            provider_b: values[j].provider, value_b: String(b),
            resolved_value: String(resolved[field]),
            resolution_source: resolved.provider,
            detected_at: new Date().toISOString(),
          })
        }
      }
    }
  }

  return conflicts
}
