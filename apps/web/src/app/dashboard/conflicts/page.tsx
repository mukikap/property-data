'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { DataConflict } from '@/types'

interface ConflictWithAddress extends DataConflict {
  property_address: string
}

export default function ConflictsPage() {
  const router = useRouter()
  const [conflicts, setConflicts] = useState<ConflictWithAddress[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/conflicts')
      .then((r) => r.json())
      .then((data) => setConflicts(data.conflicts ?? []))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-8 text-sm text-muted-foreground">Loading conflicts...</div>

  const grouped = conflicts.reduce<Record<string, ConflictWithAddress[]>>((acc, c) => {
    const key = `${c.property_id}:${c.property_address}`
    if (!acc[key]) acc[key] = []
    acc[key].push(c)
    return acc
  }, {})

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-5 h-5 text-amber-500" />
        <h1 className="text-xl font-semibold">Data Conflicts</h1>
        {conflicts.length > 0 && (
          <Badge variant="destructive">{conflicts.length}</Badge>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Field-level mismatches between providers, with confidence-weighted resolution.
      </p>

      {Object.entries(grouped).length === 0 && (
        <p className="text-sm text-muted-foreground">No conflicts detected.</p>
      )}

      <div className="space-y-6">
        {Object.entries(grouped).map(([key, propertyConflicts]) => {
          const [propertyId, address] = key.split(':')
          return (
            <Card key={key}>
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-muted/50 transition-colors rounded-t-lg"
                onClick={() => router.push(`/dashboard/property/${propertyId}`)}
              >
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">{address}</CardTitle>
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-2">
                {propertyConflicts.map((c) => (
                  <div key={c.id} className="text-xs border rounded-md p-3 space-y-1.5 bg-muted/30">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold">{c.field_name}</span>
                      <span className="text-muted-foreground">resolved by</span>
                      <Badge variant="outline" className="text-xs">{c.resolution_source}</Badge>
                      <span className="font-medium">{c.resolved_value}</span>
                    </div>
                    <div className="text-muted-foreground flex gap-4">
                      <span>{c.provider_a}: <span className="font-mono">{c.value_a}</span></span>
                      <span>{c.provider_b}: <span className="font-mono">{c.value_b}</span></span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
