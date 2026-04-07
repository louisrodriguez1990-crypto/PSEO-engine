import type { KeywordData } from '@/types'

const BASE_URL = 'https://api.dataforseo.com'

function getAuthHeader(): string {
  const login = process.env.DATAFORSEO_LOGIN!
  const password = process.env.DATAFORSEO_PASSWORD!
  return 'Basic ' + Buffer.from(`${login}:${password}`).toString('base64')
}

async function post<T>(endpoint: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeader(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`DataForSEO ${endpoint} failed (${res.status}): ${text}`)
  }
  return res.json() as Promise<T>
}

// ─── Parsers ──────────────────────────────────────────────────────────────────

function parseKeywordInfo(info: Record<string, unknown>): Partial<KeywordData> {
  return {
    search_volume: (info.search_volume as number) ?? 0,
    keyword_difficulty: (info.keyword_difficulty as number) ?? 0,
    cpc: (info.cpc as number) ?? 0,
    competition: (info.competition as number) ?? 0,
    serp_features: (info.serp_features as string[]) ?? [],
  }
}

function parseRelatedKeywordsResponse(data: unknown): KeywordData[] {
  const results: KeywordData[] = []
  try {
    const tasks = (data as { tasks: Array<{ result: Array<{ items: Array<{ keyword_data: { keyword: string; keyword_info: Record<string, unknown> } }> }> }> }).tasks
    const items = tasks?.[0]?.result?.[0]?.items ?? []
    for (const item of items) {
      const kd = item.keyword_data
      if (!kd?.keyword) continue
      results.push({
        keyword: kd.keyword.toLowerCase().trim(),
        ...parseKeywordInfo(kd.keyword_info ?? {}),
      } as KeywordData)
    }
  } catch {
    // return empty on parse error
  }
  return results
}

function parseSuggestionsResponse(data: unknown): KeywordData[] {
  const results: KeywordData[] = []
  try {
    const tasks = (data as { tasks: Array<{ result: Array<{ items: Array<{ keyword: string; keyword_info: Record<string, unknown> }> }> }> }).tasks
    const items = tasks?.[0]?.result?.[0]?.items ?? []
    for (const item of items) {
      if (!item?.keyword) continue
      results.push({
        keyword: item.keyword.toLowerCase().trim(),
        ...parseKeywordInfo(item.keyword_info ?? {}),
      } as KeywordData)
    }
  } catch {
    // return empty on parse error
  }
  return results
}

function parseKeywordsForSiteResponse(data: unknown): KeywordData[] {
  const results: KeywordData[] = []
  try {
    const tasks = (data as { tasks: Array<{ result: Array<{ items: Array<{ keyword: string; keyword_info: Record<string, unknown> }> }> }> }).tasks
    const items = tasks?.[0]?.result?.[0]?.items ?? []
    for (const item of items) {
      if (!item?.keyword) continue
      const info = parseKeywordInfo(item.keyword_info ?? {})
      if ((info.search_volume ?? 0) < 30) continue
      results.push({
        keyword: item.keyword.toLowerCase().trim(),
        ...info,
      } as KeywordData)
    }
  } catch {
    // return empty on parse error
  }
  return results
}

// ─── API Calls ────────────────────────────────────────────────────────────────

export async function fetchRelatedKeywords(
  seeds: string[],
  limit = 500,
): Promise<KeywordData[]> {
  const tasks = seeds.slice(0, 10).map((kw) => ({
    keyword: kw,
    language_code: 'en',
    location_code: 2840, // USA
    limit,
  }))
  const data = await post('/v3/dataforseo_labs/google/related_keywords/live', tasks)
  return parseRelatedKeywordsResponse(data)
}

export async function fetchKeywordSuggestions(
  seeds: string[],
  limit = 1000,
): Promise<KeywordData[]> {
  const tasks = seeds.slice(0, 10).map((kw) => ({
    keyword: kw,
    language_code: 'en',
    location_code: 2840,
    limit,
  }))
  const data = await post('/v3/dataforseo_labs/google/keyword_suggestions/live', tasks)
  return parseSuggestionsResponse(data)
}

export async function fetchKeywordsForSite(domain: string): Promise<KeywordData[]> {
  const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const tasks = [
    {
      target: cleanDomain,
      language_code: 'en',
      location_code: 2840,
      limit: 1000,
    },
  ]
  const data = await post('/v3/dataforseo_labs/google/keywords_for_site/live', tasks)
  return parseKeywordsForSiteResponse(data)
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function expandKeywords(
  seeds: string[],
  competitorDomain?: string,
): Promise<KeywordData[]> {
  const map = new Map<string, KeywordData>()

  const addAll = (kws: KeywordData[]) => {
    for (const kw of kws) {
      const key = kw.keyword.toLowerCase().trim()
      if (!map.has(key)) {
        map.set(key, { ...kw, keyword: key })
      }
    }
  }

  // Run all three passes, best-effort (don't let one failure kill others)
  const [related, suggestions, siteKws] = await Promise.allSettled([
    fetchRelatedKeywords(seeds, 500),
    fetchKeywordSuggestions(seeds, 1000),
    competitorDomain ? fetchKeywordsForSite(competitorDomain) : Promise.resolve([]),
  ])

  if (related.status === 'fulfilled') addAll(related.value)
  if (suggestions.status === 'fulfilled') addAll(suggestions.value)
  if (siteKws.status === 'fulfilled') addAll(siteKws.value)

  return Array.from(map.values())
}
