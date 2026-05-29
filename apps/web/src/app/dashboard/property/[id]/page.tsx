'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { RefreshCw, AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import type { NormalizedProperty, DataConflict } from '@/types'

interface PropertyDetail {
  id: string
  address: string
  resolved: NormalizedProperty
  providers_used: string[]
  conflict_count: number
  stale: boolean
  stale_since?: string
  last_verified_at: string
  conflicts: DataConflict[]
}

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [property, setProperty] = useState<PropertyDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    fetchProperty()
  }, [id])

  async function fetchProperty() {
    setLoading(true)
    const res = await fetch(`/api/property/${id}`)
    if (res.ok) setProperty(await res.json())
    setLoading(false)
  }

  async function handleRefresh() {
    setRefreshing(true)
    await fetch('/api/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ property_id: id }),
    })
    await fetchProperty()
    setRefreshing(false)
  }

  if (loading) return <div className="p-8 text-sm text-muted-foreground">Loading property data...</div>
  if (!property) return <div className="p-8 text-sm text-destructive">Property not found.</div>

  const { resolved, conflicts } = property

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold">{property.address}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Providers: {property.providers_used.join(', ')}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Stale warning */}
      {property.stale && (
        <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          <Clock className="w-4 h-4" />
          Data may be stale. Last verified: {new Date(property.stale_since!).toLocaleDateString()}
        </div>
      )}

      {/* Resolved fields */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            Resolved Property Data
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 text-sm">
            {[
              ['Bedrooms', resolved.beds],
              ['Bathrooms', resolved.baths],
              ['Sqft', resolved.sqft?.toLocaleString()],
              ['Est. Value', resolved.estimated_value ? `$${resolved.estimated_value.toLocaleString()}` : '—'],
              ['Rent Estimate', resolved.rent_estimate ? `$${resolved.rent_estimate.toLocaleString()}/mo` : '—'],
              ['Last Sale', resolved.last_sale_date ?? '—'],
              ['Year Built', resolved.year_built ?? '—'],
              ['Type', resolved.property_type ?? '—'],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {/* Conflicts */}
      {conflicts.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Data Conflicts ({conflicts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {conflicts.map((c) => (
              <div key={c.id} className="text-sm">
                <div className="flex items-center gap-2 font-medium">
                  {c.field_name}
                  <Badge variant="outline" className="text-xs">
                    resolved: {c.resolution_source}
                  </Badge>
                </div>
                <div className="text-muted-foreground mt-0.5">
                  {c.provider_a}: <span className="font-mono">{c.value_a}</span>
                  {' vs '}
                  {c.provider_b}: <span className="font-mono">{c.value_b}</span>
                </div>
                <Separator className="mt-2" />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
