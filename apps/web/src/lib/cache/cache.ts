import type { CacheEntry } from '@/types'

type CacheType = CacheEntry['cache_type']

// TTL configuration in milliseconds
const CACHE_TTL: Record<CacheType, { expiresMs: number; staleMs: number }> = {
  property_profile: { expiresMs: 7 * 24 * 60 * 60 * 1000, staleMs: 5 * 24 * 60 * 60 * 1000 },
  rent_estimate:    { expiresMs: 3 * 24 * 60 * 60 * 1000, staleMs: 2 * 24 * 60 * 60 * 1000 },
  comps:            { expiresMs: 24 * 60 * 60 * 1000,      staleMs: 18 * 60 * 60 * 1000 },
}

export interface CacheReadResult<T> {
  hit: boolean
  stale: boolean
  stale_since?: string
  data?: T
}

/**
 * Reads from the cache table via Supabase client.
 * Returns hit/miss, stale flag, and data if present.
 */
export async function readCache<T>(
  supabase: SupabaseClient,
  propertyId: string,
  cacheType: CacheType
): Promise<CacheReadResult<T>> {
  const key = cacheKey(propertyId, cacheType)
  const now = new Date()

  const { data, error } = await supabase
    .from('cache_entries')
    .select('*')
    .eq('key', key)
    .single()

  if (error || !data) return { hit: false, stale: false }

  const entry = data as CacheEntry
  const expiresAt = new Date(entry.expires_at)
  const staleAt = new Date(entry.stale_at)

  // Hard expired: treat as miss, let caller re-fetch
  if (now > expiresAt) return { hit: false, stale: false }

  // Soft stale: return data but signal staleness
  if (now > staleAt) {
    return {
      hit: true,
      stale: true,
      stale_since: entry.stale_at,
      data: entry.value as T,
    }
  }

  return { hit: true, stale: false, data: entry.value as T }
}

/**
 * Writes a value to the cache with appropriate TTL timestamps.
 */
export async function writeCache<T>(
  supabase: SupabaseClient,
  propertyId: string,
  cacheType: CacheType,
  value: T,
  organizationId: string
): Promise<void> {
  const key = cacheKey(propertyId, cacheType)
  const now = Date.now()
  const ttl = CACHE_TTL[cacheType]

  const entry: Omit<CacheEntry, 'id'> = {
    key,
    property_id: propertyId,
    cache_type: cacheType,
    value,
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + ttl.expiresMs).toISOString(),
    stale_at: new Date(now + ttl.staleMs).toISOString(),
    organization_id: organizationId,
  }

  await supabase
    .from('cache_entries')
    .upsert(entry, { onConflict: 'key' })
}

/**
 * Invalidates a cache entry. Called when a re-ingestion completes.
 */
export async function invalidateCache(
  supabase: SupabaseClient,
  propertyId: string,
  cacheType: CacheType
): Promise<void> {
  const key = cacheKey(propertyId, cacheType)
  await supabase.from('cache_entries').delete().eq('key', key)
}

function cacheKey(propertyId: string, cacheType: CacheType): string {
  return `${cacheType}:${propertyId}`
}

// Minimal type stub — replace with actual Supabase client type
type SupabaseClient = {
  from: (table: string) => {
    select: (...args: unknown[]) => unknown
    upsert: (...args: unknown[]) => unknown
    delete: () => { eq: (...args: unknown[]) => unknown }
  }
}
