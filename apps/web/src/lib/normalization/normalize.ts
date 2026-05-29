import type { RawProviderResponse, NormalizedProperty } from '@/types'
import {
  RENTCAST_CONFIDENCE,
  ATTOM_CONFIDENCE,
  MLS_CONFIDENCE,
} from '../ingestion/rentcast.adapter'
export { ATTOM_CONFIDENCE, MLS_CONFIDENCE, RENTCAST_CONFIDENCE }

/**
 * Converts a raw provider response into the canonical NormalizedProperty shape.
 * Each provider has a different field naming convention — this is the single
 * place where those conventions are reconciled.
 */
export function normalize(raw: RawProviderResponse): NormalizedProperty {
  const fetched_at = new Date().toISOString()

  switch (raw.provider) {
    case 'rentcast':
      return {
        address: raw.data.formattedAddress,
        beds: raw.data.bedrooms ?? null,
        baths: raw.data.bathrooms ?? null,
        sqft: raw.data.squareFootage ?? null,
        estimated_value: raw.data.price ?? null,
        rent_estimate: raw.data.rentEstimate ?? null,
        last_sale_date: raw.data.lastSaleDate ?? null,
        year_built: raw.data.yearBuilt ?? null,
        property_type: raw.data.propertyType ?? null,
        provider: 'rentcast',
        fetched_at,
        confidence: RENTCAST_CONFIDENCE,
      }

    case 'attom':
      return {
        address: raw.data.address.oneLine,
        beds: raw.data.building.rooms.beds ?? null,
        // ATTOM uses calcBaths (total including partial) — normalize to full number
        baths: raw.data.building.rooms.bathsTotal ?? null,
        sqft: raw.data.building.size.livingSize ?? null,
        estimated_value: raw.data.assessment.market.mktTtlValue ?? null,
        rent_estimate: null, // ATTOM doesn't provide rent estimates
        last_sale_date: raw.data.sale?.saleTransDate ?? null,
        year_built: raw.data.building.yearBuilt ?? null,
        property_type: null,
        provider: 'attom',
        fetched_at,
        confidence: ATTOM_CONFIDENCE,
      }

    case 'mls':
      return {
        address: raw.data.fullAddress,
        beds: raw.data.bedroomCount ?? null,
        baths: raw.data.bathroomCount ?? null,
        sqft: raw.data.livingAreaSqFt ?? null,
        estimated_value: raw.data.listPrice ?? null,
        rent_estimate: raw.data.estimatedRent ?? null,
        last_sale_date: raw.data.soldDate ?? null,
        year_built: raw.data.yearBuilt ?? null,
        property_type: null,
        provider: 'mls',
        fetched_at,
        confidence: MLS_CONFIDENCE,
      }
  }
}

/**
 * Normalizes all provider responses in a single ingestion pass.
 */
export function normalizeAll(responses: RawProviderResponse[]): NormalizedProperty[] {
  return responses.map(normalize)
}
