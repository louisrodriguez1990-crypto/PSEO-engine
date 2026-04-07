'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import type { PipelineStatus, Project } from '@/types'

export default function DeployPage() {
  const { id } = useParams() as { id: string }
  const [status, setStatus] = useState<PipelineStatus | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [redeploying, setRedeploying] = useState(false)
  const [redeployMsg, setRedeployMsg] = useState('')
  const [downloadingZip, setDownloadingZip] = useState(false)

  useEffect(() => {
    fetch(`/api/projects/${id}`)
      .then((r) => r.json())
      .then((d) => {
        setStatus(d.status)
        setProject(d.project)
      })
      .finally(() => setLoading(false))
  }, [id])

  const handleRedeploy = async () => {
    setRedeploying(true)
    setRedeployMsg('')
    try {
      const res = await fetch('/api/deploy/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setRedeployMsg(`✓ Deploy triggered at ${new Date(data.triggeredAt).toLocaleTimeString()}`)
    } catch (err) {
      setRedeployMsg(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setRedeploying(false)
    }
  }

  const handleDownloadZip = async () => {
    setDownloadingZip(true)
    try {
      const res = await fetch('/api/package/create-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: id }),
      })
      if (!res.ok) throw new Error('Failed to generate zip')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `pseo-${id.slice(0, 8)}.zip`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      alert(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setDownloadingZip(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-10 text-center py-16 text-slate-500">
        <div className="text-2xl animate-spin mb-3">⟳</div>
        Loading...
      </div>
    )
  }

  const githubRepo = status?.githubRepo
  const vercelUrl = status?.vercelUrl
  const sitemapUrl = project?.domain ? `${project.domain}/sitemap.xml` : null
  const isComplete = !!status?.completedAt

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Deploy</h1>
          <p className="text-sm text-slate-400 mt-0.5">{project?.niche ?? id}</p>
        </div>
        <Link href={`/projects/${id}`} className="text-sm text-slate-400 hover:text-white">← Status</Link>
      </div>

      <div className="space-y-4">
        {/* GitHub */}
        <div className="border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-xl">🐙</span>
            <h2 className="font-semibold text-white">GitHub Repository</h2>
            {isComplete && githubRepo ? (
              <span className="ml-auto text-xs px-2 py-0.5 bg-green-900/40 text-green-400 border border-green-800 rounded-full">Connected</span>
            ) : (
              <span className="ml-auto text-xs px-2 py-0.5 bg-slate-800 text-slate-400 rounded-full">Pending</span>
            )}
          </div>
          {githubRepo ? (
            <a
              href={githubRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline text-sm break-all"
            >
              {githubRepo}
            </a>
          ) : (
            <p className="text-sm text-slate-500">Repo will be created after pipeline completes.</p>
          )}
        </div>

        {/* Vercel */}
        <div className="border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-xl">▲</span>
            <h2 className="font-semibold text-white">Vercel Deploy</h2>
          </div>
          <div className="space-y-3">
            {vercelUrl ? (
              <a
                href={vercelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline text-sm break-all"
              >
                {vercelUrl}
              </a>
            ) : (
              <p className="text-sm text-slate-500">Deploy URL will appear after Vercel finishes building.</p>
            )}
            <div className="flex items-center gap-3 flex-wrap">
              <button
                onClick={handleRedeploy}
                disabled={redeploying || !isComplete}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-sm text-white transition-colors"
              >
                {redeploying ? '⟳ Deploying...' : '↻ Re-deploy'}
              </button>
              {redeployMsg && (
                <span className={`text-xs ${redeployMsg.startsWith('Error') ? 'text-red-400' : 'text-green-400'}`}>
                  {redeployMsg}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Sitemap */}
        {sitemapUrl && (
          <div className="border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <span className="text-xl">🗺️</span>
              <h2 className="font-semibold text-white">Sitemap</h2>
            </div>
            <p className="text-sm text-slate-400 mb-2">Submit to Google Search Console:</p>
            <a
              href={sitemapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline text-sm break-all"
            >
              {sitemapUrl}
            </a>
          </div>
        )}

        {/* Download Zip */}
        <div className="border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-xl">📦</span>
            <h2 className="font-semibold text-white">Download ZIP</h2>
          </div>
          <p className="text-sm text-slate-400 mb-3">
            Download the generated HTML files to deploy anywhere.
          </p>
          <button
            onClick={handleDownloadZip}
            disabled={downloadingZip || !isComplete}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 rounded-lg text-sm text-white transition-colors"
          >
            {downloadingZip ? '⟳ Packaging...' : '⬇ Download .zip'}
          </button>
        </div>
      </div>
    </div>
  )
}
