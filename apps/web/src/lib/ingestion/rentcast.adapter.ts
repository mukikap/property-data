import type { RentCastRawResponse, NormalizedProperty } from '@/types'
import { withRetry } from './retry'

// Trust weight for this provider in confidence-weighted resolution
export const RENTCAST_CONFIDENCE = 0.75

/**
 * Fetches property data from RentCast.
 * Returns a raw typed response — normalization happens in the normalization engine.
 */
export async function fetchRentCast(address: string): Promise<RentCastRawResponse> {
  return withRetry(
    () => fetchFromRentCast(address),
    { provider: 'rentcast', maxAttempts: 3, baseDelayMs: 1000 }
  )
}

async function fetchFromRentCast(address: string): Promise<RentCastRawResponse> {
  if (process.env.RENTCAST_API_KEY) {
    const res = await fetch(
      `https://api.rentcast.io/v1/properties?address=${encodeURIComponent(address)}`,
      { headers: { 'X-Api-Key': process.env.RENTCAST_API_KEY } }
    )
    if (res.status === 429) throw new RateLimitError('rentcast', res.headers.get('Retry-After'))
    if (!res.ok) throw new Error(`RentCast ${res.status}: ${res.statusText}`)
    return res.json()
  }

  // Mock response for development / portfolio demo
  return mockRentCastResponse(address)
}

function mockRentCastResponse(address: string): RentCastRawResponse {
  return {
    id: `rc_${Math.random().toString(36).slice(2, 9)}`,
    formattedAddress: address,
    bedrooms: 3,
    bathrooms: 2,
    squareFootage: 1820,
    price: 385000,
    rentEstimate: 2100,
    lastSaleDate: '2021-03-15',
    yearBuilt: 1998,
    propertyType: 'Single Family',
  }
}

export class RateLimitError extends Error {
  constructor(
    public provider: string,
    public retryAfter: string | null
  ) {
    super(`Rate limit exceeded for ${provider}`)
    this.name = 'RateLimitError'
  }
}
