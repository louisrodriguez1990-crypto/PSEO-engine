'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import type { PipelineStatus, PipelineStep } from '@/types'

const STEP_LABELS: Record<string, string> = {
  'fetch-keywords': 'Fetch Keywords',
  'score-filter': 'Score & Filter',
  'gap-analysis': 'Gap Analysis (LLM)',
  clustering: 'Topic Clustering (LLM)',
  'brief-generation': 'Brief Generation (LLM)',
  'page-generation': 'Page Generation (LLM)',
  'internal-links': 'Internal Link Mesh',
  'build-zip': 'Package Zip',
  'push-github': 'Push to GitHub',
  deploy: 'Trigger Vercel Deploy',
}

function StepIcon({ status }: { status: string }) {
  if (status === 'complete') return <span className="text-green-400">✓</span>
  if (status === 'failed') return <span className="text-red-400">✗</span>
  if (status === 'running') return <span className="animate-spin inline-block text-blue-400">⟳</span>
  return <span className="text-slate-600">○</span>
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-slate-400 mb-1">
        <span>{done.toLocaleString()} / {total.toLocaleString()} pages</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-500 rounded-full progress-animated transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function ProjectPage() {
  const { id } = useParams() as { id: string }
  const [status, setStatus] = useState<PipelineStatus | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const es = new EventSource(`/api/pipeline/status?projectId=${id}`)
    setConnected(true)

    es.onmessage = (e) => {
      try {
        const data: PipelineStatus = JSON.parse(e.data)
        setStatus(data)
      } catch {
        // ignore parse errors
      }
    }

    es.onerror = () => {
      setConnected(false)
      es.close()
    }

    return () => {
      es.close()
      setConnected(false)
    }
  }, [id])

  const isComplete = !!status?.completedAt
  const hasError = !!status?.errorMessage

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-xl font-bold text-white">Pipeline Status</h1>
          <p className="text-xs text-slate-500 mt-1 font-mono">{id}</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-slate-600'}`} />
          <span className="text-slate-400">{connected ? 'Live' : 'Disconnected'}</span>
        </div>
      </div>

      {/* Sub-nav */}
      <div className="flex gap-1 mb-6 bg-slate-900 border border-slate-800 rounded-lg p-1">
        {[
          { href: `/projects/${id}`, label: 'Status' },
          { href: `/projects/${id}/keywords`, label: 'Keywords' },
          { href: `/projects/${id}/gaps`, label: 'Gaps' },
          { href: `/projects/${id}/generate`, label: 'Pages' },
          { href: `/projects/${id}/deploy`, label: 'Deploy' },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className="flex-1 text-center py-1.5 text-sm text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Cost tracker */}
      {status && (status.tokensUsed > 0 || status.estimatedCost > 0) && (
        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="text-xs text-slate-500">Tokens Used</div>
            <div className="text-lg font-semibold text-white mt-1">
              {(status.tokensUsed / 1000).toFixed(0)}k
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="text-xs text-slate-500">Est. Cost</div>
            <div className="text-lg font-semibold text-green-400 mt-1">
              ${status.estimatedCost.toFixed(2)}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <div className="text-xs text-slate-500">Pages Generated</div>
            <div className="text-lg font-semibold text-white mt-1">
              {status.done.toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* Steps */}
      {status ? (
        <div className="space-y-2">
          {status.steps.map((step: PipelineStep) => (
            <div
              key={step.name}
              className={`border rounded-lg px-4 py-3 ${
                step.status === 'running'
                  ? 'border-blue-700 bg-blue-950/30'
                  : step.status === 'complete'
                  ? 'border-slate-800 bg-slate-900/50'
                  : step.status === 'failed'
                  ? 'border-red-800 bg-red-950/20'
                  : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <StepIcon status={step.status} />
                <span className={`text-sm font-medium ${step.status === 'pending' ? 'text-slate-500' : 'text-white'}`}>
                  {STEP_LABELS[step.name] ?? step.name}
                </span>
                {step.message && step.status !== 'running' && (
                  <span className="ml-auto text-xs text-slate-500 truncate max-w-xs">{step.message}</span>
                )}
              </div>

              {step.status === 'running' && step.name === 'page-generation' && status.total > 0 && (
                <ProgressBar done={status.done} total={status.total} />
              )}

              {step.status === 'running' && step.name === 'brief-generation' && status.total > 0 && (
                <ProgressBar done={status.done} total={status.total} />
              )}

              {step.error && (
                <div className="mt-2 text-xs text-red-400 font-mono">{step.error}</div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 text-slate-500">
          <div className="text-3xl mb-3 animate-spin">⟳</div>
          <p>Connecting to pipeline...</p>
        </div>
      )}

      {/* Success */}
      {isComplete && !hasError && (
        <div className="mt-6 p-4 bg-green-950/40 border border-green-800 rounded-lg">
          <p className="text-green-400 font-semibold">🎉 Pipeline complete!</p>
          {status?.githubRepo && (
            <a
              href={status.githubRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-400 hover:underline mt-1 block"
            >
              View GitHub repo →
            </a>
          )}
          <Link
            href={`/projects/${id}/deploy`}
            className="text-sm text-slate-300 hover:text-white mt-2 block"
          >
            Go to Deploy page →
          </Link>
        </div>
      )}

      {/* Error */}
      {hasError && (
        <div className="mt-6 p-4 bg-red-950/30 border border-red-800 rounded-lg">
          <p className="text-red-400 font-semibold">Pipeline failed</p>
          <p className="text-sm text-red-300 mt-1">{status?.errorMessage}</p>
        </div>
      )}
    </div>
  )
}
