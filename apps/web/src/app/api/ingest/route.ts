import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: NextRequest) {
  const { address } = await req.json()

  if (!address?.trim()) {
    return NextResponse.json({ error: 'address required' }, { status: 400 })
  }

  // In production: get org_id from session/JWT
  const organization_id = process.env.DEV_ORG_ID!

  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/ingest-property`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ address, organization_id }),
      }
    )

    const data = await res.json()

    if (!res.ok) {
      return NextResponse.json({ error: data.error ?? 'Ingestion failed' }, { status: 500 })
    }

    return NextResponse.json({ property_id: data.property_id, job_id: data.job_id })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
