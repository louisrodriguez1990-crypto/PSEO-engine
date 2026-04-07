'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const LOCALES = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'es-ES', label: 'Spanish (Spain)' },
  { value: 'fr-FR', label: 'French' },
  { value: 'de-DE', label: 'German' },
  { value: 'pt-BR', label: 'Portuguese (Brazil)' },
  { value: 'it-IT', label: 'Italian' },
]

function InputLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-sm font-medium text-slate-300 mb-1.5">{children}</label>
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${props.className ?? ''}`}
    />
  )
}

function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none ${props.className ?? ''}`}
    />
  )
}

export default function HomePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)

  const [form, setForm] = useState({
    niche: '',
    seedKeywords: '',
    locale: 'en-US',
    domain: '',
    competitorUrls: '',
    maxKD: '25',
    minVolume: '30',
    minOpportunity: '2.0',
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/pipeline/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: form.niche,
          seedKeywords: form.seedKeywords.split(',').map((k) => k.trim()).filter(Boolean),
          locale: form.locale,
          domain: form.domain,
          competitorUrls: form.competitorUrls.split(',').map((u) => u.trim()).filter(Boolean),
          thresholds: {
            maxKD: parseFloat(form.maxKD) || 25,
            minVolume: parseFloat(form.minVolume) || 30,
            minOpportunity: parseFloat(form.minOpportunity) || 2.0,
          },
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to start pipeline')

      router.push(`/projects/${data.projectId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">New Project</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Enter your niche and seed keywords to generate 10,000+ AEO-optimized pages.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Niche */}
        <div>
          <InputLabel>Niche / Topic *</InputLabel>
          <Input
            type="text"
            placeholder="e.g. Personal Finance, Dog Training, SaaS Marketing"
            value={form.niche}
            onChange={(e) => setForm((f) => ({ ...f, niche: e.target.value }))}
            required
          />
        </div>

        {/* Seed Keywords */}
        <div>
          <InputLabel>Seed Keywords *</InputLabel>
          <Textarea
            rows={3}
            placeholder="best credit cards, how to save money, budgeting tips, ..."
            value={form.seedKeywords}
            onChange={(e) => setForm((f) => ({ ...f, seedKeywords: e.target.value }))}
            required
          />
          <p className="text-xs text-slate-500 mt-1">Comma-separated. These seed DataForSEO expansion.</p>
        </div>

        {/* Domain */}
        <div>
          <InputLabel>Target Domain *</InputLabel>
          <Input
            type="url"
            placeholder="https://yourdomain.com"
            value={form.domain}
            onChange={(e) => setForm((f) => ({ ...f, domain: e.target.value }))}
            required
          />
          <p className="text-xs text-slate-500 mt-1">Used for canonical URLs in generated pages.</p>
        </div>

        {/* Locale */}
        <div>
          <InputLabel>Target Locale</InputLabel>
          <select
            value={form.locale}
            onChange={(e) => setForm((f) => ({ ...f, locale: e.target.value }))}
            className="w-full px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {LOCALES.map((l) => (
              <option key={l.value} value={l.value}>{l.label}</option>
            ))}
          </select>
        </div>

        {/* Competitor URLs */}
        <div>
          <InputLabel>Competitor URLs (optional)</InputLabel>
          <Textarea
            rows={2}
            placeholder="competitor1.com, competitor2.com"
            value={form.competitorUrls}
            onChange={(e) => setForm((f) => ({ ...f, competitorUrls: e.target.value }))}
          />
          <p className="text-xs text-slate-500 mt-1">Used to fetch competitor keyword data for gap analysis.</p>
        </div>

        {/* Advanced Settings */}
        <div className="border border-slate-800 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="w-full px-4 py-3 text-left text-sm font-medium text-slate-300 bg-slate-800/50 hover:bg-slate-800 flex items-center justify-between"
          >
            <span>⚙️ Filter Thresholds</span>
            <span className="text-slate-500">{showAdvanced ? '▲' : '▼'}</span>
          </button>
          {showAdvanced && (
            <div className="px-4 py-4 grid grid-cols-3 gap-4 bg-slate-900/50">
              <div>
                <InputLabel>Max KD</InputLabel>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={form.maxKD}
                  onChange={(e) => setForm((f) => ({ ...f, maxKD: e.target.value }))}
                />
              </div>
              <div>
                <InputLabel>Min Volume</InputLabel>
                <Input
                  type="number"
                  min="0"
                  value={form.minVolume}
                  onChange={(e) => setForm((f) => ({ ...f, minVolume: e.target.value }))}
                />
              </div>
              <div>
                <InputLabel>Min Opportunity</InputLabel>
                <Input
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.minOpportunity}
                  onChange={(e) => setForm((f) => ({ ...f, minOpportunity: e.target.value }))}
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="px-4 py-3 bg-red-900/30 border border-red-800 rounded-lg text-red-300 text-sm">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-400 rounded-lg font-semibold text-sm text-white transition-colors flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="animate-spin">⟳</span>
              Starting Pipeline...
            </>
          ) : (
            <>⚡ Start pSEO Pipeline</>
          )}
        </button>
      </form>

      {/* Info cards */}
      <div className="mt-10 grid grid-cols-3 gap-4">
        {[
          { icon: '🔍', label: 'Keywords', desc: 'DataForSEO expansion across 3 passes' },
          { icon: '🧠', label: 'LLM Analysis', desc: 'Gap analysis + clustering + brief gen' },
          { icon: '⚡', label: '10k+ Pages', desc: 'AEO-optimized static HTML, zero JS' },
        ].map((card) => (
          <div key={card.label} className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="text-2xl mb-2">{card.icon}</div>
            <div className="text-sm font-medium text-white">{card.label}</div>
            <div className="text-xs text-slate-500 mt-1">{card.desc}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
