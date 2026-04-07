import { NextRequest, NextResponse } from 'next/server'
import { expandKeywords } from '@/lib/seo/dataforseo'
import { storeKeywords, getProject } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as {
      projectId: string
      seedKeywords?: string[]
      competitorUrls?: string[]
    }

    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const project = await getProject(body.projectId)
    const seeds = body.seedKeywords ?? project?.seedKeywords ?? []
    const competitors = body.competitorUrls ?? project?.competitorUrls ?? []

    if (seeds.length === 0) {
      return NextResponse.json({ error: 'No seed keywords provided' }, { status: 400 })
    }

    const keywords = await expandKeywords(seeds, competitors[0])
    await storeKeywords(body.projectId, keywords)

    return NextResponse.json({ count: keywords.length, keywords })
  } catch (err) {
    console.error('[seo/fetch-keywords]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
