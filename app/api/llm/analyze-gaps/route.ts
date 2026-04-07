import { NextRequest, NextResponse } from 'next/server'
import { callLLM, parseJsonResponse } from '@/lib/llm/openrouter'
import { GAP_ANALYSIS_SYSTEM } from '@/lib/llm/prompts'
import {
  getScoredKeywords,
  getProject,
  storeGaps,
  addTokenUsage,
} from '@/lib/pipeline/progress'
import type { GapAnalysisOutput } from '@/types'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { projectId: string }
    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const [project, scored] = await Promise.all([
      getProject(body.projectId),
      getScoredKeywords(body.projectId),
    ])

    if (!scored?.length) {
      return NextResponse.json({ error: 'No scored keywords found' }, { status: 404 })
    }

    const topKeywords = scored.slice(0, 200)
    const response = await callLLM({
      taskType: 'analysis',
      systemPrompt: GAP_ANALYSIS_SYSTEM,
      userMessage: JSON.stringify({
        niche: project?.niche ?? 'general',
        competitors: project?.competitorUrls ?? [],
        keywords: topKeywords.map((k) => ({
          keyword: k.keyword,
          search_volume: k.search_volume,
          keyword_difficulty: k.keyword_difficulty,
          opportunityScore: k.opportunityScore,
        })),
      }),
      jsonMode: true,
      maxTokens: 4096,
    })

    await addTokenUsage(body.projectId, response.usage.prompt_tokens, response.usage.completion_tokens)
    const result = parseJsonResponse<GapAnalysisOutput>(response.content)
    await storeGaps(body.projectId, result)

    return NextResponse.json(result)
  } catch (err) {
    console.error('[llm/analyze-gaps]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
