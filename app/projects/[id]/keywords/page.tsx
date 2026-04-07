'use client'

import { useEffect, useState, useMemo } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import type { ScoredKeyword } from '@/types'

type SortKey = keyof Pick<ScoredKeyword, 'keyword' | 'search_volume' | 'keyword_difficulty' | 'cpc' | 'opportunityScore'>

function Badge({ value, max = 100 }: { value: number; max?: number }) {
  const pct = Math.min(value / max, 1)
  const color =
    pct > 0.66 ? 'bg-red-900/60 text-red-300' :
    pct > 0.33 ? 'bg-yellow-900/60 text-yellow-300' :
    'bg-green-900/60 text-green-300'
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${color}`}>
      {value}
    </span>
  )
}

export default function KeywordsPage() {
  const { id } = useParams() as { id: string }
  const [keywords, setKeywords] = useState<ScoredKeyword[]>([])
  const [loading, setLoading] = useState(true)
  const [sortKey, setSortKey] = useState<SortKey>('opportunityScore')
  const [sortAsc, setSortAsc] = useState(false)
  const [search, setSearch] = useState('')
  const [maxKD, setMaxKD] = useState(100)
  const [minVolume, setMinVolume] = useState(0)

  useEffect(() => {
    fetch(`/api/projects/${id}/keywords`)
      .then((r) => r.json())
      .then((d) => setKeywords(d.keywords ?? []))
      .finally(() => setLoading(false))
  }, [id])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else { setSortKey(key); setSortAsc(false) }
  }

  const filtered = useMemo(() => {
    return keywords
      .filter((k) =>
        k.keyword_difficulty <= maxKD &&
        k.search_volume >= minVolume &&
        (!search || k.keyword.includes(search.toLowerCase()))
      )
      .sort((a, b) => {
        const av = a[sortKey]
        const bv = b[sortKey]
        const cmp = typeof av === 'string' ? (av as string).localeCompare(bv as string) : (av as number) - (bv as number)
        return sortAsc ? cmp : -cmp
      })
  }, [keywords, sortKey, sortAsc, search, maxKD, minVolume])

  const SortHeader = ({ col, label }: { col: SortKey; label: string }) => (
    <th
      className="px-4 py-3 text-left text-xs font-medium text-slate-400 uppercase tracking-wider cursor-pointer hover:text-white select-none"
      onClick={() => handleSort(col)}
    >
      {label} {sortKey === col ? (sortAsc ? '↑' : '↓') : ''}
    </th>
  )

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Keyword Explorer</h1>
          <p className="text-sm text-slate-400 mt-0.5">{filtered.length.toLocaleString()} of {keywords.length.toLocaleString()} keywords</p>
        </div>
        <Link href={`/projects/${id}`} className="text-sm text-slate-400 hover:text-white">← Status</Link>
      </div>

      {/* Filters */}
      <div className="flex gap-4 mb-5 flex-wrap">
        <div className="flex-1 min-w-48">
          <input
            type="text"
            placeholder="Search keywords..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-400 whitespace-nowrap">Max KD</label>
          <input
            type="number"
            min="0"
            max="100"
            value={maxKD}
            onChange={(e) => setMaxKD(parseInt(e.target.value) || 100)}
            className="w-16 px-2 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-400 whitespace-nowrap">Min Volume</label>
          <input
            type="number"
            min="0"
            value={minVolume}
            onChange={(e) => setMinVolume(parseInt(e.target.value) || 0)}
            className="w-20 px-2 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate-500">
          <div className="text-2xl animate-spin mb-3">⟳</div>
          Loading keywords...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-500">No keywords yet — pipeline may still be running.</div>
      ) : (
        <div className="border border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-900 border-b border-slate-800">
                <tr>
                  <SortHeader col="keyword" label="Keyword" />
                  <SortHeader col="search_volume" label="Volume" />
                  <SortHeader col="keyword_difficulty" label="KD" />
                  <SortHeader col="cpc" label="CPC" />
                  <SortHeader col="opportunityScore" label="Opportunity" />
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-400 uppercase">SERP Features</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filtered.slice(0, 500).map((kw) => (
                  <tr key={kw.keyword} className="hover:bg-slate-900/50">
                    <td className="px-4 py-2.5 font-medium text-white">{kw.keyword}</td>
                    <td className="px-4 py-2.5 text-slate-300">{kw.search_volume.toLocaleString()}</td>
                    <td className="px-4 py-2.5"><Badge value={kw.keyword_difficulty} /></td>
                    <td className="px-4 py-2.5 text-slate-300">${kw.cpc.toFixed(2)}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-blue-400">{kw.opportunityScore.toFixed(1)}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {kw.serp_features.slice(0, 3).map((f) => (
                          <span key={f} className="px-1.5 py-0.5 bg-slate-800 text-slate-400 rounded text-xs">{f}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 500 && (
            <div className="px-4 py-2 text-xs text-slate-500 border-t border-slate-800">
              Showing first 500 of {filtered.length.toLocaleString()} results
            </div>
          )}
        </div>
      )}
    </div>
  )
}
