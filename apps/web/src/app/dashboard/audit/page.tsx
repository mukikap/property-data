'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { AuditLogEntry } from '@/types'

const PROVIDER_BADGE: Record<string, string> = {
  rentcast: 'bg-blue-100 text-blue-700',
  attom: 'bg-purple-100 text-purple-700',
  mls: 'bg-green-100 text-green-700',
  user_edit: 'bg-orange-100 text-orange-700',
}

export default function AuditHistoryPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/audit')
      .then((r) => r.json())
      .then((data) => setLogs(data.logs ?? []))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-8 text-sm text-muted-foreground">Loading audit log...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <h1 className="text-xl font-semibold">Audit History</h1>
      <p className="text-sm text-muted-foreground">
        Every field change, by source. Append-only.
      </p>

      {logs.length === 0 && (
        <p className="text-sm text-muted-foreground">No audit entries found.</p>
      )}

      <div className="space-y-2">
        {logs.map((log) => (
          <Card key={log.id} className="text-sm">
            <CardContent className="pt-4 pb-3 flex items-start justify-between gap-4">
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium font-mono">{log.field_name}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium ${PROVIDER_BADGE[log.source] ?? ''}`}>
                    {log.source}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    confidence: {(log.confidence * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="text-muted-foreground">
                  <span className="line-through">{log.old_value ?? 'null'}</span>
                  {' → '}
                  <span className="text-foreground font-medium">{log.new_value}</span>
                </div>
                {log.changed_by && (
                  <div className="text-xs text-muted-foreground">
                    by {log.changed_by}
                  </div>
                )}
              </div>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {new Date(log.changed_at).toLocaleString()}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
