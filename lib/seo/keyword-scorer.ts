import type { KeywordData, ScoredKeyword, FilterThresholds } from '@/types'

export const DEFAULT_THRESHOLDS: FilterThresholds = {
  maxKD: 25,
  minVolume: 30,
  minOpportunity: 2.0,
}

export function scoreKeyword(kw: KeywordData): ScoredKeyword {
  const wordCount = kw.keyword.trim().split(/\s+/).length
  const hasFeaturedSnippet = kw.serp_features.some(
    (f) => f === 'featured_snippet' || f === 'featured-snippet',
  )

  const opportunityScore =
    (kw.search_volume / Math.max(kw.keyword_difficulty, 1)) *
    (hasFeaturedSnippet ? 1.5 : 1) *
    (wordCount >= 3 ? 1.3 : 1)

  return {
    ...kw,
    opportunityScore: Math.round(opportunityScore * 100) / 100,
    wordCount,
    has_featured_snippet: hasFeaturedSnippet,
  }
}

export function filterKeywords(
  keywords: KeywordData[],
  thresholds: FilterThresholds = DEFAULT_THRESHOLDS,
): ScoredKeyword[] {
  return keywords
    .map(scoreKeyword)
    .filter(
      (kw) =>
        kw.keyword_difficulty <= thresholds.maxKD &&
        kw.search_volume >= thresholds.minVolume &&
        kw.opportunityScore >= thresholds.minOpportunity,
    )
    .sort((a, b) => b.opportunityScore - a.opportunityScore)
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
