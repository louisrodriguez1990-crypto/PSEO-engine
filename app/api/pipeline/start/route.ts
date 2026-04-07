import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import { runPipeline } from '@/lib/pipeline/orchestrator'
import { storeProject } from '@/lib/pipeline/progress'
import type { Project, FilterThresholds } from '@/types'

export const runtime = 'nodejs'
export const maxDuration = 10 // Just enough to store + kick off; pipeline runs async

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as {
      niche: string
      seedKeywords: string[] | string
      locale: string
      domain: string
      competitorUrls?: string[] | string
      thresholds?: FilterThresholds
    }

    if (!body.niche || !body.seedKeywords || !body.domain) {
      return NextResponse.json(
        { error: 'Missing required fields: niche, seedKeywords, domain' },
        { status: 400 },
      )
    }

    const seedKeywords = Array.isArray(body.seedKeywords)
      ? body.seedKeywords
      : body.seedKeywords.split(',').map((k: string) => k.trim()).filter(Boolean)

    const competitorUrls = Array.isArray(body.competitorUrls)
      ? body.competitorUrls
      : (body.competitorUrls ?? '').split(',').map((u: string) => u.trim()).filter(Boolean)

    const project: Project = {
      id: uuidv4(),
      niche: body.niche.trim(),
      seedKeywords,
      locale: body.locale ?? 'en-US',
      domain: body.domain.trim().replace(/\/$/, ''),
      competitorUrls,
      createdAt: new Date().toISOString(),
      thresholds: body.thresholds,
    }

    await storeProject(project)

    // Fire and forget — pipeline runs in background
    runPipeline(project).catch((err) => {
      console.error(`[pipeline/start] Pipeline error for project ${project.id}:`, err)
    })

    return NextResponse.json({ projectId: project.id })
  } catch (err) {
    console.error('[pipeline/start] Error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
