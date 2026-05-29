'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle, Clock, Loader2, AlertCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { IngestionJob } from '@/types'

const STATUS_CONFIG: Record<IngestionJob['status'], { icon: typeof CheckCircle2; color: string; label: string }> = {
  complete:     { icon: CheckCircle2, color: 'text-green-500', label: 'Complete' },
  failed:       { icon: XCircle, color: 'text-red-500', label: 'Failed' },
  rate_limited: { icon: AlertCircle, color: 'text-amber-500', label: 'Rate Limited' },
  running:      { icon: Loader2, color: 'text-blue-500', label: 'Running' },
  pending:      { icon: Clock, color: 'text-muted-foreground', label: 'Pending' },
}

export default function IngestionJobsPage() {
  const [jobs, setJobs] = useState<IngestionJob[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/jobs')
      .then((r) => r.json())
      .then((data) => setJobs(data.jobs ?? []))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-8 text-sm text-muted-foreground">Loading jobs...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <h1 className="text-xl font-semibold">Ingestion Jobs</h1>

      {jobs.length === 0 && (
        <p className="text-sm text-muted-foreground">No ingestion jobs found.</p>
      )}

      <div className="space-y-3">
        {jobs.map((job) => {
          const cfg = STATUS_CONFIG[job.status]
          const Icon = cfg.icon

          return (
            <Card key={job.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">{job.property_address}</CardTitle>
                  <div className={`flex items-center gap-1.5 text-xs ${cfg.color}`}>
                    <Icon className={`w-3.5 h-3.5 ${job.status === 'running' ? 'animate-spin' : ''}`} />
                    {cfg.label}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-1">
                <div className="flex gap-2 flex-wrap">
                  <span>Requested: {job.providers_requested.join(', ')}</span>
                  {job.providers_completed.length > 0 && (
                    <span className="text-green-600">
                      ✓ {job.providers_completed.join(', ')}
                    </span>
                  )}
                </div>
                {job.error_message && (
                  <p className="text-red-500">{job.error_message}</p>
                )}
                <p>Started: {job.started_at ? new Date(job.started_at).toLocaleString() : '—'}</p>
                {job.completed_at && (
                  <p>Completed: {new Date(job.completed_at).toLocaleString()}</p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
