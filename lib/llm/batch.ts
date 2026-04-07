import { callLLM, parseJsonResponse } from '@/lib/llm/openrouter'
import { PAGE_GEN_SYSTEM } from '@/lib/llm/prompts'
import { addTokenUsage } from '@/lib/pipeline/progress'
import type { PageBrief, GeneratedPage } from '@/types'

// ─── Semaphore (ESM p-limit replacement) ─────────────────────────────────────

class Semaphore {
  private queue: Array<() => void> = []
  private running = 0

  constructor(private readonly concurrency: number) {}

  async acquire(): Promise<void> {
    if (this.running < this.concurrency) {
      this.running++
      return
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.running++
        resolve()
      })
    })
  }

  release(): void {
    this.running--
    const next = this.queue.shift()
    if (next) next()
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ─── Single page generation ───────────────────────────────────────────────────

async function generateSinglePage(
  brief: PageBrief,
  projectId: string,
): Promise<GeneratedPage | null> {
  try {
    const response = await callLLM({
      taskType: 'generation',
      systemPrompt: PAGE_GEN_SYSTEM,
      userMessage: JSON.stringify(brief),
      jsonMode: true,
      maxTokens: 3000,
    })

    await addTokenUsage(projectId, response.usage.prompt_tokens, response.usage.completion_tokens)

    const parsed = parseJsonResponse<{
      title_tag: string
      meta_description: string
      html: string
      faqs: Array<{ question: string; answer: string }>
    }>(response.content)

    return {
      html: parsed.html ?? '',
      title_tag: parsed.title_tag ?? brief.h1,
      meta_description: parsed.meta_description ?? '',
      faqs: parsed.faqs ?? brief.faq_pairs,
      brief,
    }
  } catch (err) {
    console.error(`[batch] Failed to generate page for "${brief.primary_kw}":`, err)
    return null
  }
}

// ─── Batch generation ─────────────────────────────────────────────────────────

const BATCH_SIZE = 50
const CONCURRENCY = 10
const BATCH_PAUSE_MS = 2000

export async function batchGeneratePages(
  briefs: PageBrief[],
  projectId: string,
  onProgress: (done: number, total: number) => void,
): Promise<GeneratedPage[]> {
  const sem = new Semaphore(CONCURRENCY)
  const allPages: GeneratedPage[] = []
  let done = 0
  const total = briefs.length

  // Split into batches of BATCH_SIZE
  for (let batchStart = 0; batchStart < briefs.length; batchStart += BATCH_SIZE) {
    const batch = briefs.slice(batchStart, batchStart + BATCH_SIZE)

    // Run this batch concurrently, limited by semaphore
    const tasks = batch.map((brief) =>
      (async () => {
        await sem.acquire()
        try {
          const page = await generateSinglePage(brief, projectId)
          done++
          onProgress(done, total)
          return page
        } finally {
          sem.release()
        }
      })(),
    )

    const results = await Promise.all(tasks)
    const validPages = results.filter((p): p is GeneratedPage => p !== null)
    allPages.push(...validPages)

    // Pause between batches (not after the last batch)
    if (batchStart + BATCH_SIZE < briefs.length) {
      await sleep(BATCH_PAUSE_MS)
    }
  }

  return allPages
}

// ─── Brief batch generation ───────────────────────────────────────────────────

import { callLLM as callLLMDirect } from '@/lib/llm/openrouter'
import { BRIEF_SYSTEM } from '@/lib/llm/prompts'

async function generateSingleBrief(
  keyword: string,
  clusterSlug: string,
  clusterTheme: string,
  niche: string,
  secondaryKeywords: string[],
  projectId: string,
): Promise<PageBrief | null> {
  try {
    const response = await callLLMDirect({
      taskType: 'clustering',
      systemPrompt: BRIEF_SYSTEM,
      userMessage: JSON.stringify({
        keyword,
        cluster_theme: clusterTheme,
        niche,
        secondary_keywords: secondaryKeywords.slice(0, 6),
      }),
      jsonMode: true,
      maxTokens: 1500,
    })

    await addTokenUsage(projectId, response.usage.prompt_tokens, response.usage.completion_tokens)

    const parsed = parseJsonResponse<PageBrief>(response.content)

    // Ensure required fields
    const slug = keyword
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80)

    return {
      ...parsed,
      primary_kw: keyword,
      cluster_slug: clusterSlug,
      page_slug: slug,
    }
  } catch (err) {
    console.error(`[batch] Failed to generate brief for "${keyword}":`, err)
    return null
  }
}

export async function batchGenerateBriefs(
  keywords: Array<{ keyword: string; clusterSlug: string; clusterTheme: string }>,
  niche: string,
  projectId: string,
  onProgress: (done: number, total: number) => void,
): Promise<PageBrief[]> {
  const sem = new Semaphore(CONCURRENCY)
  const allBriefs: PageBrief[] = []
  let done = 0
  const total = keywords.length

  for (let batchStart = 0; batchStart < keywords.length; batchStart += BATCH_SIZE) {
    const batch = keywords.slice(batchStart, batchStart + BATCH_SIZE)

    const tasks = batch.map((item) =>
      (async () => {
        await sem.acquire()
        try {
          // Use other keywords in the cluster as secondary kws
          const secondaryKws = keywords
            .filter((k) => k.clusterSlug === item.clusterSlug && k.keyword !== item.keyword)
            .slice(0, 6)
            .map((k) => k.keyword)

          const brief = await generateSingleBrief(
            item.keyword,
            item.clusterSlug,
            item.clusterTheme,
            niche,
            secondaryKws,
            projectId,
          )
          done++
          onProgress(done, total)
          return brief
        } finally {
          sem.release()
        }
      })(),
    )

    const results = await Promise.all(tasks)
    const validBriefs = results.filter((b): b is PageBrief => b !== null)
    allBriefs.push(...validBriefs)

    if (batchStart + BATCH_SIZE < keywords.length) {
      await sleep(BATCH_PAUSE_MS)
    }
  }

  return allBriefs
}
