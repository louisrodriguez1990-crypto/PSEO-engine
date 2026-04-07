import { NextRequest } from 'next/server'
import { getStatus } from '@/lib/pipeline/progress'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const projectId = searchParams.get('projectId')

  if (!projectId) {
    return new Response('Missing projectId', { status: 400 })
  }

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
        } catch {
          // Client disconnected
        }
      }

      // Send initial status
      const initial = await getStatus(projectId)
      if (initial) send(initial)

      let lastStatusJson = ''
      let closed = false

      const interval = setInterval(async () => {
        if (closed) return
        try {
          const status = await getStatus(projectId)
          if (!status) return

          const currentJson = JSON.stringify(status)
          if (currentJson !== lastStatusJson) {
            send(status)
            lastStatusJson = currentJson
          }

          // Close stream when pipeline is done or errored
          if (status.completedAt || status.errorMessage) {
            clearInterval(interval)
            closed = true
            // Send final state then close
            setTimeout(() => {
              try {
                controller.close()
              } catch {
                // already closed
              }
            }, 500)
          }
        } catch (err) {
          console.error('[pipeline/status] SSE poll error:', err)
        }
      }, 1500)

      // Clean up if client disconnects
      request.signal.addEventListener('abort', () => {
        closed = true
        clearInterval(interval)
        try {
          controller.close()
        } catch {
          // already closed
        }
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    },
  })
}
