import { NextRequest, NextResponse } from 'next/server'
import { getAllPages, getClusters, getProject } from '@/lib/pipeline/progress'
import { buildZip } from '@/lib/output/zip-builder'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { projectId: string }
    if (!body.projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 })
    }

    const [project, pages, clusters] = await Promise.all([
      getProject(body.projectId),
      getAllPages(body.projectId),
      getClusters(body.projectId),
    ])

    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }
    if (pages.length === 0) {
      return NextResponse.json({ error: 'No pages generated yet' }, { status: 400 })
    }
    if (!clusters?.length) {
      return NextResponse.json({ error: 'No clusters found' }, { status: 400 })
    }

    const zipBuffer = await buildZip(
      pages,
      clusters,
      project.domain,
      project.niche,
      project.locale,
    )

    return new NextResponse(zipBuffer, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="pseo-${body.projectId.slice(0, 8)}.zip"`,
        'Content-Length': String(zipBuffer.length),
      },
    })
  } catch (err) {
    console.error('[package/create-zip]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
