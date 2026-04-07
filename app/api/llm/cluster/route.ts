import { NextRequest, NextResponse } from 'next/server'
import { callLLM, parseJsonResponse } from '@/lib/llm/openrouter'
import { CLUSTERING_SYSTEM } from '@/lib/llm/prompts'
import { slugify } from '@/lib/seo/keyword-scorer'
import {
  getGaps,
  getScoredKeywords,
  getProject,
  storeClusters,
  addTokenUsage,
} from '@/lib/pipeline/progress'
import type { ClusterDraft } from '@/types'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { projectId: string }
    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const [project, gapData, scored] = await Promise.all([
      getProject(body.projectId),
      getGaps(body.projectId),
      getScoredKeywords(body.projectId),
    ])

    const gapKeywords = gapData?.gaps.map((g) => g.keyword) ?? []
    const scoredKeywords = scored?.slice(0, 500).map((k) => k.keyword) ?? []
    const allKeywords = Array.from(new Set([...gapKeywords, ...scoredKeywords])).slice(0, 800)

    if (allKeywords.length === 0) {
      return NextResponse.json({ error: 'No keywords to cluster' }, { status: 400 })
    }

    const response = await callLLM({
      taskType: 'clustering',
      systemPrompt: CLUSTERING_SYSTEM,
      userMessage: JSON.stringify({ niche: project?.niche ?? 'general', keywords: allKeywords }),
      jsonMode: true,
      maxTokens: 4096,
    })

    await addTokenUsage(body.projectId, response.usage.prompt_tokens, response.usage.completion_tokens)

    let clusters = parseJsonResponse<ClusterDraft[]>(response.content)

    // Ensure unique slugs
    const seen = new Set<string>()
    clusters = clusters.map((c) => {
      let slug = c.slug || slugify(c.theme)
      let s = 1
      while (seen.has(slug)) slug = `${c.slug}-${s++}`
      seen.add(slug)
      return { ...c, slug }
    })

    await storeClusters(body.projectId, clusters)
    return NextResponse.json({ count: clusters.length, clusters })
  } catch (err) {
    console.error('[llm/cluster]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
