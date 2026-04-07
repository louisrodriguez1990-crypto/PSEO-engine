import { NextRequest, NextResponse } from 'next/server'
import { getAllPages } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const { searchParams } = new URL(request.url)
    const limitParam = searchParams.get('limit')
    const offsetParam = searchParams.get('offset')
    const limit = limitParam ? parseInt(limitParam, 10) : 50
    const offset = offsetParam ? parseInt(offsetParam, 10) : 0

    const allPages = await getAllPages(params.id)
    const paginated = allPages.slice(offset, offset + limit)

    return NextResponse.json({
      pages: paginated,
      total: allPages.length,
      offset,
      limit,
    })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
