// supabase/functions/refresh-property-data/index.ts
// Invalidates cache and triggers re-ingestion for a property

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

  // Verify property belongs to the org (org check even at service role)
  const { data: property, error: propError } = await supabase
    .from('properties')
    .select('id, address')
    .eq('id', property_id)
    .eq('organization_id', organization_id)
    .single()

  if (propError || !property) {
    return new Response(JSON.stringify({ error: 'Property not found' }), { status: 404 })
  }

  // Invalidate all cache entries for this property
  const { error: cacheError } = await supabase
    .from('cache_entries')
    .delete()
    .eq('property_id', property_id)

  if (cacheError) {
    console.error('[refresh] Cache invalidation error:', cacheError.message)
  }

  // Delegate to ingest-property function
  const ingestUrl = `${SUPABASE_URL}/functions/v1/ingest-property`
  const ingestRes = await fetch(ingestUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
    body: JSON.stringify({
      address: property.address,
      organization_id,
      providers: ['rentcast', 'attom', 'mls'],
    }),
  })

  const result = await ingestRes.json()

  return new Response(JSON.stringify({ refreshed: true, ...result }), {
    status: ingestRes.status,
    headers: { 'Content-Type': 'application/json' },
  })
})
