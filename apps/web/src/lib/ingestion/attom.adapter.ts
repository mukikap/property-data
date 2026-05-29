import type { AttomRawResponse } from '@/types'
import { withRetry } from './retry'
import { RateLimitError } from './rentcast.adapter'

export const ATTOM_CONFIDENCE = 0.85

export async function fetchAttom(address: string): Promise<AttomRawResponse> {
  return withRetry(
    () => fetchFromAttom(address),
    { provider: 'attom', maxAttempts: 3, baseDelayMs: 1200 }
  )
}

async function fetchFromAttom(address: string): Promise<AttomRawResponse> {
  if (process.env.ATTOM_API_KEY) {
    const res = await fetch(
      `https://api.gateway.attomdata.com/propertyapi/v1.0.0/property/basicprofile?address=${encodeURIComponent(address)}`,
      { headers: { apikey: process.env.ATTOM_API_KEY, Accept: 'application/json' } }
    )
    if (res.status === 429) throw new RateLimitError('attom', res.headers.get('Retry-After'))
    if (!res.ok) throw new Error(`ATTOM ${res.status}: ${res.statusText}`)
    const json = await res.json()
    return json.property[0]
  }

  return mockAttomResponse(address)
}

function mockAttomResponse(address: string): AttomRawResponse {
  return {
    identifier: { attomId: `at_${Math.random().toString(36).slice(2, 9)}` },
    address: { oneLine: address },
    building: {
      rooms: { beds: 3, bathsTotal: 2.5 }, // intentional .5 diff from RentCast
      size: { livingSize: 1850 },           // intentional sqft mismatch
      yearBuilt: 1998,
    },
    assessment: { market: { mktTtlValue: 392000 } }, // diff estimated value
    sale: { saleTransDate: '2021-04-02' },            // diff last sale date
  }
}
