import { NextRequest, NextResponse } from 'next/server'
import { getScoredKeywords } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const keywords = await getScoredKeywords(params.id)
    return NextResponse.json({ keywords: keywords ?? [] })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
