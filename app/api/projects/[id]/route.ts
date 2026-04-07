import { NextRequest, NextResponse } from 'next/server'
import { getProject, getStatus, getScoredKeywords, getGaps, getClusters, getAllPages } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const projectId = params.id
    const [project, status] = await Promise.all([
      getProject(projectId),
      getStatus(projectId),
    ])

    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    return NextResponse.json({ project, status })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
