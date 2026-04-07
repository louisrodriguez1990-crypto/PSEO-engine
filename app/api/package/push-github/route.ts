import { NextRequest, NextResponse } from 'next/server'
import { getAllPages, getClusters, getProject } from '@/lib/pipeline/progress'
import { buildZip } from '@/lib/output/zip-builder'
import { pushToGitHub } from '@/lib/output/github-push'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { projectId: string; repoName?: string }
    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const [project, pages, clusters] = await Promise.all([
      getProject(body.projectId),
      getAllPages(body.projectId),
      getClusters(body.projectId),
    ])

    if (!project || !pages.length || !clusters?.length) {
      return NextResponse.json({ error: 'Project data not ready' }, { status: 400 })
    }

    const zipBuffer = await buildZip(pages, clusters, project.domain, project.niche, project.locale)

    const repoName =
      body.repoName ??
      `pseo-${project.niche.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)}-${body.projectId.slice(0, 8)}`

    const githubUrl = await pushToGitHub(zipBuffer, repoName, pages.length)

    return NextResponse.json({ githubUrl, repoName, pageCount: pages.length })
  } catch (err) {
    console.error('[package/push-github]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
