import { NextRequest, NextResponse } from 'next/server'
import { getGaps, getClusters } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const [gaps, clusters] = await Promise.all([
      getGaps(params.id),
      getClusters(params.id),
    ])
    return NextResponse.json({ gaps: gaps?.gaps ?? [], clusters: clusters ?? [] })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
