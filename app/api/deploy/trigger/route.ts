import { NextRequest, NextResponse } from 'next/server'
import { getProject, getStatus } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { projectId: string }
    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const hookUrl = process.env.VERCEL_DEPLOY_HOOK_URL
    if (!hookUrl) {
      return NextResponse.json({ error: 'VERCEL_DEPLOY_HOOK_URL not configured' }, { status: 500 })
    }

    const res = await fetch(hookUrl, { method: 'POST' })
    if (!res.ok) {
      return NextResponse.json(
        { error: `Vercel deploy hook returned ${res.status}` },
        { status: 502 },
      )
    }

    const [project, status] = await Promise.all([
      getProject(body.projectId),
      getStatus(body.projectId),
    ])

    return NextResponse.json({
      success: true,
      triggeredAt: new Date().toISOString(),
      githubRepo: status?.githubRepo,
      niche: project?.niche,
    })
  } catch (err) {
    console.error('[deploy/trigger]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
