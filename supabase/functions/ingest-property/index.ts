// supabase/functions/ingest-property/index.ts
// Deno Edge Function — triggered by POST /functions/v1/ingest-property

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Provider confidence weights
const CONFIDENCE: Record<string, number> = {
  rentcast: 0.75,
  attom: 0.85,
  mls: 0.95,
  user_edit: 0.90,
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const { address, organization_id, providers = ['rentcast', 'attom', 'mls'] } = await req.json()

  if (!address || !organization_id) {
    return new Response(JSON.stringify({ error: 'address and organization_id required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

  // Upsert property record
  const { data: property, error: propError } = await supabase
    .from('properties')
    .upsert({ address, organization_id }, { onConflict: 'address,organization_id' })
    .select('id')
    .single()

  if (propError) {
    return new Response(JSON.stringify({ error: propError.message }), { status: 500 })
  }

  const propertyId = property.id

  // Guard against duplicate in-flight jobs
  const { data: existingJob } = await supabase
    .from('ingestion_jobs')
    .select('id')
    .eq('property_id', propertyId)
    .in('status', ['pending', 'running'])
    .single()

  if (existingJob) {
    return new Response(
      JSON.stringify({ job_id: existingJob.id, duplicate: true }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  }

  // Create ingestion job
  const { data: job, error: jobError } = await supabase
    .from('ingestion_jobs')
    .insert({
      property_id: propertyId,
      organization_id,
      property_address: address,
      providers_requested: providers,
      status: 'running',
      started_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (jobError) {
    return new Response(JSON.stringify({ error: jobError.message }), { status: 500 })
  }

  // Fetch from each provider (mock in this demo)
  const results: Record<string, unknown> = {}
  const completed: string[] = []
  let errorMessage: string | null = null

  for (const provider of providers) {
    try {
      const raw = await mockProviderFetch(provider, address)
      const normalized = normalizeProvider(provider, raw, address)

      await supabase.from('property_sources').insert({
        property_id: propertyId,
        organization_id,
        provider,
        confidence: CONFIDENCE[provider],
        raw_data: raw,
        ...normalized,
        fetched_at: new Date().toISOString(),
      })

      results[provider] = normalized
      completed.push(provider)
    } catch (err) {
      errorMessage = `${provider}: ${(err as Error).message}`
      console.error(`[ingest] ${errorMessage}`)
    }
  }

  // Resolve conflicts and write snapshot
  if (completed.length > 0) {
    const normalized = completed.map((p) => results[p] as NormalizedFields)
    const resolved = resolveByConfidence(normalized)
    const conflicts = detectConflicts(normalized)

    await supabase.from('normalized_property_snapshots').insert({
      property_id: propertyId,
      organization_id,
      ...resolved,
      providers_used: completed,
      conflict_count: conflicts.length,
      rent_estimate_verified_at: new Date().toISOString(),
    })

    if (conflicts.length > 0) {
      await supabase.from('data_conflicts').insert(
        conflicts.map((c) => ({ ...c, property_id: propertyId, organization_id }))
      )
    }

    // Update property canonical fields
    await supabase
      .from('properties')
      .update({ ...resolved, last_ingested_at: new Date().toISOString() })
      .eq('id', propertyId)
  }

  const finalStatus = errorMessage && completed.length === 0
    ? 'failed'
    : errorMessage
      ? 'complete'  // partial success
      : 'complete'

  await supabase
    .from('ingestion_jobs')
    .update({
      status: finalStatus,
      providers_completed: completed,
      error_message: errorMessage,
      completed_at: new Date().toISOString(),
    })
    .eq('id', job.id)

  return new Response(
    JSON.stringify({ job_id: job.id, status: finalStatus, providers_completed: completed }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  )
})

// ── Mock provider responses ──────────────────────────────────

interface NormalizedFields {
  beds: number | null
  baths: number | null
  sqft: number | null
  estimated_value: number | null
  rent_estimate: number | null
  last_sale_date: string | null
  year_built: number | null
  confidence: number
  provider: string
}

async function mockProviderFetch(provider: string, _address: string): Promise<unknown> {
  // Simulate occasional failures for realism
  if (Math.random() < 0.1) throw new Error('Provider timeout')

  const mocks: Record<string, unknown> = {
    rentcast: { bedrooms: 3, bathrooms: 2, squareFootage: 1820, price: 385000, rentEstimate: 2100, lastSaleDate: '2021-03-15', yearBuilt: 1998 },
    attom:    { beds: 3, bathsTotal: 2.5, livingSize: 1850, mktTtlValue: 392000, saleTransDate: '2021-04-02', yearBuilt: 1998 },
    mls:      { bedroomCount: 4, bathroomCount: 2, livingAreaSqFt: 1810, listPrice: 389000, estimatedRent: 2250, soldDate: null, yearBuilt: 1998 },
  }

  return mocks[provider] ?? {}
}

function normalizeProvider(provider: string, raw: unknown, _address: string): NormalizedFields {
  const r = raw as Record<string, unknown>
  const normalized: Record<string, NormalizedFields> = {
    rentcast: { beds: r.bedrooms as number, baths: r.bathrooms as number, sqft: r.squareFootage as number, estimated_value: r.price as number, rent_estimate: r.rentEstimate as number, last_sale_date: r.lastSaleDate as string, year_built: r.yearBuilt as number, confidence: 0.75, provider },
    attom:    { beds: r.beds as number, baths: r.bathsTotal as number, sqft: r.livingSize as number, estimated_value: r.mktTtlValue as number, rent_estimate: null, last_sale_date: r.saleTransDate as string, year_built: r.yearBuilt as number, confidence: 0.85, provider },
    mls:      { beds: r.bedroomCount as number, baths: r.bathroomCount as number, sqft: r.livingAreaSqFt as number, estimated_value: r.listPrice as number, rent_estimate: r.estimatedRent as number, last_sale_date: (r.soldDate as string) ?? null, year_built: r.yearBuilt as number, confidence: 0.95, provider },
  }
  return normalized[provider] ?? { beds: null, baths: null, sqft: null, estimated_value: null, rent_estimate: null, last_sale_date: null, year_built: null, confidence: 0.5, provider }
}

function resolveByConfidence(normalized: NormalizedFields[]): Omit<NormalizedFields, 'confidence' | 'provider'> {
  const ranked = [...normalized].sort((a, b) => b.confidence - a.confidence)
  const first = <K extends keyof NormalizedFields>(key: K) =>
    ranked.find((n) => n[key] !== null)?.[key] ?? null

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

function detectConflicts(normalized: NormalizedFields[]): Array<Record<string, unknown>> {
  const conflicts: Array<Record<string, unknown>> = []
  const fields: (keyof NormalizedFields)[] = ['beds', 'baths', 'sqft', 'estimated_value', 'rent_estimate']
  const THRESHOLD = 0.05

  for (const field of fields) {
    const values = normalized.filter((n) => n[field] !== null)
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
