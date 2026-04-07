import { NextRequest, NextResponse } from 'next/server'
import { callLLM, parseJsonResponse } from '@/lib/llm/openrouter'
import { PAGE_GEN_SYSTEM } from '@/lib/llm/prompts'
import type { PageBrief, GeneratedPage } from '@/types'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { brief: PageBrief }
    if (!body.brief) {
      return NextResponse.json({ error: 'Missing brief' }, { status: 400 })
    }

    const response = await callLLM({
      taskType: 'generation',
      systemPrompt: PAGE_GEN_SYSTEM,
      userMessage: JSON.stringify(body.brief),
      jsonMode: true,
      maxTokens: 3000,
    })

    const parsed = parseJsonResponse<{
      title_tag: string
      meta_description: string
      html: string
      faqs: Array<{ question: string; answer: string }>
    }>(response.content)

    const page: GeneratedPage = {
      html: parsed.html ?? '',
      title_tag: parsed.title_tag ?? body.brief.h1,
      meta_description: parsed.meta_description ?? '',
      faqs: parsed.faqs ?? body.brief.faq_pairs,
      brief: body.brief,
    }

    return NextResponse.json({
      page,
      usage: response.usage,
    })
  } catch (err) {
    console.error('[llm/generate-page]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
