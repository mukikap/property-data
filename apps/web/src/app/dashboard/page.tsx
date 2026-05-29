'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Building2, AlertTriangle, Briefcase, ClipboardList } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function DashboardPage() {
  const router = useRouter()
  const [address, setAddress] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    if (!address.trim()) return

    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error ?? 'Ingestion failed')
        return
      }

      router.push(`/dashboard/property/${data.property_id}`)
    } catch {
      setError('Request failed. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Property Data Reliability Platform</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Ingest, normalize, and reconcile property data from RentCast, ATTOM, and MLS.
        </p>
      </div>

      {/* Address search */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <Input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Enter a property address..."
          className="flex-1"
        />
        <Button type="submit" disabled={loading}>
          {loading ? 'Ingesting...' : (
            <><Search className="w-4 h-4 mr-2" /> Search</>
          )}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* Quick links */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { href: '/dashboard/conflicts', icon: AlertTriangle, label: 'Data Conflicts', desc: 'Active field mismatches' },
          { href: '/dashboard/jobs', icon: Briefcase, label: 'Ingestion Jobs', desc: 'Status by provider' },
          { href: '/dashboard/audit', icon: ClipboardList, label: 'Audit History', desc: 'Field change log' },
          { href: '/dashboard/property', icon: Building2, label: 'All Properties', desc: 'Browse portfolio' },
        ].map(({ href, icon: Icon, label, desc }) => (
          <Card
            key={href}
            className="cursor-pointer hover:bg-muted/50 transition-colors"
            onClick={() => router.push(href)}
          >
            <CardHeader className="pb-2">
              <Icon className="w-4 h-4 text-muted-foreground" />
              <CardTitle className="text-sm">{label}</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>{desc}</CardDescription>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
