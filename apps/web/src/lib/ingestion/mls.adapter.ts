import type { MlsRawResponse } from '@/types'
import { withRetry } from './retry'
import { RateLimitError } from './rentcast.adapter'

export const MLS_CONFIDENCE = 0.95

export async function fetchMls(address: string): Promise<MlsRawResponse> {
  return withRetry(
    () => fetchFromMls(address),
    { provider: 'mls', maxAttempts: 3, baseDelayMs: 800 }
  )
}

async function fetchFromMls(address: string): Promise<MlsRawResponse> {
  if (process.env.MLS_API_KEY) {
    const res = await fetch(
      `https://api.mlsgrid.com/v2/Property?$filter=UnparsedAddress eq '${encodeURIComponent(address)}'`,
      { headers: { Authorization: `Bearer ${process.env.MLS_API_KEY}` } }
    )
    if (res.status === 429) throw new RateLimitError('mls', res.headers.get('Retry-After'))
    if (!res.ok) throw new Error(`MLS ${res.status}: ${res.statusText}`)
    const json = await res.json()
    return json.value[0]
  }

  return mockMlsResponse(address)
}

function mockMlsResponse(address: string): MlsRawResponse {
  return {
    listingId: `mls_${Math.random().toString(36).slice(2, 9)}`,
    fullAddress: address,
    bedroomCount: 4,          // intentional conflict with RentCast (3) and ATTOM (3)
    bathroomCount: 2,
    livingAreaSqFt: 1810,     // three-way sqft conflict
    listPrice: 389000,
    estimatedRent: 2250,      // higher rent estimate than RentCast
    soldDate: null,           // MLS has no prior sale data — common gap
    yearBuilt: 1998,
  }
}
