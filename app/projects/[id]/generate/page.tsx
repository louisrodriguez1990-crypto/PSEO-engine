'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import type { GeneratedPage } from '@/types'

function PageCard({
  page,
  onClick,
}: {
  page: GeneratedPage
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="text-left border border-slate-800 rounded-lg p-4 hover:border-slate-600 hover:bg-slate-900/50 transition-all"
    >
      <div className="text-xs text-blue-400 font-medium mb-1 truncate">
        {page.brief.cluster_slug}
      </div>
      <div className="text-sm font-semibold text-white line-clamp-2 mb-2">
        {page.title_tag || page.brief.h1}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-slate-500">{page.brief.page_slug}</span>
        {page.faqs?.length > 0 && (
          <span className="text-xs text-slate-600">{page.faqs.length} FAQs</span>
        )}
      </div>
    </button>
  )
}

function PagePreviewModal({
  page,
  onClose,
}: {
  page: GeneratedPage
  onClose: () => void
}) {
  return (
    <div
      className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-4xl max-h-[90vh] rounded-xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
          <div>
            <p className="text-sm font-semibold text-gray-800">{page.title_tag}</p>
            <p className="text-xs text-gray-500">{page.brief.cluster_slug}/{page.brief.page_slug}/</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-xl font-bold"
          >
            ×
          </button>
        </div>
        <div className="flex-1 overflow-auto">
          <iframe
            srcDoc={page.html}
            className="w-full h-full"
            style={{ minHeight: '600px', border: 'none' }}
            sandbox="allow-same-origin"
            title={page.title_tag}
          />
        </div>
      </div>
    </div>
  )
}

export default function GeneratePage() {
  const { id } = useParams() as { id: string }
  const [pages, setPages] = useState<GeneratedPage[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [preview, setPreview] = useState<GeneratedPage | null>(null)
  const [offset, setOffset] = useState(0)
  const LIMIT = 50

  const fetchPages = useCallback(async (off: number, append = false) => {
    if (off === 0) setLoading(true)
    else setLoadingMore(true)

    const res = await fetch(`/api/projects/${id}/pages?limit=${LIMIT}&offset=${off}`)
    const data = await res.json()

    if (append) {
      setPages((prev) => [...prev, ...(data.pages ?? [])])
    } else {
      setPages(data.pages ?? [])
    }
    setTotal(data.total ?? 0)
    setOffset(off + LIMIT)
    setLoading(false)
    setLoadingMore(false)
  }, [id])

  useEffect(() => {
    fetchPages(0)
  }, [fetchPages])

  // Cost estimate
  const estCost = (total * 0.0004).toFixed(2)

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Generated Pages</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {total.toLocaleString()} pages · Est. cost $~{estCost}
          </p>
        </div>
        <Link href={`/projects/${id}`} className="text-sm text-slate-400 hover:text-white">← Status</Link>
      </div>

      {/* Cost summary */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
          <div className="text-xs text-slate-500">Total Pages</div>
          <div className="text-lg font-semibold text-white mt-1">{total.toLocaleString()}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
          <div className="text-xs text-slate-500">Est. LLM Cost</div>
          <div className="text-lg font-semibold text-green-400 mt-1">${estCost}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
          <div className="text-xs text-slate-500">Model (Generation)</div>
          <div className="text-sm font-medium text-slate-300 mt-1">DeepSeek V3</div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate-500">
          <div className="text-2xl animate-spin mb-3">⟳</div>
          Loading pages...
        </div>
      ) : pages.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          No pages yet — generation may still be running.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {pages.map((page, i) => (
              <PageCard
                key={`${page.brief.page_slug}-${i}`}
                page={page}
                onClick={() => setPreview(page)}
              />
            ))}
          </div>

          {pages.length < total && (
            <div className="mt-6 text-center">
              <button
                onClick={() => fetchPages(offset, true)}
                disabled={loadingMore}
                className="px-6 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 rounded-lg text-sm text-white transition-colors"
              >
                {loadingMore ? 'Loading...' : `Load more (${(total - pages.length).toLocaleString()} remaining)`}
              </button>
            </div>
          )}
        </>
      )}

      {preview && (
        <PagePreviewModal page={preview} onClose={() => setPreview(null)} />
      )}
    </div>
  )
}
