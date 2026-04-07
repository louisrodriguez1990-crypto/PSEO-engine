'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import type { Gap, ClusterDraft } from '@/types'

function OpportunityBadge({ score }: { score: number }) {
  const color =
    score >= 8 ? 'bg-green-900/60 text-green-300 border-green-800' :
    score >= 6 ? 'bg-blue-900/60 text-blue-300 border-blue-800' :
    score >= 4 ? 'bg-yellow-900/60 text-yellow-300 border-yellow-800' :
    'bg-slate-800 text-slate-400 border-slate-700'
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border ${color}`}>
      ★ {score}
    </span>
  )
}

function IntentBadge({ intent }: { intent: string }) {
  const colors: Record<string, string> = {
    informational: 'text-blue-400 bg-blue-900/30',
    commercial: 'text-purple-400 bg-purple-900/30',
    transactional: 'text-green-400 bg-green-900/30',
    navigational: 'text-slate-400 bg-slate-800',
  }
  const color = colors[intent] ?? colors.navigational
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${color}`}>
      {intent}
    </span>
  )
}

export default function GapsPage() {
  const { id } = useParams() as { id: string }
  const [gaps, setGaps] = useState<Gap[]>([])
  const [clusters, setClusters] = useState<ClusterDraft[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/projects/${id}/gaps`)
      .then((r) => r.json())
      .then((d) => {
        setGaps(d.gaps ?? [])
        setClusters(d.clusters ?? [])
      })
      .finally(() => setLoading(false))
  }, [id])

  // Group gaps by cluster
  const gapsByCluster: Record<string, Gap[]> = {}
  for (const gap of gaps) {
    const cluster = clusters.find((c) => c.keywords.includes(gap.keyword))
    const key = cluster?.theme ?? 'Unclustered'
    if (!gapsByCluster[key]) gapsByCluster[key] = []
    gapsByCluster[key].push(gap)
  }

  const totalGaps = gaps.length

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Gap Analysis</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {totalGaps} gaps across {clusters.length} clusters
          </p>
        </div>
        <Link href={`/projects/${id}`} className="text-sm text-slate-400 hover:text-white">← Status</Link>
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate-500">
          <div className="text-2xl animate-spin mb-3">⟳</div>
          Loading gap analysis...
        </div>
      ) : gaps.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          No gap analysis yet — pipeline may still be running.
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(gapsByCluster)
            .sort((a, b) => b[1].reduce((s, g) => s + g.opportunity_score, 0) - a[1].reduce((s, g) => s + g.opportunity_score, 0))
            .map(([theme, clusterGaps]) => (
              <div key={theme} className="border border-slate-800 rounded-xl overflow-hidden">
                <button
                  className="w-full px-5 py-4 bg-slate-900 flex items-center justify-between hover:bg-slate-800/80 transition-colors"
                  onClick={() => setExpanded(expanded === theme ? null : theme)}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-white">{theme}</span>
                    <span className="text-xs text-slate-500">{clusterGaps.length} gaps</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      avg ★{(clusterGaps.reduce((s, g) => s + g.opportunity_score, 0) / clusterGaps.length).toFixed(1)}
                    </span>
                    <span className="text-slate-500">{expanded === theme ? '▲' : '▼'}</span>
                  </div>
                </button>

                {expanded === theme && (
                  <div className="divide-y divide-slate-800">
                    {clusterGaps
                      .sort((a, b) => b.opportunity_score - a.opportunity_score)
                      .map((gap) => (
                        <div key={gap.keyword} className="px-5 py-4">
                          <div className="flex items-start gap-3 flex-wrap">
                            <span className="font-medium text-white text-sm">{gap.keyword}</span>
                            <IntentBadge intent={gap.intent} />
                            <OpportunityBadge score={gap.opportunity_score} />
                          </div>
                          <div className="mt-2 space-y-1.5">
                            {gap.reason && (
                              <p className="text-xs text-slate-400">
                                <span className="text-slate-500">Gap: </span>{gap.reason}
                              </p>
                            )}
                            {gap.suggested_angle && (
                              <p className="text-xs text-slate-400">
                                <span className="text-slate-500">Angle: </span>{gap.suggested_angle}
                              </p>
                            )}
                            {gap.aeo_potential && (
                              <p className="text-xs text-slate-400">
                                <span className="text-slate-500">AEO: </span>{gap.aeo_potential}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  )
}
