// Core domain types for the Property Data Reliability Platform

export type ProviderName = 'rentcast' | 'attom' | 'mls' | 'user_edit'

export type IngestionStatus = 'pending' | 'running' | 'complete' | 'failed' | 'rate_limited'

// Raw response shapes per provider (before normalization)
export interface RentCastRawResponse {
  id: string
  formattedAddress: string
  bedrooms: number
  bathrooms: number
  squareFootage: number
  price: number
  rentEstimate: number
  lastSaleDate: string
  yearBuilt: number
  propertyType: string
}

export interface AttomRawResponse {
  identifier: { attomId: string }
  address: { oneLine: string }
  building: {
    rooms: { beds: number; bathsTotal: number }
    size: { livingSize: number }
    yearBuilt: number
  }
  assessment: { market: { mktTtlValue: number } }
  sale: { saleTransDate: string }
}

export interface MlsRawResponse {
  listingId: string
  fullAddress: string
  bedroomCount: number
  bathroomCount: number
  livingAreaSqFt: number
  listPrice: number
  estimatedRent: number
  soldDate: string | null
  yearBuilt: number
}

export type RawProviderResponse =
  | { provider: 'rentcast'; data: RentCastRawResponse }
  | { provider: 'attom'; data: AttomRawResponse }
  | { provider: 'mls'; data: MlsRawResponse }

// Canonical model — output of normalization engine
export interface NormalizedProperty {
  address: string
  beds: number | null
  baths: number | null
  sqft: number | null
  estimated_value: number | null
  rent_estimate: number | null
  last_sale_date: string | null
  year_built: number | null
  property_type: string | null
  provider: ProviderName
  fetched_at: string
  confidence: number
}

// Conflict between two providers on a single field
export interface DataConflict {
  id: string
  property_id: string
  field_name: keyof NormalizedProperty
  provider_a: ProviderName
  value_a: string
  provider_b: ProviderName
  value_b: string
  resolved_value: string
  resolution_source: ProviderName
  detected_at: string
}

// Audit log entry for any field change
export interface AuditLogEntry {
  id: string
  property_id: string
  field_name: string
  old_value: string | null
  new_value: string
  source: ProviderName
  confidence: number
  changed_at: string
  changed_by: string | null // user ID for user_edit source
}

// Ingestion job tracking
export interface IngestionJob {
  id: string
  property_id: string
  property_address: string
  providers_requested: ProviderName[]
  providers_completed: ProviderName[]
  status: IngestionStatus
  error_message: string | null
  started_at: string
  completed_at: string | null
  organization_id: string
}

// Cache entry
export interface CacheEntry {
  key: string
  property_id: string
  cache_type: 'property_profile' | 'rent_estimate' | 'comps'
  value: unknown
  created_at: string
  expires_at: string
  stale_at: string
  organization_id: string
}

// API response wrapper with stale indicator
export interface ReliableDataResponse<T> {
  data: T
  stale: boolean
  stale_since?: string
  providers_used: ProviderName[]
  conflict_count: number
  last_verified_at: string
}
