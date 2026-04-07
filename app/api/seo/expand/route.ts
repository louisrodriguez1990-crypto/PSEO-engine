import { NextRequest, NextResponse } from 'next/server'
import { filterKeywords } from '@/lib/seo/keyword-scorer'
import { getKeywords, storeScoredKeywords } from '@/lib/pipeline/progress'
import type { FilterThresholds } from '@/types'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as {
      projectId: string
      thresholds?: FilterThresholds
    }

    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const keywords = await getKeywords(body.projectId)
    if (!keywords) {
      return NextResponse.json({ error: 'No keywords found — run fetch-keywords first' }, { status: 404 })
    }

    const scored = filterKeywords(keywords, body.thresholds)
    await storeScoredKeywords(body.projectId, scored)

    return NextResponse.json({ count: scored.length, keywords: scored })
  } catch (err) {
    console.error('[seo/expand]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
